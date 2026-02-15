import { NextRequest, NextResponse } from "next/server"
import Stripe from "stripe"

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
    apiVersion: "2023-10-16",
})

// Price IDs from Stripe Dashboard
const PRICE_IDS: Record<string, string | undefined> = {
    pro: process.env.STRIPE_PRO_PRICE_ID,
    enterprise: process.env.STRIPE_ENTERPRISE_PRICE_ID,
}

// POST /api/stripe/checkout — Create Stripe checkout session
export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { plan, email, userId, billingCycle } = body

        if (!plan || !email) {
            return NextResponse.json(
                { error: "plan and email are required" },
                { status: 400 }
            )
        }

        if (!["pro", "enterprise"].includes(plan)) {
            return NextResponse.json(
                { error: "Invalid plan. Choose 'pro' or 'enterprise'" },
                { status: 400 }
            )
        }

        const priceId = PRICE_IDS[plan]
        if (!priceId || priceId.startsWith("price_REPLACE")) {
            // If price IDs aren't configured yet, return a helpful error
            return NextResponse.json({
                error: "Stripe products are not configured yet",
                hint: "Create products in Stripe Dashboard and set STRIPE_PRO_PRICE_ID and STRIPE_ENTERPRISE_PRICE_ID in .env.local",
            }, { status: 503 })
        }

        // Determine the app URL for redirects
        const origin = request.headers.get("origin") || process.env.NEXTAUTH_URL || "http://localhost:3000"

        // Create checkout session
        const session = await stripe.checkout.sessions.create({
            payment_method_types: ["card"],
            mode: "subscription",
            customer_email: email,
            line_items: [
                {
                    price: priceId,
                    quantity: 1,
                },
            ],
            success_url: `${origin}/dashboard/settings?session_id={CHECKOUT_SESSION_ID}&status=success`,
            cancel_url: `${origin}/dashboard/settings?status=canceled`,
            subscription_data: {
                metadata: {
                    userId: userId || "",
                    plan,
                    billingCycle: billingCycle || "monthly",
                },
                trial_period_days: plan === "enterprise" ? 14 : 7,
            },
            metadata: {
                userId: userId || "",
                plan,
            },
            allow_promotion_codes: true,
        })

        return NextResponse.json({
            sessionId: session.id,
            url: session.url,
        })
    } catch (error: any) {
        console.error("[Stripe Checkout] Error:", error)

        if (error.type === "StripeAuthenticationError") {
            return NextResponse.json({
                error: "Stripe authentication failed",
                hint: "Check your STRIPE_SECRET_KEY in .env.local",
            }, { status: 401 })
        }

        return NextResponse.json(
            { error: error.message || "Failed to create checkout session" },
            { status: 500 }
        )
    }
}
