import { NextRequest, NextResponse } from "next/server"
import { adminDb } from "@/lib/firebase-admin"
import { TenantContext, withTenantContext, requireRole } from "@/lib/tenant-isolation"

// Admin dashboard API routes

// Get platform overview stats
export const GET = withTenantContext(
  requireRole(["super_admin"])(
    async (req: NextRequest, context: TenantContext) => {
      try {
        // Get tenant statistics
        const tenantsSnapshot = await adminDb().collection("tenants").get()
        
        let activeTenants = 0
        let trialTenants = 0
        let suspendedTenants = 0
        let totalRevenueMRR = 0
        
        const tierCounts = { free: 0, pro: 0, enterprise: 0 }
        
        tenantsSnapshot.docs.forEach((doc) => {
          const data = doc.data()
          
          if (data.status === "active") activeTenants++
          if (data.status === "trial") trialTenants++
          if (data.status === "suspended") suspendedTenants++
          
          tierCounts[data.tier as keyof typeof tierCounts]++
          
          // Calculate MRR (simplified)
          if (data.tier === "pro") totalRevenueMRR += 99
          if (data.tier === "enterprise") totalRevenueMRR += 499
        })
        
        // Get scan statistics (last 30 days)
        const thirtyDaysAgo = new Date()
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
        
        const scansSnapshot = await adminDb()
          .collection("scan_jobs")
          .where("createdAt", ">=", thirtyDaysAgo)
          .get()
        
        let scansCompleted = 0
        let scansFailed = 0
        let scansRunning = 0
        
        scansSnapshot.docs.forEach((doc) => {
          const status = doc.data().status
          if (status === "completed") scansCompleted++
          if (status === "failed") scansFailed++
          if (status === "running") scansRunning++
        })
        
        // Get user statistics
        const usersSnapshot = await adminDb().collection("users").get()
        const totalUsers = usersSnapshot.size
        
        // Get recent security events
        const securityEventsSnapshot = await adminDb()
          .collection("audit_logs")
          .where("eventCategory", "in", ["auth", "security"])
          .where("severity", "in", ["error", "critical"])
          .orderBy("createdAt", "desc")
          .limit(10)
          .get()
        
        const securityEvents = securityEventsSnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
          createdAt: doc.data().createdAt?.toDate(),
        }))
        
        return NextResponse.json({
          overview: {
            totalTenants: tenantsSnapshot.size,
            activeTenants,
            trialTenants,
            suspendedTenants,
            totalUsers,
            mrr: totalRevenueMRR,
          },
          tierDistribution: tierCounts,
          scanStats: {
            completed: scansCompleted,
            failed: scansFailed,
            running: scansRunning,
            total: scansCompleted + scansFailed + scansRunning,
          },
          securityEvents,
        })
      } catch (error: any) {
        console.error("Admin stats error:", error)
        return NextResponse.json(
          { error: "Failed to fetch admin statistics" },
          { status: 500 }
        )
      }
    }
  )
)
