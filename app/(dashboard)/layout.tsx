"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth-context"
import { DashboardNav } from "@/components/dashboard-nav"

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { user, loading, sendVerificationEmail, signOut } = useAuth()
    const router = useRouter()
    const [emailSent, setEmailSent] = useState(false)

    useEffect(() => {
        if (!loading && !user) {
            router.push("/")
        }
    }, [user, loading, router])

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-900 flex items-center justify-center">
                <div className="flex flex-col items-center">
                    <div className="w-16 h-16 border-t-4 border-b-4 border-blue-500 rounded-full animate-spin mb-4"></div>
                    <div className="text-gray-400">Loading your security dashboard...</div>
                </div>
            </div>
        )
    }

    if (!user) {
        return null
    }

    // Email Verification Gate
    if (!user.emailVerified) {
        return (
            <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
                <div className="max-w-md w-full bg-gray-800 rounded-xl p-8 border border-red-500/50 text-center shadow-2xl relative overflow-hidden">
                    <div className="absolute inset-0 bg-red-900/10 pointer-events-none"></div>
                    <div className="relative z-10">
                        <div className="w-20 h-20 bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-6">
                            <span className="text-5xl">✉️</span>
                        </div>
                        <h2 className="text-2xl font-bold text-white mb-4">Verify your email</h2>
                        <p className="text-gray-300 mb-6">
                            Please verify your email address <strong className="text-white">{user.email}</strong> to access the dashboard.
                        </p>
                        <div className="bg-gray-900/50 rounded-lg p-4 mb-6 text-sm text-gray-400">
                            <p>Check your inbox (and spam folder) for the verification link from Firebase.</p>
                        </div>

                        <div className="space-y-3">
                            <button
                                onClick={() => window.location.reload()}
                                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-lg transition-colors border border-blue-500/50 shadow-lg shadow-blue-900/50"
                            >
                                I've verified my email
                            </button>

                            <button
                                onClick={async () => {
                                    try {
                                        await sendVerificationEmail()
                                        setEmailSent(true)
                                        setTimeout(() => setEmailSent(false), 5000)
                                    } catch (e) {
                                        alert("Error sending email. Please try again later.")
                                    }
                                }}
                                disabled={emailSent}
                                className="w-full bg-gray-700 hover:bg-gray-600 text-white font-semibold py-3 px-6 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {emailSent ? "Email Sent! ✓" : "Resend verification email"}
                            </button>

                            <button
                                onClick={() => signOut()}
                                className="text-gray-500 hover:text-gray-300 text-sm mt-4 underline decoration-gray-600 hover:decoration-gray-400"
                            >
                                Sign out
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-gray-900">
            <DashboardNav />
            <main className="ml-64 p-8 min-h-screen">
                {children}
            </main>
        </div>
    )
}
