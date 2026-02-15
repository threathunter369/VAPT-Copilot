import { NextRequest, NextResponse } from "next/server"
import { adminAuth, adminDb, verifyIdTokenAndGetUid, getCallerRole, isAdminOrSuper, isSuperAdmin } from "@/lib/firebase-admin"
import type { UserRole } from "@/lib/types"

export async function GET(req: NextRequest) {
  const uid = await verifyIdTokenAndGetUid(req.headers.get("authorization"))
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const role = await getCallerRole(uid)
  if (!isAdminOrSuper(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const snapshot = await adminDb().collection("users").get()
  const users = snapshot.docs.map((doc) => {
    const d = doc.data()
    return {
      uid: doc.id,
      email: d.email ?? null,
      displayName: d.displayName ?? null,
      photoURL: d.photoURL ?? null,
      role: (d.role as UserRole) ?? "user",
      subscription: d.subscription ?? { plan: "free", status: "active", currentPeriodEnd: null, stripeCustomerId: null },
      twoFactorEnabled: Boolean(d.twoFactorEnabled),
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }
  })
  return NextResponse.json({ users })
}

export async function POST(req: NextRequest) {
  const uid = await verifyIdTokenAndGetUid(req.headers.get("authorization"))
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const role = await getCallerRole(uid)
  if (!isSuperAdmin(role)) return NextResponse.json({ error: "Only super admins can create users" }, { status: 403 })

  const body = await req.json()
  const { email, password, role: newUserRole } = body as { email?: string; password?: string; role?: UserRole }
  if (!email || typeof email !== "string" || !password || typeof password !== "string") {
    return NextResponse.json({ error: "email and password required" }, { status: 400 })
  }
  const allowedRoles: UserRole[] = ["user", "admin", "super_admin"]
  const roleToSet = allowedRoles.includes(newUserRole) ? newUserRole : "user"

  try {
    const userRecord = await adminAuth().createUser({
      email,
      password,
      emailVerified: false,
    })
    await adminDb().collection("users").doc(userRecord.uid).set({
      uid: userRecord.uid,
      email: userRecord.email,
      displayName: null,
      photoURL: null,
      role: roleToSet,
      subscription: { plan: "free", status: "active", currentPeriodEnd: null, stripeCustomerId: null },
      twoFactorEnabled: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      scansToday: 0,
      totalScans: 0,
    })
    return NextResponse.json({ uid: userRecord.uid, email: userRecord.email, role: roleToSet })
  } catch (err: unknown) {
    const message = err && typeof err === "object" && "message" in err ? String((err as { message: string }).message) : "Failed to create user"
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
