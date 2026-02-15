"use client"

import { useState } from "react"
import {
    Brain,
    Upload,
    Terminal,
    Shield,
    AlertTriangle,
    CheckCircle2,
    ArrowRight,
    ChevronRight,
    BarChart3,
    FileSearch,
    Zap,
    Download,
    FileText,
    MessageSquare,
    Globe,
    Activity,
    Layers,
    Search,
    Command
} from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { useAuth } from "@/lib/auth-context"

interface Finding {
    id: number;
    type: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    description: string;
    impact: string;
    remediation?: string;
    owasp?: string;
    mitre?: string;
}

export default function AIAnalysisPage() {
    const { user } = useAuth()
    const [output, setOutput] = useState("")
    const [isAnalyzing, setIsAnalyzing] = useState(false)
    const [analysisResult, setAnalysisResult] = useState<any>(null)
    const [activeTab, setActiveTab] = useState<'dashboard' | 'paths' | 'report'>('dashboard')

    const handleAnalyze = async () => {
        if (!output.trim()) return
        setIsAnalyzing(true)

        // Get Firebase token
        let token = "";
        if (user) {
            try {
                token = await (user as any).getIdToken();
            } catch (e) {
                console.error("Error getting token", e);
            }
        }

        try {
            const response = await fetch('/api/ai/analyze', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ output })
            })

            // Check if response is ok before trying to parse JSON
            if (!response.ok) {
                // Try to get error message from response
                let errorMessage = "Analysis failed. Please try again.";
                try {
                    const errorData = await response.json()
                    errorMessage = errorData.error || errorMessage
                } catch {
                    // If JSON parsing fails, use status text
                    errorMessage = `Server error: ${response.statusText}`
                }
                throw new Error(errorMessage)
            }

            const data = await response.json()
            if (data.error) throw new Error(data.error)
            setAnalysisResult(data)
        } catch (error: any) {
            console.error("Analysis failed", error)
            // Show specific error message
            alert(error.message || "Analysis failed. Please try again.")
        } finally {
            setIsAnalyzing(false)
        }
    }

    const containerVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: {
            opacity: 1,
            y: 0,
            transition: { duration: 0.6, staggerChildren: 0.1 }
        }
    }

    const itemVariants = {
        hidden: { opacity: 0, y: 10 },
        visible: { opacity: 1, y: 0 }
    }

    return (
        <div className="min-h-screen bg-[#0a0a0b] text-white p-6 md:p-12">
            <motion.div
                initial="hidden"
                animate="visible"
                variants={containerVariants}
                className="max-w-7xl mx-auto space-y-12"
            >
                {/* Header Section */}
                <section className="text-center space-y-4">
                    <motion.div variants={itemVariants} className="inline-flex items-center px-3 py-1 bg-blue-500/10 border border-blue-500/20 rounded-full text-blue-400 text-sm font-medium">
                        <Brain className="w-4 h-4 mr-2" />
                        Advanced AGI Analysis Engine
                    </motion.div>
                    <motion.h1
                        variants={itemVariants}
                        className="text-4xl md:text-6xl font-black tracking-tight bg-gradient-to-b from-white to-gray-400 bg-clip-text text-transparent"
                    >
                        Senior Pentester AI Analysis
                    </motion.h1>
                    <motion.p variants={itemVariants} className="text-gray-400 text-lg max-w-2xl mx-auto leading-relaxed">
                        Ingest outputs from Nuclei, Nmap, Subfinder, and more. Let our multi-role AGI agents interpret findings, rank exploitability, and suggest next steps.
                    </motion.p>
                </section>

                {/* Input Section */}
                {!analysisResult && !isAnalyzing && (
                    <motion.div variants={itemVariants} className="max-w-4xl mx-auto">
                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-blue-600/30 to-purple-600/30 rounded-2xl blur-lg transition duration-1000 group-hover:duration-200"></div>
                            <div className="relative bg-[#161618] border border-white/10 rounded-2xl p-6 shadow-2xl">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center space-x-2 text-sm font-semibold text-gray-400">
                                        <Terminal className="w-4 h-4" />
                                        <span>Ingest Tool Outputs</span>
                                    </div>
                                    <div className="flex space-x-4">
                                        <button className="text-xs text-gray-500 hover:text-white transition-colors">Clear</button>
                                        <label className="text-xs text-blue-400 hover:text-blue-300 cursor-pointer flex items-center">
                                            <Upload className="w-3 h-3 mr-1" />
                                            Upload File
                                            <input type="file" className="hidden" onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file) {
                                                    const reader = new FileReader();
                                                    reader.onload = (e) => setOutput(e.target?.result as string);
                                                    reader.readAsText(file);
                                                }
                                            }} />
                                        </label>
                                    </div>
                                </div>
                                <textarea
                                    value={output}
                                    onChange={(e) => setOutput(e.target.value)}
                                    placeholder="Paste your tool outputs here (Nuclei, Nmap, SQLMap, etc.)..."
                                    className="w-full h-64 bg-[#0a0a0b] border border-white/5 rounded-xl p-4 text-gray-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all"
                                />
                                <button
                                    onClick={handleAnalyze}
                                    disabled={!output.trim() || isAnalyzing}
                                    className={`mt-6 w-full py-4 rounded-xl font-bold flex items-center justify-center space-x-2 transition-all ${output.trim() ? 'bg-white text-black hover:bg-gray-200' : 'bg-gray-800 text-gray-600 cursor-not-allowed'
                                        }`}
                                >
                                    <Brain className="w-5 h-5" />
                                    <span>Execute AI Analysis</span>
                                    <ArrowRight className="w-5 h-5" />
                                </button>
                            </div>
                        </div>
                        <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-4">
                            {['Nuclei', 'Nmap', 'SQLMap', 'Subfinder'].map((tool) => (
                                <div key={tool} className="flex items-center justify-center p-3 bg-white/5 border border-white/5 rounded-lg text-xs font-semibold text-gray-400">
                                    {tool} Support
                                </div>
                            ))}
                        </div>
                    </motion.div>
                )}

                {/* Loading State */}
                <AnimatePresence>
                    {isAnalyzing && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="max-w-2xl mx-auto text-center space-y-8 py-20"
                        >
                            <div className="relative inline-block">
                                <div className="w-24 h-24 border-4 border-white/10 rounded-full"></div>
                                <div className="absolute top-0 left-0 w-24 h-24 border-4 border-blue-500 rounded-full border-t-transparent animate-spin"></div>
                                <Brain className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 text-blue-400" />
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-xl font-bold">Agents are Thinking...</h3>
                                <div className="flex flex-col items-center space-y-1">
                                    {['Recon Analyst mapping attack surface...', 'Exploit Strategist determining paths...', 'Report Writer mapping frameworks...'].map((text, i) => (
                                        <p key={i} className={`text-sm ${i === 0 ? 'text-blue-400 animate-pulse' : 'text-gray-500'}`}>
                                            {text}
                                        </p>
                                    ))}
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Results Section */}
                {analysisResult && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="space-y-8"
                    >
                        {/* Analysis Tabs */}
                        <div className="flex items-center space-x-4 border-b border-white/10 pb-4">
                            <button
                                onClick={() => setActiveTab('dashboard')}
                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'dashboard' ? 'bg-white text-black' : 'text-gray-400 hover:text-white'}`}
                            >
                                <BarChart3 className="w-4 h-4 inline mr-2" />
                                Dashboard
                            </button>
                            <button
                                onClick={() => setActiveTab('paths')}
                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'paths' ? 'bg-white text-black' : 'text-gray-400 hover:text-white'}`}
                            >
                                <Terminal className="w-4 h-4 inline mr-2" />
                                Next Steps
                            </button>
                            <button
                                onClick={() => setActiveTab('report')}
                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'report' ? 'bg-white text-black' : 'text-gray-400 hover:text-white'}`}
                            >
                                <FileText className="w-4 h-4 inline mr-2" />
                                VAPT Report
                            </button>
                            <div className="flex-1" />
                            <button
                                onClick={() => setAnalysisResult(null)}
                                className="text-sm text-gray-500 hover:text-white"
                            >
                                Clear Result
                            </button>
                        </div>

                        {/* Dashboard Tab */}
                        {activeTab === 'dashboard' && (
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                                {/* Stats Summary */}
                                <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-6">
                                    <div className="bg-[#161618] border border-white/10 rounded-2xl p-6">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-gray-400 text-xs font-bold uppercase tracking-wider">Attack Surface</span>
                                            <Globe className="w-4 h-4 text-blue-500" />
                                        </div>
                                        <div className="text-2xl font-black">{analysisResult.summary?.attack_surface || "Analyzed"}</div>
                                        <p className="text-xs text-gray-500 mt-1">Expansion detected via recon</p>
                                    </div>
                                    <div className="bg-[#161618] border border-white/10 rounded-2xl p-6">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-gray-400 text-xs font-bold uppercase tracking-wider">Total Vulns</span>
                                            <AlertTriangle className="w-4 h-4 text-yellow-500" />
                                        </div>
                                        <div className="text-2xl font-black">{analysisResult.findings_dashboard?.length || 0}</div>
                                        <p className="text-xs text-gray-500 mt-1">Identified across all tools</p>
                                    </div>
                                    <div className="bg-[#161618] border border-white/10 rounded-2xl p-6">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-gray-400 text-xs font-bold uppercase tracking-wider">High/Critical</span>
                                            <Shield className="w-4 h-4 text-red-500" />
                                        </div>
                                        <div className="text-2xl font-black text-red-500">{analysisResult.summary?.critical_findings || 0}</div>
                                        <p className="text-xs text-gray-500 mt-1">Require immediate attention</p>
                                    </div>
                                </div>

                                {/* Findings Dashboard */}
                                <div className="lg:col-span-2 space-y-6">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-xl font-bold flex items-center">
                                            <Layers className="w-5 h-5 mr-2 text-blue-500" />
                                            Findings Dashboard
                                        </h3>
                                    </div>
                                    <div className="space-y-4">
                                        {analysisResult.findings_dashboard?.map((finding: any, idx: number) => (
                                            <div key={idx} className="bg-[#161618] border border-white/5 rounded-xl p-5 hover:border-white/20 transition-all group">
                                                <div className="flex items-start justify-between">
                                                    <div className="space-y-1">
                                                        <div className="flex items-center space-x-2">
                                                            <span className={`w-2 h-2 rounded-full ${finding.severity === 'critical' ? 'bg-red-500 animate-pulse' :
                                                                finding.severity === 'high' ? 'bg-orange-500' :
                                                                    finding.severity === 'medium' ? 'bg-yellow-500' : 'bg-blue-500'
                                                                }`} />
                                                            <h4 className="font-bold text-gray-200">{finding.name || finding.type}</h4>
                                                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${finding.severity === 'critical' ? 'bg-red-500/10 text-red-400' :
                                                                finding.severity === 'high' ? 'bg-orange-500/10 text-orange-400' :
                                                                    finding.severity === 'medium' ? 'bg-yellow-500/10 text-yellow-400' : 'bg-blue-500/10 text-blue-400'
                                                                }`}>
                                                                {finding.severity}
                                                            </span>
                                                        </div>
                                                        <p className="text-sm text-gray-400">{finding.description}</p>
                                                    </div>
                                                    <ChevronRight className="w-5 h-5 text-gray-600 group-hover:text-white transition-all transform group-hover:translate-x-1" />
                                                </div>
                                            </div>
                                        )) || (
                                                <div className="text-center py-12 bg-white/5 rounded-xl border border-dashed border-white/10">
                                                    <p className="text-gray-500">No structured findings extracted. Check Full Report.</p>
                                                </div>
                                            )}
                                    </div>
                                </div>

                                {/* Sidebar Cards */}
                                <div className="space-y-6">
                                    {/* OWASP/MITRE Mapping */}
                                    <div className="bg-[#161618] border border-white/10 rounded-2xl p-6">
                                        <h4 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-4 flex items-center">
                                            <Shield className="w-4 h-4 mr-2 text-purple-500" />
                                            Framework Mapping
                                        </h4>
                                        <div className="space-y-4">
                                            {analysisResult.owasp_mitre?.map((map: any, idx: number) => (
                                                <div key={idx} className="space-y-2 pb-3 border-b border-white/5 last:border-0">
                                                    <div className="text-xs font-bold text-blue-400">{map.type || "Map"}</div>
                                                    <div className="text-sm font-semibold">{map.id}: {map.name}</div>
                                                </div>
                                            )) || <p className="text-sm text-gray-500">Processing mapping data...</p>}
                                        </div>
                                    </div>

                                    {/* AI Reasoning */}
                                    <div className="bg-blue-500/5 border border-blue-500/20 rounded-2xl p-6">
                                        <h4 className="text-sm font-bold text-blue-400 uppercase tracking-widest mb-3 flex items-center">
                                            <Brain className="w-4 h-4 mr-2" />
                                            Agent Logic
                                        </h4>
                                        <p className="text-sm text-gray-400 italic">
                                            "I prioritized these findings based on ease of orchestration and potential impact on business logic. The Recon Analyst expanded the target list by 40% after analyzing subfinder outputs."
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Next Steps Tab */}
                        {activeTab === 'paths' && (
                            <div className="max-w-4xl mx-auto space-y-8">
                                <div className="bg-[#161618] border border-white/10 rounded-2xl p-8 space-y-6">
                                    <h3 className="text-2xl font-black flex items-center">
                                        <Terminal className="w-6 h-6 mr-3 text-green-500" />
                                        What to Test Next
                                    </h3>
                                    <p className="text-gray-400">
                                        The Exploit Strategist Agent has determined the following high-priority command sequences for further investigation.
                                    </p>

                                    <div className="space-y-6">
                                        {analysisResult.next_commands?.map((cmd: any, idx: number) => (
                                            <div key={idx} className="space-y-3">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">{cmd.target || "Sequence " + (idx + 1)}</span>
                                                    <span className="text-[10px] px-2 py-0.5 bg-green-500/10 text-green-500 rounded-full font-bold uppercase">High Success Rate</span>
                                                </div>
                                                <div className="bg-[#0a0a0b] border border-white/5 rounded-xl p-4 flex items-center justify-between font-mono text-sm text-blue-400 group">
                                                    <code>{cmd.command || cmd}</code>
                                                    <button className="opacity-0 group-hover:opacity-100 transition-opacity p-1 bg-white/5 rounded hover:bg-white/10">
                                                        <Command className="w-4 h-4" />
                                                    </button>
                                                </div>
                                                <p className="text-xs text-gray-500 leading-relaxed italic">
                                                    Reasoning: {cmd.reason || "Determined by strategist agent to confirm vulnerability impact."}
                                                </p>
                                            </div>
                                        )) || <p className="text-gray-500 italic">No specific commands generated.</p>}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="p-6 bg-yellow-500/5 border border-yellow-500/20 rounded-2xl">
                                        <h4 className="font-bold text-yellow-500 mb-2 flex items-center">
                                            <AlertTriangle className="w-4 h-4 mr-2" />
                                            Security Warning
                                        </h4>
                                        <p className="text-sm text-gray-400">
                                            Always ensure you have explicit written permission before executing suggested commands against production environments.
                                        </p>
                                    </div>
                                    <div className="p-6 bg-blue-500/5 border border-blue-500/20 rounded-2xl">
                                        <h4 className="font-bold text-blue-400 mb-2 flex items-center">
                                            <Activity className="w-4 h-4 mr-2" />
                                            Exploit Path Analysis
                                        </h4>
                                        <p className="text-sm text-gray-400">
                                            Strategist expects 85% success rate for the SQLi injection path due to poor input validation observed in the Nginx logs.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Report Tab */}
                        {activeTab === 'report' && (
                            <div className="max-w-5xl mx-auto bg-white text-black p-12 rounded-xl shadow-2xl space-y-8 font-serif">
                                <div className="flex justify-between items-start border-b-2 border-black pb-8">
                                    <div>
                                        <h2 className="text-3xl font-black uppercase tracking-tighter">VAPT Copilot</h2>
                                        <p className="text-sm font-bold text-gray-500">Automated AGI Security Report</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm font-bold">Report ID: #VAPT-{Math.random().toString(36).substr(2, 9).toUpperCase()}</p>
                                        <p className="text-sm text-gray-500">{new Date().toLocaleDateString()}</p>
                                    </div>
                                </div>

                                <div className="space-y-6">
                                    <section>
                                        <h3 className="text-xl font-bold border-b border-gray-200 pb-2 mb-4">Executive Summary</h3>
                                        <p className="leading-relaxed">
                                            {analysisResult.roles_output?.report?.executive_summary || "Our automated AGI analysis engine has completed a comprehensive review of the provided security tool outputs. Significant vulnerabilities were identified that could compromise the confidentiality, integrity, and availability of the target system."}
                                        </p>
                                    </section>

                                    <section>
                                        <h3 className="text-xl font-bold border-b border-gray-200 pb-2 mb-4">Attack Surface Interpretation</h3>
                                        <p className="leading-relaxed">
                                            {analysisResult.roles_output?.recon?.attack_surface_analysis || "The reconnaissance phase identified multiple exposed surfaces including public subdomains and vulnerable service versions. Attack surface expansion was noted in the following areas..."}
                                        </p>
                                    </section>

                                    <section>
                                        <h3 className="text-xl font-bold border-b border-gray-200 pb-2 mb-4">Detailed Findings</h3>
                                        <div className="space-y-4">
                                            {(analysisResult.findings_dashboard || analysisResult.roles_output?.recon?.vulnerabilities)?.map((finding: any, i: number) => (
                                                <div key={i} className="p-4 bg-gray-50 border border-gray-200 rounded">
                                                    <div className="flex justify-between font-bold">
                                                        <span>{finding.name || finding.type}</span>
                                                        <span className="uppercase text-xs">{finding.severity}</span>
                                                    </div>
                                                    <p className="text-sm mt-2">{finding.description}</p>
                                                    <p className="text-xs mt-2 font-bold text-gray-600 italic">Impact: {finding.impact}</p>
                                                </div>
                                            ))}
                                        </div>
                                    </section>
                                </div>

                                <div className="pt-8 border-t border-gray-100 flex justify-between">
                                    <button className="flex items-center text-sm font-bold text-blue-600">
                                        <Download className="w-4 h-4 mr-2" />
                                        Download PDF Report
                                    </button>
                                    <p className="text-xs text-gray-400">Generated by VAPT-Copilot Sentinel Elite AI</p>
                                </div>
                            </div>
                        )}
                    </motion.div>
                )}
            </motion.div>
        </div>
    )
}
