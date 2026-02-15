import { NextRequest, NextResponse } from "next/server"
import { adminDb, verifyIdTokenAndGetUid } from "@/lib/firebase-admin"
import { headers } from "next/headers"

export type TenantContext = {
  tenantId: string
  userId: string | null
  apiTokenId: string | null
  role: "super_admin" | "admin" | "member" | "viewer" | null
  subscription: {
    tier: "free" | "pro" | "enterprise"
    status: "active" | "canceled" | "past_due" | "trialing" | "none"
    expiresAt: Date | null
  }
  permissions: {
    canScan: boolean
    canExport: boolean
    canIntegrate: boolean
    maxScansPerMonth: number
    maxScanDuration: number
    maxConcurrentScans: number
  }
  quotas: {
    scansUsedThisMonth: number
    scansRemaining: number
    storageUsedBytes: number
    storageLimitBytes: number
  }
  security: {
    mfaRequired: boolean
    allowedIPs: string[] | null
  }
}

export type ApiTokenContext = {
  tokenId: string
  tenantId: string
  scopes: string[]
  permissions: Record<string, boolean>
  expiresAt: Date | null
}

export class TenantIsolation {
  private static async getUserFromFirebase(uid: string): Promise<{
    tenantId: string
    role: string
    subscription: any
  } | null> {
    const userDoc = await adminDb().collection("users").doc(uid).get()
    if (!userDoc.exists) return null
    
    const data = userDoc.data()
    return {
      tenantId: data?.tenantId,
      role: data?.role || "member",
      subscription: data?.subscription || { tier: "free", status: "active" }
    }
  }

  private static async validateAPIToken(token: string): Promise<ApiTokenContext | null> {
    // Token format: vapt_xxxxxxxxxxxxxxxx
    if (!token.startsWith("vapt_")) return null
    
    const tokenHash = await this.hashToken(token)
    const prefix = token.slice(5, 13) // First 8 chars after prefix
    
    const snapshot = await adminDb()
      .collection("api_tokens")
      .where("tokenHash", "==", tokenHash)
      .where("tokenPrefix", "==", prefix)
      .where("revokedAt", "==", null)
      .limit(1)
      .get()
    
    if (snapshot.empty) return null
    
    const doc = snapshot.docs[0]
    const data = doc.data()
    
    // Check expiration
    if (data.expiresAt?.toDate() < new Date()) return null
    
    // Update usage
    const requestHeaders = await headers()
    await doc.ref.update({
      lastUsedAt: new Date(),
      lastUsedIp: requestHeaders.get("x-forwarded-for") || "unknown",
      usageCount: (data.usageCount || 0) + 1
    })
    
    return {
      tokenId: doc.id,
      tenantId: data.tenantId,
      scopes: data.scopes || [],
      permissions: data.permissions || {},
      expiresAt: data.expiresAt?.toDate() || null
    }
  }

  private static async hashToken(token: string): Promise<string> {
    const encoder = new TextEncoder()
    const data = encoder.encode(token)
    const hashBuffer = await crypto.subtle.digest("SHA-256", data)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("")
  }

  static async resolveContext(req: NextRequest): Promise<TenantContext | null> {
    // Try API token first (for CI/CD integration)
    const apiToken = req.headers.get("x-api-token")
    if (apiToken) {
      const tokenContext = await this.validateAPIToken(apiToken)
      if (tokenContext) {
        return this.buildContextFromToken(tokenContext)
      }
    }

    // Try Firebase auth
    const authHeader = req.headers.get("authorization")
    if (authHeader?.startsWith("Bearer ")) {
      const uid = await verifyIdTokenAndGetUid(authHeader)
      if (uid) {
        return this.buildContextFromUser(uid)
      }
    }

    return null
  }

  private static async buildContextFromToken(tokenContext: ApiTokenContext): Promise<TenantContext> {
    const tenantDoc = await adminDb().collection("tenants").doc(tokenContext.tenantId).get()
    const tenantData = tenantDoc.data()
    
    // Get usage stats
    const usageStats = await this.getUsageStats(tokenContext.tenantId)
    
    return {
      tenantId: tokenContext.tenantId,
      userId: null,
      apiTokenId: tokenContext.tokenId,
      role: null,
      subscription: {
        tier: tenantData?.tier || "free",
        status: tenantData?.subscriptionStatus || "active",
        expiresAt: tenantData?.currentPeriodEnd?.toDate() || null
      },
      permissions: {
        canScan: tokenContext.scopes.includes("scan:write"),
        canExport: tokenContext.scopes.includes("scan:read"),
        canIntegrate: true,
        maxScansPerMonth: tenantData?.maxScansPerMonth || 10,
        maxScanDuration: tenantData?.maxScanDurationMinutes || 30,
        maxConcurrentScans: tenantData?.maxConcurrentScans || 1
      },
      quotas: usageStats,
      security: {
        mfaRequired: false,
        allowedIPs: null
      }
    }
  }

