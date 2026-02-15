import { Queue, Worker, Job, QueueOptions } from "bullmq"
import { Redis } from "ioredis"
import { v4 as uuidv4 } from "uuid"
import { adminDb } from "@/lib/firebase-admin"

// Redis connection
const redisConnection = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  lazyConnect: true, // Don't connect immediately during build
})

// Prevent unhandled error crashes during build/dev if Redis is down
redisConnection.on("error", (err) => {
  // Only log if not in build mode to reduce noise, or just warn
  if (process.env.NODE_ENV !== "production") {
    console.warn("Redis connection error (non-fatal):", err.message)
  }
})

// Scan job types
export type ScanJobType =
  | "vulnerability_scan"
  | "port_scan"
  | "web_app_scan"
  | "api_scan"
  | "compliance_scan"
  | "penetration_test"

export type ScanJobPriority = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export interface ScanJobData {
  jobId: string
  tenantId: string
  targetId: string
  userId: string | null
  apiTokenId: string | null
  jobType: ScanJobType
  configuration: {
    target: string
    targetType: "domain" | "ip" | "webapp" | "api"
    scanModules: string[]
    depth?: number
    timeout?: number
    threads?: number
    customHeaders?: Record<string, string>
    authentication?: {
      type: "bearer" | "basic" | "api_key"
      credentials: string
    }
    excludePaths?: string[]
    scope?: "strict" | "children" | "domain"
  }
  priority: ScanJobPriority
  sandboxConfig: {
    cpuLimit: number // millicores
    memoryLimit: number // MB
    storageLimit: number // MB
    networkEnabled: boolean
    maxDuration: number // seconds
  }
}

// Queue configuration with priority support
const queueOptions: QueueOptions = {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 5000,
    },
    removeOnComplete: {
      count: 1000,
      age: 86400, // 24 hours
    },
    removeOnFail: {
      count: 500,
      age: 604800, // 7 days
    },
  },
}

// Main scan queue
export const scanQueue = new Queue<ScanJobData>("scan-jobs", queueOptions)

// Dead letter queue for failed jobs
export const deadLetterQueue = new Queue("scan-jobs-dead-letter", queueOptions)

