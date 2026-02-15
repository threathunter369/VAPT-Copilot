import { NextRequest, NextResponse } from "next/server"
import { adminDb } from "@/lib/firebase-admin"
import { TenantContext, withTenantContext } from "@/lib/tenant-isolation"
import { ScanJobScheduler } from "@/lib/scan-queue"
import { checkFeatureAccess } from "@/lib/stripe-billing"
import { RateLimiter } from "@/lib/security-middleware"

// API Token management for CI/CD integration

// Generate new API token
export async function generateAPIToken(
  tenantId: string,
  userId: string,
  options: {
    name: string
    scopes: string[]
    expiresInDays?: number
  }
): Promise<{ token: string; tokenId: string }> {
  // Check if API access is allowed for tenant tier
  const tenantDoc = await adminDb().collection("tenants").doc(tenantId).get()
  const tier = tenantDoc.data()?.tier || "free"
  
  if (!checkFeatureAccess(tier, "api_access")) {
    throw new Error("API access requires Pro or Enterprise subscription")
  }
  
  // Generate secure token
  const tokenBytes = new Uint8Array(32)
  crypto.getRandomValues(tokenBytes)
  const token = "vapt_" + Array.from(tokenBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
  
  // Hash token for storage
  const tokenHash = await hashToken(token)
  const tokenPrefix = token.slice(5, 13) // First 8 chars after prefix
  
  // Calculate expiration
  const expiresAt = options.expiresInDays
    ? new Date(Date.now() + options.expiresInDays * 24 * 60 * 60 * 1000)
    : null
  
  // Store token metadata
  const tokenDoc = await adminDb().collection("api_tokens").add({
    tenantId,
    userId,
    name: options.name,
    tokenHash,
    tokenPrefix,
    scopes: options.scopes,
    permissions: {},
    expiresAt,
    revokedAt: null,
    lastUsedAt: null,
    usageCount: 0,
    createdAt: new Date(),
    createdBy: userId,
  })
  
  // Log token creation
  await adminDb().collection("audit_logs").add({
    tenantId,
    actorId: userId,
    actorType: "user",
    eventCategory: "access",
    eventAction: "api_token_created",
    resourceType: "api_token",
    resourceId: tokenDoc.id,
    metadata: { name: options.name, scopes: options.scopes },
    createdAt: new Date(),
  })
  
  return { token, tokenId: tokenDoc.id }
}

// Hash token using SHA-256
async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(token)
  const hashBuffer = await crypto.subtle.digest("SHA-256", data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("")
}

// Revoke API token
export async function revokeAPIToken(
  tenantId: string,
  userId: string,
  tokenId: string
): Promise<void> {
  const tokenDoc = await adminDb().collection("api_tokens").doc(tokenId).get()
  
  if (!tokenDoc.exists) {
    throw new Error("Token not found")
  }
  
  const data = tokenDoc.data()
  if (data?.tenantId !== tenantId) {
    throw new Error("Unauthorized")
  }
  
  await tokenDoc.ref.update({
    revokedAt: new Date(),
    revokedBy: userId,
  })
  
  await adminDb().collection("audit_logs").add({
    tenantId,
    actorId: userId,
    actorType: "user",
    eventCategory: "access",
    eventAction: "api_token_revoked",
    resourceType: "api_token",
    resourceId: tokenId,
    createdAt: new Date(),
  })
}

// List API tokens for tenant
export async function listAPITokens(tenantId: string, userId: string) {
  const snapshot = await adminDb()
    .collection("api_tokens")
    .where("tenantId", "==", tenantId)
    .where("revokedAt", "==", null)
    .orderBy("createdAt", "desc")
    .get()
  
  return snapshot.docs.map((doc) => {
    const data = doc.data()
    return {
      id: doc.id,
      name: data.name,
      tokenPrefix: data.tokenPrefix,
      scopes: data.scopes,
      expiresAt: data.expiresAt?.toDate(),
      lastUsedAt: data.lastUsedAt?.toDate(),
      usageCount: data.usageCount || 0,
      createdAt: data.createdAt?.toDate(),
    }
  })
}

// CI/CD Webhook handler
export async function handleCIWebhook(
  req: NextRequest,
  tokenId: string
): Promise<NextResponse> {
  try {
    const body = await req.json()
    
    // Validate webhook payload
    const { repository, branch, commit, url, scanConfig } = body
    
    if (!repository || !url) {
      return NextResponse.json(
        { error: "Missing required fields: repository, url" },
        { status: 400 }
      )
    }
    
    // Get token context
    const tokenDoc = await adminDb().collection("api_tokens").doc(tokenId).get()
    if (!tokenDoc.exists) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 })
    }
    
    const tokenData = tokenDoc.data()
    if (!tokenData?.scopes.includes("scan:write")) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 })
    }
    
    // Check rate limit for CI/CD
    const rateLimit = await RateLimiter.checkLimit(
      tokenData.tenantId,
      "enterprise", // CI/CD uses enterprise rate limits
      "ci_webhook",
      tokenId
    )
    
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded", retryAfter: rateLimit.retryAfter },
        { status: 429 }
      )
    }
    
    // Schedule scan
    const targetUrl = url || `https://${repository}`
    
    // Create target if it doesn't exist
    const targetSnapshot = await adminDb()
      .collection("scan_targets")
      .where("tenantId", "==", tokenData.tenantId)
      .where("target_value", "==", targetUrl)
      .limit(1)
      .get()
    
    let targetId: string
    
    if (targetSnapshot.empty) {
      const targetDoc = await adminDb().collection("scan_targets").add({
        tenantId: tokenData.tenantId,
        name: repository,
        type: "webapp",
        target_value: targetUrl,
        status: "active",
        createdAt: new Date(),
        createdBy: tokenData.userId,
      })
      targetId = targetDoc.id
    } else {
      targetId = targetSnapshot.docs[0].id
    }
    
    // Schedule scan job
    const jobId = await ScanJobScheduler.scheduleScan(
      tokenData.tenantId,
      targetId,
      scanConfig?.scanType || "web_app_scan",
      {
        target: targetUrl,
        targetType: "webapp",
        scanModules: scanConfig?.modules || ["web_scan", "vulnerability_scan"],
        scope: "strict",
      },
      tokenData.userId,
      tokenId,
      7 // High priority for CI/CD
    )
    
    // Update token usage
    await tokenDoc.ref.update({
      lastUsedAt: new Date(),
      usageCount: (tokenData.usageCount || 0) + 1,
    })
    
    // Log CI/CD trigger
    await adminDb().collection("audit_logs").add({
      tenantId: tokenData.tenantId,
      actorId: tokenData.userId,
      actorType: "api_token",
      eventCategory: "scan",
      eventAction: "ci_scan_triggered",
      resourceType: "scan_job",
      resourceId: jobId,
      metadata: {
        repository,
        branch,
        commit: commit?.substring(0, 7),
        targetUrl,
      },
      createdAt: new Date(),
    })
    
    return NextResponse.json({
      success: true,
      jobId,
      message: "Scan scheduled successfully",
      statusUrl: `/api/scans/${jobId}/status`,
    })
  } catch (error: any) {
    console.error("CI webhook error:", error)
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    )
  }
}

