import Stripe from "stripe"
import { adminDb } from "@/lib/firebase-admin"

if (!process.env.STRIPE_SECRET_KEY) {
  console.warn("Warning: STRIPE_SECRET_KEY is not set. Stripe functionality will not work.")
}

if (!process.env.STRIPE_WEBHOOK_SECRET) {
  console.warn("Warning: STRIPE_WEBHOOK_SECRET is not set. Stripe webhooks will not work.")
}

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "sk_placeholder_not_set", {
  apiVersion: "2023-10-16",
})

// Subscription tier configuration
export const SUBSCRIPTION_TIERS = {
  free: {
    name: "Free",
    priceId: null,
    limits: {
      maxScansPerMonth: 10,
      maxScanDurationMinutes: 30,
      maxConcurrentScans: 1,
      maxStorageGB: 5,
      availableTools: ["basic_port_scan", "http_headers"],
      allowAPIAccess: false,
      allowExports: false,
      supportLevel: "community",
    },
  },
  pro: {
    name: "Pro",
    priceId: process.env.STRIPE_PRO_PRICE_ID,
    limits: {
      maxScansPerMonth: 100,
      maxScanDurationMinutes: 120,
      maxConcurrentScans: 5,
      maxStorageGB: 50,
      availableTools: [
        "basic_port_scan",
        "http_headers",
        "vulnerability_scan",
        "web_app_scan",
        "api_scan",
        "ssl_analysis",
        "technology_detection",
      ],
      allowAPIAccess: true,
      allowExports: true,
      supportLevel: "email",
    },
  },
  enterprise: {
    name: "Enterprise",
    priceId: process.env.STRIPE_ENTERPRISE_PRICE_ID,
    limits: {
      maxScansPerMonth: -1, // Unlimited
      maxScanDurationMinutes: 240,
      maxConcurrentScans: 20,
      maxStorageGB: 500,
      availableTools: [
        "basic_port_scan",
        "http_headers",
        "vulnerability_scan",
        "web_app_scan",
        "api_scan",
        "ssl_analysis",
        "technology_detection",
        "compliance_scan",
        "penetration_test",
        "custom_scripts",
      ],
      allowAPIAccess: true,
      allowExports: true,
      allowCustomIntegrations: true,
      allowDedicatedCompute: true,
      supportLevel: "dedicated",
    },
  },
}

export type SubscriptionTier = keyof typeof SUBSCRIPTION_TIERS

// Stripe checkout session creation
export async function createCheckoutSession(
  tenantId: string,
  tier: Exclude<SubscriptionTier, "free">,
  successUrl: string,
  cancelUrl: string
) {
  const tenantDoc = await adminDb().collection("tenants").doc(tenantId).get()
  const tenantData = tenantDoc.data()

  if (!tenantData) {
    throw new Error("Tenant not found")
  }

  const tierConfig = SUBSCRIPTION_TIERS[tier]
  if (!tierConfig.priceId) {
    throw new Error(`No price ID configured for tier: ${tier}`)
  }

  // Create Stripe customer if not exists
  let customerId = tenantData.stripeCustomerId
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: tenantData.billingEmail,
      name: tenantData.name,
      metadata: {
        tenantId,
      },
    })
    customerId = customer.id

    // Update tenant with customer ID
    await tenantDoc.ref.update({
      stripeCustomerId: customerId,
      updatedAt: new Date(),
    })
  }

  // Create checkout session
  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    payment_method_types: ["card"],
    line_items: [
      {
        price: tierConfig.priceId,
        quantity: 1,
      },
    ],
    mode: "subscription",
    success_url: successUrl,
    cancel_url: cancelUrl,
    subscription_data: {
      metadata: {
        tenantId,
        tier,
      },
      trial_period_days: tier === "enterprise" ? 14 : 7,
    },
    metadata: {
      tenantId,
      tier,
    },
  })

  // Log checkout initiated
  await logBillingEvent(tenantId, "checkout_initiated", {
    sessionId: session.id,
    tier,
    customerId,
  })

  return {
    sessionId: session.id,
    url: session.url,
  }
}

