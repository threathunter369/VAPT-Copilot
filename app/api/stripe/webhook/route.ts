import { NextRequest, NextResponse } from "next/server"
import Stripe from "stripe"
import { adminDb } from "@/lib/firebase-admin"

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
    apiVersion: "2023-10-16",
})

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || ""

// POST /api/stripe/webhook — Handle Stripe webhook events
export async function POST(request: NextRequest) {
    try {
        const body = await request.text()
        const signature = request.headers.get("stripe-signature")

        if (!signature) {
            return NextResponse.json({ error: "Missing stripe-signature header" }, { status: 400 })
        }

        let event: Stripe.Event

        try {
            event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
        } catch (err: any) {
            console.error("[Stripe Webhook] Signature verification failed:", err.message)
            return NextResponse.json({ error: "Webhook signature verification failed" }, { status: 400 })
        }

        console.log(`[Stripe Webhook] Received event: ${event.type}`)

        switch (event.type) {
            case "checkout.session.completed": {
                const session = event.data.object as Stripe.Checkout.Session
                await handleCheckoutCompleted(session)
                break
            }

            case "invoice.payment_succeeded": {
                const invoice = event.data.object as Stripe.Invoice
                await handlePaymentSucceeded(invoice)
                break
            }

            case "invoice.payment_failed": {
                const invoice = event.data.object as Stripe.Invoice
                await handlePaymentFailed(invoice)
                break
            }

            case "customer.subscription.updated": {
                const subscription = event.data.object as Stripe.Subscription
                await handleSubscriptionUpdated(subscription)
                break
            }

            case "customer.subscription.deleted": {
                const subscription = event.data.object as Stripe.Subscription
                await handleSubscriptionDeleted(subscription)
                break
            }

            default:
                console.log(`[Stripe Webhook] Unhandled event type: ${event.type}`)
        }

        return NextResponse.json({ received: true })
    } catch (error: any) {
        console.error("[Stripe Webhook] Error:", error)
        return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 })
    }
}

// --- Webhook Handlers ---

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
    const userId = session.metadata?.userId
    const plan = session.metadata?.plan

    if (!userId || !plan) {
        console.warn("[Stripe] Missing userId or plan in checkout metadata")
        return
    }

    try {
        const db = adminDb()

        // Update user subscription in Firestore
        await db.collection("users").doc(userId).update({
            "subscription.plan": plan,
            "subscription.status": "active",
            "subscription.stripeCustomerId": session.customer,
            "subscription.stripeSubscriptionId": session.subscription,
            "subscription.updatedAt": new Date(),
            "subscription.currentPeriodStart": new Date(),
        })

        // Log billing event
        await db.collection("audit_logs").add({
            userId,
            eventCategory: "billing",
            eventAction: "subscription_activated",
            metadata: {
                plan,
                sessionId: session.id,
                customerId: session.customer,
                subscriptionId: session.subscription,
            },
            createdAt: new Date(),
        })

        console.log(`[Stripe] User ${userId} subscribed to ${plan}`)
    } catch (error) {
        console.error("[Stripe] Error updating user subscription:", error)
    }
}

async function handlePaymentSucceeded(invoice: Stripe.Invoice) {
    const subscriptionId = invoice.subscription as string
    if (!subscriptionId) return

    try {
        const db = adminDb()

        // Find user with this subscription
        const snapshot = await db.collection("users")
            .where("subscription.stripeSubscriptionId", "==", subscriptionId)
            .limit(1)
            .get()

        if (snapshot.empty) return

        const userDoc = snapshot.docs[0]

        await userDoc.ref.update({
            "subscription.status": "active",
            "subscription.lastPaymentAt": new Date(),
            "subscription.updatedAt": new Date(),
        })

        // Log event
        await db.collection("audit_logs").add({
            userId: userDoc.id,
            eventCategory: "billing",
            eventAction: "payment_succeeded",
            metadata: {
                invoiceId: invoice.id,
                amount: invoice.amount_paid,
                currency: invoice.currency,
            },
            createdAt: new Date(),
        })

        console.log(`[Stripe] Payment succeeded for user ${userDoc.id}`)
    } catch (error) {
        console.error("[Stripe] Error handling payment success:", error)
    }
}

async function handlePaymentFailed(invoice: Stripe.Invoice) {
    const subscriptionId = invoice.subscription as string
    if (!subscriptionId) return

    try {
        const db = adminDb()

        const snapshot = await db.collection("users")
            .where("subscription.stripeSubscriptionId", "==", subscriptionId)
            .limit(1)
            .get()

        if (snapshot.empty) return

        const userDoc = snapshot.docs[0]

        // After 3 failed attempts, mark past_due
        if ((invoice.attempt_count || 0) >= 3) {
            await userDoc.ref.update({
                "subscription.status": "past_due",
                "subscription.updatedAt": new Date(),
            })
        }

        await db.collection("audit_logs").add({
            userId: userDoc.id,
            eventCategory: "billing",
            eventAction: "payment_failed",
            metadata: {
                invoiceId: invoice.id,
                attemptCount: invoice.attempt_count,
            },
            createdAt: new Date(),
        })

        console.log(`[Stripe] Payment failed for user ${userDoc.id} (attempt ${invoice.attempt_count})`)
    } catch (error) {
        console.error("[Stripe] Error handling payment failure:", error)
    }
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
    try {
        const db = adminDb()

        const snapshot = await db.collection("users")
            .where("subscription.stripeSubscriptionId", "==", subscription.id)
            .limit(1)
            .get()

        if (snapshot.empty) return

        const userDoc = snapshot.docs[0]

        await userDoc.ref.update({
            "subscription.status": subscription.status,
            "subscription.currentPeriodEnd": new Date(subscription.current_period_end * 1000),
            "subscription.updatedAt": new Date(),
        })

        console.log(`[Stripe] Subscription updated for user ${userDoc.id}: ${subscription.status}`)
    } catch (error) {
        console.error("[Stripe] Error handling subscription update:", error)
    }
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
    try {
        const db = adminDb()

        const snapshot = await db.collection("users")
            .where("subscription.stripeSubscriptionId", "==", subscription.id)
            .limit(1)
            .get()

        if (snapshot.empty) return

        const userDoc = snapshot.docs[0]

        // Downgrade to free
        await userDoc.ref.update({
            "subscription.plan": "free",
            "subscription.status": "canceled",
            "subscription.stripeSubscriptionId": null,
            "subscription.updatedAt": new Date(),
        })

        await db.collection("audit_logs").add({
            userId: userDoc.id,
            eventCategory: "billing",
            eventAction: "subscription_cancelled",
            metadata: { subscriptionId: subscription.id },
            createdAt: new Date(),
        })

        console.log(`[Stripe] Subscription cancelled for user ${userDoc.id}`)
    } catch (error) {
        console.error("[Stripe] Error handling subscription deletion:", error)
    }
}
