/**
 * Scan Worker Process
 * Processes scan jobs from the queue in isolated Docker containers
 */

import { Worker, Job } from "bullmq"
import { Redis } from "ioredis"
import Docker from "dockerode"
import { adminDb } from "@/lib/firebase-admin"
import { ScanJobData } from "@/lib/scan-queue"

const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379")
const docker = new Docker()

// Worker configuration
const WORKER_ID = process.env.WORKER_ID || `worker-${Date.now()}`
const MAX_CONCURRENT_JOBS = parseInt(process.env.MAX_CONCURRENT_JOBS || "1")

// Docker image for sandboxed scans
const SCANNER_IMAGE = process.env.SCANNER_IMAGE || "vapt-scanner:latest"

// Initialize worker
const worker = new Worker<ScanJobData>(
  "scan-jobs",
  async (job: Job<ScanJobData>) => {
    const jobData = job.data
    
    console.log(`[Worker ${WORKER_ID}] Processing job ${jobData.jobId}`)
    
    try {
      // Update job status
      await updateJobStatus(jobData.jobId, "running", {
        workerId: WORKER_ID,
        startedAt: new Date(),
      })
      
      // Execute scan in sandboxed container
      const result = await executeSandboxedScan(jobData, (progress) => {
        job.updateProgress(progress)
        updateJobProgress(jobData.jobId, progress)
      })
      
      // Store results
      await storeScanResults(jobData, result)
      
      // Update final status
      await updateJobStatus(jobData.jobId, result.success ? "completed" : "failed", {
        completedAt: new Date(),
        ...result,
      })
      
      // Report usage for billing
      await reportUsage(jobData.tenantId, jobData.jobId, result.duration_seconds)
      
      return result
    } catch (error: any) {
      console.error(`[Worker ${WORKER_ID}] Job ${jobData.jobId} failed:`, error)
      
      await updateJobStatus(jobData.jobId, "failed", {
        errorMessage: error.message,
        errorDetails: error.stack,
        failedAt: new Date(),
      })
      
      throw error
    }
  },
  {
    connection: redis,
    concurrency: MAX_CONCURRENT_JOBS,
    limiter: {
      max: 10,
      duration: 60000, // 10 jobs per minute max
    },
  }
)

// Execute scan in isolated Docker container
async function executeSandboxedScan(
  jobData: ScanJobData,
  onProgress: (progress: number) => void
): Promise<any> {
  const { jobId, tenantId, sandboxConfig, configuration } = jobData
  
  // Create container name
  const containerName = `scan-${tenantId.substring(0, 8)}-${jobId.substring(0, 8)}-${Date.now()}`
  
  // Prepare job configuration for container
  const jobConfig = JSON.stringify({
    jobId,
    tenantId,
    configuration,
    sandboxConfig,
  })
  
  // Container resource limits based on subscription tier
  const hostConfig: Docker.HostConfig = {
    Memory: sandboxConfig.memoryLimit * 1024 * 1024, // Convert MB to bytes
    CpuQuota: sandboxConfig.cpuLimit * 1000, // Convert millicores to quota
    CpuPeriod: 100000,
    NetworkMode: sandboxConfig.networkEnabled ? "bridge" : "none",
    ReadonlyRootfs: true,
    Tmpfs: {
      "/scan/tmp": "rw,noexec,nosuid,size=100m",
    },
    Binds: [
      // Read-only volume for scan output
      `${process.env.SCAN_OUTPUT_DIR || "/tmp/scan-output"}:/scan/output:rw`,
    ],
    AutoRemove: true,
    LogConfig: {
      Type: "json-file",
      Config: {
        "max-size": "10m",
        "max-file": "3",
      },
    },
  }
  
  // Security options
  const securityOpts = [
    "no-new-privileges:true",
    "seccomp=unconfined", // Use custom seccomp profile in production
  ]
  
  // Create and start container
  const container = await docker.createContainer({
    Image: SCANNER_IMAGE,
    name: containerName,
    HostConfig: hostConfig,
    Env: [
      `SCAN_JOB_CONFIG=${jobConfig}`,
      `WORKER_ID=${WORKER_ID}`,
      "PYTHONUNBUFFERED=1",
    ],
    Labels: {
      "vapt.jobId": jobId,
      "vapt.tenantId": tenantId,
      "vapt.workerId": WORKER_ID,
    },
    SecurityOpt: securityOpts,
  })
  
  // Set up log streaming
  const logStream = await container.logs({
    follow: true,
    stdout: true,
    stderr: true,
    timestamps: true,
  })
  
  // Stream logs to Redis for real-time UI updates
  logStream.on("data", (chunk: Buffer) => {
    const logLine = chunk.toString("utf8").trim()
    if (logLine) {
      redis.publish(`scan:logs:${jobId}`, logLine)
      
      // Parse progress from log lines
      const progressMatch = logLine.match(/PROGRESS:\s*(\d+)/)
      if (progressMatch) {
        onProgress(parseInt(progressMatch[1], 10))
      }
    }
  })
  
  // Start container
  await container.start()
  
  // Set up cancellation handler
  const cancelSubscriber = new Redis(process.env.REDIS_URL || "redis://localhost:6379")
  cancelSubscriber.subscribe(`scan:cancel:${jobId}`)
  cancelSubscriber.on("message", async () => {
    console.log(`[Worker ${WORKER_ID}] Cancelling job ${jobId}`)
    try {
      await container.stop({ t: 10 })
    } catch (e) {
      // Container may already be stopped
    }
  })
  
  // Wait for container to complete with timeout
  const timeout = sandboxConfig.maxDuration * 1000
  const waitResult = await Promise.race([
    container.wait(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Scan timeout")), timeout)
    ),
  ])
  
  // Cleanup
  cancelSubscriber.unsubscribe()
  cancelSubscriber.disconnect()
  
  // Read scan results from output file
  const outputPath = `${process.env.SCAN_OUTPUT_DIR || "/tmp/scan-output"}/${jobId}_result.json`
  const fs = require("fs")
  
  let result: any = {
    success: waitResult.StatusCode === 0,
    error: waitResult.StatusCode !== 0 ? `Exit code: ${waitResult.StatusCode}` : undefined,
    duration_seconds: 0,
    findings: [],
    evidence: [],
  }
  
  try {
    if (fs.existsSync(outputPath)) {
      const outputData = fs.readFileSync(outputPath, "utf8")
      result = JSON.parse(outputData)
      fs.unlinkSync(outputPath) // Clean up output file
    }
  } catch (e) {
    console.error(`[Worker ${WORKER_ID}] Failed to read scan output:`, e)
    result.error = "Failed to read scan output"
  }
  
  return result
}