// Scan result callback to CI/CD pipeline
export async function notifyCIResults(
  jobId: string,
  tenantId: string,
  callbackUrl: string
): Promise<void> {
  // Get job results
  const jobDoc = await adminDb().collection("scan_jobs").doc(jobId).get()
  if (!jobDoc.exists) return
  
  const jobData = jobDoc.data()
  
  // Get findings
  const findingsSnapshot = await adminDb()
    .collection("scan_findings")
    .where("jobId", "==", jobId)
    .where("tenantId", "==", tenantId)
    .get()
  
  const findings = findingsSnapshot.docs.map((doc) => doc.data())
  
  // Build CI-friendly result
  const result = {
    scanId: jobId,
    status: jobData?.status,
    completedAt: jobData?.completedAt?.toDate(),
    summary: {
      totalFindings: findings.length,
      critical: findings.filter((f) => f.severity === "critical").length,
      high: findings.filter((f) => f.severity === "high").length,
      medium: findings.filter((f) => f.severity === "medium").length,
      low: findings.filter((f) => f.severity === "low").length,
    },
    findings: findings.map((f) => ({
      title: f.title,
      severity: f.severity,
      category: f.category,
      description: f.description?.substring(0, 200),
      target: f.target_url,
    })),
    reportUrl: `${process.env.NEXT_PUBLIC_APP_URL}/scans/${jobId}/report`,
    passed: findings.filter((f) => ["critical", "high"].includes(f.severity)).length === 0,
  }
  
  // Send callback
  try {
    await fetch(callbackUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "VAPTCopilot-CI/1.0",
      },
      body: JSON.stringify(result),
    })
  } catch (error) {
    console.error(`Failed to send CI callback to ${callbackUrl}:`, error)
  }
}