// Job scheduling service
export class ScanJobScheduler {
  static async scheduleScan(
    tenantId: string,
    targetId: string,
    jobType: ScanJobType,
    configuration: ScanJobData["configuration"],
    userId?: string,
    apiTokenId?: string,
    priority: ScanJobPriority = 5
  ): Promise<string> {
    // Check tenant quotas
    const canSchedule = await this.checkTenantQuota(tenantId)
    if (!canSchedule) {
      throw new Error("Scan quota exceeded. Upgrade your plan or wait for quota reset.")
    }

    // Check concurrent scan limits
    const concurrentScans = await this.getConcurrentScans(tenantId)
    const maxConcurrent = await this.getMaxConcurrentScans(tenantId)

    if (concurrentScans >= maxConcurrent) {
      throw new Error(`Maximum concurrent scans (${maxConcurrent}) reached. Please wait for existing scans to complete.`)
    }

    // Get tenant-specific sandbox config
    const sandboxConfig = await this.getSandboxConfig(tenantId, jobType)

    const jobId = uuidv4()
    const jobData: ScanJobData = {
      jobId,
      tenantId,
      targetId,
      userId: userId || null,
      apiTokenId: apiTokenId || null,
      jobType,
      configuration,
      priority,
      sandboxConfig,
    }

    // Add to queue with priority
    const job = await scanQueue.add(jobId, jobData, {
      priority: priority,
      jobId,
    })

    // Create job record in Firestore
    await adminDb().collection("scan_jobs").doc(jobId).set({
      id: jobId,
      tenantId,
      targetId,
      userId: userId || null,
      apiTokenId: apiTokenId || null,
      jobType,
      configuration,
      status: "queued",
      priority,
      queuedAt: new Date(),
      sandboxConfig,
      progressPercent: 0,
      retryCount: 0,
      maxRetries: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    // Log audit event
    await this.logAuditEvent(tenantId, userId || null, "scan_scheduled", {
      jobId,
      targetId,
      jobType,
    })

    return jobId
  }

  static async cancelScan(tenantId: string, jobId: string, userId: string): Promise<boolean> {
    const job = await scanQueue.getJob(jobId)
    if (!job) return false

    // Verify tenant ownership
    const jobData = job.data as ScanJobData
    if (jobData.tenantId !== tenantId) {
      throw new Error("Unauthorized: Cannot cancel job from another tenant")
    }

    // Remove from queue if not started
    await job.remove()

    // Update Firestore record
    await adminDb().collection("scan_jobs").doc(jobId).update({
      status: "cancelled",
      cancelledAt: new Date(),
      cancelledBy: userId,
      updatedAt: new Date(),
    })

    // If running, signal worker to stop
    await redisConnection.publish(`scan:cancel:${jobId}`, "cancel")

    return true
  }

  static async pauseScan(tenantId: string, jobId: string): Promise<boolean> {
    const jobRef = adminDb().collection("scan_jobs").doc(jobId)
    const jobDoc = await jobRef.get()

    if (!jobDoc.exists) return false

    const data = jobDoc.data()
    if (data?.tenantId !== tenantId) {
      throw new Error("Unauthorized")
    }

    await jobRef.update({
      status: "paused",
      pausedAt: new Date(),
      updatedAt: new Date(),
    })

    await redisConnection.publish(`scan:pause:${jobId}`, "pause")
    return true
  }

  static async resumeScan(tenantId: string, jobId: string): Promise<boolean> {
    const jobRef = adminDb().collection("scan_jobs").doc(jobId)
    const jobDoc = await jobRef.get()

    if (!jobDoc.exists) return false

    const data = jobDoc.data()
    if (data?.tenantId !== tenantId) {
      throw new Error("Unauthorized")
    }

    await jobRef.update({
      status: "running",
      resumedAt: new Date(),
      updatedAt: new Date(),
    })

    await redisConnection.publish(`scan:resume:${jobId}`, "resume")
    return true
  }

  static async getJobStatus(jobId: string, tenantId: string) {
    const jobRef = adminDb().collection("scan_jobs").doc(jobId)
    const jobDoc = await jobRef.get()

    if (!jobDoc.exists) return null

    const data = jobDoc.data()
    if (data?.tenantId !== tenantId) {
      throw new Error("Unauthorized")
    }

    return {
      id: jobId,
      status: data.status,
      progress: data.progressPercent,
      currentStage: data.currentStage,
      stageProgress: data.stageProgress,
      startedAt: data.startedAt?.toDate(),
      completedAt: data.completedAt?.toDate(),
      estimatedCompletion: data.estimatedCompletion?.toDate(),
      findings: {
        total: data.findingsCount || 0,
        critical: data.criticalCount || 0,
        high: data.highCount || 0,
        medium: data.mediumCount || 0,
        low: data.lowCount || 0,
      },
    }
  }

  static async streamJobLogs(jobId: string, tenantId: string, callback: (log: string) => void): Promise<() => void> {
    const subscriber = new Redis(process.env.REDIS_URL || "redis://localhost:6379")

    subscriber.subscribe(`scan:logs:${jobId}`)
    subscriber.on("message", (_channel: string, message: string) => {
      callback(message)
    })

    return () => {
      subscriber.unsubscribe(`scan:logs:${jobId}`)
      subscriber.disconnect()
    }
  }

  private static async checkTenantQuota(tenantId: string): Promise<boolean> {
    const now = new Date()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

    const snapshot = await adminDb()
      .collection("scan_jobs")
      .where("tenantId", "==", tenantId)
      .where("createdAt", ">=", startOfMonth)
      .count()
      .get()

    const scansUsed = snapshot.data().count

    const tenantDoc = await adminDb().collection("tenants").doc(tenantId).get()
    const maxScans = tenantDoc.data()?.maxScansPerMonth || 10

    return scansUsed < maxScans
  }

  private static async getConcurrentScans(tenantId: string): Promise<number> {
    const snapshot = await adminDb()
      .collection("scan_jobs")
      .where("tenantId", "==", tenantId)
      .where("status", "in", ["queued", "running"])
      .count()
      .get()

    return snapshot.data().count
  }

  private static async getMaxConcurrentScans(tenantId: string): Promise<number> {
    const tenantDoc = await adminDb().collection("tenants").doc(tenantId).get()
    return tenantDoc.data()?.maxConcurrentScans || 1
  }

  private static async getSandboxConfig(tenantId: string, jobType: ScanJobType) {
    const tenantDoc = await adminDb().collection("tenants").doc(tenantId).get()
    const tier = tenantDoc.data()?.tier || "free"

    // Sandbox resource limits based on subscription tier
    const configs: Record<string, Record<ScanJobType, any>> = {
      free: {
        vulnerability_scan: { cpuLimit: 500, memoryLimit: 512, storageLimit: 1024, networkEnabled: false, maxDuration: 1800 },
        port_scan: { cpuLimit: 250, memoryLimit: 256, storageLimit: 512, networkEnabled: true, maxDuration: 600 },
        web_app_scan: { cpuLimit: 500, memoryLimit: 512, storageLimit: 1024, networkEnabled: false, maxDuration: 1800 },
        api_scan: { cpuLimit: 500, memoryLimit: 512, storageLimit: 1024, networkEnabled: false, maxDuration: 1800 },
        compliance_scan: { cpuLimit: 250, memoryLimit: 256, storageLimit: 512, networkEnabled: false, maxDuration: 900 },
        penetration_test: { cpuLimit: 0, memoryLimit: 0, storageLimit: 0, networkEnabled: false, maxDuration: 0 }, // Not available
      },
      pro: {
        vulnerability_scan: { cpuLimit: 1000, memoryLimit: 1024, storageLimit: 2048, networkEnabled: true, maxDuration: 3600 },
        port_scan: { cpuLimit: 500, memoryLimit: 512, storageLimit: 1024, networkEnabled: true, maxDuration: 1800 },
        web_app_scan: { cpuLimit: 1000, memoryLimit: 1024, storageLimit: 2048, networkEnabled: true, maxDuration: 3600 },
        api_scan: { cpuLimit: 1000, memoryLimit: 1024, storageLimit: 2048, networkEnabled: true, maxDuration: 3600 },
        compliance_scan: { cpuLimit: 1000, memoryLimit: 1024, storageLimit: 2048, networkEnabled: true, maxDuration: 3600 },
        penetration_test: { cpuLimit: 1000, memoryLimit: 1024, storageLimit: 2048, networkEnabled: true, maxDuration: 3600 },
      },
      enterprise: {
        vulnerability_scan: { cpuLimit: 2000, memoryLimit: 2048, storageLimit: 4096, networkEnabled: true, maxDuration: 7200 },
        port_scan: { cpuLimit: 1000, memoryLimit: 1024, storageLimit: 2048, networkEnabled: true, maxDuration: 3600 },
        web_app_scan: { cpuLimit: 2000, memoryLimit: 2048, storageLimit: 4096, networkEnabled: true, maxDuration: 7200 },
        api_scan: { cpuLimit: 2000, memoryLimit: 2048, storageLimit: 4096, networkEnabled: true, maxDuration: 7200 },
        compliance_scan: { cpuLimit: 2000, memoryLimit: 2048, storageLimit: 4096, networkEnabled: true, maxDuration: 7200 },
        penetration_test: { cpuLimit: 2000, memoryLimit: 2048, storageLimit: 4096, networkEnabled: true, maxDuration: 7200 },
      },
    }

    return configs[tier]?.[jobType] || configs.free.vulnerability_scan
  }

  private static async logAuditEvent(
    tenantId: string,
    userId: string | null,
    action: string,
    details: Record<string, any>
  ) {
    await adminDb().collection("audit_logs").add({
      tenantId,
      actorId: userId,
      actorType: userId ? "user" : "system",
      eventCategory: "scan",
      eventAction: action,
      resourceType: "scan_job",
      resourceId: details.jobId,
      metadata: details,
      createdAt: new Date(),
    })
  }
}

// Worker auto-scaling based on queue depth
export class WorkerAutoscaler {
  private static readonly MIN_WORKERS = 2
  private static readonly MAX_WORKERS = 50
  private static readonly JOBS_PER_WORKER = 10

  static async evaluateScaling(): Promise<{ desiredWorkers: number; currentWorkers: number }> {
    // Get queue stats
    const [waiting, active, delayed] = await Promise.all([
      scanQueue.getWaitingCount(),
      scanQueue.getActiveCount(),
      scanQueue.getDelayedCount(),
    ])

    const totalPending = waiting + delayed
    const currentWorkers = await this.getCurrentWorkerCount()

    // Calculate desired workers based on queue depth
    let desiredWorkers = Math.ceil(totalPending / this.JOBS_PER_WORKER)
    desiredWorkers = Math.max(this.MIN_WORKERS, desiredWorkers)
    desiredWorkers = Math.min(this.MAX_WORKERS, desiredWorkers)

    // If there are active jobs, ensure minimum workers
    if (active > 0 && desiredWorkers < this.MIN_WORKERS) {
      desiredWorkers = this.MIN_WORKERS
    }

    return { desiredWorkers, currentWorkers }
  }

  private static async getCurrentWorkerCount(): Promise<number> {
    // This would integrate with Kubernetes API to get actual pod count
    // For now, return a mock value
    const info = await redisConnection.get("worker:count")
    return parseInt(info || "2", 10)
  }

  static async scaleWorkers(desiredCount: number): Promise<void> {
    // This would call Kubernetes API to scale deployment
    console.log(`[Autoscaler] Scaling workers to ${desiredCount}`)
    await redisConnection.set("worker:desired_count", desiredCount)

    // Emit scaling event for monitoring
    await redisConnection.publish("worker:scale", JSON.stringify({
      desired: desiredCount,
      timestamp: new Date().toISOString(),
    }))
  }
}

// Export queue metrics
export async function getQueueMetrics() {
  const [waiting, active, completed, failed, delayed] = await Promise.all([
    scanQueue.getWaitingCount(),
    scanQueue.getActiveCount(),
    scanQueue.getCompletedCount(),
    scanQueue.getFailedCount(),
    scanQueue.getDelayedCount(),
  ])

  return {
    waiting,
    active,
    completed,
    failed,
    delayed,
    total: waiting + active + delayed,
  }
}
