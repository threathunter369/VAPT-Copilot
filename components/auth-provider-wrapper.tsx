"use client"

import dynamic from "next/dynamic"
import type { ReactNode } from "react"

const AuthProvider = dynamic(
  () => import("@/lib/auth-context").then((mod) => ({ default: mod.AuthProvider })),
  { ssr: false, loading: () => null }
)

export function AuthProviderWrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>
}
