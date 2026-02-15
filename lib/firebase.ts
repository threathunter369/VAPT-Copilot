import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app"
import { getAuth, type Auth } from "firebase/auth"
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore
} from "firebase/firestore"
import { getStorage } from "firebase/storage"

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
}

let auth: Auth
let db: Firestore

if (typeof window !== "undefined" && firebaseConfig.apiKey) {
  const app: FirebaseApp =
    getApps().length === 0 ? initializeApp(firebaseConfig) : getApp()
  auth = getAuth(app)

  // Use the modern initialization for persistence in v10+
  // We use try-catch to handle cases where the app might already be initialized
  // or IndexedDB is locked by another tab.
  try {
    if (!getApps().length) {
      initializeApp(firebaseConfig)
    }
    const app = getApp()
    auth = getAuth(app)

    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    })
  } catch (e: any) {
    if (e.code === 'failed-precondition') {
      console.warn('Firestore persistence lease unavailable (multiple tabs open). Falling back to default instance.')
    }
    db = getFirestore(getApp())
    auth = getAuth(getApp())
  }
}

const storage = getStorage(getApp())

export { auth, db, storage }