// Create customer portal session
export async function createCustomerPortalSession(
  tenantId: string,
  returnUrl: string
) {
  const tenantDoc = await adminDb().collection("tenants").doc(tenantId).get()
  const tenantData = tenantDoc.data()

  if (!tenantData?.stripeCustomerId) {
    throw new Error("No Stripe customer found for tenant")
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: tenantData.stripeCustomerId,
    return_url: returnUrl,
  })

  return { url: session.url }
}

// Handle Stripe webhooks
export async function handleStripeWebhook(payload: string, signature: string) {
  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(
      payload,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    )
  } catch (err: any) {
    throw new Error(`Webhook signature verification failed: ${err.message}`)
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session
      await handleCheckoutCompleted(session)
      break
    }

    case "invoice.payment_succeeded": {
      const invoice = event.data.object as Stripe.Invoice
      await handleInvoicePaymentSucceeded(invoice)
      break
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice
      await handleInvoicePaymentFailed(invoice)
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

    case "customer.subscription.trial_will_end": {
      const subscription = event.data.object as Stripe.Subscription
      await handleTrialWillEnd(subscription)
      break
    }

    default:
      console.log(`Unhandled webhook event: ${event.type}`)
  }

  return { received: true }
}

// Webhook handlers
async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const tenantId = session.metadata?.tenantId
  const tier = session.metadata?.tier as SubscriptionTier

  if (!tenantId || !tier) {
    throw new Error("Missing tenantId or tier in session metadata")
  }

  const subscription = await stripe.subscriptions.retrieve(
    session.subscription as string
  )

  const tierConfig = SUBSCRIPTION_TIERS[tier]

  // Activate subscription
  await adminDb().collection("tenants").doc(tenantId).update({
    tier,
    subscriptionStatus: subscription.status,
    stripeSubscriptionId: subscription.id,
    currentPeriodEnd: new Date(subscription.current_period_end * 1000),
    trialEndsAt: subscription.trial_end
      ? new Date(subscription.trial_end * 1000)
      : null,
    maxScansPerMonth: tierConfig.limits.maxScansPerMonth,
    maxScanDurationMinutes: tierConfig.limits.maxScanDurationMinutes,
    maxConcurrentScans: tierConfig.limits.maxConcurrentScans,
    maxStorageGB: tierConfig.limits.maxStorageGB,
    updatedAt: new Date(),
  })

  // Log activation
  await logBillingEvent(tenantId, "subscription_activated", {
    tier,
    subscriptionId: subscription.id,
    sessionId: session.id,
  })

  // Create notification for tenant admins
  await createBillingNotification(tenantId, "subscription_activated", {
    tier: tierConfig.name,
    trial: subscription.trial_end ? true : false,
  })
}

async function handleInvoicePaymentSucceeded(invoice: Stripe.Invoice) {
  const subscriptionId = invoice.subscription as string
  const tenantSnapshot = await adminDb()
    .collection("tenants")
    .where("stripeSubscriptionId", "==", subscriptionId)
    .limit(1)
    .get()

  if (tenantSnapshot.empty) return

  const tenantId = tenantSnapshot.docs[0].id

  await logBillingEvent(tenantId, "payment_succeeded", {
    invoiceId: invoice.id,
    amount: invoice.amount_paid,
    currency: invoice.currency,
  })

  // Update subscription status
  await tenantSnapshot.docs[0].ref.update({
    subscriptionStatus: "active",
    lastPaymentAt: new Date(),
    updatedAt: new Date(),
  })
}

