"use client"

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react"
import type { User } from "firebase/auth"
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  updateProfile as firebaseUpdateProfile,
  updateEmail as firebaseUpdateEmail,
  updatePassword as firebaseUpdatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendEmailVerification as firebaseSendEmailVerification,
} from "firebase/auth"
import { doc, setDoc, getDoc, serverTimestamp } from "firebase/firestore"
import { auth, db } from "./firebase"
import type { UserProfile, UserRole, Subscription } from "./types"
import { SUPER_ADMIN_EMAIL } from "./types"

const defaultSubscription: Subscription = {
  plan: "free",
  status: "active",
  currentPeriodEnd: null,
  stripeCustomerId: null,
}

function defaultProfile(uid: string, email: string | null, displayName: string | null, photoURL: string | null): Omit<UserProfile, "createdAt" | "updatedAt"> & { createdAt: unknown; updatedAt?: unknown } {
  const role: UserRole = email === SUPER_ADMIN_EMAIL ? "super_admin" : "user"
  return {
    uid,
    email,
    displayName,
    photoURL,
    role,
    subscription: defaultSubscription,
    twoFactorEnabled: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
}

type AuthContextValue = {
  user: User | null
  userProfile: UserProfile | null
  loading: boolean
  signInWithEmail: (email: string, password: string) => Promise<void>
  signUpWithEmail: (email: string, password: string) => Promise<void>
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  refreshUserProfile: () => Promise<void>
  updateProfile: (data: { displayName?: string; photoURL?: string; professionalRole?: string; bio?: string }) => Promise<void>
  updateEmail: (newEmail: string, password: string) => Promise<void>
  updatePassword: (currentPassword: string, newPassword: string) => Promise<void>
  sendVerificationEmail: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchUserProfile = useCallback(async (u: User): Promise<UserProfile> => {
    const buildProfile = (data: Record<string, unknown>): UserProfile => {
      const role: UserProfile["role"] = (data.role as UserProfile["role"]) ?? (u.email === SUPER_ADMIN_EMAIL ? "super_admin" : "user")
      return {
        uid: u.uid,
        email: u.email ?? (data.email as string) ?? null,
        displayName: u.displayName ?? (data.displayName as string) ?? null,
        photoURL: u.photoURL ?? (data.photoURL as string) ?? null,
        role,
        professionalRole: (data.professionalRole as string) ?? undefined,
        bio: (data.bio as string) ?? undefined,
        subscription: (data.subscription as Subscription) ?? defaultSubscription,
        twoFactorEnabled: Boolean(data.twoFactorEnabled),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      }
    }
    if (!db) return buildProfile({})
    try {
      const snap = await getDoc(doc(db, "users", u.uid))
      const data = snap.exists() ? snap.data() : {}
      const role: UserProfile["role"] = (data.role as UserProfile["role"]) ?? (u.email === SUPER_ADMIN_EMAIL ? "super_admin" : "user")
      if (u.email === SUPER_ADMIN_EMAIL && data.role !== "super_admin") {
        try {
          await setDoc(doc(db, "users", u.uid), { role: "super_admin", updatedAt: serverTimestamp() }, { merge: true })
        } catch {
          // ignore offline write
        }
      }
      return buildProfile(data)
    } catch {
      // Offline or network error: return profile from auth user only
      return buildProfile({})
    }
  }, [])

  useEffect(() => {
    if (!auth) {
      setLoading(false)
      return
    }
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u)
      if (!u) {
        setUserProfile(null)
        setLoading(false)
        return
      }
      // Speed up loading by finishing loading state as soon as we have a user
      setLoading(false)
      // Fetch profile in background
      fetchUserProfile(u).then(profile => {
        setUserProfile(profile)
      })
    })
    return () => unsubscribe()
  }, [fetchUserProfile])

  const refreshUserProfile = useCallback(async () => {
    if (!user || !db) return
    const profile = await fetchUserProfile(user)
    setUserProfile(profile)
  }, [user, fetchUserProfile])

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!auth) throw new Error("Firebase Auth not initialized")
    await signInWithEmailAndPassword(auth, email, password)
  }, [])

  const signUpWithEmail = useCallback(async (email: string, password: string) => {
    if (!auth) throw new Error("Firebase Auth not initialized")
    const { user: newUser } = await createUserWithEmailAndPassword(auth, email, password)
    if (db && newUser) {
      try {
        const profile = defaultProfile(newUser.uid, newUser.email ?? email, newUser.displayName ?? null, newUser.photoURL ?? null)
        await setDoc(doc(db, "users", newUser.uid), {
          ...profile,
          scansToday: 0,
          totalScans: 0,
        })
      } catch {
        // Don't block redirect: auth succeeded even if Firestore write failed
      }
    }
  }, [])

  const signInWithGoogle = useCallback(async () => {
    if (!auth) throw new Error("Firebase Auth not initialized")
    const provider = new GoogleAuthProvider()
    const { user: newUser } = await signInWithPopup(auth, provider)
    if (db && newUser) {
      try {
        const userRef = doc(db, "users", newUser.uid)
        const snap = await getDoc(userRef)
        const profile = defaultProfile(newUser.uid, newUser.email ?? null, newUser.displayName ?? null, newUser.photoURL ?? null)
        await setDoc(userRef, {
          ...profile,
          ...(snap.exists() ? {} : { scansToday: 0, totalScans: 0 }),
          updatedAt: serverTimestamp(),
        }, { merge: true })
      } catch {
        // Don't block redirect: auth succeeded even if Firestore write failed
      }
    }
  }, [])

  const signOut = useCallback(async () => {
    if (!auth) return
    await firebaseSignOut(auth)
  }, [])

  const resetPassword = useCallback(async (email: string) => {
    if (!auth) throw new Error("Firebase Auth not initialized")
    await sendPasswordResetEmail(auth, email)
  }, [])

  const updateProfile = useCallback(async (data: { displayName?: string; photoURL?: string; professionalRole?: string; bio?: string }) => {
    if (!auth?.currentUser) throw new Error("Not signed in")

    // Only update Firebase Auth profile if display name or photo URL changes
    if (data.displayName !== undefined || data.photoURL !== undefined) {
      await firebaseUpdateProfile(auth.currentUser, {
        displayName: data.displayName,
        photoURL: data.photoURL
      })
    }

    const updateData: any = {
      updatedAt: serverTimestamp(),
    }
    if (data.displayName !== undefined) updateData.displayName = data.displayName
    if (data.photoURL !== undefined) updateData.photoURL = data.photoURL
    if (data.professionalRole !== undefined) updateData.professionalRole = data.professionalRole
    if (data.bio !== undefined) updateData.bio = data.bio

    if (db) {
      try {
        await setDoc(doc(db, "users", auth.currentUser.uid), updateData, { merge: true })
      } catch {
        // ignore Firestore errors
      }
    }
    await refreshUserProfile()
  }, [refreshUserProfile])

  const updateEmail = useCallback(async (newEmail: string, password: string) => {
    if (!auth?.currentUser) throw new Error("Not signed in")
    const cred = EmailAuthProvider.credential(auth.currentUser.email!, password)
    await reauthenticateWithCredential(auth.currentUser, cred)
    await firebaseUpdateEmail(auth.currentUser, newEmail)
    if (db) {
      try {
        await setDoc(doc(db, "users", auth.currentUser.uid), {
          email: newEmail,
          updatedAt: serverTimestamp(),
        }, { merge: true })
      } catch {
        // ignore
      }
    }
    await refreshUserProfile()
  }, [refreshUserProfile])

  const updatePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    if (!auth?.currentUser) throw new Error("Not signed in")
    const cred = EmailAuthProvider.credential(auth.currentUser.email!, currentPassword)
    await reauthenticateWithCredential(auth.currentUser, cred)
    await firebaseUpdatePassword(auth.currentUser, newPassword)
  }, [])

  const sendVerificationEmail = useCallback(async () => {
    if (!auth?.currentUser) throw new Error("Not signed in")
    await firebaseSendEmailVerification(auth.currentUser)
  }, [])

  const value: AuthContextValue = {
    user,
    userProfile,
    loading,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOut,
    resetPassword,
    refreshUserProfile,
    updateProfile,
    updateEmail,
    updatePassword,
    sendVerificationEmail,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}
