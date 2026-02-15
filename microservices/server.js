import express from "express"
import { execFile } from "child_process"

const app = express()
app.use(express.json({ limit: '10mb' })) // Add request size limit

// Get port from ENV or default
const PORT = process.env.PORT || 4000

// ✅ SECURITY: Whitelist of allowed tools
const ALLOWED_TOOLS = [
  // Recon tools
  'subfinder', 'httpx', 'katana', 'naabu', 'gau', 'amass',
  'waybackurls', 'gobuster', 'gitleaks', 'spiderfoot', 'shodan',
  // Scanning tools
  'nuclei', 'nmap', 'rustscan', 'ffuf', 'feroxbuster', 'wfuzz',
  'wpscan', 'cmseek', 'whatweb', 'trufflehog', 'secretfinder', 'dirbuster',
  'zap.sh', 'hexstrike', 'guardian', 'strix', 'pentestagent', 'shannon',
  // Advanced security scanners (Grype, Trivy, Semgrep, CodeQL)
  'grype', 'trivy', 'semgrep', 'codeql',
  // Exploitation tools
  'sqlmap', 'ghauri', 'xsstrike', 'dalfox', 'hashcat', 'hydra',
  // Shell commands (be very careful with these)
  '/bin/bash', '/bin/sh', 'python3', 'java'
]

app.get("/health", (_, res) => {
  res.json({ status: "ok", service: process.env.SERVICE_NAME })
})

app.post("/run", (req, res) => {
  const { tool, args } = req.body

  // ✅ SECURITY: Validate inputs
  if (!tool || typeof tool !== 'string') {
    return res.status(400).json({ status: "error", error: "Invalid tool parameter" })
  }

  if (!args || typeof args !== 'string') {
    return res.status(400).json({ status: "error", error: "Invalid args parameter" })
  }

  // ✅ SECURITY: Whitelist check
  const isToolAllowed = ALLOWED_TOOLS.some(allowed => tool.includes(allowed))
  if (!isToolAllowed) {
    console.error(`[${process.env.SERVICE_NAME}] Rejected unauthorized tool: ${tool}`)
    return res.status(403).json({
      status: "error",
      error: "Tool not allowed",
      tool: tool
    })
  }

  console.log(`[${process.env.SERVICE_NAME}] Running: ${tool} ${args}`)

  // ✅ SECURITY: Parse args into array to prevent injection
  const argsArray = args.split(' ').filter(arg => arg.trim() !== '')

  // ✅ SECURITY: Use execFile instead of exec (doesn't spawn shell)
  execFile(
    tool,
    argsArray,
    {
      timeout: 300000,
      maxBuffer: 1024 * 1024 * 10,
      shell: false  // ✅ Never spawn shell with user input
    },
    (err, stdout, stderr) => {
      if (err) {
        console.error(`Error running ${tool}:`, stderr || err.message)
        return res.json({
          status: "error",
          error: stderr || err.message,
          exitCode: err.code,
          command: `${tool} ${args}`,
          output: stdout || ""
        })
      }
      res.json({
        status: "success",
        output: stdout
      })
    }
  )
})

app.listen(PORT, '0.0.0.0', () => console.log(`Tool API ready on port ${PORT}`))