async function handleInvoicePaymentFailed(invoice: Stripe.Invoice) {
  const subscriptionId = invoice.subscription as string
  const tenantSnapshot = await adminDb()
    .collection("tenants")
    .where("stripeSubscriptionId", "==", subscriptionId)
    .limit(1)
    .get()

  if (tenantSnapshot.empty) return

  const tenantId = tenantSnapshot.docs[0].id
  const attempts = invoice.attempt_count

  await logBillingEvent(tenantId, "payment_failed", {
    invoiceId: invoice.id,
    attemptCount: attempts,
    nextPaymentAttempt: invoice.next_payment_attempt,
  })

  // Notify tenant admins
  await createBillingNotification(tenantId, "payment_failed", {
    attempts,
    nextAttempt: invoice.next_payment_attempt,
  })

  // After 3 failed attempts, mark past_due
  if (attempts >= 3) {
    await tenantSnapshot.docs[0].ref.update({
      subscriptionStatus: "past_due",
      updatedAt: new Date(),
    })
  }
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
  const tenantSnapshot = await adminDb()
    .collection("tenants")
    .where("stripeSubscriptionId", "==", subscription.id)
    .limit(1)
    .get()

  if (tenantSnapshot.empty) return

  const tenantId = tenantSnapshot.docs[0].id
  const currentStatus = subscription.status

  // Handle tier changes
  const priceId = subscription.items.data[0]?.price.id
  let newTier: SubscriptionTier = "free"

  for (const [tier, config] of Object.entries(SUBSCRIPTION_TIERS)) {
    if (config.priceId === priceId) {
      newTier = tier as SubscriptionTier
      break
    }
  }

  const tierConfig = SUBSCRIPTION_TIERS[newTier]

  await tenantSnapshot.docs[0].ref.update({
    tier: newTier,
    subscriptionStatus: currentStatus,
    currentPeriodEnd: new Date(subscription.current_period_end * 1000),
    maxScansPerMonth: tierConfig.limits.maxScansPerMonth,
    maxScanDurationMinutes: tierConfig.limits.maxScanDurationMinutes,
    maxConcurrentScans: tierConfig.limits.maxConcurrentScans,
    updatedAt: new Date(),
  })

  await logBillingEvent(tenantId, "subscription_updated", {
    newTier,
    newStatus: currentStatus,
  })
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const tenantSnapshot = await adminDb()
    .collection("tenants")
    .where("stripeSubscriptionId", "==", subscription.id)
    .limit(1)
    .get()

  if (tenantSnapshot.empty) return

  const tenantId = tenantSnapshot.docs[0].id

  // Downgrade to free tier
  const freeConfig = SUBSCRIPTION_TIERS.free

  await tenantSnapshot.docs[0].ref.update({
    tier: "free",
    subscriptionStatus: "canceled",
    stripeSubscriptionId: null,
    currentPeriodEnd: null,
    maxScansPerMonth: freeConfig.limits.maxScansPerMonth,
    maxScanDurationMinutes: freeConfig.limits.maxScanDurationMinutes,
    maxConcurrentScans: freeConfig.limits.maxConcurrentScans,
    updatedAt: new Date(),
  })

  await logBillingEvent(tenantId, "subscription_cancelled", {
    previousSubscriptionId: subscription.id,
  })

  await createBillingNotification(tenantId, "subscription_cancelled", {})
}

async function handleTrialWillEnd(subscription: Stripe.Subscription) {
  const tenantSnapshot = await adminDb()
    .collection("tenants")
    .where("stripeSubscriptionId", "==", subscription.id)
    .limit(1)
    .get()

  if (tenantSnapshot.empty) return

  const tenantId = tenantSnapshot.docs[0].id

  await createBillingNotification(tenantId, "trial_ending", {
    trialEndDate: new Date(subscription.trial_end! * 1000),
  })
}

// Usage metering for Stripe
export async function reportUsage(
  tenantId: string,
  quantity: number,
  timestamp?: Date
) {
  const tenantDoc = await adminDb().collection("tenants").doc(tenantId).get()
  const tenantData = tenantDoc.data()

  if (!tenantData?.stripeSubscriptionId) {
    return // Free tier or no active subscription
  }

  // Get subscription item ID for usage-based billing
  const subscription = await stripe.subscriptions.retrieve(
    tenantData.stripeSubscriptionId
  )

  const subscriptionItemId = subscription.items.data[0]?.id
  if (!subscriptionItemId) return

  // Report usage to Stripe
  await stripe.subscriptionItems.createUsageRecord(subscriptionItemId, {
    quantity,
    timestamp: timestamp
      ? Math.floor(timestamp.getTime() / 1000)
      : Math.floor(Date.now() / 1000),
    action: "increment",
  })
}

