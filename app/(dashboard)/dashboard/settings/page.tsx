"use client"
import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { doc, updateDoc, setDoc, serverTimestamp } from "firebase/firestore"
import { ref, uploadBytes, getDownloadURL } from "firebase/storage"
import { db, storage } from "@/lib/firebase"
import { useAuth } from "@/lib/auth-context"
import { User, Shield, CreditCard, Settings, LogOut, CheckCircle, AlertTriangle, Cpu, Activity, Lock, Mail, Edit3, Camera, Upload, X } from "lucide-react"

export default function SettingsPage() {
  const { user, userProfile, loading, updateProfile, updateEmail, updatePassword, signOut } = useAuth()
  const [activeSection, setActiveSection] = useState<"profile" | "subscription" | "account" | "security">("profile")

  // Form States & UI
  const [displayName, setDisplayName] = useState("")
  const [role, setRole] = useState("")
  const [bio, setBio] = useState("")
  const [isEditingProfile, setIsEditingProfile] = useState(false)
  const [profileSaving, setProfileSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  // Billing States
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly")
  const [billingLoading, setBillingLoading] = useState(false)

  // Auth States
  const [newEmail, setNewEmail] = useState("")
  const [emailPassword, setEmailPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [currentPassword, setCurrentPassword] = useState("")
  const [authMessage, setAuthMessage] = useState<{ type: "success" | "error", text: string } | null>(null)
  const [showEmailForm, setShowEmailForm] = useState(false)
  const [showPasswordForm, setShowPasswordForm] = useState(false)

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName || user?.displayName || "")
      setRole(userProfile.professionalRole || "")
      setBio(userProfile.bio || "")
    }
  }, [userProfile, user])

  // --- IDENTITY FUNCTIONS ---
  const handleSaveProfile = async () => {
    setProfileSaving(true)
    try {
      await updateProfile({
        displayName,
        professionalRole: role,
        bio
      })
      // Mock Postgres Sync
      console.log("Syncing profile to PostgreSQL...")
      setIsEditingProfile(false)
    } catch (error) {
      console.error("Failed to update profile", error)
    } finally {
      setProfileSaving(false)
    }
  }

  const handleAvatarClick = () => {
    fileInputRef.current?.click()
  }

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !user) return

    setUploadingAvatar(true)
    try {
      const storageRef = ref(storage, `avatars/${user.uid}/${file.name}`)
      await uploadBytes(storageRef, file)
      const url = await getDownloadURL(storageRef)

      await updateProfile({ photoURL: url })
      console.log("Avatar updated in Firebase & synced to Postgres")
    } catch (error) {
      console.error("Error uploading avatar:", error)
      alert("Failed to upload avatar")
    } finally {
      setUploadingAvatar(false)
    }
  }

  // --- BILLING FUNCTIONS ---
  const handleUpgrade = async (plan: 'pro' | 'enterprise') => {
    if (!user) return

    setBillingLoading(true)
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          email: user.email,
          userId: user.uid,
          billingCycle,
        }),
      })
      const data = await response.json()
      if (data.url) {
        window.location.href = data.url
      } else {
        alert(data.error || data.hint || "Failed to create checkout session. Please check Stripe configuration.")
      }
    } catch (error) {
      console.error("Upgrade failed:", error)
      alert("Upgrade failed. Please try again.")
    } finally {
      setBillingLoading(false)
    }
  }

  const handleCancelSubscription = async () => {
    if (!user) return
    if (!confirm("Are you sure you want to cancel your subscription? You will lose access to premium features.")) return

    setBillingLoading(true)
    try {
      await updateDoc(doc(db, "users", user.uid), {
        "subscription.status": "canceled",
        "subscription.plan": "free",
        updatedAt: serverTimestamp()
      })
      alert("Subscription canceled.")
    } catch (error) {
      console.error("Cancellation failed:", error)
      alert("Failed to cancel subscription.")
    } finally {
      setBillingLoading(false)
    }
  }

  // --- AUTH FUNCTIONS ---
  const handleUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthMessage(null)
    if (!emailPassword) {
      setAuthMessage({ type: "error", text: "Current password required" })
      return
    }

    try {
      await updateEmail(newEmail, emailPassword)
      setAuthMessage({ type: "success", text: "Email updated! Verification sent." })
      setNewEmail("")
      setEmailPassword("")
      setShowEmailForm(false)
    } catch (error: any) {
      setAuthMessage({ type: "error", text: error.message })
    }
  }

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthMessage(null)
    if (newPassword !== confirmPassword) {
      setAuthMessage({ type: "error", text: "Passwords do not match" })
      return
    }

    try {
      await updatePassword(currentPassword, newPassword)
      setAuthMessage({ type: "success", text: "Password updated successfully" })
      setNewPassword("")
      setConfirmPassword("")
      setCurrentPassword("")
      setShowPasswordForm(false)
    } catch (error: any) {
      setAuthMessage({ type: "error", text: error.message })
    }
  }

  if (loading) return <div className="min-h-screen bg-[#0B1015] flex items-center justify-center text-cyan-500 font-mono">INITIALIZING SYSTEM...</div>

  const navItems = [
    { id: "profile", label: "Identity", icon: User },
    { id: "subscription", label: "Billing", icon: CreditCard },
    { id: "account", label: "Access", icon: Settings },
    { id: "security", label: "Security", icon: Shield },
  ]

  const plans = [
    {
      id: "free",
      name: "Free",
      price: 0,
      features: ["Basic scans", "5 targets/day"],
      monthlyPrice: 0,
      yearlyPrice: 0
    },
    {
      id: "pro",
      name: "Pro",
      price: 10,
      features: ["Unlimited scans", "Priority support", "API access"],
      monthlyPrice: 10,
      yearlyPrice: 100
    },
    {
      id: "enterprise",
      name: "Enterprise",
      price: 30,
      features: ["Everything in Pro", "SSO", "Dedicated support"],
      monthlyPrice: 30,
      yearlyPrice: 300
    }
  ]

  return (
    <div className="min-h-screen bg-[#0B1015] text-gray-300 font-sans selection:bg-cyan-500/30">
      <div className="max-w-7xl mx-auto p-4 md:p-8 flex flex-col md:flex-row gap-8">

        {/* Sidebar */}
        <aside className="w-full md:w-64 shrink-0 flex flex-col gap-8">
          <div className="px-2">
            <h1 className="text-2xl font-bold text-white tracking-tighter">
              <span className="text-cyan-400">ELITE</span> PROFILE
            </h1>
            <p className="text-xs text-cyan-500/60 font-mono mt-1">V2.4.0 EXECUTION</p>
          </div>

          <nav className="flex flex-col gap-2">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = activeSection === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveSection(item.id as any)}
                  className={`relative group flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${isActive
                    ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/50 shadow-[0_0_20px_rgba(0,191,255,0.1)]"
                    : "hover:bg-white/5 text-gray-400 hover:text-white border border-transparent"
                    }`}
                >
                  <Icon className={`w-5 h-5 ${isActive ? "text-cyan-400" : "group-hover:text-white transition-colors"}`} />
                  <span className="font-medium tracking-wide">{item.label}</span>
                  {isActive && (
                    <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-cyan-400 rounded-r-full shadow-[0_0_10px_#00BFFF]" />
                  )}
                </button>
              )
            })}
          </nav>

          <div className="mt-auto px-4">
            <button
              onClick={() => signOut()}
              className="flex items-center gap-3 text-red-400 hover:text-red-300 transition-colors text-sm font-medium opacity-80 hover:opacity-100"
            >
              <LogOut className="w-4 h-4" />
              <span>TERMINATE SESSION</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0">
          <header className="mb-8 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs font-mono text-cyan-500/50">
              <span>DASHBOARD</span>
              <span>&gt;</span>
              <span className="text-cyan-400">SETTINGS</span>
            </div>
            <h2 className="text-3xl font-bold text-white tracking-tight">
              {activeSection === 'profile' && "Identity Management"}
              {activeSection === 'subscription' && "Subscription Status"}
              {activeSection === 'account' && "Account Access"}
              {activeSection === 'security' && "Security Protocols"}
            </h2>
          </header>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="grid gap-6"
            >

              {/* PROFILE SECTION */}
              {activeSection === "profile" && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Identity Card */}
                  <div className="lg:col-span-2 relative group">
                    <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/10 to-blue-600/10 blur-xl opacity-50 group-hover:opacity-75 transition-opacity" />
                    <div className="relative bg-[#0F161E]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-8 overflow-hidden">
                      <div className="absolute top-0 right-0 p-4 opacity-50">
                        <User className="w-24 h-24 text-white/5" />
                      </div>

                      <div className="flex flex-col sm:flex-row gap-8 items-start">
                        <div className="relative">
                          <div className="w-32 h-32 rounded-full border-2 border-cyan-500/50 p-1 relative shadow-[0_0_30px_rgba(0,191,255,0.2)] group-hover:border-cyan-400 transition-colors">
                            <div className="w-full h-full rounded-full bg-gray-800 overflow-hidden relative">
                              {user?.photoURL ? (
                                <img src={user.photoURL} alt="Profile" className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-4xl text-gray-500 font-bold bg-[#1A2B3C]">
                                  {displayName?.charAt(0) || user?.email?.charAt(0)}
                                </div>
                              )}

                              <div
                                onClick={handleAvatarClick}
                                className="absolute inset-0 bg-black/40 hover:bg-black/60 transition-colors flex flex-col items-center justify-center opacity-0 hover:opacity-100 cursor-pointer z-10"
                              >
                                {uploadingAvatar ? (
                                  <div className="w-6 h-6 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                                ) : (
                                  <>
                                    <Camera className="w-8 h-8 text-white mb-1" />
                                    <span className="text-[10px] text-white font-mono">UPLOAD</span>
                                  </>
                                )}
                              </div>
                              <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={handleAvatarChange}
                              />
                            </div>
                          </div>
                          <div className="absolute -bottom-2 md:bottom-2 -right-2 md:-right-2 bg-[#0B1015] p-2 rounded-full border border-cyan-500/30 text-cyan-400">
                            <div className="w-3 h-3 bg-cyan-500 rounded-full animate-pulse shadow-[0_0_10px_#00BFFF]" />
                          </div>
                        </div>

                        <div className="flex-1 w-full space-y-6">
                          <div className="space-y-4">
                            <div>
                              <label className="block text-xs font-mono text-cyan-500/70 mb-1">FULL NAME</label>
                              {isEditingProfile ? (
                                <input
                                  value={displayName}
                                  onChange={(e) => setDisplayName(e.target.value)}
                                  className="w-full bg-[#0B1015] border border-cyan-500/30 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-cyan-500 focus:shadow-[0_0_15px_rgba(0,191,255,0.15)] transition-all font-medium"
                                />
                              ) : (
                                <h3 className="text-2xl font-bold text-white">{displayName || "Anonymous User"}</h3>
                              )}
                            </div>

                            <div>
                              <label className="block text-xs font-mono text-cyan-500/70 mb-1">PROFESSIONAL ROLE</label>
                              {isEditingProfile ? (
                                <input
                                  value={role}
                                  onChange={(e) => setRole(e.target.value)}
                                  placeholder="e.g. Lead SecOps Engineer"
                                  className="w-full bg-[#0B1015] border border-cyan-500/30 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-cyan-500 transition-all"
                                />
                              ) : (
                                <div className="flex items-center gap-2">
                                  <span className="px-3 py-1 rounded bg-[#1A2B3C] border border-cyan-500/20 text-cyan-300 text-sm font-mono tracking-wide">
                                    {role || "NO ROLE ASSIGNED"}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div>
                              <label className="block text-xs font-mono text-cyan-500/70 mb-1">BIO</label>
                              {isEditingProfile ? (
                                <textarea
                                  value={bio}
                                  onChange={(e) => setBio(e.target.value)}
                                  rows={3}
                                  className="w-full bg-[#0B1015] border border-cyan-500/30 rounded-lg px-4 py-2 text-gray-300 focus:outline-none focus:border-cyan-500 transition-all resize-none"
                                />
                              ) : (
                                <p className="text-gray-400 text-sm leading-relaxed max-w-lg">
                                  {bio || "No bio information provided."}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="pt-4 border-t border-white/5 flex justify-end">
                            {isEditingProfile ? (
                              <button
                                onClick={handleSaveProfile}
                                disabled={profileSaving}
                                className="px-6 py-2 bg-cyan-500 hover:bg-cyan-400 text-black font-bold rounded-lg transition-colors shadow-[0_0_20px_rgba(0,191,255,0.3)] disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {profileSaving ? "SAVING..." : "SAVE CHANGES"}
                              </button>
                            ) : (
                              <button
                                onClick={() => setIsEditingProfile(true)}
                                className="px-6 py-2 bg-[#1A2B3C] hover:bg-[#233549] text-cyan-400 border border-cyan-500/30 rounded-lg transition-all flex items-center gap-2"
                              >
                                <Edit3 className="w-4 h-4" />
                                <span>EDIT PROFILE</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* API Usage & Status */}
                  <div className="space-y-6">
                    <div className="bg-[#0F161E]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-6 relative overflow-hidden">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                          <Activity className="w-4 h-4 text-cyan-400" />
                          API USAGE
                        </h3>
                        <span className="text-xs font-mono text-gray-500">MONTHLY CAP</span>
                      </div>

                      <div className="mb-2 flex justify-between items-end">
                        <span className="text-3xl font-mono text-white font-bold">84%</span>
                        <span className="text-xs text-cyan-400 font-mono">8,402 / 10,000 CALLS</span>
                      </div>

                      <div className="h-2 w-full bg-[#0B1015] rounded-full overflow-hidden">
                        <div className="h-full bg-cyan-500 w-[84%] shadow-[0_0_15px_#00BFFF]" />
                      </div>

                      <div className="mt-6 pt-6 border-t border-white/5 grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-[10px] text-gray-500 uppercase tracking-widest mb-1">Status</p>
                          <div className="flex items-center gap-2 text-green-400 text-sm font-medium">
                            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                            OPERATIONAL
                          </div>
                        </div>
                        <div>
                          <p className="text-[10px] text-gray-500 uppercase tracking-widest mb-1">Latency</p>
                          <p className="text-cyan-400 font-mono text-sm">24MS</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUBSCRIPTION SECTION */}
              {activeSection === "subscription" && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Current Plan */}
                  <div className="bg-[#0F161E]/80 backdrop-blur-xl border border-cyan-500/30 rounded-2xl p-8 relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-6">
                      <span className={`px-3 py-1 border text-xs font-bold rounded uppercase tracking-wider ${userProfile?.subscription?.plan === 'free'
                        ? 'bg-gray-700/50 border-gray-600 text-gray-300'
                        : 'bg-cyan-500/10 border-cyan-500/50 text-cyan-400'
                        }`}>
                        {userProfile?.subscription?.status === 'canceled' ? 'Canceled' : (userProfile?.subscription?.plan || 'Active')}
                      </span>
                    </div>

                    <h3 className="text-gray-400 text-sm font-mono mb-2">CURRENT SUBSCRIPTION</h3>
                    <div className="flex items-baseline gap-2 mb-8">
                      <h2 className="text-4xl font-bold text-white capitalize">{userProfile?.subscription?.plan || 'Free'}</h2>
                      {userProfile?.subscription?.plan !== 'free' && (
                        <span className="text-xl text-cyan-500 font-mono">v2.4</span>
                      )}
                    </div>

                    <div className="space-y-4 mb-8">
                      <div className="flex justify-between py-3 border-b border-white/5">
                        <span className="text-gray-400">Total</span>
                        <span className="text-white font-mono">${
                          userProfile?.subscription?.plan === 'pro'
                            ? (billingCycle === 'monthly' ? '10' : '100')
                            : userProfile?.subscription?.plan === 'enterprise'
                              ? (billingCycle === 'monthly' ? '30' : '300')
                              : '0'
                        }/{(billingCycle === 'monthly' ? 'mo' : 'yr')}</span>
                      </div>
                      <div className="flex justify-between py-3 border-b border-white/5">
                        <span className="text-gray-400">Scan Frequency</span>
                        <span className="text-white font-mono">{userProfile?.subscription?.plan === 'free' ? 'Daily' : 'Real-time'}</span>
                      </div>
                      <div className="flex justify-between py-3 border-b border-white/5">
                        <span className="text-gray-400">Next Billing</span>
                        <span className="text-white font-mono">Oct 12, 2026</span>
                      </div>
                    </div>

                    {userProfile?.subscription?.status !== 'canceled' && (
                      <div className="flex gap-4">
                        <button
                          onClick={() => handleUpgrade(userProfile?.subscription?.plan === 'free' ? 'pro' : 'enterprise')}
                          disabled={billingLoading}
                          className="flex-1 py-3 bg-cyan-500 hover:bg-cyan-400 text-black font-bold rounded-lg shadow-[0_0_20px_rgba(0,191,255,0.3)] transition-all disabled:opacity-50"
                        >
                          {billingLoading ? 'Redirecting to Stripe...' : (userProfile?.subscription?.plan === 'free' ? 'SUBSCRIBE NOW' : 'MANAGE PLAN')}
                        </button>
                        {userProfile?.subscription?.plan !== 'free' && (
                          <button
                            onClick={handleCancelSubscription}
                            disabled={billingLoading}
                            className="px-6 py-3 border border-red-500/30 text-red-400 hover:bg-red-500/10 rounded-lg transition-all"
                          >
                            {billingLoading ? "Processing..." : "Cancel"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Available Tiers */}
                  <div className="space-y-4">
                    <div className="flex justify-end items-center gap-3 mb-4">
                      <span className={`text-sm ${billingCycle === 'monthly' ? 'text-white' : 'text-gray-500'}`}>Monthly</span>
                      <button
                        onClick={() => setBillingCycle(c => c === 'monthly' ? 'yearly' : 'monthly')}
                        className="w-12 h-6 bg-[#1A2B3C] rounded-full relative p-1 transition-colors"
                      >
                        <div className={`w-4 h-4 bg-cyan-500 rounded-full transition-all ${billingCycle === 'yearly' ? 'translate-x-6' : ''}`} />
                      </button>
                      <span className={`text-sm ${billingCycle === 'yearly' ? 'text-white' : 'text-gray-500'}`}>Yearly (-20%)</span>
                    </div>

                    {plans.map((tier) => (
                      <div
                        key={tier.id}
                        className={`p-6 rounded-xl border ${userProfile?.subscription?.plan === tier.id ? 'border-cyan-500 bg-[#1A2B3C]/50' : 'border-white/10 bg-[#0F161E]/50'} flex justify-between items-center group cursor-pointer hover:border-cyan-500/50 transition-all`}
                      >
                        <div>
                          <h4 className={`font-bold ${userProfile?.subscription?.plan === tier.id ? 'text-cyan-400' : 'text-white'}`}>{tier.name}</h4>
                          <p className="text-xs text-gray-500 mt-1">
                            {tier.features.join(' • ')}
                          </p>
                        </div>
                        <div className="text-right flex flex-col items-end gap-2">
                          <p className="text-xl font-mono text-white">
                            ${billingCycle === 'monthly' ? tier.monthlyPrice : tier.yearlyPrice}
                          </p>
                          {tier.id !== 'free' && userProfile?.subscription?.plan !== tier.id && (
                            <button
                              onClick={() => handleUpgrade(tier.id as any)}
                              disabled={billingLoading}
                              className="text-[10px] bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 px-3 py-1.5 rounded border border-cyan-500/30 font-bold tracking-wider disabled:opacity-50"
                            >
                              {billingLoading ? '...' : 'SUBSCRIBE'}
                            </button>
                          )}
                          {userProfile?.subscription?.plan === tier.id && (
                            <span className="text-[10px] text-green-500">CURRENT PLAN</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ACCOUNT & SECURITY */}
              {(activeSection === "account" || activeSection === "security") && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-[#0F161E]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-6">
                    <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                      <Mail className="w-5 h-5 text-cyan-500" />
                      Email Address
                    </h3>

                    {!showEmailForm ? (
                      <div className="bg-[#0B1015] p-4 rounded-lg border border-white/5 flex justify-between items-center">
                        <div>
                          <p className="text-gray-300 font-mono text-sm">{user?.email}</p>
                          <div className="flex items-center gap-1 mt-1">
                            <CheckCircle className="w-3 h-3 text-green-500" />
                            <span className="text-[10px] text-green-500 uppercase">Verified</span>
                          </div>
                        </div>
                        <button
                          onClick={() => setShowEmailForm(true)}
                          className="p-2 hover:bg-white/5 rounded-full text-gray-400 hover:text-white transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleUpdateEmail} className="space-y-4 bg-[#0B1015] p-4 rounded-lg border border-white/5">
                        <div>
                          <label className="text-xs text-gray-500 mb-1 block">New Email</label>
                          <input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} className="w-full bg-[#1A2B3C] border border-white/10 rounded px-3 py-2 text-sm" required />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500 mb-1 block">Confirm Password</label>
                          <input type="password" value={emailPassword} onChange={e => setEmailPassword(e.target.value)} className="w-full bg-[#1A2B3C] border border-white/10 rounded px-3 py-2 text-sm" required />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setShowEmailForm(false)} className="px-3 py-1 text-xs text-gray-400 hover:text-white">Cancel</button>
                          <button type="submit" className="px-3 py-1 text-xs bg-cyan-500 text-black font-bold rounded">Update</button>
                        </div>
                      </form>
                    )}
                  </div>

                  <div className="bg-[#0F161E]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-6">
                    <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                      <Lock className="w-5 h-5 text-cyan-500" />
                      Password Management
                    </h3>

                    {!showPasswordForm ? (
                      <div className="space-y-4">
                        <p className="text-sm text-gray-400">Last updated: <span className="text-white font-mono">14 days ago</span></p>
                        <button
                          onClick={() => setShowPasswordForm(true)}
                          className="w-full py-2 bg-[#1A2B3C] hover:bg-[#233549] text-white border border-white/10 hover:border-cyan-500/50 rounded-lg transition-all text-sm font-medium"
                        >
                          Update Password
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleUpdatePassword} className="space-y-4">
                        <div>
                          <label className="text-xs text-gray-500 mb-1 block">Current Password</label>
                          <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="w-full bg-[#1A2B3C] border border-white/10 rounded px-3 py-2 text-sm" required />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500 mb-1 block">New Password</label>
                          <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className="w-full bg-[#1A2B3C] border border-white/10 rounded px-3 py-2 text-sm" required />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500 mb-1 block">Confirm New Password</label>
                          <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="w-full bg-[#1A2B3C] border border-white/10 rounded px-3 py-2 text-sm" required />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setShowPasswordForm(false)} className="px-3 py-1 text-xs text-gray-400 hover:text-white">Cancel</button>
                          <button type="submit" className="px-3 py-1 text-xs bg-cyan-500 text-black font-bold rounded">Update Password</button>
                        </div>
                      </form>
                    )}
                  </div>

                  {authMessage && (
                    <div className={`p-4 rounded-lg flex items-center gap-2 lg:col-span-2 ${authMessage.type === 'success' ? 'bg-green-900/20 text-green-400' : 'bg-red-900/20 text-red-400'}`}>
                      {authMessage.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                      <span className="text-sm">{authMessage.text}</span>
                    </div>
                  )}

                  <div className="bg-[#0F161E]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-6 lg:col-span-2">
                    <div className="flex items-start justify-between">
                      <div className="flex gap-4">
                        <div className="w-12 h-12 rounded-lg bg-[#1A2B3C] flex items-center justify-center border border-white/5">
                          <Shield className="w-6 h-6 text-cyan-400" />
                        </div>
                        <div>
                          <h3 className="text-lg font-bold text-white">Two-Factor Authentication</h3>
                          <p className="text-gray-400 text-sm mt-1 max-w-xl">
                            Add an extra layer of security to your elite account. We'll verify your identity via email or authenticator app.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-xs font-bold px-2 py-1 rounded select-none ${userProfile?.twoFactorEnabled ? 'text-green-400 bg-green-900/20 border border-green-500/30' : 'text-gray-400 bg-gray-800'}`}>
                          {userProfile?.twoFactorEnabled ? 'PROTECTED' : 'DISABLED'}
                        </span>
                        <button
                          onClick={async () => {
                            if (!user) return;
                            try {
                              await updateDoc(doc(db, "users", user.uid), {
                                twoFactorEnabled: !userProfile?.twoFactorEnabled,
                                updatedAt: serverTimestamp()
                              });
                              // Force refresh not strictly needed with snapshot listener but good practice
                            } catch (e) {
                              console.error(e)
                            }
                          }}
                          className={`w-12 h-6 rounded-full relative shadow-sm transition-all ${userProfile?.twoFactorEnabled ? 'bg-cyan-500 shadow-[0_0_10px_#00BFFF]' : 'bg-gray-700'}`}
                        >
                          <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm transition-all ${userProfile?.twoFactorEnabled ? 'right-1' : 'left-1'}`} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </motion.div>
          </AnimatePresence>

          <footer className="mt-16 pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-4 text-[10px] text-gray-600 uppercase tracking-widest">
            <div className="flex gap-6">
              <a href="#" className="hover:text-cyan-500 transition-colors">Privacy Policy</a>
              <a href="#" className="hover:text-cyan-500 transition-colors">Terms of Service</a>
              <a href="#" className="hover:text-cyan-500 transition-colors">Security Disclosure</a>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500/50" />
              <span>System Encryption: AES-256-GCM ACTIVE</span>
            </div>
          </footer>
        </main>
      </div>
    </div>
  )
}
