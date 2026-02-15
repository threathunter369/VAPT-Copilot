"use client"

import { useState, useEffect } from "react"
import { getAISecurityAnalysis } from "@/lib/ai-service"
import { AIChatBox } from "@/components/ai-chat-box"
import { runSecurityTool } from "@/lib/tool-runner"
import { useRouter } from "next/navigation"
import { RefreshCw, Terminal, Globe, Activity, Search, Shield, Terminal as TerminalIcon } from "lucide-react"
import { LiveTerminal } from "@/components/LiveTerminal"

export default function ReconPage() {
  const router = useRouter()
  const [activeScans, setActiveScans] = useState<any>({})
  const [scanResults, setScanResults] = useState<any>({})
  const [aiAnalyzing, setAiAnalyzing] = useState<any>({})
  const [chatOpen, setChatOpen] = useState(false)
  const [selectedResult, setSelectedResult] = useState<any>(null)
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

  const runTool = async (tool: string, params: any) => {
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

    // Progress simulation
    const progressInterval = setInterval(() => {
      setActiveScans((prev: any) => {
        if (!prev[scanId]) {
          clearInterval(progressInterval);
          return prev;
        }
        const currentProgress = prev[scanId].progress || 0;
        if (currentProgress >= 90) return prev;
        return {
          ...prev,
          [scanId]: { ...prev[scanId], progress: currentProgress + Math.floor(Math.random() * 5) + 2 }
        };
      });
    }, 1500);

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
        }
      }))

      clearInterval(progressInterval);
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
            params.target,
            result.output,
            result.findings,
            "reconnaissance",
          )
          setScanResults((prev: any) => ({
            ...prev,
            [scanId]: {
              ...prev[scanId],
              aiRecommendations,
            }
          }))
        } catch (error) { console.error(error) }
        finally {
          setAiAnalyzing((prev: any) => {
            const newState = { ...prev }
            delete newState[scanId]
            return newState
          })
        }
      }
    } catch (e) {
      console.error(e)
      clearInterval(progressInterval);
      setActiveScans((prev: any) => {
        const newScans = { ...prev }
        delete newScans[scanId]
        return newScans
      })
    }
  }


  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Navigation */}


      <main className="max-w-7xl mx-auto py-6 px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white flex items-center mb-4">
            <span className="text-blue-500 mr-3">🔍</span>
            Reconnaissance Tools
          </h1>
          <p className="text-gray-400">
            Discover and enumerate target assets using industry-leading reconnaissance tools with real-time AI analysis.
          </p>

          {/* AI Status Indicator */}
          <div className="mt-4 flex items-center space-x-2">
            <div className="flex items-center space-x-2 bg-green-900/20 text-green-400 px-3 py-1 rounded-full text-sm">
              <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
              <span>AI Assistant: Online</span>
            </div>
            <div className="flex items-center space-x-2 bg-blue-900/20 text-blue-400 px-3 py-1 rounded-full text-sm">
              <span>🤖</span>
              <span>Gemini + GPT-4 Powered</span>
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
                Active Reconnaissance Investigations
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
                          Enumerating Assets...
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
                <h3 className="text-lg font-semibold text-purple-300">AI Analysis in Progress</h3>
                <p className="text-purple-200 text-sm">
                  Our AI security experts are analyzing your scan results to provide intelligent recommendations...
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Subdomain Enumeration Tools */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-blue-500 mr-2">🌐</span>
            Subdomain Enumeration
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {/* Subfinder */}
            <ToolCard
              icon="🌐"
              title="Subfinder"
              description="Fast passive subdomain enumeration tool"
              color="bg-blue-600"
              onRun={(params) => runTool("Subfinder", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[{ name: "target", label: "Domain", placeholder: "example.com", type: "text" }]}
            />

            {/* Gobuster */}
            <ToolCard
              icon="📁"
              title="Gobuster"
              description="Fast directory and file brute-forcer"
              color="bg-green-600"
              onRun={(params) => runTool("Gobuster", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[{ name: "target", label: "Domain/URL", placeholder: "https://example.com", type: "text" }]}
            />

            {/* Amass */}
            <ToolCard
              icon="🎯"
              title="Amass"
              description="In-depth attack surface mapping"
              color="bg-purple-600"
              onRun={(params) => runTool("Amass", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[
                { name: "target", label: "Domain", placeholder: "example.com", type: "text" },
                {
                  name: "mode",
                  label: "Mode",
                  type: "select",
                  options: [
                    { value: "passive", label: "Passive" },
                    { value: "active", label: "Active" },
                    { value: "intel", label: "Intelligence" },
                  ],
                },
              ]}
            />
          </div>
        </div>

        {/* Web Analysis Tools */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-green-500 mr-2">🌍</span>
            Web Analysis
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {/* httpx */}
            <ToolCard
              icon="🌍"
              title="httpx"
              description="Fast and multi-purpose HTTP toolkit"
              color="bg-green-600"
              onRun={(params) => runTool("httpx", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[{ name: "target", label: "URL", placeholder: "https://example.com", type: "text" }]}
            />

            {/* Katana */}
            <ToolCard
              icon="🕷️"
              title="Katana"
              description="Next-generation crawling framework"
              color="bg-red-600"
              onRun={(params) => runTool("Katana", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[
                { name: "target", label: "URL", placeholder: "https://example.com", type: "text" },
                {
                  name: "depth",
                  label: "Depth",
                  type: "select",
                  options: [
                    { value: "1", label: "Depth 1" },
                    { value: "2", label: "Depth 2" },
                    { value: "3", label: "Depth 3" },
                    { value: "5", label: "Depth 5" },
                  ],
                },
                { name: "custom_flags", label: "Custom Katana Flags (Optional)", placeholder: "-jc -kf -aff", type: "text" },
              ]}
            />

            {/* GAU */}
            <ToolCard
              icon="🔗"
              title="GAU"
              description="Fetch known URLs from various sources"
              color="bg-yellow-600"
              onRun={(params) => runTool("GAU", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[{ name: "target", label: "Domain", placeholder: "example.com", type: "text" }]}
            />
          </div>
        </div>

        {/* Port Scanning Tools */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-purple-500 mr-2">🔌</span>
            Port Scanning
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Naabu */}
            <ToolCard
              icon="🔌"
              title="Naabu"
              description="Fast port scanner written in Go"
              color="bg-purple-600"
              onRun={(params) => runTool("Naabu", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[
                { name: "target", label: "Target", placeholder: "example.com", type: "text" },
                {
                  name: "ports",
                  label: "Ports",
                  type: "select",
                  options: [
                    { value: "top-1000", label: "Top 1000 ports" },
                    { value: "1-65535", label: "All ports" },
                    { value: "80,443,8080,8443", label: "Common web ports" },
                  ],
                },
                { name: "custom_ports", label: "Specific Ports (Optional)", placeholder: "22,80,443,3306,5432", type: "text" },
              ]}
            />
          </div>
        </div>

        {/* Historical Data Tools */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-indigo-500 mr-2">⏰</span>
            Historical Data
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Waybackurls */}
            <ToolCard
              icon="⏰"
              title="Waybackurls"
              description="Fetch URLs from Wayback Machine"
              color="bg-indigo-600"
              onRun={(params) => runTool("Waybackurls", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[{ name: "target", label: "Domain", placeholder: "example.com", type: "text" }]}
            />
          </div>
        </div>

        {/* OSINT Tools */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-orange-500 mr-2">🕵️</span>
            OSINT & Intelligence
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {/* Gitleaks */}
            <ToolCard
              icon="🔑"
              title="Gitleaks"
              description="Detect secrets in git repos"
              color="bg-gray-600"
              onRun={(params) => runTool("Gitleaks", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[{ name: "target", label: "Repo URL", placeholder: "https://github.com/org/repo", type: "text" }]}
            />

            {/* The Harvester */}
            <ToolCard
              icon="📧"
              title="The Harvester"
              description="Gather emails, subdomains, and more"
              color="bg-orange-600"
              onRun={(params) => runTool("The Harvester", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[
                { name: "target", label: "Domain", placeholder: "example.com", type: "text" },
                {
                  name: "source",
                  label: "Source",
                  type: "select",
                  options: [
                    { value: "all", label: "All sources" },
                    { value: "google", label: "Google" },
                    { value: "bing", label: "Bing" },
                    { value: "linkedin", label: "LinkedIn" },
                  ],
                },
              ]}
            />

            {/* SpiderFoot */}
            <ToolCard
              icon="🕷️"
              title="SpiderFoot"
              description="Automated OSINT reconnaissance"
              color="bg-red-600"
              onRun={(params) => runTool("SpiderFoot", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[{ name: "target", label: "Target", placeholder: "example.com", type: "text" }]}
            />

            {/* Shodan */}
            <ToolCard
              icon="🌐"
              title="Shodan"
              description="Search engine for Internet-connected devices"
              color="bg-blue-600"
              onRun={(params) => runTool("Shodan", params)}
              onTerminalOpen={() => setTerminalState({ isOpen: true, tool: "recon" })}
              fields={[{ name: "target", label: "Query", placeholder: "hostname:example.com", type: "text" }]}
            />
          </div>
        </div>

        {/* Scan Results */}
        {Object.keys(scanResults).length > 0 && (
          <div className="bg-gray-800 rounded-lg p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold flex items-center">
                <span className="text-green-500 mr-2">📊</span>
                Scan Results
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
            <div className="space-y-6">
              {Object.entries(scanResults).map(([scanId, result]) => (
                <ScanResultCard 
                  key={scanId} 
                  scanId={scanId} 
                  result={result} 
                  onDelete={() => {
                    setScanResults((prev: any) => {
                      const newResults = { ...prev }
                      delete newResults[scanId]
                      localStorage.setItem('scanResults', JSON.stringify(newResults))
                      return newResults
                    })
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* File Upload Section */}
        <div className="mt-8 mb-8">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center">
            <span className="text-blue-500 mr-2">📁</span>
            File Upload / Wordlists
          </h2>
          <p className="text-gray-400 mb-4">
            Upload wordlists, payload files, or text files from your computer to use with the tools above.
          </p>
          <FileUploadSection />
        </div>
      </main>

      {/* Live Terminal */}
      <LiveTerminal
        isOpen={terminalState.isOpen}
        onClose={() => setTerminalState({ isOpen: false, tool: '' })}
        tool={terminalState.tool}
      />
    </div>
  )
}

interface ToolCardProps {
  icon: string
  title: string
  description: string
  color: string
  onRun: (params: any) => Promise<void>
  onTerminalOpen: () => void
  fields: { name: string; label: string; placeholder?: string; type?: string; options?: { value: string; label: string }[]; required?: boolean }[]
}

function ToolCard({ icon, title, description, color, onRun, onTerminalOpen, fields }: ToolCardProps) {
  const [params, setParams] = useState<Record<string, string>>({})
  const [isRunning, setIsRunning] = useState(false)

  const handleRun = async () => {
    if (isRunning) return

    // Validate required fields
    const requiredFields = fields.filter((field) => field.required !== false)
    for (const field of requiredFields) {
      if (!params[field.name]) {
        alert(`Please fill in the ${field.label} field`)
        return
      }
    }

    setIsRunning(true)
    try {
      await onRun(params)
    } finally {
      setTimeout(() => setIsRunning(false), 2000)
    }
  }

  return (
    <div className="bg-gray-800 rounded-lg p-6 border border-gray-700 hover:border-gray-600 transition-colors">
      <div className="flex items-center mb-4">
        <span className="text-2xl mr-3">{icon}</span>
        <div>
          <h3 className="text-lg font-semibold text-white">{title}</h3>
          <p className="text-gray-400 text-sm">{description}</p>
        </div>
      </div>

      <div className="space-y-3 mb-4">
        {fields.map((field) => (
          <div key={field.name}>
            <label className="block text-sm font-medium text-gray-300 mb-1">{field.label}</label>
            {field.type === "select" && field.options ? (
              <select
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={params[field.name] || ""}
                onChange={(e) => setParams((prev) => ({ ...prev, [field.name]: e.target.value }))}
              >
                <option value="">Select {field.label}</option>
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={field.type || "text"}
                placeholder={field.placeholder}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={params[field.name] || ""}
                onChange={(e) => setParams((prev) => ({ ...prev, [field.name]: e.target.value }))}
              />
            )}
          </div>
        ))}
      </div>

      <button
        onClick={handleRun}
        disabled={isRunning}
        className={`w-full py-2 px-4 rounded-md font-medium transition-colors ${isRunning ? "bg-gray-600 text-gray-400 cursor-not-allowed" : `${color} hover:opacity-90 text-white`
          }`}
      >
        {isRunning ? "Running..." : "Run Tool"}
      </button>
      <button
        onClick={onTerminalOpen}
        className="w-full mt-2 bg-gray-900 border border-gray-700 hover:border-blue-500/50 text-gray-400 hover:text-white font-medium py-2 px-4 rounded transition-all flex items-center justify-center gap-2 group"
      >
        <TerminalIcon className="w-4 h-4 group-hover:text-blue-500 transition-colors" />
        <span>Launch Expert Terminal</span>
      </button>
    </div>
  )
}

// Scan Result Card Component
function ScanResultCard({ scanId, result, onDelete }: { scanId: string, result: any, onDelete?: () => void }) {
  const router = useRouter()
  const [showOutput, setShowOutput] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)

  return (
    <div className="bg-gray-700 rounded-lg p-6 border border-gray-600">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-3">
          <span className="text-2xl">
            {result.tool === "Subfinder" && "🌐"}
            {result.tool === "Sublist3r" && "🔍"}
            {result.tool === "Amass" && "🎯"}
            {result.tool === "httpx" && "🌍"}
            {result.tool === "Katana" && "🕷️"}
            {result.tool === "GAU" && "🔗"}
            {result.tool === "Naabu" && "🔌"}
            {result.tool === "Waybackurls" && "⏰"}
            {result.tool === "Gitgraber" && "📁"}
            {result.tool === "The Harvester" && "📧"}
            {result.tool === "SpiderFoot" && "🕷️"}
            {result.tool === "Shodan" && "🌐"}
          </span>
          <div>
            <h3 className="text-lg font-semibold text-white">{result.tool}</h3>
            <p className="text-gray-400 text-sm">Target: {result.params.target}</p>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <span className="bg-green-600 text-white text-xs px-2 py-1 rounded">Completed</span>
          <span className="text-gray-400 text-sm">{result.timestamp}</span>
        </div>
      </div>

      {/* Results Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <div className="bg-gray-800 rounded p-3">
          <div className="text-2xl font-bold text-green-400">{result.findings}</div>
          <div className="text-sm text-gray-400">Findings</div>
        </div>
        <div className="bg-gray-800 rounded p-3">
          <div className="text-2xl font-bold text-blue-400">{result.status === "completed" ? "✓" : "⏳"}</div>
          <div className="text-sm text-gray-400">Status</div>
        </div>
        <div className="bg-gray-800 rounded p-3">
          <div className="text-2xl font-bold text-purple-400">{result.aiRecommendations ? "🤖" : "⏳"}</div>
          <div className="text-sm text-gray-400">AI Analysis</div>
        </div>
      </div>

      {/* AI Recommendations */}
      {result.aiRecommendations && (
        <div className="bg-gradient-to-r from-purple-900/20 to-blue-900/20 border border-purple-500/30 rounded-lg p-4 mb-4">
          <h4 className="text-lg font-semibold text-purple-300 mb-3 flex items-center">
            <span className="mr-2">🤖</span>
            AI Security Analysis
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h5 className="font-medium text-white mb-2">Risk Assessment</h5>
              <div className="flex items-center space-x-2">
                <span
                  className={`px-2 py-1 rounded text-xs font-medium ${result.aiRecommendations.riskLevel === "Critical"
                    ? "bg-red-600 text-white"
                    : result.aiRecommendations.riskLevel === "High"
                      ? "bg-orange-600 text-white"
                      : result.aiRecommendations.riskLevel === "Medium"
                        ? "bg-yellow-600 text-white"
                        : "bg-green-600 text-white"
                    }`}
                >
                  {result.aiRecommendations.riskLevel}
                </span>
                <span className="text-gray-300 text-sm">{result.aiRecommendations.riskScore}/10</span>
              </div>
            </div>
            <div>
              <h5 className="font-medium text-white mb-2">Priority Targets</h5>
              <div className="text-sm text-gray-300">
                {result.aiRecommendations.priorityTargets?.slice(0, 2).join(", ")}
                {result.aiRecommendations.priorityTargets?.length > 2 && "..."}
              </div>
            </div>
          </div>
          <div className="mt-3">
            <h5 className="font-medium text-white mb-2">Next Steps</h5>
            <ul className="text-sm text-gray-300 space-y-1">
              {result.aiRecommendations.nextSteps?.slice(0, 3).map((step: string, index: number) => (
                <li key={index} className="flex items-start">
                  <span className="text-purple-400 mr-2">•</span>
                  {step}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center space-x-3 flex-wrap gap-y-2">
        <button
          onClick={() => setShowOutput(!showOutput)}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors"
        >
          {showOutput ? "Hide Output" : "Show Output"}
        </button>
        <button
          onClick={() => setChatOpen(true)}
          className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center space-x-2"
        >
          <span>🤖</span>
          <span>Chat with AI</span>
        </button>
        <button
          onClick={() => router.push(`/reports?scanId=${scanId}`)}
          className="bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors"
        >
          Export Results
        </button>
        {onDelete && (
          <button
            onClick={() => {
              if (confirm('Delete this scan result?')) {
                onDelete()
              }
            }}
            className="text-red-400 hover:text-red-300 px-3 py-2 hover:bg-red-500/10 rounded transition-colors text-sm"
            title="Delete this result"
          >
            🗑️ Delete
          </button>
        )}
      </div>

      {/* Output Display */}
      {showOutput && (
        <div className="mt-4 bg-gray-900 rounded-lg p-4 border border-gray-600">
          <h4 className="text-sm font-medium text-gray-300 mb-2">Raw Output:</h4>
          <pre className="text-sm text-gray-300 whitespace-pre-wrap overflow-x-auto">{result.output}</pre>
        </div>
      )}

      {/* AI Chat Box */}
      <AIChatBox scanResult={result} isOpen={chatOpen} onClose={() => setChatOpen(false)} />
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
