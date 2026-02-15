"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth-context"
import { DottedSurface } from "@/components/ui/dotted-surface"
import { useTheme } from "next-themes"
import { Sun, Moon } from "lucide-react"
import { TypewriterEffect } from "@/components/ui/typewriter-effect"
import TerminalHero from "@/components/landing/TerminalHero"

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  "auth/user-not-found": "No account found with this email address.",
  "auth/wrong-password": "Incorrect password.",
  "auth/invalid-credential": "Invalid email or password.",
  "auth/email-already-in-use": "An account with this email already exists.",
  "auth/weak-password": "Password should be at least 6 characters.",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/too-many-requests": "Too many attempts. Please try again later.",
  "auth/network-request-failed": "Network error. Please check your connection.",
  "auth/popup-closed-by-user": "Sign-in was cancelled.",
}

function getAuthErrorMessage(code: string): string {
  return AUTH_ERROR_MESSAGES[code] ?? "Something went wrong. Please try again."
}

export default function VAPTCopilotPreview() {
  const router = useRouter()
  const {
    user,
    loading: authLoading,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOut,
    resetPassword,
    sendVerificationEmail,
  } = useAuth()

  const [showLoginModal, setShowLoginModal] = useState(false)
  const [showRegisterModal, setShowRegisterModal] = useState(false)




  const [loginEmail, setLoginEmail] = useState("")
  const [loginPassword, setLoginPassword] = useState("")
  const [loginError, setLoginError] = useState("")
  const [loginLoading, setLoginLoading] = useState(false)

  const [registerEmail, setRegisterEmail] = useState("")
  const [registerPassword, setRegisterPassword] = useState("")
  const [registerConfirmPassword, setRegisterConfirmPassword] = useState("")
  const [registerAgreeToTerms, setRegisterAgreeToTerms] = useState(false)
  const [registerError, setRegisterError] = useState("")
  const [registerLoading, setRegisterLoading] = useState(false)

  const [forgotPasswordEmail, setForgotPasswordEmail] = useState("")
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [forgotPasswordSent, setForgotPasswordSent] = useState(false)
  const [forgotPasswordLoading, setForgotPasswordLoading] = useState(false)

  // Stripe subscription
  const [subscribeLoading, setSubscribeLoading] = useState<string | null>(null)

  const handleSubscribe = async (plan: "pro" | "enterprise") => {
    if (!user) {
      setShowRegisterModal(true)
      return
    }
    setSubscribeLoading(plan)
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          email: user.email,
          userId: user.uid,
          billingCycle: "monthly",
        }),
      })
      const data = await response.json()
      if (data.url) {
        window.location.href = data.url
      } else {
        alert(data.error || data.hint || "Failed to create checkout session")
      }
    } catch (error) {
      console.error("Subscription error:", error)
      alert("Failed to start checkout. Please try again.")
    } finally {
      setSubscribeLoading(null)
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError("")
    setLoginLoading(true)
    try {
      await signInWithEmail(loginEmail, loginPassword)
      setShowLoginModal(false)
      setLoginEmail("")
      setLoginPassword("")
      router.push("/dashboard")
    } catch (err: unknown) {
      const code = err && typeof err === "object" && "code" in err ? String((err as { code: string }).code) : ""
      setLoginError(getAuthErrorMessage(code))
    } finally {
      setLoginLoading(false)
    }
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setRegisterError("")
    if (registerPassword !== registerConfirmPassword) {
      setRegisterError("Passwords do not match.")
      return
    }
    if (!registerAgreeToTerms) {
      setRegisterError("Please agree to the Terms of Service and Privacy Policy.")
      return
    }
    setRegisterLoading(true)
    try {
      await signUpWithEmail(registerEmail, registerPassword)
      await sendVerificationEmail()

      // Show success message and switch to login
      setShowRegisterModal(false)
      setRegisterEmail("")
      setRegisterPassword("")
      setRegisterConfirmPassword("")
      setRegisterAgreeToTerms(false)

      // Open login modal with success message check
      setShowLoginModal(true)
      setLoginError("Account created! Please check your email to verify your account before logging in.")
    } catch (err: unknown) {
      const code = err && typeof err === "object" && "code" in err ? String((err as { code: string }).code) : ""
      setRegisterError(getAuthErrorMessage(code))
    } finally {
      setRegisterLoading(false)
    }
  }

  const handleGoogleSignIn = async () => {
    setLoginError("")
    setRegisterError("")
    setLoginLoading(true)
    setRegisterLoading(true)
    try {
      await signInWithGoogle()
      setShowLoginModal(false)
      setShowRegisterModal(false)
      router.push("/dashboard")
    } catch (err: unknown) {
      const code = err && typeof err === "object" && "code" in err ? String((err as { code: string }).code) : ""
      const msg = getAuthErrorMessage(code)
      setLoginError(msg)
      setRegisterError(msg)
    } finally {
      setLoginLoading(false)
      setRegisterLoading(false)
    }
  }

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!forgotPasswordEmail.trim()) return
    setForgotPasswordLoading(true)
    try {
      await resetPassword(forgotPasswordEmail.trim())
      setForgotPasswordSent(true)
    } catch (err: unknown) {
      const code = err && typeof err === "object" && "code" in err ? String((err as { code: string }).code) : ""
      setLoginError(getAuthErrorMessage(code))
    } finally {
      setForgotPasswordLoading(false)
    }
  }

  const handleLogout = async () => {
    await signOut()
  }

  const { theme, setTheme } = useTheme()

  return (
    <div className="min-h-screen text-white relative">
      <DottedSurface className="fixed inset-0 -z-10" />
      {/* Navigation */}
      <nav className="fixed w-full z-50 bg-gray-900/95 backdrop-blur-sm border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <div className="flex items-center space-x-2">
                <div className="text-red-500 text-2xl">🛡️</div>
                <span className="text-xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
                  VAPT-Copilot
                </span>
              </div>
            </div>

            <div className="hidden md:flex items-center space-x-8">
              <a href="/monitor" className="text-gray-300 hover:text-white transition-colors flex items-center gap-1">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                </span>
                Live Monitor
              </a>
              <a href="/targets" className="text-gray-300 hover:text-white transition-colors">
                Assets
              </a>
              <a href="/scanning" className="text-gray-300 hover:text-white transition-colors">
                Auto-Pentest
              </a>
              <a href="/agents" className="text-gray-300 hover:text-white transition-colors">
                Agents
              </a>

              <a href="/reports" className="text-gray-300 hover:text-white transition-colors">
                Reports
              </a>
              <a href="#features" className="text-gray-300 hover:text-white transition-colors">
                Features
              </a>

              <button
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="p-2 rounded-lg bg-gray-800 text-gray-300 hover:bg-gray-700 transition-all border border-gray-700"
              >
                {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
              </button>

              {authLoading ? (
                <div className="h-9 w-24 rounded bg-gray-700 animate-pulse" />
              ) : !user ? (
                <div className="flex items-center space-x-4">
                  <button
                    onClick={() => setShowLoginModal(true)}
                    className="text-gray-300 hover:text-white transition-colors glass-button px-4 py-2 rounded-lg"
                  >
                    Login
                  </button>
                  <button
                    onClick={() => setShowRegisterModal(true)}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors glass-button glow-primary"
                  >
                    Get Started
                  </button>
                </div>
              ) : (
                <div className="flex items-center space-x-4">
                  <span className="text-gray-300 truncate max-w-[140px]">{user.email ?? user.displayName ?? "Signed in"}</span>
                  <a
                    href="/dashboard"
                    className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded-lg transition-colors"
                  >
                    Dashboard
                  </a>
                  <button onClick={handleLogout} className="text-gray-300 hover:text-white transition-colors">
                    Logout
                  </button>
                </div>
              )}
            </div>

            {/* Mobile menu button */}
            <div className="md:hidden flex items-center">
              <button className="text-gray-300 hover:text-white">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="pt-32 pb-20 relative overflow-hidden min-h-[80vh] flex items-center justify-center">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center z-10">
          {/* Glassmorphism Card Container */}
          <div className="glassmorphism-card bg-white/10 dark:bg-gray-900/40 backdrop-blur-xl rounded-3xl border border-white/20 dark:border-gray-700/50 p-8 md:p-12 shadow-2xl shadow-blue-900/20">
            <div className="max-w-5xl mx-auto">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-900/30 border border-blue-500/30 text-blue-400 mb-6">
                <span>●</span> AI Agent Active & Monitoring
              </div>

              {/* Typewriter Effect for Headline */}
              <div className="mb-6">
                <TypewriterEffect
                  words={[
                    { text: "Secure" },
                    { text: "Your" },
                    { text: "Web" },
                    { text: "Apps" },
                    { text: "&" },
                    { text: "APIs" },
                    { text: "in" },
                    { text: "Minutes", className: "text-blue-400" },
                  ]}
                  className="text-5xl md:text-7xl font-bold leading-tight tracking-tight"
                  cursorClassName="bg-blue-500 h-10 md:h-14"
                />
              </div>

              <p className="text-xl md:text-2xl text-gray-600 dark:text-gray-300 mb-8 leading-relaxed max-w-3xl mx-auto">
                Automated pen testing tool that helps teams detect and remediate vulnerabilities with point-and-click simplicity.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center items-center mb-12">
                <button
                  onClick={() => setShowRegisterModal(true)}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 px-8 rounded-lg text-lg transition-all transform hover:scale-105 shadow-lg shadow-blue-900/50 glass-button glow-primary"
                >
                  Start Automated Scan
                </button>
                <button
                  onClick={() => router.push("/monitor")}
                  className="border border-gray-300 dark:border-gray-600 hover:border-blue-600 dark:hover:border-white text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-white font-bold py-4 px-8 rounded-lg text-lg transition-all flex items-center gap-2 bg-white/10 dark:bg-transparent backdrop-blur-sm"
                >
                  <span>🔴</span> View Systems
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto text-left bg-gray-800/50 p-6 rounded-2xl border border-gray-700/50 backdrop-blur-sm">
                <div className="flex items-start gap-4">
                  <div className="p-2 bg-blue-900/30 rounded-lg text-blue-400 text-xl font-bold">10x</div>
                  <div>
                    <h3 className="font-bold text-white">Faster Detection</h3>
                    <p className="text-sm text-gray-400">98.9% Accuracy with AI</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="p-2 bg-green-900/30 rounded-lg text-green-400 text-xl font-bold">5k+</div>
                  <div>
                    <h3 className="font-bold text-white">Organizations</h3>
                    <p className="text-sm text-gray-400">Trusted Worldwide</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="p-2 bg-purple-900/30 rounded-lg text-purple-400 text-xl font-bold">24/7</div>
                  <div>
                    <h3 className="font-bold text-white">Auto-Fix</h3>
                    <p className="text-sm text-gray-400">Zero-setup Protection</p>
                  </div>
                </div>
              </div>
            </div></div>
        </div>
      </section>

      {/* Compliance Section */}
      <section className="py-10 bg-gray-900/80 backdrop-blur-sm border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-gray-500 mb-6 uppercase tracking-widest text-sm font-semibold">Stay Compliant With</p>
          <div className="flex flex-wrap justify-center gap-8 md:gap-16 opacity-70 grayscale hover:grayscale-0 transition-all duration-500">
            <div className="text-xl font-bold text-gray-300 flex items-center gap-2"><div className="w-2 h-2 bg-blue-500 rounded-full"></div> PCI-DSS</div>
            <div className="text-xl font-bold text-gray-300 flex items-center gap-2"><div className="w-2 h-2 bg-blue-500 rounded-full"></div> HIPAA</div>
            <div className="text-xl font-bold text-gray-300 flex items-center gap-2"><div className="w-2 h-2 bg-blue-500 rounded-full"></div> GDPR</div>
            <div className="text-xl font-bold text-gray-300 flex items-center gap-2"><div className="w-2 h-2 bg-blue-500 rounded-full"></div> SOC 2</div>
            <div className="text-xl font-bold text-gray-300 flex items-center gap-2"><div className="w-2 h-2 bg-blue-500 rounded-full"></div> ISO 27001</div>
          </div>
        </div>
      </section>

      {/* 3D Terminal Hero Section */}
      <TerminalHero />

      {/* Features Section */}
      <section id="features" className="py-20 bg-gray-800/80 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold mb-4">Cybersecurity Reimagined</h2>
            <p className="text-xl text-gray-400 max-w-3xl mx-auto">
              Automated pen testing tool that helps teams detect and remediate vulnerabilities with point-and-click simplicity.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              {
                icon: "🤖",
                title: "AI Auto-Remediation",
                description: "Automatically patch vulnerabilities in code and block malicious IPs in real-time without human intervention.",
                color: "bg-purple-600",
              },
              {
                icon: "⚡",
                title: "Fast Scans (0.5-2h)",
                description: "Complete full-stack security scans in minutes, not days. Identifying OWASP Top 10 issues instantly.",
                color: "bg-blue-600",
              },
              {
                icon: "🛡️",
                title: "Real-Time Guard",
                description: "Active monitoring system that watches for hacking attacks and exploits 24/7.",
                color: "bg-red-600",
              },
              {
                icon: "📊",
                title: "Professional Reporting",
                description: "Generate executive-level PDF reports for compliance (PCI-DSS, HIPAA, GDPR) automatically.",
                color: "bg-green-600",
              },
              {
                icon: "🔔",
                title: "Smart Alerts",
                description: "Instant notifications via Slack and Email when critical threats are detected or neutralized.",
                color: "bg-yellow-600",
              },
              {
                icon: "🔒",
                title: "Sensitive Data Shield",
                description: "Detects and prevents leaks of PII, API keys, and other sensitive data before they leave your network.",
                color: "bg-indigo-600",
              },
            ].map((feature, index) => (
              <div
                key={index}
                className="bg-gray-900 rounded-xl p-6 hover:transform hover:-translate-y-2 transition-all duration-300 hover:shadow-xl border border-gray-800 hover:border-blue-500/50"
              >
                <div className={`w-12 h-12 ${feature.color} rounded-lg flex items-center justify-center mb-4 text-white text-xl`}>
                  {feature.icon}
                </div>
                <h3 className="text-xl font-semibold mb-3">{feature.title}</h3>
                <p className="text-gray-400">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tools Section */}
      <section className="py-20 bg-gray-900/80 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold mb-4">Zero Setup, 30+ Integrated Tools</h2>
            <p className="text-xl text-gray-400 max-w-3xl mx-auto">
              Powerful open-source engines orchestrated by our AI for maximum coverage.
            </p>
          </div>



          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Reconnaissance Tools */}
            <div className="bg-gray-800 rounded-xl p-6">
              <div className="flex items-center mb-6">
                <span className="text-blue-500 text-2xl mr-3">🔍</span>
                <h3 className="text-2xl font-bold">Reconnaissance</h3>
              </div>
              <div className="space-y-3">
                {[
                  { icon: "🌐", name: "Subfinder - Subdomain Discovery" },
                  { icon: "🌍", name: "httpx - HTTP Toolkit" },
                  { icon: "🔌", name: "Naabu - Port Scanner" },
                  { icon: "🔗", name: "GAU - URL Gathering" },
                  { icon: "⏰", name: "Waybackurls - Archive URLs" },
                  { icon: "🕷️", name: "Katana - Web Crawler" },
                ].map((tool, index) => (
                  <div key={index} className="flex items-center">
                    <span className="mr-3">{tool.icon}</span>
                    <span>{tool.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Vulnerability Scanning */}
            <div className="bg-gray-800 rounded-xl p-6">
              <div className="flex items-center mb-6">
                <span className="text-green-500 text-2xl mr-3">📡</span>
                <h3 className="text-2xl font-bold">Vulnerability Scanning</h3>
              </div>
              <div className="space-y-3">
                {[
                  { icon: "⚛️", name: "Nuclei - Template Scanner" },
                  { icon: "📁", name: "Gobuster - Directory Brute-force" },
                  { icon: "🔍", name: "Ffuf - Web Fuzzer" },
                  { icon: "🔨", name: "Feroxbuster - Content Discovery" },
                  { icon: "🪁", name: "Kiterunner - API Discovery" },
                  { icon: "🛡️", name: "WAF Detection Tools" },
                ].map((tool, index) => (
                  <div key={index} className="flex items-center">
                    <span className="mr-3">{tool.icon}</span>
                    <span>{tool.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Exploitation Tools */}
            <div className="bg-gray-800 rounded-xl p-6">
              <div className="flex items-center mb-6">
                <span className="text-red-500 text-2xl mr-3">🎯</span>
                <h3 className="text-2xl font-bold">Exploitation</h3>
              </div>
              <div className="space-y-3">
                {[
                  { icon: "🗄️", name: "SQLMap - SQL Injection" },
                  { icon: "💻", name: "XSStrike - XSS Scanner" },
                  { icon: "🔑", name: "JWT Tool - Token Analysis" },
                  { icon: "🔄", name: "SSRF Testing Suite" },
                  { icon: "💻", name: "Command Injection Tools" },
                  { icon: "📤", name: "File Upload Testing" },
                ].map((tool, index) => (
                  <div key={index} className="flex items-center">
                    <span className="mr-3">{tool.icon}</span>
                    <span>{tool.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-24 bg-gray-900 relative overflow-hidden">
        {/* Decorative background elements */}
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-900/10 rounded-full blur-3xl"></div>
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-900/10 rounded-full blur-3xl"></div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-bold mb-6 bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-400">
              Complete OWASP Top 10 Coverage
            </h2>
            <p className="text-xl text-gray-400 max-w-3xl mx-auto">
              Comprehensive protection against the most critical web application security risks (2025).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                code: "A01",
                name: "Broken Access Control",
                description: "When a system fails to enforce proper restrictions on what authenticated users are allowed to do, attackers can access or change data they shouldn’t.",
                tests: ["Unauthorized access to sensitive endpoints", "Privilege escalation", "Forced browsing"],
                borderColor: "border-red-500/50",
                shadowColor: "shadow-red-500/20",
                badgeColor: "bg-red-500/20 text-red-300"
              },
              {
                code: "A02",
                name: "Cryptographic Failures",
                description: "Weak or missing encryption and poor implementation of cryptography that can expose sensitive data to attackers.",
                tests: ["Insecure HTTP/HTTPS usage", "Outdated cipher suites", "Lack of encryption for sensitive data"],
                borderColor: "border-red-500/50",
                shadowColor: "shadow-red-500/20",
                badgeColor: "bg-red-500/20 text-red-300"
              },
              {
                code: "A03",
                name: "Injection",
                description: "Occurs when untrusted input is sent to an interpreter, allowing attackers to inject malicious code into queries or commands.",
                tests: ["SQL injection", "NoSQL injection", "OS command injection"],
                borderColor: "border-red-500/50",
                shadowColor: "shadow-red-500/20",
                badgeColor: "bg-red-500/20 text-red-300"
              },
              {
                code: "A04",
                name: "Insecure Design",
                description: "Flaws in application architecture or logic that can be exploited due to weak design decisions.",
                tests: ["Logic abuse scenarios", "Unvalidated workflows", "Inconsistent business rules"],
                borderColor: "border-yellow-500/50",
                shadowColor: "shadow-yellow-500/20",
                badgeColor: "bg-yellow-500/20 text-yellow-300"
              },
              {
                code: "A05",
                name: "Security Misconfiguration",
                description: "Improper setup of applications or infrastructure leaving unintended access or functionality exposed.",
                tests: ["Directory listing", "Exposed configuration files", "Missing hardening"],
                borderColor: "border-yellow-500/50",
                shadowColor: "shadow-yellow-500/20",
                badgeColor: "bg-yellow-500/20 text-yellow-300"
              },
              {
                code: "A06",
                name: "Vulnerable Components",
                description: "Using outdated or insecure libraries, frameworks, or modules that have known vulnerabilities.",
                tests: ["Known CVEs in dependencies", "Outdated software versions", "Unchecked third-party libraries"],
                borderColor: "border-yellow-500/50",
                shadowColor: "shadow-yellow-500/20",
                badgeColor: "bg-yellow-500/20 text-yellow-300"
              },
              {
                code: "A07",
                name: "Authentication Failures",
                description: "Weak or missing authentication controls that let attackers bypass login or impersonate users.",
                tests: ["Missing account lockout", "Weak session validation", "Insecure JWT handling"],
                borderColor: "border-cyan-500/50",
                shadowColor: "shadow-cyan-500/20",
                badgeColor: "bg-cyan-500/20 text-cyan-300"
              },
              {
                code: "A08",
                name: "Software Integrity Failures",
                description: "An application that does not ensure the integrity or authenticity of code and data, making it susceptible to tampering.",
                tests: ["CI/CD misconfigurations", "Unattended public code exposure", "Lack of integrity checks"],
                borderColor: "border-cyan-500/50",
                shadowColor: "shadow-cyan-500/20",
                badgeColor: "bg-cyan-500/20 text-cyan-300"
              },
              {
                code: "A09",
                name: "Logging & Monitoring Failures",
                description: "When a system lacks sufficient logging or monitoring, security events go unnoticed and cannot be acted on.",
                tests: ["Missing rate limits", "Absence of alerts", "Lack of IP or event tracking"],
                borderColor: "border-cyan-500/50",
                shadowColor: "shadow-cyan-500/20",
                badgeColor: "bg-cyan-500/20 text-cyan-300"
              },
              {
                code: "A10",
                name: "SSRF (Server-Side Request Forgery)",
                description: "An attacker can make the server perform unauthorized requests to internal or external systems.",
                tests: ["Metadata and internal endpoints", "Unauthorized port access", "DNS rebinding"],
                borderColor: "border-cyan-500/50",
                shadowColor: "shadow-cyan-500/20",
                badgeColor: "bg-cyan-500/20 text-cyan-300"
              }
            ].map((risk, index) => (
              <div
                key={index}
                className={`group relative overflow-hidden rounded-2xl border ${risk.borderColor} bg-gray-800/40 backdrop-blur-xl p-6 shadow-xl ${risk.shadowColor} hover:shadow-2xl hover:-translate-y-1 transition-all duration-300`}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"></div>

                <div className="flex items-center gap-3 mb-4">
                  <span className={`px-3 py-1 rounded-full text-xs font-mono font-bold ${risk.badgeColor}`}>
                    {risk.code}
                  </span>
                  <h3 className="font-bold text-lg text-gray-100 leading-tight">
                    {risk.name}
                  </h3>
                </div>

                <p className="text-gray-400 text-sm mb-6 leading-relaxed min-h-[60px]">
                  {risk.description}
                </p>

                <div className="space-y-3">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">What to Test</h4>
                  <ul className="space-y-2">
                    {risk.tests.map((test, i) => (
                      <li key={i} className="flex items-start text-sm text-gray-300">
                        <span className="mr-2 text-blue-400 mt-1">▹</span>
                        <span className="font-mono text-xs">{test}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section className="py-20 bg-gray-900/80 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold mb-4">Choose Your Plan</h2>
            <p className="text-xl text-gray-400">Start free, scale as you grow</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Free Plan */}
            <div className="bg-gray-800 rounded-xl p-8 border border-gray-700">
              <h3 className="text-2xl font-bold mb-4">Free</h3>
              <div className="text-4xl font-bold mb-6">
                $0<span className="text-lg text-gray-400">/month</span>
              </div>
              <ul className="space-y-3 mb-8">
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>5 scans per day
                </li>
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>Basic tools access
                </li>
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>Community support
                </li>
                <li className="flex items-center">
                  <span className="text-red-400 mr-3">✗</span>Advanced reporting
                </li>
              </ul>
              <button
                onClick={() => setShowRegisterModal(true)}
                className="w-full bg-gray-700 hover:bg-gray-600 text-white font-bold py-3 px-6 rounded-lg transition-colors"
              >
                Get Started
              </button>
            </div>

            {/* Pro Plan */}
            <div className="bg-gradient-to-br from-blue-600 to-purple-600 rounded-xl p-8 transform scale-105 border-2 border-blue-500 relative">
              <div className="bg-blue-500 text-white px-3 py-1 rounded-full text-sm font-semibold mb-4 inline-block">
                Most Popular
              </div>
              <h3 className="text-2xl font-bold mb-4">Pro</h3>
              <div className="text-4xl font-bold mb-6">
                $10<span className="text-lg text-gray-200">/month</span>
              </div>
              <ul className="space-y-3 mb-8">
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>Unlimited scans
                </li>
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>All tools access
                </li>
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>Advanced reporting
                </li>
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>Priority support
                </li>
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>API access
                </li>
              </ul>
              <button
                onClick={() => handleSubscribe("pro")}
                disabled={subscribeLoading === "pro"}
                className="w-full bg-white text-blue-600 font-bold py-3 px-6 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-50"
              >
                {subscribeLoading === "pro" ? "Redirecting to Stripe..." : "Subscribe — $10/mo"}
              </button>
            </div>

            {/* Enterprise Plan */}
            <div className="bg-gray-800 rounded-xl p-8 border border-gray-700">
              <h3 className="text-2xl font-bold mb-4">Enterprise</h3>
              <div className="text-4xl font-bold mb-6">
                $30<span className="text-lg text-gray-400">/month</span>
              </div>
              <ul className="space-y-3 mb-8">
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>Everything in Pro
                </li>
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>Team collaboration
                </li>
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>Custom integrations
                </li>
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>Dedicated support
                </li>
                <li className="flex items-center">
                  <span className="text-green-400 mr-3">✓</span>On-premise deployment
                </li>
              </ul>
              <button
                onClick={() => handleSubscribe("enterprise")}
                disabled={subscribeLoading === "enterprise"}
                className="w-full bg-gray-700 hover:bg-gray-600 text-white font-bold py-3 px-6 rounded-lg transition-colors disabled:opacity-50"
              >
                {subscribeLoading === "enterprise" ? "Redirecting to Stripe..." : "Subscribe — $30/mo"}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-purple-600/90 via-blue-600/90 to-indigo-700/90 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto text-center px-4 sm:px-6 lg:px-8">
          <h2 className="text-4xl font-bold mb-6">Ready to Secure Your Applications?</h2>
          <p className="text-xl text-gray-200 mb-8">
            Join thousands of security professionals using VAPT-Copilot for comprehensive vulnerability assessments.
          </p>
          <button
            onClick={() => setShowRegisterModal(true)}
            className="bg-white text-gray-900 font-bold py-4 px-8 rounded-lg text-lg hover:bg-gray-100 transition-all transform hover:scale-105"
          >
            🚀 Start Your Free Trial
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-800 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div>
              <div className="flex items-center space-x-2 mb-4">
                <span className="text-red-500 text-2xl">🐛</span>
                <span className="text-xl font-bold">VAPT-Copilot</span>
              </div>
              <p className="text-gray-400">Advanced vulnerability assessment platform for security professionals.</p>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Product</h4>
              <ul className="space-y-2 text-gray-400">
                <li>
                  <a href="#features" className="hover:text-white">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#tools" className="hover:text-white">
                    Tools
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-white">
                    Pricing
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white">
                    Documentation
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Company</h4>
              <ul className="space-y-2 text-gray-400">
                <li>
                  <a href="#" className="hover:text-white">
                    About
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white">
                    Blog
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white">
                    Careers
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white">
                    Contact
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Legal</h4>
              <ul className="space-y-2 text-gray-400">
                <li>
                  <a href="#" className="hover:text-white">
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white">
                    Terms of Service
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white">
                    Security
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-gray-700 mt-8 pt-8 text-center text-gray-400">
            <p>&copy; 2024 VAPT-Copilot. All rights reserved.</p>
          </div>
        </div>
      </footer>

      {/* Login Modal */}
      {showLoginModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4">
            <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => { setShowLoginModal(false); setLoginError(""); setShowForgotPassword(false); setForgotPasswordSent(false); }} aria-hidden />
            <div className="bg-gray-800 rounded-xl p-8 max-w-md w-full relative z-10 shadow-2xl border border-gray-700">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-2xl font-bold">Sign in to VAPT-Copilot</h3>
                <button type="button" onClick={() => { setShowLoginModal(false); setLoginError(""); setShowForgotPassword(false); }} className="text-gray-400 hover:text-white p-1 rounded transition-colors">
                  ✕
                </button>
              </div>

              {showForgotPassword ? (
                <>
                  {forgotPasswordSent ? (
                    <div className="rounded-lg bg-green-900/50 border border-green-700 text-green-200 px-4 py-3 mb-4">
                      Check your email for a link to reset your password.
                    </div>
                  ) : (
                    <form onSubmit={handleForgotPassword} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">Email</label>
                        <input
                          type="email"
                          value={forgotPasswordEmail}
                          onChange={(e) => setForgotPasswordEmail(e.target.value)}
                          required
                          className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          placeholder="Enter your email"
                        />
                      </div>
                      <button type="submit" disabled={forgotPasswordLoading} className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-2 px-4 rounded-lg transition-colors">
                        {forgotPasswordLoading ? "Sending…" : "Send reset link"}
                      </button>
                    </form>
                  )}
                  <button type="button" onClick={() => { setShowForgotPassword(false); setForgotPasswordSent(false); setForgotPasswordEmail(""); }} className="text-blue-400 hover:text-blue-300 text-sm mt-2">
                    ← Back to sign in
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={loginLoading}
                    className="w-full flex items-center justify-center gap-2 bg-white hover:bg-gray-100 text-gray-800 font-medium py-2.5 px-4 rounded-lg border border-gray-300 transition-colors disabled:opacity-50 mb-4"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    Continue with Google
                  </button>
                  <div className="relative my-6">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-gray-600" />
                    </div>
                    <div className="relative flex justify-center text-sm">
                      <span className="px-2 bg-gray-800 text-gray-400">or sign in with email</span>
                    </div>
                  </div>
                  {loginError && (
                    <div className="rounded-lg bg-red-900/40 border border-red-700 text-red-200 px-4 py-3 mb-4 text-sm">
                      {loginError}
                    </div>
                  )}
                  <form onSubmit={handleLogin}>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-300 mb-2">Email</label>
                      <input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        required
                        className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="you@example.com"
                      />
                    </div>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-300 mb-2">Password</label>
                      <input
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        required
                        className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="••••••••"
                      />
                    </div>
                    <button type="button" onClick={() => setShowForgotPassword(true)} className="text-blue-400 hover:text-blue-300 text-sm mb-4 block">
                      Forgot your password?
                    </button>
                    <button type="submit" disabled={loginLoading} className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors">
                      {loginLoading ? "Signing in…" : "Sign in"}
                    </button>
                  </form>
                </>
              )}
              <p className="text-center mt-6 text-gray-400 text-sm">
                Don&apos;t have an account?{" "}
                <button type="button" onClick={() => { setShowLoginModal(false); setShowRegisterModal(true); setLoginError(""); }} className="text-blue-400 hover:text-blue-300 font-medium">
                  Sign up
                </button>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Register Modal */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4 py-8">
            <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => { setShowRegisterModal(false); setRegisterError(""); }} aria-hidden />
            <div className="bg-gray-800 rounded-xl p-8 max-w-md w-full relative z-10 shadow-2xl border border-gray-700">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-2xl font-bold">Create your account</h3>
                <button type="button" onClick={() => { setShowRegisterModal(false); setRegisterError(""); }} className="text-gray-400 hover:text-white p-1 rounded transition-colors">
                  ✕
                </button>
              </div>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={registerLoading}
                className="w-full flex items-center justify-center gap-2 bg-white hover:bg-gray-100 text-gray-800 font-medium py-2.5 px-4 rounded-lg border border-gray-300 transition-colors disabled:opacity-50 mb-4"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                Continue with Google
              </button>
              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-600" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-gray-800 text-gray-400">or sign up with email</span>
                </div>
              </div>
              {registerError && (
                <div className="rounded-lg bg-red-900/40 border border-red-700 text-red-200 px-4 py-3 mb-4 text-sm">
                  {registerError}
                </div>
              )}
              <form onSubmit={handleRegister}>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-300 mb-2">Email</label>
                  <input
                    type="email"
                    value={registerEmail}
                    onChange={(e) => setRegisterEmail(e.target.value)}
                    required
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="you@example.com"
                  />
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-300 mb-2">Password</label>
                  <input
                    type="password"
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="At least 6 characters"
                  />
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-300 mb-2">Confirm password</label>
                  <input
                    type="password"
                    value={registerConfirmPassword}
                    onChange={(e) => setRegisterConfirmPassword(e.target.value)}
                    required
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Confirm your password"
                  />
                </div>
                <div className="mb-6">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={registerAgreeToTerms}
                      onChange={(e) => setRegisterAgreeToTerms(e.target.checked)}
                      className="mt-1 rounded bg-gray-700 border-gray-600 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-gray-300">
                      I agree to the{" "}
                      <a href="#" className="text-blue-400 hover:text-blue-300">Terms of Service</a>
                      {" "}and{" "}
                      <a href="#" className="text-blue-400 hover:text-blue-300">Privacy Policy</a>
                    </span>
                  </label>
                </div>
                <button type="submit" disabled={registerLoading || !registerAgreeToTerms} className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors">
                  {registerLoading ? "Creating account…" : "Create account"}
                </button>
              </form>
              <p className="text-center mt-6 text-gray-400 text-sm">
                Already have an account?{" "}
                <button type="button" onClick={() => { setShowRegisterModal(false); setShowLoginModal(true); setRegisterError(""); }} className="text-blue-400 hover:text-blue-300 font-medium">
                  Sign in
                </button>
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