// Helper functions
async function logBillingEvent(
  tenantId: string,
  event: string,
  details: Record<string, any>
) {
  await adminDb().collection("audit_logs").add({
    tenantId,
    eventCategory: "billing",
    eventAction: event,
    actorType: "system",
    resourceType: "subscription",
    metadata: details,
    createdAt: new Date(),
  })
}

async function createBillingNotification(
  tenantId: string,
  type: string,
  data: Record<string, any>
) {
  // Get tenant admins
  const adminsSnapshot = await adminDb()
    .collection("users")
    .where("tenantId", "==", tenantId)
    .where("role", "in", ["admin", "super_admin"])
    .get()

  const notifications = adminsSnapshot.docs.map((adminDoc) => {
    const titles: Record<string, string> = {
      subscription_activated: "Subscription Activated",
      payment_failed: "Payment Failed",
      subscription_cancelled: "Subscription Cancelled",
      trial_ending: "Trial Ending Soon",
    }

    return {
      tenantId,
      userId: adminDoc.id,
      type: "billing",
      title: titles[type] || "Billing Update",
      message: JSON.stringify(data),
      metadata: { billingEvent: type, ...data },
      createdAt: new Date(),
    }
  })

  // Batch write notifications
  const batch = adminDb().batch()
  notifications.forEach((notification) => {
    const ref = adminDb().collection("notifications").doc()
    batch.set(ref, notification)
  })
  await batch.commit()
}

// Subscription enforcement
export async function enforceSubscriptionLimits(tenantId: string) {
  const tenantDoc = await adminDb().collection("tenants").doc(tenantId).get()
  const tenantData = tenantDoc.data()

  if (!tenantData) return { allowed: false, reason: "Tenant not found" }

  const tier = tenantData.tier as SubscriptionTier
  const status = tenantData.subscriptionStatus

  // Check subscription status
  if (status === "canceled") {
    return {
      allowed: false,
      reason: "Subscription cancelled. Please renew to continue.",
      upgradeUrl: "/settings/billing",
    }
  }

  if (status === "past_due") {
    return {
      allowed: false,
      reason: "Payment failed. Please update billing information.",
      upgradeUrl: "/settings/billing",
    }
  }

  // Check if free trial expired
  if (tier === "free" && tenantData.trialEndsAt) {
    const trialEnd = tenantData.trialEndsAt.toDate()
    if (trialEnd < new Date()) {
      return {
        allowed: false,
        reason: "Free trial has expired. Please upgrade to continue.",
        upgradeUrl: "/settings/billing",
      }
    }
  }

  return { allowed: true }
}

// Check feature access by subscription tier
export function checkFeatureAccess(
  tier: SubscriptionTier,
  feature: string
): boolean {
  const tierConfig = SUBSCRIPTION_TIERS[tier]

  const featureMapping: Record<string, (config: typeof tierConfig.limits) => boolean> = {
    api_access: (c) => c.allowAPIAccess ?? false,
    exports: (c) => c.allowExports ?? false,
    custom_integrations: (c) => (c as any).allowCustomIntegrations ?? false,
    dedicated_compute: (c) => (c as any).allowDedicatedCompute ?? false,
    vulnerability_scan: (c) => c.availableTools.includes("vulnerability_scan"),
    web_app_scan: (c) => c.availableTools.includes("web_app_scan"),
    api_scan: (c) => c.availableTools.includes("api_scan"),
    penetration_test: (c) => c.availableTools.includes("penetration_test"),
    compliance_scan: (c) => c.availableTools.includes("compliance_scan"),
  }

  const checker = featureMapping[feature]
  if (!checker) return false

  return checker(tierConfig.limits)
}
