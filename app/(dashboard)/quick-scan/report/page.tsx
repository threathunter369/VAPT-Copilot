"use client"

import { useEffect, useState } from "react"
import { Shield, FileText, Download, Printer, ArrowLeft, AlertTriangle, CheckCircle, Info, ExternalLink, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useRouter } from "next/navigation"

interface Finding {
    id: number
    type: string
    severity: string
    description: string
    impact: string
}

interface ScanData {
    url: string
    score: number
    grade: string
    summary: string
    findings: Finding[]
    stats: {
        scannedUrls: number
        checkedKeys: number
        vulnTests: number
    }
    timestamp: string
}

export default function QuickScanReportPage() {
    const [data, setData] = useState<ScanData | null>(null)
    const router = useRouter()

    useEffect(() => {
        const stored = localStorage.getItem("lastQuickScan")
        if (stored) {
            setData(JSON.parse(stored))
        }
    }, [])

    if (!data) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-white">
                <Shield className="w-16 h-16 text-gray-600 mb-4 animate-pulse" />
                <h1 className="text-2xl font-bold">No Report Data Found</h1>
                <p className="text-gray-400 mt-2">Please run a quick scan first.</p>
                <Button
                    className="mt-6 bg-blue-600 hover:bg-blue-700"
                    onClick={() => router.push("/quick-scan")}
                >
                    Go to Quick Scan
                </Button>
            </div>
        )
    }

    const handleExportCSV = () => {
        if (!data) return
        const headers = ["ID", "Finding Type", "Severity", "Description", "Impact"]
        const rows = data.findings.map(f => [f.id, f.type, f.severity, f.description, f.impact])
        const csv = [headers.join(","), ...rows.map(r => r.map(cell => `"${cell}"`).join(","))].join("\n")
        const blob = new Blob([csv], { type: "text/csv" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `QuickScan_Report_${data.url.replace(/[^a-z0-9]/gi, '_')}.csv`
        a.click()
    }

    const generateHTMLReport = () => {
        if (!data) return ""
        return `
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Security Report - ${data.url}</title>
                <style>
                    body { font-family: sans-serif; line-height: 1.6; color: #333; max-width: 800px; margin: 0 auto; padding: 40px; }
                    h1 { color: #1a365d; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px; }
                    .header { display: flex; justify-content: space-between; margin-bottom: 30px; background: #f8fafc; padding: 20px; border-radius: 8px; }
                    .score { font-size: 48px; font-weight: bold; color: ${data.score > 80 ? '#059669' : data.score > 50 ? '#d97706' : '#dc2626'}; }
                    .finding { margin-bottom: 20px; padding: 15px; border: 1px solid #e2e8f0; border-radius: 8px; }
                    .finding-header { display: flex; align-items: center; gap: 10px; margin-bottom: 5px; }
                    .severity { padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: bold; text-transform: uppercase; }
                    .severity-critical { background: #fee2e2; color: #991b1b; }
                    .severity-high { background: #ffedd5; color: #9a3412; }
                    .severity-medium { background: #fef3c7; color: #92400e; }
                    .severity-low { background: #dcfce7; color: #166534; }
                    .stats { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 20px; margin-top: 20px; }
                    .stat-box { background: #f1f5f9; padding: 15px; border-radius: 8px; text-align: center; }
                    .stat-value { font-size: 24px; font-weight: bold; }
                    @media print { .no-print { display: none; } }
                </style>
            </head>
            <body>
                <h1>Security Assessment Report</h1>
                <div class="header">
                    <div>
                        <p><strong>Target:</strong> ${data.url}</p>
                        <p><strong>Date:</strong> ${data.timestamp}</p>
                        <p><strong>Status:</strong> Completed</p>
                    </div>
                    <div style="text-align: right">
                        <div class="score">${data.score}</div>
                        <div>Grade: ${data.grade}</div>
                    </div>
                </div>
                
                <h2>Executive Summary</h2>
                <p>${data.summary}</p>

                <div class="stats">
                    <div class="stat-box"><div class="stat-value">${data.stats.scannedUrls}</div><div>Endpoints</div></div>
                    <div class="stat-box"><div class="stat-value">${data.stats.checkedKeys}</div><div>Secrets</div></div>
                    <div class="stat-box"><div class="stat-value">${data.stats.vulnTests}</div><div>Tests Run</div></div>
                </div>

                <h2>Detailed Findings</h2>
                ${data.findings.map(f => `
                    <div class="finding">
                        <div class="finding-header">
                            <span class="severity severity-${f.severity.toLowerCase()}">${f.severity}</span>
                            <strong>${f.type}</strong>
                        </div>
                        <p>${f.description}</p>
                        <p><strong>Impact:</strong> ${f.impact}</p>
                    </div>
                `).join('')}

                <div style="margin-top: 50px; border-top: 1px solid #e2e8f0; padding-top: 20px; font-size: 12px; color: #64748b;">
                    Generated by VAPT-Copilot Security Platform
                </div>
            </body>
            </html>
        `
    }

    const handleExportHTML = () => {
        const html = generateHTMLReport()
        const blob = new Blob([html], { type: "text/html" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `QuickScan_Report_${data.url.replace(/[^a-z0-9]/gi, '_')}.html`
        a.click()
    }

    const handlePrintPDF = () => {
        const html = generateHTMLReport()
        const win = window.open("", "_blank")
        if (win) {
            win.document.write(html)
            win.document.close()
            setTimeout(() => {
                win.print()
            }, 500)
        }
    }

    return (
        <div className="min-h-screen bg-transparent text-white p-6 md:p-12">
            <div className="max-w-6xl mx-auto">
                {/* Header Actions */}
                <div className="flex justify-between items-center mb-8">
                    <Button
                        variant="ghost"
                        onClick={() => router.back()}
                        className="text-gray-400 hover:text-white"
                    >
                        <ArrowLeft className="w-4 h-4 mr-2" />
                        Back to Scan
                    </Button>
                    <div className="flex space-x-3">
                        <Button variant="outline" size="sm" onClick={handleExportCSV}>
                            <Download className="w-4 h-4 mr-2" />
                            CSV
                        </Button>
                        <Button variant="outline" size="sm" onClick={handleExportHTML}>
                            <Download className="w-4 h-4 mr-2" />
                            HTML
                        </Button>
                        <Button variant="default" size="sm" className="bg-purple-600 hover:bg-purple-700" onClick={handlePrintPDF}>
                            <Printer className="w-4 h-4 mr-2" />
                            PDF
                        </Button>
                    </div>
                </div>

                {/* Main Content */}
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                    {/* Left Column: Summary & Score */}
                    <div className="lg:col-span-1 space-y-6">
                        <Card className="bg-gray-800 border-gray-700 overflow-hidden relative group">
                            <div className="absolute inset-0 bg-gradient-to-br from-purple-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                            <CardHeader className="text-center relative">
                                <CardTitle className="text-gray-400 text-sm font-bold uppercase tracking-wider">Security Score</CardTitle>
                            </CardHeader>
                            <CardContent className="flex flex-col items-center pb-8 relative">
                                <div className={`text-7xl font-black mb-2 drop-shadow-2xl ${data.score > 80 ? "text-green-500" : data.score > 50 ? "text-yellow-500" : "text-red-500"}`}>
                                    {data.score}
                                </div>
                                <Badge className={`text-lg px-4 py-1 font-bold ${data.score > 80 ? "bg-green-500/20 text-green-500 border-green-500/50" : data.score > 50 ? "bg-yellow-500/20 text-yellow-500 border-yellow-500/50" : "bg-red-500/20 text-red-500 border-red-500/50"}`}>
                                    Grade: {data.grade}
                                </Badge>
                            </CardContent>
                        </Card>

                        <Card className="bg-gray-800 border-gray-700">
                            <CardHeader>
                                <CardTitle className="text-sm font-bold">Scan Statistics</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex justify-between items-center group/item">
                                    <span className="text-gray-400 text-sm">Endpoints Found</span>
                                    <span className="font-bold group-hover/item:text-white transition-colors">{data.stats.scannedUrls}</span>
                                </div>
                                <div className="flex justify-between items-center group/item">
                                    <span className="text-gray-400 text-sm">Secrets Checked</span>
                                    <span className="font-bold group-hover/item:text-white transition-colors">{data.stats.checkedKeys}</span>
                                </div>
                                <div className="flex justify-between items-center group/item">
                                    <span className="text-gray-400 text-sm">Security Tests</span>
                                    <span className="font-bold text-blue-400 group-hover/item:text-blue-300 transition-colors">{data.stats.vulnTests}</span>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="bg-gradient-to-br from-purple-900/40 to-blue-900/20 border-purple-500/30 overflow-hidden relative">
                            <div className="absolute top-0 right-0 p-2 opacity-10">
                                <Zap className="w-12 h-12 text-purple-400" />
                            </div>
                            <CardHeader>
                                <CardTitle className="text-sm font-bold flex items-center text-purple-400">
                                    <Shield className="w-4 h-4 mr-2" />
                                    AI Security Insight
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-sm text-gray-300 leading-relaxed italic relative">
                                {data.findings.length > 0 ? (
                                    `"Our analysis indicates that ${data.findings.length} significant issues were detected. The ${data.findings[0].type} represents the highest risk to your infrastructure and should be prioritized for remediation."`
                                ) : (
                                    `"Our analysis indicates that no significant issues were detected. Your infrastructure appears to be secure based on the current scan configuration."`
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    {/* Right Column: Findings & Details */}
                    <div className="lg:col-span-3 space-y-8">
                        <div>
                            <h1 className="text-3xl font-bold mb-2">Security Assessment Report</h1>
                            <p className="text-gray-400 flex items-center">
                                <ExternalLink className="w-4 h-4 mr-2" />
                                Target: {data.url}
                                <span className="mx-3 text-gray-700">|</span>
                                Scanned on: {data.timestamp}
                            </p>
                        </div>

                        <Card className="bg-gray-800 border-gray-700 overflow-hidden">
                            <div className="bg-gray-700/30 px-6 py-4 border-b border-gray-700">
                                <h3 className="font-bold flex items-center">
                                    <Info className="w-5 h-5 mr-2 text-blue-400" />
                                    Executive Summary
                                </h3>
                            </div>
                            <CardContent className="p-6">
                                <p className="text-gray-300 leading-relaxed">
                                    {data.summary}
                                </p>
                            </CardContent>
                        </Card>

                        <div className="space-y-4">
                            <h2 className="text-xl font-bold flex items-center">
                                <AlertTriangle className="w-6 h-6 mr-2 text-red-500" />
                                Detailed Findings ({data.findings.length})
                            </h2>

                            <div className="space-y-4">
                                {data.findings.map((f) => (
                                    <Card key={f.id} className="bg-gray-800 border-gray-700 hover:border-gray-500 transition-colors">
                                        <CardContent className="p-6">
                                            <div className="flex justify-between items-start mb-4">
                                                <div className="flex items-center space-x-3">
                                                    <Badge variant="outline" className={`uppercase font-black text-[10px] ${f.severity === "Critical" ? "border-red-500 text-red-500" :
                                                        f.severity === "High" ? "border-orange-500 text-orange-500" :
                                                            f.severity === "Medium" ? "border-yellow-500 text-yellow-500" :
                                                                "border-blue-500 text-blue-500"
                                                        }`}>
                                                        {f.severity}
                                                    </Badge>
                                                    <h4 className="text-lg font-bold">{f.type}</h4>
                                                </div>
                                                <span className="text-xs text-gray-500 font-mono">FID-{f.id.toString().padStart(4, '0')}</span>
                                            </div>

                                            <div className="space-y-4">
                                                <div>
                                                    <h5 className="text-xs font-bold uppercase text-gray-500 mb-1">Description</h5>
                                                    <p className="text-gray-300">{f.description}</p>
                                                </div>
                                                <div>
                                                    <h5 className="text-xs font-bold uppercase text-gray-500 mb-1">Impact</h5>
                                                    <p className="text-gray-400 text-sm italic">{f.impact}</p>
                                                </div>
                                                <div className="bg-gray-900/50 p-4 rounded-lg border border-gray-700">
                                                    <h5 className="text-xs font-bold uppercase text-purple-400 mb-2 flex items-center">
                                                        <CheckCircle className="w-3 h-3 mr-1" />
                                                        AI Recommendation
                                                    </h5>
                                                    <p className="text-sm text-gray-300">
                                                        {f.severity === "Critical" ? "Immediately revoke the affected credentials and rotate all secrets in the affected environment. Enable MFA for the account." :
                                                            f.severity === "High" ? "Standardize CSP headers across the infrastructure. Use a whitelist-based approach for script sources." :
                                                                "Update the identified components to their latest stable versions and implement regular dependency auditing."}
                                                    </p>
                                                </div>
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
