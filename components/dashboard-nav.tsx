"use client"

import Link from "next/link"
import { useAuth } from "@/lib/auth-context"
import { usePathname } from "next/navigation"

const navLink =
  "flex items-center space-x-3 px-4 py-3 rounded-lg text-gray-400 hover:bg-gray-800 hover:text-white transition-colors mb-1"
const navLinkActive = "bg-gray-800 text-white border-l-4 border-blue-500"

export function DashboardNav() {
  const { user, userProfile, signOut } = useAuth()
  const pathname = usePathname()
  const isAdmin = user?.email === "teslagreat101@gmail.com"

  if (!user) return null

  const isActive = (path: string) => pathname === path || pathname?.startsWith(path + "/")

  return (
    <nav className="fixed top-0 left-0 h-full w-64 bg-gray-900 border-r border-gray-800 overflow-y-auto z-40">
      <div className="flex flex-col h-full">
        {/* Logo */}
        <div className="h-16 flex items-center px-6 border-b border-gray-800">
          <Link href="/" className="flex items-center space-x-2">
            <span className="text-red-500 text-2xl">🛡️</span>
            <span className="text-xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
              VAPT-Copilot
            </span>
          </Link>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 py-6 px-3">
          <p className="px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">
            Platform
          </p>

          <Link
            href="/dashboard"
            className={isActive("/dashboard") && pathname === "/dashboard" ? `${navLink} ${navLinkActive}` : navLink}
          >
            <span>📊</span>
            <span>Dashboard</span>
          </Link>

          <Link
            href="/scanning"
            className={isActive("/scanning") ? `${navLink} ${navLinkActive}` : navLink}
          >
            <span>📡</span>
            <span>Auto-Pentest</span>
          </Link>

          <Link
            href="/quick-scan"
            className={isActive("/quick-scan") ? `${navLink} ${navLinkActive}` : navLink}
          >
            <span>⚡</span>
            <span>Quick Scan</span>
          </Link>

          <Link
            href="/recon"
            className={isActive("/recon") ? `${navLink} ${navLinkActive}` : navLink}
          >
            <span>🕵️</span>
            <span>Reconnaissance</span>
          </Link>

          <Link
            href="/exploitation"
            className={isActive("/exploitation") ? `${navLink} ${navLinkActive}` : navLink}
          >
            <span>🧨</span>
            <span>Exploitation</span>
          </Link>

          <Link
            href="/monitor"
            className={isActive("/monitor") ? `${navLink} ${navLinkActive}` : navLink}
          >
            <span>📈</span>
            <span>Monitor</span>
          </Link>

          <Link
            href="/ai-analysis"
            className={isActive("/ai-analysis") ? `${navLink} ${navLinkActive}` : navLink}
          >
            <span>🧠</span>
            <span>AI Analysis Engine</span>
          </Link>

          <p className="px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4 mt-8">
            Sentinel AGI
          </p>

          <Link
            href="/agents"
            className={isActive("/agents") ? `${navLink} ${navLinkActive}` : navLink}
          >
            <span>💻</span>
            <span>Agents</span>
          </Link>

          {isAdmin && (
            <Link
              href="/admin"
              className={isActive("/admin") ? `${navLink} ${navLinkActive}` : navLink}
            >
              <span>🛡️</span>
              <span>Admin</span>
            </Link>
          )}

          <p className="px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4 mt-8">
            Settings
          </p>

          <Link
            href="/dashboard/settings"
            className={isActive("/dashboard/settings") ? `${navLink} ${navLinkActive}` : navLink}
          >
            <span>⚙️</span>
            <span>Settings</span>
          </Link>
        </div>

        {/* User Profile Footer */}
        <div className="p-4 border-t border-gray-800 bg-gray-900/50">
          <div className="flex items-center space-x-3 mb-3 px-2">
            <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold">
              {user.email?.[0]?.toUpperCase() ?? "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">
                {user.displayName ?? "User"}
              </p>
              <p className="text-xs text-gray-500 truncate">
                {user.email}
              </p>
            </div>
          </div>
          <button
            onClick={() => signOut().then(() => (window.location.href = "/"))}
            className="w-full flex items-center justify-center space-x-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-red-400 rounded-lg transition-colors text-sm"
          >
            <span>🚪</span>
            <span>Logout</span>
          </button>
        </div>
      </div>
    </nav>
  )
}
