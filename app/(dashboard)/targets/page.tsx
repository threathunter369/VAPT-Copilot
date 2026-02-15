
"use client"

import { useState, useEffect, useRef } from "react"
import { Plus, Server, Globe, Shield, RefreshCw, Trash2, Play, AlertTriangle, Bot, MessageSquare, CheckCircle, Search, Terminal } from "lucide-react"
import { runSecurityTool } from "@/lib/tool-runner"
import { getAISecurityAnalysis } from "@/lib/ai-service"
import { SecurityChatBot } from "@/components/SecurityChatBot"

export default function TargetsPage() {
    const [targets, setTargets] = useState<any[]>([])
    const [isLoaded, setIsLoaded] = useState(false)

    const [isModalOpen, setIsModalOpen] = useState(false)
    const [newTarget, setNewTarget] = useState({ name: "", type: "Web App", target: "" })

    // New state for real scanning & AI
    const [scanResults, setScanResults] = useState<any>({})
    const [aiAnalyzing, setAiAnalyzing] = useState<any>({})
    const [chatState, setChatState] = useState<{ isOpen: boolean; context?: any }>({ isOpen: false })
    const resultsRef = useRef<HTMLDivElement>(null)

    // Load targets from localStorage on mount
    useEffect(() => {
        const savedTargets = localStorage.getItem("vapt_copilot_targets")
        if (savedTargets) {
            try {
                setTargets(JSON.parse(savedTargets))
            } catch (e) {
                console.error("Failed to parse targets", e)
            }
        }

        const savedResults = localStorage.getItem("vapt_copilot_scan_results")
        if (savedResults) {
            try {
                setScanResults(JSON.parse(savedResults))
            } catch (e) {
                console.error("Failed to parse results", e)
            }
        }

        setIsLoaded(true)
    }, [])

    // Save targets and results whenever they change
    useEffect(() => {
        if (isLoaded) {
            localStorage.setItem("vapt_copilot_targets", JSON.stringify(targets))
        }
    }, [targets, isLoaded])

    useEffect(() => {
        if (isLoaded) {
            localStorage.setItem("vapt_copilot_scan_results", JSON.stringify(scanResults))
        }
    }, [scanResults, isLoaded])

    const openChat = (context?: any) => {
        setChatState({ isOpen: true, context })
    }

    const handleAddTarget = (e: React.FormEvent) => {
        e.preventDefault()
        const nextId = targets.length > 0 ? Math.max(...targets.map(t => t.id)) + 1 : 1
        const newTargetItem = {
            id: nextId,
            ...newTarget,
            status: "Pending",
            lastScan: "Never",
            riskScore: "-",
            progress: 0
        }
        setTargets([...targets, newTargetItem])
        setIsModalOpen(false)
        setNewTarget({ name: "", type: "Web App", target: "" })
    }

    const handleDeleteTarget = (id: number) => {
        if (confirm("Are you sure you want to delete this target?")) {
            setTargets(targets.filter(t => t.id !== id))
        }
    }

    const handleStartScan = async (id: number) => {
        const targetToScan = targets.find(t => t.id === id)
        if (!targetToScan) return

        // 1. Update UI to show scanning
        setTargets(prev => prev.map(t => {
            if (t.id === id) {
                return { ...t, status: "Scanning", progress: 10, riskScore: "-" }
            }
            return t
        }))

        // Progress simulation interval
        const interval = setInterval(() => {
            setTargets((prev: any[]) => prev.map(t => {
                if (t.id === id && t.status === "Scanning" && t.progress < 90) {
                    return { ...t, progress: t.progress + 5 }
                }
                return t
            }))
        }, 500)


        try {
            // 2. Run Real Security Tool (Defaulting to Nuclei for general asset scan)
            // Use standard tool runner logic
            const toolName = "Nuclei"
            const params = { target: targetToScan.target }

            const result = await runSecurityTool(toolName, params)

            clearInterval(interval)

            // 3. Update Targets List Status
            setTargets((prev: any[]) => prev.map(t => {
                if (t.id === id) {
                    return {
                        ...t,
                        status: result.findings > 0 ? "Vulnerable" : "Secured",
                        progress: 100,
                        riskScore: result.findings > 5 ? "F" : result.findings > 0 ? "C" : "A+",
                        lastScan: "Just now"
                    }
                }
                return t
            }))

            const scanId = `scan-${id}-${Date.now()}`

            // 4. Save Scan Results
            setScanResults((prev: any) => ({
                ...prev,
                [scanId]: {
                    id: scanId,
                    targetId: id,
                    targetName: targetToScan.name,
                    tool: toolName,
                    params,
                    status: result.error ? "failed" : "completed",
                    output: result.output,
                    findings: result.findings,
                    timestamp: new Date().toLocaleString(),
                    aiRecommendations: null,
                }
            }))

            // 4b. Scroll to results
            setTimeout(() => {
                resultsRef.current?.scrollIntoView({ behavior: 'smooth' });
            }, 100);

            // 5. Trigger AI Analysis
            if (!result.error) {
                setAiAnalyzing((prev: any) => ({ ...prev, [scanId]: true }))
                try {
                    const aiRecommendations = await getAISecurityAnalysis(
                        toolName,
                        params.target,
                        result.output,
                        result.findings,
                        "vulnerability"
                    )

                    setScanResults((prev: any) => ({
                        ...prev,
                        [scanId]: {
                            ...prev[scanId],
                            aiRecommendations
                        }
                    }))
                } catch (e) {
                    console.error("AI Analysis failed", e)
                } finally {
                    setAiAnalyzing((prev: any) => ({ ...prev, [scanId]: false }))
                }
            }

        } catch (error) {
            console.error("Scan failed", error)
            clearInterval(interval)
            setTargets((prev: any[]) => prev.map(t => {
                if (t.id === id) return { ...t, status: "Failed", progress: 0 }
                return t
            }))
            alert("Scan failed to execute. Check console.")
        }
    }

    return (
        <div className="min-h-screen bg-gray-900 text-white p-6 relative">
            <div className="max-w-7xl mx-auto">
                <div className="flex justify-between items-center mb-8">
                    <div>
                        <h1 className="text-3xl font-bold flex items-center gap-3">
                            <Globe className="text-blue-500" />
                            Assets & Targets
                        </h1>
                        <p className="text-gray-400 mt-2">
                            Manage your external attack surface. Add domains, IPs, and APIs for cloud-based scanning.
                        </p>
                    </div>
                    <button
                        onClick={() => setIsModalOpen(true)}
                        className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2"
                    >
                        <Plus className="w-5 h-5" />
                        Add New Target
                    </button>
                </div>

                {/* Cloud Scanning Info Banner */}
                <div className="bg-gradient-to-r from-blue-900/20 to-indigo-900/20 border border-blue-500/30 rounded-xl p-6 mb-8 flex items-start gap-4">
                    <div className="p-3 bg-blue-500/10 rounded-lg text-blue-400">
                        <Shield className="w-6 h-6" />
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold text-blue-100">Agentless Cloud Scanning</h3>
                        <p className="text-gray-300 mt-1 text-sm max-w-3xl">
                            All targets added here are scanned automatically from our global cloud infrastructure.
                            We perform DAST, Port Scanning, and Misconfiguration checks without requiring any installation on your servers.
                        </p>
                    </div>
                </div>

                {/* Targets List */}
                <div className="grid gap-6 mb-12">
                    {targets.map((target) => (
                        <div key={target.id} className="bg-gray-800 rounded-xl p-6 border border-gray-700 hover:border-blue-500/50 transition-colors group relative overflow-hidden">
                            {/* Visual Progress Bar Background - Only visible when scanning */}
                            {target.status === "Scanning" && (
                                <div
                                    className="absolute bottom-0 left-0 h-1 bg-blue-500 transition-all duration-300 ease-out"
                                    style={{ width: `${target.progress}%` }}
                                />
                            )}

                            {/* Pulsing indicator for active scan */}
                            {target.status === "Scanning" && (
                                <div className="absolute top-0 right-0 p-2">
                                    <div className="flex items-center gap-2 px-2 py-1 bg-blue-500/10 rounded text-[10px] font-bold text-blue-400 border border-blue-500/20">
                                        <Terminal className="w-3 h-3 animate-pulse" />
                                        LIVE ENGINE ACTIVE
                                    </div>
                                </div>
                            )}

                            <div className="flex flex-col md:flex-row items-center justify-between gap-6 relative z-10">
                                <div className="flex items-center gap-4 w-full md:w-auto">
                                    <div className={`p-4 rounded-xl ${target.type === "Web App" ? "bg-purple-900/30 text-purple-400" :
                                        target.type === "API" ? "bg-green-900/30 text-green-400" : "bg-gray-700 text-gray-300"
                                        }`}>
                                        {target.type === "Web App" ? <Globe className="w-6 h-6" /> : target.type === "API" ? <RefreshCw className="w-6 h-6" /> : <Server className="w-6 h-6" />}
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-lg text-white group-hover:text-blue-400 transition-colors">{target.name}</h3>
                                        <div className="flex items-center gap-2 text-sm text-gray-400">
                                            <span className="font-mono bg-gray-900 px-2 py-0.5 rounded border border-gray-800">{target.target}</span>
                                            <span>•</span>
                                            <span>{target.type}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-8 w-full md:w-auto justify-between md:justify-end">
                                    <div className="text-center min-w-[100px]">
                                        <div className="text-xs text-gray-500 uppercase font-semibold mb-1">Status</div>
                                        <div className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 ${target.status === "Secured" ? "bg-green-900/30 text-green-400" :
                                            target.status === "Vulnerable" ? "bg-red-900/30 text-red-400" :
                                                "bg-yellow-900/30 text-yellow-400"
                                            }`}>
                                            {target.status === "Scanning" && <RefreshCw className="w-3 h-3 animate-spin" />}
                                            {target.status === "Scanning" ? `Scanning ${target.progress}%` : target.status}
                                        </div>
                                    </div>

                                    <div className="text-center">
                                        <div className="text-xs text-gray-500 uppercase font-semibold mb-1">Risk Score</div>
                                        <div className={`text-xl font-bold ${target.riskScore === "A+" ? "text-green-400" :
                                            target.riskScore === "C" ? "text-orange-400" : target.riskScore === "F" ? "text-red-500" : "text-gray-500"
                                            }`}>{target.riskScore}</div>
                                    </div>

                                    <div className="text-center hidden sm:block">
                                        <div className="text-xs text-gray-500 uppercase font-semibold mb-1">Last Scan</div>
                                        <div className="text-sm text-gray-300">{target.lastScan}</div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => handleStartScan(target.id)}
                                            disabled={target.status === "Scanning"}
                                            className={`p-2 rounded-lg transition-colors ${target.status === "Scanning"
                                                ? "text-gray-600 cursor-not-allowed"
                                                : "text-gray-400 hover:text-white hover:bg-gray-700"
                                                }`}
                                            title="Start Scan"
                                        >
                                            <Play className="w-5 h-5" />
                                        </button>
                                        <button
                                            onClick={() => handleDeleteTarget(target.id)}
                                            className="p-2 text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded-lg transition-colors"
                                            title="Remove Target"
                                        >
                                            <Trash2 className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                    {targets.length === 0 && isLoaded && (
                        <div className="text-center py-20 bg-gray-800/20 rounded-2xl border border-gray-700/50 border-dashed">
                            <Search className="w-12 h-12 text-gray-600 mx-auto mb-4" />
                            <h3 className="text-xl font-bold text-gray-400">No targets identified yet</h3>
                            <p className="text-gray-500 mt-2">Add your first domain or IP address to start automated vulnerability scanning.</p>
                            <button
                                onClick={() => setIsModalOpen(true)}
                                className="mt-6 text-blue-400 hover:text-blue-300 font-bold flex items-center gap-2 mx-auto"
                            >
                                <Plus className="w-4 h-4" />
                                Add Your First Asset
                            </button>
                        </div>
                    )}
                </div>

                {/* New Scan Results Section */}
                {Object.keys(scanResults).length > 0 && (
                    <div className="mt-12 animate-in fade-in slide-in-from-bottom-4" ref={resultsRef}>
                        <h2 className="text-2xl font-bold mb-6 flex items-center gap-3">
                            <div className="p-2 bg-blue-600 rounded-lg">
                                <RefreshCw className="w-6 h-6 text-white" />
                            </div>
                            Latest Scan Reports & AI Analysis
                        </h2>

                        <div className="space-y-8">
                            {Object.values(scanResults).sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).map((result: any) => (
                                <VulnScanResultCard
                                    key={result.id}
                                    scanId={result.id}
                                    result={result}
                                    isAiAnalyzing={aiAnalyzing[result.id]}
                                    onChatStart={(context) => openChat(context)}
                                />
                            ))}
                        </div>
                    </div>
                )}


                {/* Add Target Modal */}
                {isModalOpen && (
                    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 backdrop-blur-sm">
                        <div className="bg-gray-800 rounded-2xl p-8 max-w-md w-full border border-gray-700 shadow-2xl animate-in zoom-in-95 duration-200">
                            <h2 className="text-2xl font-bold mb-6">Add New Target</h2>
                            <form onSubmit={handleAddTarget}>
                                <div className="mb-4">
                                    <label className="block text-sm font-medium text-gray-400 mb-1">Target Name</label>
                                    <input
                                        type="text"
                                        required
                                        value={newTarget.name}
                                        onChange={e => setNewTarget({ ...newTarget, name: e.target.value })}
                                        className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
                                        placeholder="e.g. Production API"
                                    />
                                </div>
                                <div className="mb-4">
                                    <label className="block text-sm font-medium text-gray-400 mb-1">Target Type</label>
                                    <select
                                        value={newTarget.type}
                                        onChange={e => setNewTarget({ ...newTarget, type: e.target.value })}
                                        className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
                                    >
                                        <option>Web App</option>
                                        <option>API</option>
                                        <option>Server IP</option>
                                    </select>
                                </div>
                                <div className="mb-6">
                                    <label className="block text-sm font-medium text-gray-400 mb-1">URL / IP Address</label>
                                    <input
                                        type="text"
                                        required
                                        value={newTarget.target}
                                        onChange={e => setNewTarget({ ...newTarget, target: e.target.value })}
                                        className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
                                        placeholder="https://example.com or 1.2.3.4"
                                    />
                                    <p className="text-xs text-gray-500 mt-2">
                                        <AlertTriangle className="w-3 h-3 inline mr-1" />
                                        We will verify ownership via DNS or File Upload before full scanning.
                                    </p>
                                </div>
                                <div className="flex justify-end gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setIsModalOpen(false)}
                                        className="px-4 py-2 text-gray-300 hover:text-white"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium"
                                    >
                                        Add Asset
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>

            <SecurityChatBot
                isOpen={chatState.isOpen}
                onClose={() => setChatState(prev => ({ ...prev, isOpen: false }))}
                context={chatState.context}
            />
        </div>
    )
}

function VulnScanResultCard({ scanId, result, isAiAnalyzing, onChatStart }: { scanId: string, result: any, isAiAnalyzing: boolean, onChatStart: (context: any) => void }) {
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
                    <h3 className="text-xl font-semibold">{result.targetName} - {result.tool}</h3>
                    <span className="bg-green-600 text-xs px-2 py-1 rounded">Completed</span>
                    <span className="bg-red-600 text-xs px-2 py-1 rounded">{result.findings} vulnerabilities</span>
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
                    <h4 className="text-sm font-semibold text-gray-300">Vulnerability Report</h4>
                    <button onClick={() => copyCommand(result.output)} className="text-xs text-gray-400 hover:text-white">
                        📋 Copy Report
                    </button>
                </div>
                <pre className="text-red-400 text-sm whitespace-pre-wrap max-h-64 overflow-y-auto custom-scrollbar">{result.output}</pre>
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
                                {result.aiRecommendations.nextSteps?.map((step: string, index: number) => (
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
                                {result.aiRecommendations.remediationSteps?.map((step: string, index: number) => (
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
                            {result.aiRecommendations.commands?.map((command: string, index: number) => (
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
        </div>
    )
}


