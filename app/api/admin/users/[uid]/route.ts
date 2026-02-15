import { NextRequest, NextResponse } from "next/server"
import { adminDb, verifyIdTokenAndGetUid, getCallerRole, isAdminOrSuper, isSuperAdmin } from "@/lib/firebase-admin"
import type { UserRole, SubscriptionPlan, SubscriptionStatus } from "@/lib/types"

const PLANS: SubscriptionPlan[] = ["free", "pro", "enterprise"]
const STATUSES: SubscriptionStatus[] = ["active", "canceled", "past_due", "trialing", "none"]
const ROLES: UserRole[] = ["user", "admin", "super_admin"]

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ uid: string }> }
) {
  const uid = await verifyIdTokenAndGetUid(req.headers.get("authorization"))
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const role = await getCallerRole(uid)
  if (!isAdminOrSuper(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const { uid: targetUid } = await params
  if (!targetUid) return NextResponse.json({ error: "uid required" }, { status: 400 })

  const body = await req.json().catch(() => ({}))
  const updates: Record<string, unknown> = { updatedAt: new Date() }

  if (typeof body.role === "string" && ROLES.includes(body.role as UserRole)) {
    if (body.role === "super_admin" && !isSuperAdmin(role)) {
      return NextResponse.json({ error: "Only super admins can assign super_admin role" }, { status: 403 })
    }
    updates.role = body.role as UserRole
  }

  if (body.subscription && typeof body.subscription === "object") {
    const sub = body.subscription as Record<string, unknown>
    const plan = typeof sub.plan === "string" && PLANS.includes(sub.plan as SubscriptionPlan) ? sub.plan : undefined
    const status = typeof sub.status === "string" && STATUSES.includes(sub.status as SubscriptionStatus) ? sub.status : undefined
    const currentPeriodEnd = typeof sub.currentPeriodEnd === "string" ? sub.currentPeriodEnd : sub.currentPeriodEnd === null ? null : undefined
    const doc = await adminDb().collection("users").doc(targetUid).get()
    const existingSub = (doc.data()?.subscription as Record<string, unknown>) ?? {}
    updates.subscription = {
      ...existingSub,
      ...(plan !== undefined && { plan }),
      ...(status !== undefined && { status }),
      ...(currentPeriodEnd !== undefined && { currentPeriodEnd }),
    }
  }

  if (Object.keys(updates).length <= 1) return NextResponse.json({ error: "No valid updates" }, { status: 400 })

  await adminDb().collection("users").doc(targetUid).update(updates)
  return NextResponse.json({ ok: true })
}
