export type UserRole = "user" | "admin" | "super_admin"

export type SubscriptionPlan = "free" | "pro" | "enterprise"

export type SubscriptionStatus = "active" | "canceled" | "past_due" | "trialing" | "none"

export interface Subscription {
  plan: SubscriptionPlan
  status: SubscriptionStatus
  currentPeriodEnd?: string | null
  stripeCustomerId?: string | null
}

export interface UserProfile {
  uid: string
  email: string | null
  displayName: string | null
  photoURL: string | null
  role: UserRole
  professionalRole?: string
  bio?: string
  subscription: Subscription
  twoFactorEnabled: boolean
  createdAt: unknown
  updatedAt?: unknown
}

export const SUPER_ADMIN_EMAIL = "teslagreat101@gmail.com"