// GitHub Actions integration helper
export function generateGitHubActionWorkflow(tenantId: string, apiToken: string): string {
  return `name: Security Scan

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]
  schedule:
    - cron: '0 2 * * 1'  # Weekly on Monday at 2 AM

jobs:
  security-scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Trigger VAPTCopilot Security Scan
        id: scan
        run: |
          RESPONSE=$(curl -X POST \\
            -H "Content-Type: application/json" \\
            -H "X-API-Token: \${VAPT_TOKEN}" \\
            \${VAPT_API_URL}/api/ci/webhook \\
            -d '{
              "repository": "\${{ github.repository }}",
              "branch": "\${{ github.ref_name }}",
              "commit": "\${{ github.sha }}",
              "url": "\${{ github.event.repository.homepage || \'https://\' + github.event.repository.name }}",
              "scanConfig": {
                "scanType": "web_app_scan",
                "modules": ["web_scan", "vulnerability_scan", "ssl_analysis"]
              }
            }')
          
          echo "Scan triggered: $RESPONSE"
          JOB_ID=$(echo $RESPONSE | jq -r '.jobId')
          echo "job_id=$JOB_ID" >> $GITHUB_OUTPUT
        env:
          VAPT_TOKEN: ${apiToken}
          VAPT_API_URL: ${process.env.NEXT_PUBLIC_APP_URL || "https://app.vaptcopilot.com"}
      
      - name: Wait for scan completion
        run: |
          JOB_ID="\${{ steps.scan.outputs.job_id }}"
          echo "Waiting for scan $JOB_ID to complete..."
          
          for i in {1..30}; do
            STATUS=$(curl -s -H "X-API-Token: \${VAPT_TOKEN}" \\
              \${VAPT_API_URL}/api/scans/$JOB_ID/status | jq -r '.status')
            
            if [ "$STATUS" = "completed" ]; then
              echo "Scan completed!"
              break
            elif [ "$STATUS" = "failed" ]; then
              echo "Scan failed!"
              exit 1
            fi
            
            sleep 30
          done
        env:
          VAPT_TOKEN: ${apiToken}
          VAPT_API_URL: ${process.env.NEXT_PUBLIC_APP_URL || "https://app.vaptcopilot.com"}
      
      - name: Check scan results
        run: |
          JOB_ID="\${{ steps.scan.outputs.job_id }}"
          RESULT=$(curl -s -H "X-API-Token: \${VAPT_TOKEN}" \\
            \${VAPT_API_URL}/api/scans/$JOB_ID/summary)
          
          CRITICAL=$(echo $RESULT | jq -r '.criticalCount')
          HIGH=$(echo $RESULT | jq -r '.highCount')
          
          echo "Found $CRITICAL critical and $HIGH high severity issues"
          
          if [ "$CRITICAL" -gt 0 ] || [ "$HIGH" -gt 0 ]; then
            echo "::error::Security scan found critical or high severity issues!"
            exit 1
          fi
        env:
          VAPT_TOKEN: ${apiToken}
          VAPT_API_URL: ${process.env.NEXT_PUBLIC_APP_URL || "https://app.vaptcopilot.com"}
`
}

// GitLab CI integration helper
export function generateGitLabCIConfig(tenantId: string, apiToken: string): string {
  return `security-scan:
  image: curlimages/curl:latest
  stage: test
  script:
    - |
      echo "Triggering VAPTCopilot security scan..."
      RESPONSE=$(curl -X POST \\
        -H "Content-Type: application/json" \\
        -H "X-API-Token: ${apiToken}" \\
        ${process.env.NEXT_PUBLIC_APP_URL}/api/ci/webhook \\
        -d '{
          "repository": "'"$CI_PROJECT_PATH"'",
          "branch": "'"$CI_COMMIT_BRANCH"'",
          "commit": "'"$CI_COMMIT_SHA"'",
          "url": "'"$CI_PROJECT_URL"'",
          "scanConfig": {
            "scanType": "web_app_scan",
            "modules": ["web_scan", "vulnerability_scan"]
          }
        }')
      
      JOB_ID=$(echo $RESPONSE | jq -r '.jobId')
      echo "Scan job ID: $JOB_ID"
      
      # Wait for completion
      for i in {1..30}; do
        STATUS=$(curl -s -H "X-API-Token: ${apiToken}" \\
          ${process.env.NEXT_PUBLIC_APP_URL}/api/scans/$JOB_ID/status | jq -r '.status')
        
        if [ "$STATUS" = "completed" ]; then
          break
        elif [ "$STATUS" = "failed" ]; then
          echo "Scan failed!"
          exit 1
        fi
        
        sleep 30
      done
      
      # Check results
      RESULT=$(curl -s -H "X-API-Token: ${apiToken}" \\
        ${process.env.NEXT_PUBLIC_APP_URL}/api/scans/$JOB_ID/summary)
      
      CRITICAL=$(echo $RESULT | jq -r '.criticalCount')
      HIGH=$(echo $RESULT | jq -r '.highCount')
      
      if [ "$CRITICAL" -gt 0 ] || [ "$HIGH" -gt 0 ]; then
        echo "Security scan found critical/high severity issues!"
        exit 1
      fi
  
  only:
    - merge_requests
    - main
    - develop
`
}
