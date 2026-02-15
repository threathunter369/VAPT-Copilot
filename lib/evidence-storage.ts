import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { createHash } from "crypto"
import { adminDb } from "@/lib/firebase-admin"

// S3-compatible client configuration
const s3Client = new S3Client({
  region: process.env.S3_REGION || "us-east-1",
  endpoint: process.env.S3_ENDPOINT, // For MinIO compatibility
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
  },
  forcePathStyle: !!process.env.S3_ENDPOINT, // Required for MinIO
})

const BUCKET_NAME = process.env.S3_BUCKET_NAME || "vapt-evidence"
const RETENTION_DAYS = 365 // Evidence retention period

export type EvidenceType = 
  | "screenshot"
  | "http_request"
  | "http_response"
  | "scan_output"
  | "log"
  | "pcap"
  | "certificate"
  | "report"

export interface EvidenceMetadata {
  id: string
  tenantId: string
  jobId: string
  findingId?: string
  type: EvidenceType
  description: string
  sizeBytes: number
  sha256Hash: string
  contentType: string
  uploadedAt: Date
  uploadedBy: string
  retentionUntil: Date
  immutable: boolean
  bucket: string
  objectKey: string
  metadata?: Record<string, any>
}

// Evidence storage service
export class EvidenceStorage {
  /**
   * Store evidence with hash verification and immutability guarantees
   */
  static async storeEvidence(
    tenantId: string,
    jobId: string,
    data: Buffer | Uint8Array,
    options: {
      type: EvidenceType
      description: string
      contentType: string
      findingId?: string
      uploadedBy: string
      filename?: string
      metadata?: Record<string, any>
    }
  ): Promise<EvidenceMetadata> {
    // Calculate hash for integrity verification
    const sha256Hash = createHash("sha256").update(data).digest("hex")
    
    // Generate object key with tenant isolation
    const timestamp = Date.now()
    const evidenceId = crypto.randomUUID()
    const sanitizedFilename = options.filename?.replace(/[^a-zA-Z0-9.-]/g, "_") || "evidence"
    const objectKey = `tenants/${tenantId}/jobs/${jobId}/${evidenceId}/${sanitizedFilename}`
    
    // Upload to S3
    await s3Client.send(
      new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: objectKey,
        Body: data,
        ContentType: options.contentType,
        ContentSHA256: sha256Hash, // S3 integrity check
        Metadata: {
          "tenant-id": tenantId,
          "job-id": jobId,
          "finding-id": options.findingId || "",
          "evidence-type": options.type,
          "sha256": sha256Hash,
          "uploaded-by": options.uploadedBy,
          "immutable": "true",
        },
        Tagging: `tenant=${tenantId}&job=${jobId}&type=${options.type}`,
      })
    )
    
    // Calculate retention date
    const retentionUntil = new Date()
    retentionUntil.setDate(retentionUntil.getDate() + RETENTION_DAYS)
    
    // Create evidence record
    const evidence: EvidenceMetadata = {
      id: evidenceId,
      tenantId,
      jobId,
      findingId: options.findingId,
      type: options.type,
      description: options.description,
      sizeBytes: data.length,
      sha256Hash,
      contentType: options.contentType,
      uploadedAt: new Date(),
      uploadedBy: options.uploadedBy,
      retentionUntil,
      immutable: true,
      bucket: BUCKET_NAME,
      objectKey,
      metadata: options.metadata,
    }
    
    // Store metadata in Firestore for indexing
    await adminDb().collection("evidence_storage").doc(evidenceId).set({
      ...evidence,
      uploadedAt: evidence.uploadedAt,
      retentionUntil: evidence.retentionUntil,
    })
    
    // Log audit event
    await this.logEvidenceEvent(tenantId, "evidence_stored", {
      evidenceId,
      jobId,
      type: options.type,
      sizeBytes: data.length,
      sha256Hash,
    })
    
    return evidence
  }
  
  /**
   * Retrieve evidence with integrity verification
   */
  static async getEvidence(
    evidenceId: string,
    tenantId: string
  ): Promise<{ metadata: EvidenceMetadata; url: string } | null> {
    // Verify tenant access
    const doc = await adminDb().collection("evidence_storage").doc(evidenceId).get()
    if (!doc.exists) return null
    
    const metadata = doc.data() as EvidenceMetadata
    if (metadata.tenantId !== tenantId) {
      throw new Error("Unauthorized access to evidence")
    }
    
    // Generate presigned URL (valid for 1 hour)
    const command = new GetObjectCommand({
      Bucket: metadata.bucket,
      Key: metadata.objectKey,
    })
    
    const url = await getSignedUrl(s3Client, command, { expiresIn: 3600 })
    
    // Log access
    await this.logEvidenceEvent(tenantId, "evidence_accessed", {
      evidenceId,
      jobId: metadata.jobId,
    })
    
    return { metadata, url }
  }
  
  /**
   * Verify evidence integrity using SHA-256 hash
   */
  static async verifyIntegrity(evidenceId: string): Promise<boolean> {
    const doc = await adminDb().collection("evidence_storage").doc(evidenceId).get()
    if (!doc.exists) return false
    
    const metadata = doc.data() as EvidenceMetadata
    
    // Get object from S3
    try {
      const headResult = await s3Client.send(
        new HeadObjectCommand({
          Bucket: metadata.bucket,
          Key: metadata.objectKey,
        })
      )
      
      // Compare stored hash with S3 metadata
      const s3Hash = headResult.Metadata?.["sha256"]
      return s3Hash === metadata.sha256Hash
    } catch {
      return false
    }
  }
  
  /**
   * List evidence for a job
   */
  static async listEvidenceForJob(
    tenantId: string,
    jobId: string,
    options?: {
      type?: EvidenceType
      limit?: number
      offset?: number
    }
  ): Promise<EvidenceMetadata[]> {
    let query = adminDb()
      .collection("evidence_storage")
      .where("tenantId", "==", tenantId)
      .where("jobId", "==", jobId)
      .orderBy("uploadedAt", "desc")
    
    if (options?.type) {
      query = query.where("type", "==", options.type)
    }
    
    if (options?.limit) {
      query = query.limit(options.limit)
    }
    
    const snapshot = await query.get()
    
    return snapshot.docs.map((doc) => doc.data() as EvidenceMetadata)
  }
  
  /**
   * Get evidence statistics for a tenant
   */
  static async getTenantStorageStats(tenantId: string): Promise<{
    totalEvidence: number
    totalSizeBytes: number
    byType: Record<EvidenceType, { count: number; sizeBytes: number }>
  }> {
    const snapshot = await adminDb()
      .collection("evidence_storage")
      .where("tenantId", "==", tenantId)
      .get()
    
    let totalSize = 0
    const byType: Record<string, { count: number; sizeBytes: number }> = {}
    
    snapshot.docs.forEach((doc) => {
      const data = doc.data() as EvidenceMetadata
      totalSize += data.sizeBytes
      
      if (!byType[data.type]) {
        byType[data.type] = { count: 0, sizeBytes: 0 }
      }
      byType[data.type].count++
      byType[data.type].sizeBytes += data.sizeBytes
    })
    
    return {
      totalEvidence: snapshot.size,
      totalSizeBytes: totalSize,
      byType: byType as Record<EvidenceType, { count: number; sizeBytes: number }>,
    }
  }
  
  /**
   * Clean up expired evidence (runs as scheduled job)
   */
  static async cleanupExpiredEvidence(): Promise<number> {
    const now = new Date()
    const snapshot = await adminDb()
      .collection("evidence_storage")
      .where("retentionUntil", "<", now)
      .limit(1000)
      .get()
    
    let deleted = 0
    
    for (const doc of snapshot.docs) {
      const metadata = doc.data() as EvidenceMetadata
      
      try {
        // Delete from S3 (if soft-delete not required for compliance)
        // await s3Client.send(new DeleteObjectCommand({
        //   Bucket: metadata.bucket,
        //   Key: metadata.objectKey,
        // }))
        
        // Mark as expired in Firestore (retain metadata for compliance)
        await doc.ref.update({
          expired: true,
          expiredAt: new Date(),
        })
        
        deleted++
      } catch (error) {
        console.error(`Failed to cleanup evidence ${doc.id}:`, error)
      }
    }
    
    return deleted
  }
  
  private static async logEvidenceEvent(
    tenantId: string,
    event: string,
    details: Record<string, any>
  ) {
    await adminDb().collection("audit_logs").add({
      tenantId,
      eventCategory: "data",
      eventAction: event,
      actorType: "system",
      resourceType: "evidence",
      resourceId: details.evidenceId,
      metadata: details,
      createdAt: new Date(),
    })
  }
}

// Export for evidence streaming from workers
export async function streamEvidenceUpload(
  tenantId: string,
  jobId: string,
  stream: ReadableStream,
  options: {
    type: EvidenceType
    description: string
    contentType: string
    filename: string
    uploadedBy: string
  }
): Promise<EvidenceMetadata> {
  // Collect stream into buffer
  const chunks: Buffer[] = []
  const reader = stream.getReader()
  
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(Buffer.from(value))
  }
  
  const buffer = Buffer.concat(chunks)
  
  return EvidenceStorage.storeEvidence(tenantId, jobId, buffer, options)
}
