import { NextRequest, NextResponse } from "next/server"
import { spawn } from "child_process"
import path from "path"
import fs from "fs/promises"
import os from "os"

// Store active API scans
const activeApiScans = new Map<string, any>()

// POST /api/scans/api-security - Scan API using OpenAPI/Swagger spec
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const target = formData.get("target") as string
    const specFile = formData.get("spec") as File
    const authCookies = formData.get("authCookies") as string
    const authHeader = formData.get("authHeader") as string
    const basePath = formData.get("basePath") as string

    if (!target) {
      return NextResponse.json(
        { error: "API base URL is required" },
        { status: 400 }
      )
    }

    if (!specFile) {
      return NextResponse.json(
        { error: "OpenAPI/Swagger spec file is required" },
        { status: 400 }
      )
    }

    // Validate file type
    const allowedTypes = [
      "application/json",
      "text/yaml",
      "application/x-yaml",
      "text/x-yaml",
      "application/yaml"
    ]

    if (!allowedTypes.includes(specFile.type) && !specFile.name.match(/\.(json|yaml|yml)$/i)) {
      return NextResponse.json(
        { error: "Invalid file type. Please upload a JSON or YAML OpenAPI spec" },
        { status: 400 }
      )
    }

    // Save uploaded file temporarily
    const scanId = `api_scan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const tempDir = path.join(os.tmpdir(), "vapt-uploads")
    await fs.mkdir(tempDir, { recursive: true })

    const specPath = path.join(tempDir, `${scanId}_${specFile.name}`)
    const bytes = await specFile.arrayBuffer()
    await fs.writeFile(specPath, Buffer.from(bytes))

    // Build authentication headers/cookies
    const authHeaders: Record<string, string> = {}
    if (authHeader) {
      try {
        const parsed = JSON.parse(authHeader)
        Object.assign(authHeaders, parsed)
      } catch {
        // Treat as raw header string
        const [key, value] = authHeader.split(":")
        if (key && value) {
          authHeaders[key.trim()] = value.trim()
        }
      }
    }

    // Stream scan results
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "status",
              scanId,
              message: "Loading OpenAPI specification...",
              target,
              timestamp: new Date().toISOString()
            })}\n\n`
          )
        )

        runApiScan(scanId, target, specPath, {
          authCookies,
          authHeaders,
          basePath
        }, (data) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
        })
          .then(async () => {
            // Cleanup temp file
            try {
              await fs.unlink(specPath)
            } catch { }

            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`))
            controller.close()
          })
          .catch(async (error) => {
            try {
              await fs.unlink(specPath)
            } catch { }

            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: "error",
                  error: error.message || "API scan failed"
                })}\n\n`
              )
            )
            controller.close()
          })
      }
    })

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Scan-ID": scanId
      }
    })
  } catch (error: any) {
    console.error("API scan error:", error)
    return NextResponse.json(
      { error: error.message || "Failed to start API scan" },
      { status: 500 }
    )
  }
}

// Run API security scan using ZAP
async function runApiScan(
  scanId: string,
  target: string,
  specPath: string,
  options: {
    authCookies?: string
    authHeaders?: Record<string, string>
    basePath?: string
  },
  onData: (data: any) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(process.cwd(), "scanners", "zap_scanner.py")
    const args = [
      scriptPath,
      target,
      "--openapi",
      specPath
    ]

    if (options.authCookies) {
      args.push("--cookies", options.authCookies)
    }

    const process_ = spawn("python3", args, {
      env: process.env,
      stdio: ["pipe", "pipe", "pipe"]
    })

    activeApiScans.set(scanId, process_)

    let buffer = ""
    let findingCount = 0

    process_.stdout.on("data", (data: Buffer) => {
      buffer += data.toString()
      const lines = buffer.split("\n")
      buffer = lines.pop() || ""

      for (const line of lines) {
        if (line.trim()) {
          try {
            const result = JSON.parse(line)

            // Transform findings for API security context
            if (result.type === "finding") {
              findingCount++

              // Enhance finding with API-specific context
              const enhancedFinding = {
                ...result,
                category: categorizeApiVulnerability(result),
                apiEndpoint: extractEndpoint(result.url, options.basePath || target),
                testType: determineApiTestType(result)
              }

              onData({
                ...enhancedFinding,
                tool: "zap_api",
                findingNumber: findingCount
              })
            } else {
              onData({ ...result, tool: "zap_api" })
            }
          } catch {
            onData({ type: "status", message: line, tool: "zap_api" })
          }
        }
      }
    })

    process_.stderr.on("data", (data: Buffer) => {
      onData({ type: "stderr", message: data.toString(), tool: "zap_api" })
    })

    process_.on("close", (code) => {
      activeApiScans.delete(scanId)
      if (code === 0) {
        onData({
          type: "complete",
          tool: "zap_api",
          summary: {
            totalFindings: findingCount,
            specFile: path.basename(specPath),
            target: options.basePath || target
          }
        })
        resolve()
      } else {
        reject(new Error(`API scan exited with code ${code}`))
      }
    })

    process_.on("error", (error) => {
      activeApiScans.delete(scanId)
      reject(error)
    })

    // Timeout after 15 minutes for large APIs
    setTimeout(() => {
      process_.kill()
      reject(new Error("API scan timeout"))
    }, 900000)
  })
}

// Categorize API vulnerability
function categorizeApiVulnerability(finding: any): string {
  const title = (finding.type || "").toLowerCase()

  if (title.includes("bola") || title.includes("idor") || title.includes("authorization")) {
    return "BOLA / IDOR"
  }
  if (title.includes("injection") || title.includes("sql") || title.includes("nosql")) {
    return "Injection"
  }
  if (title.includes("auth") || title.includes("session") || title.includes("jwt")) {
    return "Authentication"
  }
  if (title.includes("rate") || title.includes("limit")) {
    return "Rate Limiting"
  }
  if (title.includes("mass assignment") || title.includes("excessive")) {
    return "Mass Assignment"
  }
  if (title.includes("parameter") || title.includes("pollution")) {
    return "Parameter Issues"
  }
  if (title.includes("cors") || title.includes("origin")) {
    return "CORS Misconfiguration"
  }

  return "API Security"
}

// Extract API endpoint from URL
function extractEndpoint(url: string, basePath: string): string {
  try {
    const urlObj = new URL(url)
    const baseObj = new URL(basePath)

    // Return path relative to base
    if (urlObj.pathname.startsWith(baseObj.pathname)) {
      return urlObj.pathname.substring(baseObj.pathname.length) || "/"
    }
    return urlObj.pathname
  } catch {
    return url
  }
}

// Determine API test type
function determineApiTestType(finding: any): string {
  const desc = (finding.description || "").toLowerCase()

  if (desc.includes("fuzz")) return "Fuzzing"
  if (desc.includes("parameter")) return "Parameter Testing"
  if (desc.includes("schema")) return "Schema Validation"
  if (desc.includes("endpoint")) return "Endpoint Discovery"

  return "Security Test"
}