// Update job status in Firestore
async function updateJobStatus(
  jobId: string,
  status: string,
  updates: Record<string, any>
) {
  await adminDb().collection("scan_jobs").doc(jobId).update({
    status,
    ...updates,
    updatedAt: new Date(),
  })
}

// Update job progress
async function updateJobProgress(jobId: string, progress: number) {
  await adminDb().collection("scan_jobs").doc(jobId).update({
    progressPercent: progress,
    updatedAt: new Date(),
  })
}

// Store scan results
async function storeScanResults(jobData: ScanJobData, result: any) {
  const { jobId, tenantId } = jobData
  
  // Store findings
  if (result.findings?.length > 0) {
    const batch = adminDb().batch()
    
    for (const finding of result.findings) {
      const findingRef = adminDb().collection("scan_findings").doc()
      batch.set(findingRef, {
        id: findingRef.id,
        tenantId,
        jobId,
        ...finding,
        discoveredAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    }
    
    await batch.commit()
  }
  
  // Create notifications for critical findings
  const criticalCount = result.findings?.filter((f: any) => f.severity === "critical").length || 0
  if (criticalCount > 0) {
    await createCriticalFindingsNotification(tenantId, jobId, criticalCount)
  }
}

// Report usage for billing
async function reportUsage(tenantId: string, jobId: string, durationSeconds: number) {
  const now = new Date()
  const periodStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  
  // Record scan count
  await adminDb().collection("usage_metering").add({
    tenantId,
    meteredAt: now,
    periodStart,
    periodEnd,
    metricType: "scan_count",
    metricValue: 1,
    jobId,
    billable: true,
  })
  
  // Record compute time
  await adminDb().collection("usage_metering").add({
    tenantId,
    meteredAt: now,
    periodStart,
    periodEnd,
    metricType: "compute_seconds",
    metricValue: durationSeconds,
    jobId,
    billable: true,
  })
}

// Create notification for critical findings
async function createCriticalFindingsNotification(
  tenantId: string,
  jobId: string,
  count: number
) {
  // Get tenant admins
  const admins = await adminDb()
    .collection("users")
    .where("tenantId", "==", tenantId)
    .where("role", "in", ["admin", "super_admin"])
    .get()
  
  const batch = adminDb().batch()
  
  admins.docs.forEach((admin) => {
    const notificationRef = adminDb().collection("notifications").doc()
    batch.set(notificationRef, {
      tenantId,
      userId: admin.id,
      type: "finding_critical",
      title: `Critical Findings Detected`,
      message: `${count} critical severity findings detected in scan ${jobId}`,
      relatedJobId: jobId,
      read: false,
      createdAt: new Date(),
    })
  })
  
  await batch.commit()
}

// Worker event handlers
worker.on("completed", (job: Job<ScanJobData>) => {
  console.log(`[Worker ${WORKER_ID}] Job ${job.id} completed`)
})

worker.on("failed", (job: Job<ScanJobData> | undefined, err: Error) => {
  console.error(`[Worker ${WORKER_ID}] Job ${job?.id} failed:`, err)
})

worker.on("error", (err: Error) => {
  console.error(`[Worker ${WORKER_ID}] Worker error:`, err)
})

// Graceful shutdown
process.on("SIGTERM", async () => {
  console.log(`[Worker ${WORKER_ID}] SIGTERM received, shutting down gracefully...`)
  await worker.close()
  redis.disconnect()
  process.exit(0)
})

process.on("SIGINT", async () => {
  console.log(`[Worker ${WORKER_ID}] SIGINT received, shutting down gracefully...`)
  await worker.close()
  redis.disconnect()
  process.exit(0)
})

console.log(`[Worker ${WORKER_ID}] Scan worker started`)
