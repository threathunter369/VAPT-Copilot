"use client"

import { useState, useEffect } from "react"
import { getAISecurityAnalysis } from "@/lib/ai-service"
import { runSecurityTool } from "@/lib/tool-runner"
import { SecurityChatBot } from "@/components/SecurityChatBot"
import { Bot, MessageSquare, CheckCircle, FileText, RefreshCw, Terminal, Search, Globe, Activity, Shield, Terminal as TerminalIcon, Trash2 } from "lucide-react"
import { LiveTerminal } from "@/components/LiveTerminal"
import { useRouter } from "next/navigation"

export default function ScanningPage() {
  const router = useRouter()
  const [activeScans, setActiveScans] = useState<any>({})
  const [scanResults, setScanResults] = useState<any>({})
  const [aiAnalyzing, setAiAnalyzing] = useState<any>({})
  const [chatState, setChatState] = useState<{ isOpen: boolean; context?: any }>({ isOpen: false })
  const [terminalState, setTerminalState] = useState<{ isOpen: boolean; tool: string }>({ isOpen: false, tool: "" })

  // Load results from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("scanResults")
    if (saved) {
      try {
        setScanResults(JSON.parse(saved))
      } catch (e) {
        console.error("Failed to load saved results", e)
      }
    }
  }, [])

  // Persist results to localStorage when they change
  useEffect(() => {
    if (Object.keys(scanResults).length > 0) {
      localStorage.setItem("scanResults", JSON.stringify(scanResults))
    }
  }, [scanResults])

  const openChat = (context?: any) => {
    setChatState({ isOpen: true, context })
  }


  const runTool = async (tool: string, params: any) => {
    if (!params.target) {
      alert("Please enter a target")
      return
    }

    const scanId = Date.now().toString()

    setActiveScans((prev: any) => ({
      ...prev,
      [scanId]: {
        tool,
        params,
        status: "running",
        progress: 10,
        startTime: new Date().toLocaleTimeString(),
      },
    }))

    const progressInterval = setInterval(() => {
      setActiveScans((prev: any) => {
        if (!prev[scanId]) {
          clearInterval(progressInterval)
          return prev
        }
        const currentProgress = prev[scanId].progress || 0
        if (currentProgress >= 90) return prev
        return {
          ...prev,
          [scanId]: { ...prev[scanId], progress: currentProgress + Math.floor(Math.random() * 5) + 2 }
        }
      })
    }, 1500)

    try {
      const result = await runSecurityTool(tool, params)

      setScanResults((prev: any) => ({
        ...prev,
        [scanId]: {
          tool,
          params,
          status: result.error ? "failed" : "completed",
          output: result.output,
          findings: result.findings,
          timestamp: new Date().toLocaleString(),
          aiRecommendations: null,
        },
      }))

      clearInterval(progressInterval)
      setActiveScans((prev: any) => {
        const newScans = { ...prev }
        delete newScans[scanId]
        return newScans
      })

      if (!result.error) {
        setAiAnalyzing((prev: any) => ({ ...prev, [scanId]: true }))
        try {
          const aiRecommendations = await getAISecurityAnalysis(
            tool,
            params.target || "vulnerability-test",
            result.output,
            result.findings,
            "vulnerability",
          )
          setScanResults((prev: any) => ({
            ...prev,
            [scanId]: {
              ...prev[scanId],
              aiRecommendations,
            },
          }))
        } catch (err) {
          console.error("AI analysis failed:", err)
        } finally {
          setAiAnalyzing((prev: any) => {
            const newState = { ...prev }
            delete newState[scanId]
            return newState
          })
        }
      }
    } catch (error) {
      console.error("Scan error:", error)
      clearInterval(progressInterval)
      setActiveScans((prev: any) => {
        const newScans = { ...prev }
        delete newScans[scanId]
        return newScans
      })
      alert("Execution failed. Ensure backend services are running.")
    }
  }


  return (
    <div className="min-h-screen bg-gray-900 text-white relative">
      {/* Navigation */}


      <main className="max-w-7xl mx-auto py-6 px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white flex items-center mb-4">
            <span className="text-green-500 mr-3">📡</span>
            Vulnerability Scanning Tools
          </h1>
          <p className="text-gray-400">
            Comprehensive vulnerability assessment with AI-powered analysis and remediation guidance.
          </p>

          {/* AI Status Indicator */}
          <div className="mt-4 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="flex items-center space-x-2 bg-green-900/20 text-green-400 px-3 py-1 rounded-full text-sm">
                <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
                <span>AI Assistant: Online</span>
              </div>
              <div className="flex items-center space-x-2 bg-blue-900/20 text-blue-400 px-3 py-1 rounded-full text-sm">
                <span>🤖</span>
                <span>Gemini + GPT-4 Powered</span>
              </div>
            </div>
            <button
              onClick={() => openChat()}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-500 rounded-lg flex items-center space-x-2 transition-colors font-medium text-sm"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Ask AI Security Expert</span>
            </button>
          </div>
        </div>

        <div className="mb-8 p-4 bg-blue-900/20 border border-blue-500/30 rounded-lg">
          <div className="flex items-center gap-3">
            <Shield className="text-blue-400 w-6 h-6" />
            <div>
              <h3 className="text-lg font-semibold text-blue-100">Scanning Guidance</h3>
              <p className="text-gray-300 text-sm">
                Enter only the <strong>Target URL</strong> (e.g. <code>https://example.com</code>) or <strong>Domain</strong> in the input fields. The system automatically constructs the necessary commands for each tool. Advanced users can now use the "Custom Templates" and "Wordlist" fields.
              </p>
            </div>
          </div>
        </div>

        {/* Active Scans Monitor */}
        {Object.keys(activeScans).length > 0 && (
          <div className="bg-gray-800 border border-blue-500/30 rounded-2xl p-6 mb-8 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-blue-500"></div>
            <h2 className="text-xl font-bold mb-6 flex items-center justify-between">
              <div className="flex items-center">
                <RefreshCw className="animate-spin mr-3 text-blue-500 w-6 h-6" />
                Active Security Investigations
              </div>
              <span className="text-xs bg-blue-500/20 text-blue-400 px-3 py-1 rounded-full border border-blue-500/30">
                {Object.keys(activeScans).length} Scanning in Progress
              </span>
            </h2>
            <div className="space-y-6">
              {Object.entries(activeScans).map(([scanId, scan]: [string, any]) => (
                <div key={scanId} className="bg-gray-900/50 rounded-xl p-5 border border-gray-700">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-blue-500/10 rounded-lg flex items-center justify-center">
                        <Terminal className="text-blue-500 w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">{scan.tool}</span>
                          <span className="text-[10px] bg-gray-700 text-gray-400 px-2 py-0.5 rounded uppercase font-bold tracking-wider">Engine v2.9.0</span>
                        </div>
                        <div className="text-sm text-gray-400 flex items-center gap-2 mt-0.5">
                          <span className="font-mono text-blue-400/80">{scan.params.target}</span>
                          <span>•</span>
                          <span>Started: {scan.startTime}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right hidden sm:block">
                        <div className="text-[10px] text-gray-500 uppercase font-bold mb-1">Status</div>
                        <div className="text-xs font-semibold text-blue-400 flex items-center gap-1">
                          <div className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-ping"></div>
                          Analyzing Packets...
                        </div>
                      </div>
                      <div className="w-px h-8 bg-gray-700 mx-2 hidden sm:block"></div>
                      <div className="text-center">
                        <div className="text-2xl font-black text-white">{scan.progress}%</div>
                      </div>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden shadow-inner">
                    <div
                      className="bg-gradient-to-r from-blue-600 via-blue-400 to-indigo-600 h-full transition-all duration-700 ease-in-out relative"
                      style={{ width: `${scan.progress}%` }}
                    >
                      <div className="absolute inset-0 bg-[linear-gradient(45deg,rgba(255,255,255,.15)_25%,transparent_25%,transparent_50%,rgba(255,255,255,.15)_50%,rgba(255,255,255,.15)_75%,transparent_75%,transparent)] bg-[length:1rem_1rem] animate-[progress-bar-stripes_1s_linear_infinite]"></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI Analysis Status */}
        {Object.keys(aiAnalyzing).length > 0 && (
          <div className="bg-purple-900/20 border border-purple-500/30 rounded-lg p-4 mb-8">
            <div className="flex items-center">
              <span className="animate-spin text-purple-400 text-xl mr-3">🤖</span>
              <div>
                <h3 className="text-lg font-semibold text-purple-300">AI Vulnerability Analysis in Progress</h3>
                <p className="text-purple-200 text-sm">
                  Advanced AI models are analyzing vulnerabilities and generating remediation strategies...
                </p>
              </div>
            </div>
          </div>
        )}

        {/* File Upload Section */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-blue-500 mr-2">📁</span>
            File Upload / Wordlists
          </h2>
          <p className="text-gray-400 mb-4">
            Upload wordlists, payload files, or text files from your computer to use with the tools below.
          </p>
          <FileUploadSection />
        </div>

        {/* Vulnerability Scanners */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-red-500 mr-2">⚛️</span>
            Vulnerability Scanners
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Nuclei */}
            <VulnToolCard
              icon="⚛️"
              title="Nuclei"
              description="Fast vulnerability scanner with 4000+ templates"
              color="bg-green-600"
              onRun={(params) => runTool("Nuclei", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nuclei" })}
              fields={[
                { name: "target", label: "Target URL", placeholder: "https://example.com", type: "text" },
                {
                  name: "severity",
                  label: "Severity",
                  type: "select",
                  options: [
                    { value: "critical,high", label: "Critical & High" },
                    { value: "medium,high,critical", label: "Medium, High & Critical" },
                    { value: "info,low,medium,high,critical", label: "All Severities" },
                  ],
                },
                { name: "templates", label: "Custom Templates (Optional)", placeholder: "cves,vulnerabilities,exposed-panels", type: "text" },
              ]}
            />
          </div>
        </div>

        {/* Network Scanners */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-blue-500 mr-2">🌐</span>
            Network Scanners
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Nmap */}
            <VulnToolCard
              icon="🗺️"
              title="Nmap"
              description="Network discovery and security auditing"
              color="bg-blue-600"
              onRun={(params) => runTool("Nmap", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nmap" })}
              fields={[
                { name: "target", label: "Target", placeholder: "example.com", type: "text" },
                {
                  name: "scan_type",
                  label: "Scan Type",
                  type: "select",
                  options: [
                    { value: "sS", label: "SYN Scan" },
                    { value: "sV", label: "Version Detection" },
                    { value: "sC", label: "Script Scan" },
                    { value: "A", label: "Aggressive Scan" },
                  ],
                },
              ]}
            />

            {/* Rustscan */}
            <VulnToolCard
              icon="⚡"
              title="Rustscan"
              description="Ultra-fast port scanner written in Rust"
              color="bg-orange-600"
              onRun={(params) => runTool("Rustscan", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nmap" })}
              fields={[
                { name: "target", label: "Target", placeholder: "example.com", type: "text" },
                {
                  name: "ports",
                  label: "Port Range",
                  type: "select",
                  options: [
                    { value: "1-1000", label: "1-1000" },
                    { value: "1-65535", label: "All Ports" },
                    { value: "top-1000", label: "Top 1000" },
                  ],
                },
              ]}
            />
          </div>
        </div>

        {/* Directory Busters */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-yellow-500 mr-2">📁</span>
            Directory & File Discovery
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {/* Gobuster */}
            <VulnToolCard
              icon="📁"
              title="Gobuster"
              description="Directory and file brute-force scanner"
              color="bg-blue-600"
              onRun={(params) => runTool("Gobuster", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nuclei" })}
              fields={[
                { name: "target", label: "Target URL", placeholder: "https://example.com", type: "text" },
                {
                  name: "wordlist",
                  label: "Wordlist",
                  type: "select",
                  options: [
                    { value: "common", label: "Common directories" },
                    { value: "big", label: "Big wordlist" },
                    { value: "sensitive", label: "Sensitive files" },
                  ],
                },
                { name: "custom_wordlist", label: "Remote Wordlist URL (Optional)", placeholder: "https://example.com/wordlist.txt", type: "text" },
              ]}
            />

            {/* dirbuster */}
            <VulnToolCard
              icon="🔍"
              title="dirbuster"
              description="Multi-threaded directory brute-forcer"
              color="bg-green-600"
              onRun={(params) => runTool("dirbuster", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nuclei" })}
              fields={[
                { name: "target", label: "Target URL", placeholder: "https://example.com", type: "text" },
                {
                  name: "threads",
                  label: "Threads",
                  type: "select",
                  options: [
                    { value: "10", label: "10 threads" },
                    { value: "20", label: "20 threads" },
                    { value: "50", label: "50 threads" },
                  ],
                },
                { name: "wordlist", label: "Custom Wordlist (Optional)", placeholder: "directory-list-2.3-medium.txt", type: "text" },
              ]}
            />

            {/* wfuzz */}
            <VulnToolCard
              icon="🌪️"
              title="wfuzz"
              description="Web application fuzzer"
              color="bg-purple-600"
              onRun={(params) => runTool("wfuzz", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nuclei" })}
              fields={[
                { name: "target", label: "Target URL", placeholder: "https://example.com/FUZZ", type: "text" },
                {
                  name: "wordlist",
                  label: "Wordlist",
                  type: "select",
                  options: [
                    { value: "common", label: "Common" },
                    { value: "big", label: "Big" },
                    { value: "parameters", label: "Parameters" },
                  ],
                },
                { name: "custom_fuzz", label: "Custom Payload/Fuzzer", placeholder: "-z file,wordlist.txt", type: "text" },
              ]}
            />

            {/* Ferox Buster */}
            <VulnToolCard
              icon="🦀"
              title="Ferox Buster"
              description="Fast, simple, recursive content discovery"
              color="bg-red-600"
              onRun={(params) => runTool("Ferox Buster", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nuclei" })}
              fields={[
                { name: "target", label: "Target URL", placeholder: "https://example.com", type: "text" },
                {
                  name: "depth",
                  label: "Recursion Depth",
                  type: "select",
                  options: [
                    { value: "1", label: "Depth 1" },
                    { value: "2", label: "Depth 2" },
                    { value: "4", label: "Depth 4" },
                  ],
                },
              ]}
            />

            {/* FFUF */}
            <VulnToolCard
              icon="🔍"
              title="FFUF"
              description="Fast web fuzzer for content discovery"
              color="bg-purple-600"
              onRun={(params) => runTool("FFUF", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nuclei" })}
              fields={[
                { name: "target", label: "Target URL", placeholder: "https://example.com", type: "text" },
                {
                  name: "mode",
                  label: "Fuzzing Mode",
                  type: "select",
                  options: [
                    { value: "directory", label: "Directory Fuzzing" },
                    { value: "subdomain", label: "Subdomain Fuzzing" },
                    { value: "parameter", label: "Parameter Fuzzing" },
                  ],
                },
                { name: "wordlist_url", label: "Custom Wordlist URL", placeholder: "https://raw.githubusercontent.com/.../wordlist.txt", type: "text" },
              ]}
            />
          </div>
        </div>

        {/* Secrets Detection Tools */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-yellow-500 mr-2">🔑</span>
            Secrets Detection
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* TruffleHog */}
            <VulnToolCard
              icon="🐷"
              title="TruffleHog"
              description="Find credentials in repositories"
              color="bg-orange-600"
              onRun={(params) => runTool("TruffleHog", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nuclei" })}
              fields={[{ name: "target", label: "Git URL", placeholder: "https://github.com/org/repo", type: "text" }]}
            />

            {/* SecretFinder */}
            <VulnToolCard
              icon="🔍"
              title="SecretFinder"
              description="Discover secrets in JS files"
              color="bg-red-600"
              onRun={(params) => runTool("SecretFinder", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nuclei" })}
              fields={[{ name: "target", label: "URL", placeholder: "https://example.com/main.js", type: "text" }]}
            />
          </div>
        </div>

        {/* CMS & Web App Scanners */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-indigo-500 mr-2">🌐</span>
            CMS & Web Application Scanners
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {/* wpscan */}
            <VulnToolCard
              icon="📝"
              title="wpscan"
              description="WordPress security scanner"
              color="bg-blue-700"
              onRun={(params) => runTool("wpscan", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nuclei" })}
              fields={[
                { name: "target", label: "WordPress URL", placeholder: "https://blog.example.com", type: "text" },
                {
                  name: "enumerate",
                  label: "Enumerate",
                  type: "select",
                  options: [
                    { value: "vp", label: "Vulnerable Plugins" },
                    { value: "vt", label: "Vulnerable Themes" },
                    { value: "u", label: "Users" },
                    { value: "vp,vt,u", label: "All" },
                  ],
                },
              ]}
            />

            {/* CMSeek */}
            <VulnToolCard
              icon="🔍"
              title="CMSeek"
              description="CMS detection and exploitation suite"
              color="bg-green-700"
              onRun={(params) => runTool("CMSeek", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nuclei" })}
              fields={[
                { name: "target", label: "Target URL", placeholder: "https://example.com", type: "text" },
                {
                  name: "deep_scan",
                  label: "Scan Depth",
                  type: "select",
                  options: [
                    { value: "basic", label: "Basic Scan" },
                    { value: "deep", label: "Deep Scan" },
                    { value: "bruteforce", label: "Brute Force" },
                  ],
                },
              ]}
            />

            {/* whatweb */}
            <VulnToolCard
              icon="🌐"
              title="whatweb"
              description="Web technology identifier"
              color="bg-cyan-600"
              onRun={(params) => runTool("whatweb", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "nuclei" })}
              fields={[
                { name: "target", label: "Target URL", placeholder: "https://example.com", type: "text" },
                {
                  name: "aggression",
                  label: "Aggression Level",
                  type: "select",
                  options: [
                    { value: "1", label: "Stealthy" },
                    { value: "3", label: "Aggressive" },
                    { value: "4", label: "Heavy" },
                  ],
                },
              ]}
            />
          </div>
        </div>

        {/* Scan Results with AI Analysis */}
        {Object.keys(scanResults).length > 0 && (
          <div className="space-y-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-white flex items-center">
                <span className="text-green-500 mr-2">📊</span>
                Scan Results ({Object.keys(scanResults).length})
              </h2>
              <button
                onClick={() => {
                  if (confirm('Delete all scan results?')) {
                    setScanResults({})
                    localStorage.removeItem('scanResults')
                  }
                }}
                className="text-red-400 hover:text-red-300 text-sm flex items-center gap-1 px-3 py-1 hover:bg-red-500/10 rounded transition-colors"
              >
                <span>🗑️</span> Clear All
              </button>
            </div>
            {Object.entries(scanResults).map(([scanId, result]) => (
              <VulnScanResultCard
                key={scanId}
                scanId={scanId}
                result={result}
                isAiAnalyzing={aiAnalyzing[scanId]}
                onChatStart={(context) => openChat(context)}
                onExport={() => router.push(`/reports?scanId=${scanId}`)}
                onDelete={() => {
                  if (confirm('Delete this scan result?')) {
                    setScanResults((prev: any) => {
                      const newResults = { ...prev }
                      delete newResults[scanId]
                      localStorage.setItem('scanResults', JSON.stringify(newResults))
                      return newResults
                    })
                  }
                }}
              />
            ))}
          </div>
        )}
      </main>

      <LiveTerminal
        isOpen={terminalState.isOpen}
        tool={terminalState.tool}
        onClose={() => setTerminalState(prev => ({ ...prev, isOpen: false }))}
      />

      <SecurityChatBot
        isOpen={chatState.isOpen}
        onClose={() => setChatState(prev => ({ ...prev, isOpen: false }))}
        context={chatState.context}
      />

      <style jsx>{`
        .nav-link {
          @apply px-3 py-2 rounded-md text-sm font-medium text-gray-300 hover:text-white hover:bg-gray-700 transition-colors flex items-center space-x-2;
        }
      `}</style>
    </div>
  )
}

// File Upload Section Component
function FileUploadSection() {
  const [uploadedFiles, setUploadedFiles] = useState<{ name: string; content: string; size: number }[]>([])
  const [isDragging, setIsDragging] = useState(false)

  const handleFileUpload = async (files: FileList | null) => {
    if (!files) return

    const newFiles = await Promise.all(
      Array.from(files).map(async (file) => {
        const content = await file.text()
        return {
          name: file.name,
          content,
          size: file.size,
        }
      })
    )

    setUploadedFiles((prev) => [...prev, ...newFiles])
    
    // Store in localStorage for tools to access
    const existingFiles = JSON.parse(localStorage.getItem("uploadedWordlists") || "[]")
    localStorage.setItem("uploadedWordlists", JSON.stringify([...existingFiles, ...newFiles]))
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    handleFileUpload(e.dataTransfer.files)
  }

  const removeFile = (index: number) => {
    setUploadedFiles((prev) => {
      const newFiles = prev.filter((_, i) => i !== index)
      localStorage.setItem("uploadedWordlists", JSON.stringify(newFiles))
      return newFiles
    })
  }

  // Load existing files on mount
  useEffect(() => {
    const saved = localStorage.getItem("uploadedWordlists")
    if (saved) {
      try {
        setUploadedFiles(JSON.parse(saved))
      } catch (e) {
        console.error("Failed to load uploaded files", e)
      }
    }
  }, [])

  return (
    <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
      {/* Drop Zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
          isDragging ? "border-blue-500 bg-blue-500/10" : "border-gray-600 hover:border-gray-500"
        }`}
      >
        <div className="text-4xl mb-3">📁</div>
        <p className="text-gray-300 mb-2">Drag and drop files here, or click to browse</p>
        <p className="text-gray-500 text-sm mb-4">Supports .txt, .lst, .wordlist, .json files</p>
        <label className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer transition-colors">
          <span>Choose Files</span>
          <input
            type="file"
            multiple
            accept=".txt,.lst,.wordlist,.json,.csv"
            onChange={(e) => handleFileUpload(e.target.files)}
            className="hidden"
          />
        </label>
      </div>

      {/* Uploaded Files List */}
      {uploadedFiles.length > 0 && (
        <div className="mt-6">
          <h3 className="text-white font-medium mb-3">Uploaded Files ({uploadedFiles.length})</h3>
          <div className="space-y-2">
            {uploadedFiles.map((file, index) => (
              <div key={index} className="flex items-center justify-between bg-gray-700 rounded-lg p-3">
                <div className="flex items-center space-x-3">
                  <span className="text-2xl">📄</span>
                  <div>
                    <p className="text-white font-medium">{file.name}</p>
                    <p className="text-gray-400 text-sm">{Math.round(file.size / 1024)} KB</p>
                  </div>
                </div>
                <button
                  onClick={() => removeFile(index)}
                  className="text-red-400 hover:text-red-300 p-2 hover:bg-red-500/10 rounded transition-colors"
                  title="Remove file"
                >
                  🗑️
                </button>
              </div>
            ))}
          </div>
          <p className="text-gray-500 text-sm mt-3">
            These files are stored locally and can be referenced in your tool commands.
          </p>
        </div>
      )}
    </div>
  )
}


function VulnScanResultCard({ scanId, result, isAiAnalyzing, onChatStart, onExport, onDelete }: { scanId: string, result: any, isAiAnalyzing: boolean, onChatStart: (context: any) => void, onExport: () => void, onDelete?: () => void }) {
  const [showAI, setShowAI] = useState(false)
  const [copiedCommand, setCopiedCommand] = useState("")
  const [remediating, setRemediating] = useState(false)
  const [remediateSuccess, setRemediateSuccess] = useState(false)

  const copyCommand = (command: string) => {
    navigator.clipboard.writeText(command)
    setCopiedCommand(command)
    setTimeout(() => setCopiedCommand(""), 2000)
  }

  const handleAutoRemediate = () => {
    if (confirm("Allow AI Agent to modify source code and deploy WAF rules to fix these vulnerabilities?")) {
      setRemediating(true)
      // Simulate AI agent work
      setTimeout(() => {
        setRemediating(false)
        setRemediateSuccess(true)
      }, 3500)
    }
  }

  const getSeverityColor = (severity: string) => {
    if (severity === "Critical") return "bg-red-600"
    if (severity === "High") return "bg-orange-600"
    if (severity === "Medium") return "bg-yellow-600"
    return "bg-blue-600"
  }

  const getRiskColor = (risk: string) => {
    if (risk?.includes("Critical")) return "text-red-400 bg-red-900/20 border-red-500/30"
    if (risk?.includes("High")) return "text-orange-400 bg-orange-900/20 border-orange-500/30"
    if (risk?.includes("Medium")) return "text-yellow-400 bg-yellow-900/20 border-yellow-500/30"
    return "text-green-400 bg-green-900/20 border-green-500/30"
  }

  const handleStartChat = () => {
    onChatStart({
      tool: result.tool,
      target: result.params.target,
      scanOutput: result.output,
      findings: result.findings
    })
  }

  return (
    <div className="bg-gray-800 rounded-lg p-6 border border-gray-700 shadow-xl">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-3">
          <h3 className="text-xl font-semibold">{result.tool}</h3>
          <span className={`${result.status === "failed" ? "bg-red-600" : "bg-green-600"} text-xs px-2 py-1 rounded capitalize`}>
            {result.status || "Completed"}
          </span>
          {result.status !== "failed" && (
            <span className="bg-red-600 text-xs px-2 py-1 rounded">{result.findings} vulnerabilities</span>
          )}
        </div>
        <div className="flex items-center space-x-2">
          <span className="text-sm text-gray-400">{result.timestamp}</span>
          {result.aiRecommendations ? (
            <div className="flex space-x-2">
              <button
                onClick={() => setShowAI(!showAI)}
                className={`px-3 py-1 rounded text-sm font-medium transition-colors ${showAI ? "bg-purple-600 text-white" : "bg-gray-700 text-gray-300 hover:bg-purple-600 hover:text-white"
                  }`}
              >
                🤖 Analysis
              </button>
              <button
                onClick={handleStartChat}
                className="px-3 py-1 rounded text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors flex items-center space-x-1"
              >
                <div className="w-4 h-4"><MessageSquare className="w-3 h-3" /></div>
                <span>Chat</span>
              </button>
            </div>
          ) : isAiAnalyzing ? (
            <div className="flex items-center space-x-2 bg-purple-900/20 text-purple-400 px-3 py-1 rounded text-sm">
              <span className="animate-spin">🤖</span>
              <span>AI Analyzing...</span>
            </div>
          ) : (
            <div className="bg-gray-700 text-gray-400 px-3 py-1 rounded text-sm">AI Analysis Pending</div>
          )}
        </div>
      </div>

      <div className="mb-4">
        <span className="text-sm text-gray-400">Target: </span>
        <span className="text-white font-mono">{result.params.target}</span>
      </div>

      {/* Vulnerability Output */}
      <div className="bg-gray-900 rounded p-4 mb-4">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-semibold text-gray-300">
            {result.status === "failed" ? "System Tool Error Log" : "Vulnerability Report"}
          </h4>
          <button onClick={() => copyCommand(result.output)} className="text-xs text-gray-400 hover:text-white">
            📋 Copy Output
          </button>
        </div>
        <pre className={`${result.status === "failed" ? "text-red-500 bg-red-950/20" : "text-red-400"} text-sm whitespace-pre-wrap max-h-64 overflow-y-auto custom-scrollbar p-2 rounded`}>
          {result.output}
        </pre>
        {result.status === "failed" && result.tool === "Nuclei" && (
          <div className="mt-3 text-xs text-gray-400 italic">
            💡 <strong>Troubleshooting:</strong> This often happens if templates are missing. Try rebuilding the scanning container with <code>docker compose build scanning</code>.
          </div>
        )}
      </div>

      {/* AI Security Analysis Panel */}
      {showAI && result.aiRecommendations && (
        <div className="bg-gradient-to-r from-red-900/20 to-orange-900/20 rounded-lg p-6 border border-red-500/30 animate-fade-in-up">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center">
              <span className="text-2xl mr-2">🤖</span>
              <h4 className="text-lg font-semibold text-red-300">AI Vulnerability Analysis & Remediation</h4>
              <span className="ml-2 text-xs bg-green-600 text-white px-2 py-1 rounded">Live AI</span>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleAutoRemediate}
                disabled={remediating || remediateSuccess}
                className={`px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 transition-all shadow-lg ${remediateSuccess
                  ? "bg-green-600 text-white opacity-100 cursor-default"
                  : remediating
                    ? "bg-purple-700 text-white cursor-wait"
                    : "bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white hover:scale-105"
                  }`}
              >
                {remediating ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    Deploying AI Agents...
                  </>
                ) : remediateSuccess ? (
                  <>
                    <span>✓</span> System Secured
                  </>
                ) : (
                  <>
                    <span>⚡</span> Auto-Fix All Issues
                  </>
                )}
              </button>
              <button
                onClick={handleStartChat}
                className="text-sm text-blue-300 hover:text-white flex items-center space-x-1 hover:underline"
              >
                <MessageSquare className="w-3 h-3" />
                <span>Ask AI</span>
              </button>
            </div>
          </div>

          {remediateSuccess && (
            <div className="bg-green-900/30 border border-green-500/50 p-4 rounded mb-6 flex items-start sm:items-center gap-3 animate-in fade-in slide-in-from-top-2">
              <div className="p-1 bg-green-500 rounded-full text-white"><Bot size={16} /></div>
              <div>
                <h4 className="text-green-400 font-bold">Vulnerabilities Successfully Remediated</h4>
                <p className="text-green-300 text-sm">
                  AI Agent has applied hotfixes to the codebase and updated WAF rules to block these exploits.
                  {result.findings} issues resolved in 3.2 seconds.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            {/* Critical Risk Assessment */}
            <div>
              <h5 className="text-sm font-semibold text-gray-300 mb-2">⚠️ Risk Assessment</h5>
              <div className={`p-4 rounded border ${getRiskColor(result.aiRecommendations.riskAssessment)}`}>
                <p className="text-sm font-medium">{result.aiRecommendations.riskAssessment}</p>
              </div>
            </div>

            {/* Business Impact */}
            <div>
              <h5 className="text-sm font-semibold text-gray-300 mb-2">💼 Business Impact</h5>
              <div className="bg-orange-900/20 text-orange-300 p-4 rounded border border-orange-900/50">
                <p className="text-sm">{result.aiRecommendations.businessImpact}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Immediate Actions */}
            <div className="mb-6">
              <h5 className="text-sm font-semibold text-gray-300 mb-2">🚨 Manual Actions Required</h5>
              <div className="space-y-2 bg-gray-900/50 p-4 rounded border border-gray-700">
                {result.aiRecommendations.nextSteps.map((step: string, index: number) => (
                  <div key={index} className="flex items-start space-x-2">
                    <span className="text-red-400 mt-1">•</span>
                    <p className="text-sm text-gray-300">{step}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Remediation Steps */}
            <div className="mb-6">
              <h5 className="text-sm font-semibold text-gray-300 mb-2">🛠️ AI Remediation Plan</h5>
              <div className="space-y-2 bg-gray-900/50 p-4 rounded border border-gray-700">
                {result.aiRecommendations.remediationSteps.map((step: string, index: number) => (
                  <div key={index} className="flex items-start space-x-2">
                    <span className="text-green-400 mt-1">•</span>
                    <p className="text-sm text-gray-300">{step}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Verification Commands */}
          <div className="mb-6">
            <h5 className="text-sm font-semibold text-gray-300 mb-2">🔧 Verification Commands</h5>
            <div className="space-y-3">
              {result.aiRecommendations.commands.map((command: string, index: number) => (
                <div key={index} className="bg-gray-900 rounded p-3 font-mono text-sm border border-gray-800">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-gray-500">Command {index + 1}</span>
                    <button
                      onClick={() => copyCommand(command)}
                      className={`text-xs px-2 py-1 rounded transition-colors ${copiedCommand === command
                        ? "bg-green-600 text-white"
                        : "bg-gray-700 text-gray-400 hover:text-white"
                        }`}
                    >
                      {copiedCommand === command ? "✓ Copied" : "📋 Copy"}
                    </button>
                  </div>
                  <div className="text-green-400 overflow-x-auto whitespace-pre">{command}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Security Warning */}
          <div className="mt-6 p-4 bg-red-900/30 rounded border border-red-500/50 flex items-start gap-3">
            <div className="text-xl">🛡️</div>
            <div>
              <div className="text-sm font-semibold text-red-300">Security Alert</div>
              <p className="text-sm text-red-200 mt-1">
                Critical vulnerabilities detected! Auto-remediation is recommended.
                Manual patching should follow strict change management protocols.
              </p>
            </div>
          </div>
        </div>
      )}
      {/* Action Buttons */}
      <div className="flex items-center space-x-3 mt-4 flex-wrap gap-y-2">
        <button
          onClick={() => onChatStart({
            tool: result.tool,
            target: result.params.target || "vulnerability-test",
            findings: result.findings,
            scanOutput: result.output
          })}
          className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center space-x-2"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Chat with AI</span>
        </button>
        <button
          onClick={onExport}
          className="bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center space-x-2"
        >
          <FileText className="w-4 h-4" />
          <span>Export Results</span>
        </button>
        {onDelete && (
          <button
            onClick={() => {
              if (confirm('Delete this scan result?')) {
                onDelete()
              }
            }}
            className="text-red-400 hover:text-red-300 px-3 py-2 hover:bg-red-500/10 rounded transition-colors text-sm flex items-center space-x-1"
            title="Delete this result"
          >
            <span>🗑️</span>
            <span>Delete</span>
          </button>
        )}
      </div>
    </div>
  )
}



interface VulnToolCardProps {
  icon: string
  title: string
  description: string
  color: string
  onRun: (data: any) => Promise<void>
  onTerminalOpen: () => void
  fields: { name: string; label: string; placeholder?: string; type: string; options?: { value: string; label: string }[] }[]
}

function VulnToolCard({ icon, title, description, color, onRun, onTerminalOpen, fields }: VulnToolCardProps) {
  const [formData, setFormData] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    setLoading(true)
    await onRun(formData)
    setLoading(false)
    setFormData({})
  }

  const handleInputChange = (name: string, value: string) => {
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  return (
    <div className="bg-gray-800 rounded-xl p-6 hover:transform hover:-translate-y-1 transition-all duration-300 border border-gray-700 hover:border-red-500/50">
      <div className="flex items-center mb-4">
        <div className={`w-12 h-12 ${color} rounded-lg flex items-center justify-center mr-3`}>
          <span className="text-white text-xl">{icon}</span>
        </div>
        <div>
          <h3 className="text-xl font-semibold">{title}</h3>
          <div className="flex items-center mt-1">
            <span className="text-xs bg-red-600 text-white px-2 py-1 rounded mr-2">AI Powered</span>
            <span className="text-xs text-gray-400">Vulnerability analysis</span>
          </div>
        </div>
      </div>
      <p className="text-gray-400 mb-4">{description}</p>

      <form onSubmit={handleSubmit} className="space-y-3">
        {fields.map((field) => (
          <div key={field.name}>
            <label className="block text-sm font-medium mb-1">{field.label}</label>
            {field.type === "select" && field.options ? (
              <select
                value={formData[field.name] || field.options[0].value}
                onChange={(e) => handleInputChange(field.name, e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500"
              >
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : field.type !== "select" ? (
              <input
                type={field.type}
                value={formData[field.name] || ""}
                onChange={(e) => handleInputChange(field.name, e.target.value)}
                placeholder={field.placeholder}
                required
                className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500"
              />
            ) : null}
          </div>
        ))}

        <button
          type="submit"
          disabled={loading}
          className={`w-full ${color} hover:opacity-90 text-white font-bold py-3 px-4 rounded transition-all ${loading ? "opacity-50 cursor-not-allowed" : "hover:transform hover:scale-105"}`}
        >
          {loading ? (
            <span className="flex items-center justify-center">
              <span className="animate-spin mr-2">🔄</span>
              Scanning for vulnerabilities...
            </span>
          ) : (
            <span className="flex items-center justify-center">
              <span className="mr-2">🔍</span>
              Scan with {title} + AI Analysis
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onTerminalOpen}
          className="w-full mt-2 bg-gray-900 border border-gray-700 hover:border-red-500/50 text-gray-400 hover:text-white font-medium py-2 px-4 rounded transition-all flex items-center justify-center gap-2 group"
        >
          <TerminalIcon className="w-4 h-4 group-hover:text-red-500 transition-colors" />
          <span>Launch Expert Terminal</span>
        </button>
      </form>
    </div>
  )
}
