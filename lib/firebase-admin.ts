import * as admin from "firebase-admin"

function getAdminApp(): admin.app.App {
  if (admin.apps.length > 0) return admin.apps[0] as admin.app.App
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return admin.initializeApp({ credential: admin.credential.applicationDefault() })
  }
  const path = require("path")
  const fs = require("fs")
  const serviceAccountPath = path.join(process.cwd(), "firebase-service-account.json")
  try {
    const raw = fs.readFileSync(serviceAccountPath, "utf8")
    const serviceAccount = JSON.parse(raw) as admin.ServiceAccount
    return admin.initializeApp({ credential: admin.credential.cert(serviceAccount) })
  } catch (error: any) {
    console.warn(
      "Firebase Admin SDK initialization skipped: service account file not found at",
      serviceAccountPath
    )
    // Initialize without credentials - will work for build but fail on actual API calls
    return admin.initializeApp()
  }
}

export const adminAuth = () => getAdminApp().auth()
export const adminDb = () => getAdminApp().firestore()

export async function verifyIdTokenAndGetUid(authHeader: string | null): Promise<string | null> {
  if (!authHeader?.startsWith("Bearer ")) return null
  const token = authHeader.slice(7)
  try {
    const decoded = await getAdminApp().auth().verifyIdToken(token)
    return decoded.uid
  } catch {
    return null
  }
}

export async function getCallerRole(uid: string): Promise<"user" | "admin" | "super_admin" | null> {
  const snap = await adminDb().collection("users").doc(uid).get()
  const role = snap.data()?.role
  if (role === "super_admin" || role === "admin" || role === "user") return role
  return null
}

export function isSuperAdmin(role: string | null): boolean {
  return role === "super_admin"
}

export function isAdminOrSuper(role: string | null): boolean {
  return role === "admin" || role === "super_admin"
}