  private static async buildContextFromUser(uid: string): Promise<TenantContext | null> {
    const userData = await this.getUserFromFirebase(uid)
    if (!userData?.tenantId) return null
    
    const tenantDoc = await adminDb().collection("tenants").doc(userData.tenantId).get()
    const tenantData = tenantDoc.data()
    
    // Check IP allowlist for enterprise
    const requestHeaders = await headers()
    const clientIP = requestHeaders.get("x-forwarded-for") || "unknown"
    const allowedIPs = tenantData?.allowedIPRanges || []
    if (allowedIPs.length > 0 && !allowedIPs.includes(clientIP)) {
      throw new Error("Access denied: IP not in allowlist")
    }
    
    // Get usage stats
    const usageStats = await this.getUsageStats(userData.tenantId)
    
    return {
      tenantId: userData.tenantId,
      userId: uid,
      apiTokenId: null,
      role: userData.role as any,
      subscription: {
        tier: userData.subscription?.tier || "free",
        status: userData.subscription?.status || "active",
        expiresAt: userData.subscription?.currentPeriodEnd?.toDate() || null
      },
      permissions: {
        canScan: ["super_admin", "admin", "member"].includes(userData.role),
        canExport: ["super_admin", "admin"].includes(userData.role),
        canIntegrate: userData.subscription?.tier !== "free",
        maxScansPerMonth: tenantData?.maxScansPerMonth || 10,
        maxScanDuration: tenantData?.maxScanDurationMinutes || 30,
        maxConcurrentScans: tenantData?.maxConcurrentScans || 1
      },
      quotas: usageStats,
      security: {
        mfaRequired: tenantData?.mfaRequired || false,
        allowedIPs: allowedIPs.length > 0 ? allowedIPs : null
      }
    }
  }

  private static async getUsageStats(tenantId: string): Promise<TenantContext["quotas"]> {
    const now = new Date()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    
    // Count scans this month
    const scansSnapshot = await adminDb()
      .collection("scan_jobs")
      .where("tenantId", "==", tenantId)
      .where("createdAt", ">=", startOfMonth)
      .count()
      .get()
    
    // Get storage usage
    const storageSnapshot = await adminDb()
      .collection("usage_metering")
      .where("tenantId", "==", tenantId)
      .where("metricType", "==", "storage_bytes")
      .orderBy("meteredAt", "desc")
      .limit(1)
      .get()
    
    const scansUsed = scansSnapshot.data().count
    const maxScans = 10 // Default, would come from tenant config
    const storageUsed = storageSnapshot.empty ? 0 : storageSnapshot.docs[0].data().metricValue
    const storageLimit = 5 * 1024 * 1024 * 1024 // 5GB default
    
    return {
      scansUsedThisMonth: scansUsed,
      scansRemaining: Math.max(0, maxScans - scansUsed),
      storageUsedBytes: Number(storageUsed),
      storageLimitBytes: storageLimit
    }
  }

  static async checkSubscriptionAccess(context: TenantContext, requiredTier: "free" | "pro" | "enterprise"): Promise<boolean> {
    const tierLevels = { free: 0, pro: 1, enterprise: 2 }
    const userLevel = tierLevels[context.subscription.tier]
    const requiredLevel = tierLevels[requiredTier]
    
    // Check subscription status
    if (context.subscription.status === "canceled" || context.subscription.status === "past_due") {
      return false
    }
    
    // Check expiration
    if (context.subscription.expiresAt && context.subscription.expiresAt < new Date()) {
      return false
    }
    
    return userLevel >= requiredLevel
  }

  static async enforceRateLimit(tenantId: string, userId: string | null, action: string): Promise<boolean> {
    const key = `rate_limit:${tenantId}:${userId || "api"}:${action}`
    
    // This would integrate with Redis
    // For now, return true (would be implemented with Redis)
    return true
  }

  static createTenantFilter(tenantId: string) {
    return { tenantId }
  }
}

// Middleware factory for tenant isolation
export function withTenantContext(handler: (req: NextRequest, context: TenantContext) => Promise<NextResponse>) {
  return async (req: NextRequest) => {
    try {
      const context = await TenantIsolation.resolveContext(req)
      
      if (!context) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      }
      
      // Check tenant status
      if (context.subscription.status === "canceled") {
        return NextResponse.json({ error: "Subscription canceled" }, { status: 403 })
      }
      
      // Add tenant context to request headers for downstream use
      const headers = new Headers(req.headers)
      headers.set("x-tenant-id", context.tenantId)
      headers.set("x-user-id", context.userId || "")
      headers.set("x-subscription-tier", context.subscription.tier)
      
      return handler(req, context)
    } catch (error: any) {
      console.error("Tenant context error:", error)
      return NextResponse.json(
        { error: error.message || "Internal server error" },
        { status: 500 }
      )
    }
  }
}

// Subscription enforcement middleware
export function requireSubscription(tier: "free" | "pro" | "enterprise") {
  return (handler: (req: NextRequest, context: TenantContext) => Promise<NextResponse>) => {
    return async (req: NextRequest, context: TenantContext) => {
      const hasAccess = await TenantIsolation.checkSubscriptionAccess(context, tier)
      if (!hasAccess) {
        return NextResponse.json(
          { 
            error: "Subscription required",
            required: tier,
            current: context.subscription.tier,
            upgrade_url: "/settings/billing"
          },
          { status: 403 }
        )
      }
      return handler(req, context)
    }
  }
}

// Role-based access control
export function requireRole(roles: Array<"super_admin" | "admin" | "member" | "viewer">) {
  return (handler: (req: NextRequest, context: TenantContext) => Promise<NextResponse>) => {
    return async (req: NextRequest, context: TenantContext) => {
      if (!context.role || !roles.includes(context.role)) {
        return NextResponse.json(
          { error: "Insufficient permissions" },
          { status: 403 }
        )
      }
      return handler(req, context)
    }
  }
}
