"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { useAuth } from "@/lib/auth-context"
import { auth } from "@/lib/firebase"
import type { UserRole, SubscriptionPlan, SubscriptionStatus } from "@/lib/types"

type UserRow = {
  uid: string
  email: string | null
  displayName: string | null
  photoURL: string | null
  role: UserRole
  subscription: {
    plan: SubscriptionPlan
    status: SubscriptionStatus
    currentPeriodEnd: string | null
    stripeCustomerId?: string | null
  }
  twoFactorEnabled: boolean
  createdAt: unknown
  updatedAt: unknown
}

export default function AdminPage() {
  const { user, userProfile, loading } = useAuth()
  const [users, setUsers] = useState<UserRow[]>([])
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [loadingUsers, setLoadingUsers] = useState(true)

  const [createEmail, setCreateEmail] = useState("")
  const [createPassword, setCreatePassword] = useState("")
  const [createRole, setCreateRole] = useState<UserRole>("user")
  const [createSubmitting, setCreateSubmitting] = useState(false)
  const [createMessage, setCreateMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)

  const [editingUid, setEditingUid] = useState<string | null>(null)
  const [editRole, setEditRole] = useState<UserRole>("user")
  const [editPlan, setEditPlan] = useState<SubscriptionPlan>("free")
  const [editStatus, setEditStatus] = useState<SubscriptionStatus>("active")
  const [editSaving, setEditSaving] = useState(false)

  const isSuperAdmin = user?.email === "teslagreat101@gmail.com"
  const isAdmin = isSuperAdmin // Strictly restrict to the specified email as requested

  const fetchUsers = useCallback(async () => {
    const currentUser = auth?.currentUser
    if (!currentUser) return
    try {
      const token = await currentUser.getIdToken()
      const res = await fetch("/api/admin/users", { headers: { Authorization: `Bearer ${token}` } })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error ?? "Failed to load users")
      }
      const data = await res.json()
      setUsers(data.users ?? [])
      setFetchError(null)
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : "Failed to load users")
      setUsers([])
    } finally {
      setLoadingUsers(false)
    }
  }, [])

  useEffect(() => {
    if (!user || !isAdmin) {
      setLoadingUsers(false)
      return
    }
    fetchUsers()
  }, [user, isAdmin, fetchUsers])

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateMessage(null)
    if (!createEmail.trim() || !createPassword) {
      setCreateMessage({ type: "error", text: "Email and password required." })
      return
    }
    if (createPassword.length < 6) {
      setCreateMessage({ type: "error", text: "Password must be at least 6 characters." })
      return
    }
    const currentUser = auth?.currentUser
    if (!currentUser) return
    setCreateSubmitting(true)
    try {
      const token = await currentUser.getIdToken()
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ email: createEmail.trim(), password: createPassword, role: createRole }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Failed to create user")
      setCreateMessage({ type: "success", text: `User ${data.email} created.` })
      setCreateEmail("")
      setCreatePassword("")
      setCreateRole("user")
      fetchUsers()
    } catch (err) {
      setCreateMessage({ type: "error", text: err instanceof Error ? err.message : "Failed to create user." })
    } finally {
      setCreateSubmitting(false)
    }
  }

  const handleSaveEdit = async () => {
    if (!editingUid) return
    const currentUser = auth?.currentUser
    if (!currentUser) return
    setEditSaving(true)
    try {
      const token = await currentUser.getIdToken()
      const res = await fetch(`/api/admin/users/${editingUid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          role: editRole,
          subscription: { plan: editPlan, status: editStatus },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Failed to update user")
      setEditingUid(null)
      fetchUsers()
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update user")
    } finally {
      setEditSaving(false)
    }
  }

  const startEdit = (u: UserRow) => {
    setEditingUid(u.uid)
    setEditRole(u.role)
    setEditPlan(u.subscription?.plan ?? "free")
    setEditStatus(u.subscription?.status ?? "active")
  }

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
          <p className="text-gray-400 mb-6">Please sign in to access the admin dashboard.</p>
          <Link href="/" className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg inline-block">
            Go to Login
          </Link>
        </div>
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-500 text-6xl mb-4">🛡️</div>
          <h2 className="text-2xl font-bold text-white mb-4">Superadmin Only</h2>
          <p className="text-gray-400 mb-6">Unauthorized Access. Only teslagreat101@gmail.com can access the admin dashboard.</p>
          <Link href="/dashboard" className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg inline-block">
            Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-transparent text-white">
      <main className="max-w-7xl mx-auto py-8 px-4">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white mb-2">Administrator Dashboard</h1>
            <p className="text-gray-400">Manage users, roles, and subscriptions.</p>
          </div>
          {isSuperAdmin && (
            <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-amber-900/50 text-amber-300 border border-amber-700">
              Super Administrator
            </span>
          )}
        </div>

        {isSuperAdmin && (
          <section className="bg-gray-800 rounded-xl border border-gray-700 p-6 mb-8">
            <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
              <span>➕</span> Create user
            </h2>
            <form onSubmit={handleCreateUser} className="flex flex-wrap items-end gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Email</label>
                <input
                  type="email"
                  value={createEmail}
                  onChange={(e) => setCreateEmail(e.target.value)}
                  className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white w-56 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="user@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Password</label>
                <input
                  type="password"
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  minLength={6}
                  className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white w-48 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="••••••••"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Role</label>
                <select
                  value={createRole}
                  onChange={(e) => setCreateRole(e.target.value as UserRole)}
                  className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={createSubmitting}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-2 px-4 rounded-lg"
              >
                {createSubmitting ? "Creating..." : "Create user"}
              </button>
              {createMessage && (
                <p className={createMessage.type === "success" ? "text-green-400 text-sm" : "text-red-400 text-sm"}>
                  {createMessage.text}
                </p>
              )}
            </form>
          </section>
        )}

        <section className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-700">
            <h2 className="text-xl font-semibold text-white flex items-center gap-2">
              <span>👥</span> Users
            </h2>
            <p className="text-gray-400 text-sm mt-1">Manage roles and subscriptions for all users.</p>
          </div>
          {loadingUsers ? (
            <div className="p-8 text-center text-gray-400">Loading users...</div>
          ) : fetchError ? (
            <div className="p-8 text-center text-red-400">{fetchError}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-700 bg-gray-800/80">
                    <th className="text-left py-3 px-4 font-medium text-gray-300">User</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-300">Role</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-300">Plan</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-300">Status</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-300">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.uid} className="border-b border-gray-700 hover:bg-gray-700/30">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-gray-600 flex items-center justify-center text-xs overflow-hidden shrink-0">
                            {u.photoURL ? (
                              <img src={u.photoURL} alt="" className="w-full h-full object-cover" />
                            ) : (
                              (u.email ?? u.displayName)?.[0]?.toUpperCase() ?? "?"
                            )}
                          </div>
                          <div>
                            <p className="font-medium text-white truncate max-w-[200px]">{u.displayName || u.email || u.uid}</p>
                            <p className="text-gray-500 text-xs truncate max-w-[200px]">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {editingUid === u.uid ? (
                          <select
                            value={editRole}
                            onChange={(e) => setEditRole(e.target.value as UserRole)}
                            className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-white text-xs"
                          >
                            <option value="user">User</option>
                            <option value="admin">Admin</option>
                            {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                          </select>
                        ) : (
                          <span className={`px-2 py-1 rounded text-xs font-medium ${u.role === "super_admin" ? "bg-amber-900/50 text-amber-300" :
                            u.role === "admin" ? "bg-blue-900/50 text-blue-300" :
                              "bg-gray-600 text-gray-300"
                            }`}>
                            {u.role}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {editingUid === u.uid ? (
                          <select
                            value={editPlan}
                            onChange={(e) => setEditPlan(e.target.value as SubscriptionPlan)}
                            className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-white text-xs"
                          >
                            <option value="free">Free</option>
                            <option value="pro">Pro</option>
                            <option value="enterprise">Enterprise</option>
                          </select>
                        ) : (
                          <span className="capitalize text-gray-300">{u.subscription?.plan ?? "free"}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {editingUid === u.uid ? (
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value as SubscriptionStatus)}
                            className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-white text-xs"
                          >
                            <option value="active">Active</option>
                            <option value="canceled">Canceled</option>
                            <option value="past_due">Past due</option>
                            <option value="trialing">Trialing</option>
                            <option value="none">None</option>
                          </select>
                        ) : (
                          <span className="capitalize text-gray-400">{u.subscription?.status ?? "active"}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {editingUid === u.uid ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={handleSaveEdit}
                              disabled={editSaving}
                              className="text-blue-400 hover:text-blue-300 text-sm font-medium disabled:opacity-50"
                            >
                              {editSaving ? "Saving..." : "Save"}
                            </button>
                            <button
                              onClick={() => setEditingUid(null)}
                              className="text-gray-400 hover:text-white text-sm"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => startEdit(u)}
                            className="text-blue-400 hover:text-blue-300 text-sm font-medium"
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
