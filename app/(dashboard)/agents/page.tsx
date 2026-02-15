"use client"

import { useState } from "react"
import { Shield, Server, Cpu, Terminal, Copy, Check, Download, Activity, Globe, Key, AlertTriangle } from "lucide-react"

interface Agent {
    id: string
    name: string
    type: "Server" | "Endpoint" | "Web App"
    os: string
    ip: string
    status: "online" | "offline"
    lastSeen: string
    vulnerabilities: number
    leakedKeys: number
}

export default function AgentsPage() {
    const [agents] = useState<Agent[]>([
        {
            id: "agt-9921",
            name: "Production-Web-01",
            type: "Server",
            os: "Ubuntu 22.04 LTS",
            ip: "10.0.45.122",
            status: "online",
            lastSeen: "Just now",
            vulnerabilities: 2,
            leakedKeys: 0
        },
        {
            id: "agt-9922",
            name: "Dev-API-Gateway",
            type: "Server",
            os: "Debian 11",
            ip: "10.0.45.123",
            status: "online",
            lastSeen: "2 mins ago",
            vulnerabilities: 5,
            leakedKeys: 1
        },
        {
            id: "agt-9923",
            name: "CEO-Laptop",
            type: "Endpoint",
            os: "Windows 11",
            ip: "192.168.1.44",
            status: "offline",
            lastSeen: "1 hour ago",
            vulnerabilities: 12,
            leakedKeys: 3
        }
    ])

    const [installCommand] = useState("curl -sSL https://agent.vapt-copilot.com/install.sh | bash -s -- --key vapt_pr_9210_xzz")
    const [copied, setCopied] = useState(false)

    const copyCommand = () => {
        navigator.clipboard.writeText(installCommand)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }

    return (
        <div className="min-h-screen bg-transparent text-white">
            <main className="max-w-7xl mx-auto py-8 px-4">
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-white flex items-center">
                            <Server className="mr-3 text-blue-500" />
                            Security Agents
                        </h1>
                        <p className="text-gray-400 mt-2">
                            Deploy lightweight agents to monitor your infrastructure for vulnerabilities and risk in real-time.
                        </p>
                    </div>
                    <div className="flex space-x-3">
                        <button className="bg-gray-800 hover:bg-gray-700 text-white px-4 py-2 rounded-lg border border-gray-700 transition-all flex items-center">
                            <Download className="w-4 h-4 mr-2" />
                            Download Binaries
                        </button>
                        <button className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-semibold transition-all shadow-lg shadow-blue-500/20">
                            + New Agent
                        </button>
                    </div>
                </div>

                {/* Quick Install Section */}
                <div className="bg-gradient-to-br from-gray-800 to-gray-900 rounded-2xl p-6 mb-8 border border-gray-700 shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-8 opacity-10">
                        <Terminal size={120} />
                    </div>
                    <div className="relative z-10">
                        <h2 className="text-xl font-bold mb-4 flex items-center">
                            <Terminal className="mr-2 text-green-400 w-5 h-5" />
                            One-Line Installation
                        </h2>
                        <p className="text-gray-400 mb-6 max-w-2xl">
                            Install the VAPT-Copilot agent on any Linux, macOS, or Windows terminal with a single command to start scanning for vulnerabilities, exposed keys, and misconfigurations.
                        </p>

                        <div className="flex flex-col md:flex-row gap-4 items-center">
                            <div className="flex-1 w-full bg-black/50 border border-gray-700 rounded-xl p-4 font-mono text-sm text-green-400 flex items-center justify-between overflow-hidden">
                                <span className="truncate mr-4">{installCommand}</span>
                                <button
                                    onClick={copyCommand}
                                    className="p-2 hover:bg-gray-800 rounded-lg transition-colors flex-shrink-0"
                                    title="Copy to clipboard"
                                >
                                    {copied ? <Check className="w-5 h-5 text-green-500" /> : <Copy className="w-5 h-5 text-gray-400" />}
                                </button>
                            </div>
                            <div className="flex space-x-2">
                                <div className="flex flex-col items-center">
                                    <span className="text-[10px] text-gray-500 uppercase mb-1 font-bold">Recommended</span>
                                    <div className="flex bg-gray-800 rounded-lg p-1 border border-gray-700">
                                        <button className="px-3 py-1 bg-gray-700 rounded text-xs font-bold">Bash</button>
                                        <button className="px-3 py-1 hover:bg-gray-700 rounded text-xs">PowerShell</button>
                                        <button className="px-3 py-1 hover:bg-gray-700 rounded text-xs">Docker</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Agents Grid/Table */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
                    {/* Stats */}
                    <div className="bg-gray-800/50 rounded-xl p-6 border border-gray-700 flex items-center">
                        <div className="w-12 h-12 bg-green-500/20 rounded-lg flex items-center justify-center mr-4">
                            <Activity className="text-green-500" />
                        </div>
                        <div>
                            <p className="text-sm text-gray-400">Connected Agents</p>
                            <p className="text-2xl font-bold">12 Active</p>
                        </div>
                    </div>
                    <div className="bg-gray-800/50 rounded-xl p-6 border border-gray-700 flex items-center">
                        <div className="w-12 h-12 bg-red-500/20 rounded-lg flex items-center justify-center mr-4">
                            <AlertTriangle className="text-red-500" />
                        </div>
                        <div>
                            <p className="text-sm text-gray-400">Critical Risks</p>
                            <p className="text-2xl font-bold">19 Found</p>
                        </div>
                    </div>
                    <div className="bg-gray-800/50 rounded-xl p-6 border border-gray-700 flex items-center">
                        <div className="w-12 h-12 bg-purple-500/20 rounded-lg flex items-center justify-center mr-4">
                            <Key className="text-purple-500" />
                        </div>
                        <div>
                            <p className="text-sm text-gray-400">Leaked Credentials</p>
                            <p className="text-2xl font-bold">4 Exposed</p>
                        </div>
                    </div>
                </div>

                <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden shadow-xl">
                    <div className="p-6 border-b border-gray-700 flex justify-between items-center">
                        <h2 className="text-xl font-bold">Active Agents</h2>
                        <div className="flex space-x-2">
                            <input
                                type="text"
                                placeholder="Filter agents..."
                                className="bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-blue-500"
                            />
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-gray-900/50 text-gray-400 text-xs uppercase font-bold">
                                <tr>
                                    <th className="px-6 py-4">Agent Name</th>
                                    <th className="px-6 py-4">Type / OS</th>
                                    <th className="px-6 py-4">IP Address</th>
                                    <th className="px-6 py-4">Status</th>
                                    <th className="px-6 py-4 text-center">Issues Found</th>
                                    <th className="px-6 py-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-700">
                                {agents.map((agent) => (
                                    <tr key={agent.id} className="hover:bg-gray-700/30 transition-colors">
                                        <td className="px-6 py-4">
                                            <div className="font-bold">{agent.name}</div>
                                            <div className="text-xs text-gray-500">{agent.id}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center">
                                                <Cpu className="w-3 h-3 mr-2 text-gray-400" />
                                                <span className="text-sm">{agent.type}</span>
                                            </div>
                                            <div className="text-xs text-gray-500">{agent.os}</div>
                                        </td>
                                        <td className="px-6 py-4 font-mono text-xs text-gray-400">
                                            {agent.ip}
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${agent.status === "online" ? "bg-green-500/10 text-green-400" : "bg-gray-500/10 text-gray-400"}`}>
                                                <span className={`w-1.5 h-1.5 rounded-full mr-2 ${agent.status === "online" ? "bg-green-400 animate-pulse" : "bg-gray-400"}`}></span>
                                                {agent.status === "online" ? "Online" : "Offline"}
                                            </span>
                                            <div className="text-[10px] text-gray-500 mt-1">Last seen: {agent.lastSeen}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex justify-center space-x-4">
                                                <div className="text-center">
                                                    <div className={`text-sm font-bold ${agent.vulnerabilities > 0 ? "text-red-400" : "text-gray-500"}`}>
                                                        {agent.vulnerabilities}
                                                    </div>
                                                    <div className="text-[10px] text-gray-500 uppercase">Vulns</div>
                                                </div>
                                                <div className="text-center">
                                                    <div className={`text-sm font-bold ${agent.leakedKeys > 0 ? "text-yellow-400" : "text-gray-500"}`}>
                                                        {agent.leakedKeys}
                                                    </div>
                                                    <div className="text-[10px] text-gray-500 uppercase">Keys</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <button className="text-gray-400 hover:text-white transition-colors p-1">
                                                <Terminal className="w-4 h-4" />
                                            </button>
                                            <button className="text-gray-400 hover:text-white transition-colors ml-4 p-1">
                                                <Activity className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Features Section */}
                <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <div className="p-6 bg-gray-800/30 rounded-xl border border-gray-700">
                        <Globe className="w-8 h-8 text-blue-400 mb-4" />
                        <h3 className="font-bold mb-2">Internal Scanning</h3>
                        <p className="text-sm text-gray-400">Discover vulnerabilities in internal services not exposed to the public internet.</p>
                    </div>
                    <div className="p-6 bg-gray-800/30 rounded-xl border border-gray-700">
                        <Key className="w-8 h-8 text-yellow-400 mb-4" />
                        <h3 className="font-bold mb-2">Secret Detection</h3>
                        <p className="text-sm text-gray-400">Automatically identify exposed API keys, private keys, and hardcoded credentials.</p>
                    </div>
                    <div className="p-6 bg-gray-800/30 rounded-xl border border-gray-700">
                        <AlertTriangle className="w-8 h-8 text-red-400 mb-4" />
                        <h3 className="font-bold mb-2">Misconfigurations</h3>
                        <p className="text-sm text-gray-400">Detect insecure service configs, open ports, and outdated package versions.</p>
                    </div>
                    <div className="p-6 bg-gray-800/30 rounded-xl border border-gray-700">
                        <Shield className="w-8 h-8 text-green-400 mb-4" />
                        <h3 className="font-bold mb-2">Compliance</h3>
                        <p className="text-sm text-gray-400">Verify SOC2, HIPAA, and PCI-DSS compliance requirements for your infrastructure.</p>
                    </div>
                </div>
            </main>
        </div>
    )
}
