"use client"

import { useState } from "react"
import Link from "next/link"
import { useAuth } from "@/lib/auth-context"

export default function Dashboard() {
  const { user, userProfile, loading } = useAuth()
  const [activeScans] = useState<string[]>([])
  const [recentScans] = useState([
    { id: 1, tool: "Subfinder", target: "example.com", status: "completed", timestamp: "2024-01-15 14:30:00", findings: 15 },
    { id: 2, tool: "Nuclei", target: "https://example.com", status: "completed", timestamp: "2024-01-15 14:25:00", findings: 3 },
    { id: 3, tool: "Naabu", target: "example.com", status: "running", timestamp: "2024-01-15 14:35:00", findings: 0 },
  ])

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-gray-400">Loading...</div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-500 text-6xl mb-4">🔒</div>
          <h2 className="text-2xl font-bold text-white mb-4">Access Denied</h2>
          <p className="text-gray-400 mb-6">Please login to access the dashboard</p>
          <Link href="/" className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg inline-block">
            Go to Login
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">

      <main className="max-w-7xl mx-auto py-6 px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">Welcome back! 👋</h1>
          <p className="text-gray-400">Ready to hunt some bugs? Your security toolkit awaits.</p>
          <p className="text-gray-500 text-sm mt-1">
            Plan: <span className="capitalize text-gray-400">{userProfile?.subscription?.plan ?? "free"}</span>
            {" · "}
            <Link href="/dashboard/settings" className="text-blue-400 hover:text-blue-300">Settings</Link>
          </p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-gradient-to-r from-green-600 to-green-700 rounded-lg p-6 text-white">
            <div className="flex items-center">
              <span className="text-2xl mr-4">📡</span>
              <div>
                <p className="text-sm opacity-75">Vulnerability Scans</p>
                <p className="text-2xl font-bold">12</p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-r from-red-600 to-red-700 rounded-lg p-6 text-white">
            <div className="flex items-center">
              <span className="text-2xl mr-4">🎯</span>
              <div>
                <p className="text-sm opacity-75">Exploitation Tests</p>
                <p className="text-2xl font-bold">8</p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-r from-purple-600 to-purple-700 rounded-lg p-6 text-white">
            <div className="flex items-center">
              <span className="text-2xl mr-4">🏃</span>
              <div>
                <p className="text-sm opacity-75">Active Scans</p>
                <p className="text-2xl font-bold">{activeScans.length}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <a href="/quick-scan" className="tool-card hover:bg-gray-700 transition-colors bg-gray-800 rounded-lg p-6 border border-blue-500/20">
            <div className="text-center">
              <span className="text-4xl mb-4 block">⚡</span>
              <h3 className="text-lg font-semibold mb-2">Quick Scan</h3>
              <p className="text-gray-400">Point-and-click online vulnerability scanner</p>
            </div>
          </a>

          <a href="/scanning" className="tool-card hover:bg-gray-700 transition-colors bg-gray-800 rounded-lg p-6">
            <div className="text-center">
              <span className="text-4xl mb-4 block">📡</span>
              <h3 className="text-lg font-semibold mb-2">Auto-Pentest</h3>
              <p className="text-gray-400">Run agentless scans from our cloud infrastructure</p>
            </div>
          </a>

          <a href="/agents" className="tool-card hover:bg-gray-700 transition-colors bg-gray-800 rounded-lg p-6 border border-purple-500/20">
            <div className="text-center">
              <span className="text-4xl mb-4 block">💻</span>
              <h3 className="text-lg font-semibold mb-2">Deploy Agents</h3>
              <p className="text-gray-400">Real-time monitoring for your servers and apps</p>
            </div>
          </a>
        </div>

        {/* Recent Scans */}
        <div className="bg-gray-800 rounded-lg p-6">
          <h2 className="text-xl font-bold mb-4 flex items-center">
            <span className="mr-2">📈</span>
            Recent Scans
          </h2>
          {recentScans.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="text-left py-2">Tool</th>
                    <th className="text-left py-2">Target</th>
                    <th className="text-left py-2">Status</th>
                    <th className="text-left py-2">Findings</th>
                    <th className="text-left py-2">Time</th>
                    <th className="text-left py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {recentScans.map((scan) => (
                    <tr key={scan.id} className="border-b border-gray-700">
                      <td className="py-2 font-medium">{scan.tool}</td>
                      <td className="py-2 text-gray-400">{scan.target}</td>
                      <td className="py-2">
                        {scan.status === "completed" ? (
                          <span className="bg-green-600 text-xs px-2 py-1 rounded">Completed</span>
                        ) : scan.status === "running" ? (
                          <span className="bg-yellow-600 text-xs px-2 py-1 rounded">Running</span>
                        ) : (
                          <span className="bg-red-600 text-xs px-2 py-1 rounded">Error</span>
                        )}
                      </td>
                      <td className="py-2">
                        <span className="text-blue-400 font-semibold">{scan.findings}</span>
                      </td>
                      <td className="py-2 text-gray-400">{scan.timestamp}</td>
                      <td className="py-2">
                        <button type="button" className="text-blue-400 hover:text-blue-300 mr-2">👁️</button>
                        <button type="button" className="text-green-400 hover:text-green-300">📥</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-gray-400">No recent scans found. Start your first scan from the tools menu.</p>
          )}
        </div>
      </main >

      <style jsx>{`
        .tool-card {
          @apply transition-all duration-300 hover:transform hover:-translate-y-1 hover:shadow-xl;
        }
      `}</style>
    </div >
  )
}
