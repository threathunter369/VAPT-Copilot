"use client"

import { useState, useEffect } from "react"
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from "recharts"
import { Shield, Activity, Lock, AlertTriangle, CheckCircle, Smartphone, Globe, Server, User } from "lucide-react"
import { ThreatMap } from "@/components/ThreatMap"

// Mock real-time data
const generateTrafficData = () => {
    const data = []
    const now = new Date()
    for (let i = 20; i >= 0; i--) {
        const time = new Date(now.getTime() - i * 60000)
        data.push({
            time: time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            traffic: Math.floor(Math.random() * 500) + 1000,
            attacks: Math.floor(Math.random() * 50),
        })
    }
    return data
}

export default function MonitorPage() {
    const [trafficData, setTrafficData] = useState(generateTrafficData())
    const [events, setEvents] = useState([
        { id: 1, type: "block", message: "SQL Injection blocked from 192.168.1.105", time: "Just now", severity: "high" },
        { id: 2, type: "info", message: "New device authorized: MacBook Pro", time: "2 mins ago", severity: "low" },
        { id: 3, type: "fix", message: "AI patched CVE-2023-4512 in auth-service", time: "5 mins ago", severity: "medium" },
        { id: 4, type: "block", message: "XSS Payload neutralized in /comments", time: "12 mins ago", severity: "high" },
    ])

    // Simulate real-time updates
    useEffect(() => {
        const interval = setInterval(() => {
            setTrafficData(prev => {
                const newData = [...prev.slice(1)]
                const now = new Date()
                newData.push({
                    time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    traffic: Math.floor(Math.random() * 500) + 1000,
                    attacks: Math.floor(Math.random() * 20), // Occasional spikes
                })
                return newData
            })

            // Randomly add events
            if (Math.random() > 0.7) {
                const newEvent = generateRandomEvent()
                setEvents(prev => [newEvent, ...prev.slice(0, 9)])
            }
        }, 2000)

        return () => clearInterval(interval)
    }, [])

    const generateRandomEvent = () => {
        const types = ["block", "fix", "scan"]
        const type = types[Math.floor(Math.random() * types.length)]
        const now = "Just now"

        if (type === "block") {
            const attacks = ["SQL Injection", "XSS Attack", "Brute Force", "DDoS Attempt"]
            const attack = attacks[Math.floor(Math.random() * attacks.length)]
            return { id: Date.now(), type, message: `${attack} blocked from ${generateRandomIP()}`, time: now, severity: "high" }
        } else if (type === "fix") {
            return { id: Date.now(), type, message: "AI automatically patched dependency vulnerability", time: now, severity: "medium" }
        } else {
            return { id: Date.now(), type, message: "Routine integrity scan completed", time: now, severity: "low" }
        }
    }

    const generateRandomIP = () => {
        return `${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`
    }

    return (
        <div className="min-h-screen bg-gray-900 text-white p-6">
            <div className="max-w-7xl mx-auto space-y-6">

                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold flex items-center gap-3">
                            <Activity className="text-green-500" />
                            Real-Time Security Monitor
                        </h1>
                        <p className="text-gray-400 mt-1">AI-Powered Active Defense System • Online</p>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2 bg-green-900/30 px-4 py-2 rounded-full border border-green-500/30">
                            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                            <span className="text-green-400 text-sm font-medium">System Secure</span>
                        </div>
                        <div className="text-sm text-gray-400">
                            Last updated: {new Date().toLocaleTimeString()}
                        </div>
                    </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <StatCard
                        icon={<Shield className="w-6 h-6 text-blue-400" />}
                        label="Attacks Blocked (24h)"
                        value="1,248"
                        trend="+12%"
                        trendUp={true}
                    />
                    <StatCard
                        icon={<Lock className="w-6 h-6 text-purple-400" />}
                        label="Active Protections"
                        value="42 Endpoints"
                        sub="100% Coverage"
                    />
                    <StatCard
                        icon={<Server className="w-6 h-6 text-green-400" />}
                        label="System Uptime"
                        value="99.99%"
                        sub="Last reboot: 45d ago"
                    />
                    <StatCard
                        icon={<CheckCircle className="w-6 h-6 text-yellow-400" />}
                        label="AI Auto-Fixes"
                        value="15"
                        trend="Today"
                        trendUp={true}
                    />
                </div>

                {/* Global 3D Threat Map */}
                <ThreatMap />

                {/* Main Charts Area */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Traffic Monitor */}
                    <div className="lg:col-span-2 bg-gray-800 rounded-xl p-6 border border-gray-700">
                        <h3 className="text-xl font-semibold mb-6 flex items-center justify-between">
                            <span>Network Traffic & Threat Detection</span>
                            <div className="flex gap-4 text-sm">
                                <span className="flex items-center gap-1"><div className="w-3 h-3 bg-blue-500 rounded-full"></div> Traffic</span>
                                <span className="flex items-center gap-1"><div className="w-3 h-3 bg-red-500 rounded-full"></div> Threats</span>
                            </div>
                        </h3>
                        <div className="h-[300px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={trafficData}>
                                    <defs>
                                        <linearGradient id="colorTraffic" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id="colorAttack" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#ef4444" stopOpacity={0.8} />
                                            <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                                    <XAxis dataKey="time" stroke="#9ca3af" />
                                    <YAxis stroke="#9ca3af" />
                                    <Tooltip
                                        contentStyle={{ backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff' }}
                                    />
                                    <Area type="monotone" dataKey="traffic" stroke="#3b82f6" fillOpacity={1} fill="url(#colorTraffic)" />
                                    <Area type="monotone" dataKey="attacks" stroke="#ef4444" fillOpacity={1} fill="url(#colorAttack)" />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Live Events Feed */}
                    <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
                        <h3 className="text-xl font-semibold mb-4">Live Security Events</h3>
                        <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                            {events.map((event) => (
                                <div key={event.id} className="flex gap-3 p-3 bg-gray-900/50 rounded-lg border border-gray-700/50 animate-in slide-in-from-right fade-in duration-300">
                                    <div className={`mt-1 p-1.5 rounded-full flex-shrink-0 ${event.type === 'block' ? 'bg-red-900/30 text-red-500' :
                                        event.type === 'fix' ? 'bg-green-900/30 text-green-500' :
                                            'bg-blue-900/30 text-blue-500'
                                        }`}>
                                        {event.type === 'block' ? <Shield size={16} /> :
                                            event.type === 'fix' ? <CheckCircle size={16} /> :
                                                <Activity size={16} />}
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-gray-200">{event.message}</p>
                                        <p className="text-xs text-gray-500 mt-1">{event.time}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Global Threat Map Placeholder (Use an image or map logic) */}
                <div className="bg-gray-800 rounded-xl p-6 border border-gray-700 overflow-hidden relative min-h-[400px]">
                    <div className="absolute inset-0 bg-[url('https://upload.wikimedia.org/wikipedia/commons/e/ec/World_map_blank_without_borders.svg')] bg-no-repeat bg-center opacity-10 blur-[1px]"></div>
                    <div className="relative z-10 text-center flex flex-col items-center justify-center h-full">
                        <Globe className="w-16 h-16 text-blue-500 mb-4 animate-pulse" />
                        <h3 className="text-2xl font-bold">Global Threat Intelligence</h3>
                        <p className="text-gray-400 mt-2 max-w-lg">
                            Monitoring 5,000+ nodes worldwide for emerging threats. Zero-day signatures are automatically propagated to your endpoints in real-time.
                        </p>
                        <div className="mt-8 grid grid-cols-3 gap-8 text-center">
                            <div>
                                <div className="text-2xl font-bold text-white">142</div>
                                <div className="text-xs text-gray-500 uppercase tracking-wider">Countries Monitored</div>
                            </div>
                            <div>
                                <div className="text-2xl font-bold text-white">8.5M</div>
                                <div className="text-xs text-gray-500 uppercase tracking-wider">Signatures</div>
                            </div>
                            <div>
                                <div className="text-2xl font-bold text-white">0.05s</div>
                                <div className="text-xs text-gray-500 uppercase tracking-wider">Response Time</div>
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    )
}

interface StatCardProps {
    icon: React.ReactNode
    label: string
    value: string
    sub?: string
    trend?: string
    trendUp?: boolean
}

function StatCard({ icon, label, value, sub, trend, trendUp }: StatCardProps) {
    return (
        <div className="bg-gray-800 rounded-xl p-5 border border-gray-700">
            <div className="flex justify-between items-start mb-4">
                <div className="p-2 bg-gray-900 rounded-lg">{icon}</div>
                {trend && (
                    <span className={`text-xs font-medium px-2 py-1 rounded-full ${trendUp ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400'}`}>
                        {trend}
                    </span>
                )}
            </div>
            <div>
                <p className="text-gray-400 text-sm font-medium">{label}</p>
                <h4 className="text-2xl font-bold text-white mt-1">{value}</h4>
                {sub && <p className="text-gray-500 text-xs mt-1">{sub}</p>}
            </div>
        </div>
    )
}
