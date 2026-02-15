"use client"

import { useState, useEffect } from "react"
import { useSearchParams } from "next/navigation"

interface ScanResult {
    id: string
    tool: string
    target: string
    findings: number
    status: string
    timestamp: string
    output: string
    aiRecommendations?: {
        riskAssessment: string
        businessImpact: string
        nextSteps: string[]
        commands: string[]
        priorityTargets: string[]
        remediationSteps: string[]
        cveDetails?: Record<string, any>
    }
}

export default function ReportsPage() {
    const searchParams = useSearchParams()
    const [scanResults, setScanResults] = useState<ScanResult[]>([])
    const [selectedScans, setSelectedScans] = useState<string[]>([])
    const [exportFormat, setExportFormat] = useState<"pdf" | "html" | "csv">("pdf")
    const [isExporting, setIsExporting] = useState(false)
    const [reportName, setReportName] = useState(`Security_Report_${new Date().toISOString().split('T')[0]}`)

    // Load scan results from localStorage on mount
    useEffect(() => {
        const storedResults = localStorage.getItem("scanResults")
        if (storedResults) {
            try {
                const parsed = JSON.parse(storedResults)
                // Convert object to array if needed
                const resultsArray = Array.isArray(parsed)
                    ? parsed
                    : Object.entries(parsed).map(([id, data]: [string, any]) => ({ id, ...data }))
                setScanResults(resultsArray)
            } catch (e) {
                console.error("Failed to parse scan results:", e)
            }
        }

        // Check if coming from scan page with specific result
        const scanId = searchParams.get("scanId")
        if (scanId) {
            setSelectedScans([scanId])
        }
    }, [searchParams])

    const toggleScanSelection = (id: string) => {
        setSelectedScans(prev =>
            prev.includes(id)
                ? prev.filter(s => s !== id)
                : [...prev, id]
        )
    }

    const selectAll = () => {
        if (selectedScans.length === scanResults.length) {
            setSelectedScans([])
        } else {
            setSelectedScans(scanResults.map(r => r.id))
        }
    }

    const generatePDFContent = (results: ScanResult[]) => {
        const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${reportName}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: #1a1a2e; color: #eee; padding: 40px; }
    .header { text-align: center; margin-bottom: 40px; border-bottom: 3px solid #e94560; padding-bottom: 20px; }
    .header h1 { color: #e94560; font-size: 32px; margin-bottom: 10px; }
    .header .subtitle { color: #888; font-size: 14px; }
    .meta-info { display: flex; justify-content: space-between; margin-bottom: 30px; padding: 20px; background: #16213e; border-radius: 8px; }
    .meta-item { text-align: center; }
    .meta-item .value { font-size: 24px; font-weight: bold; color: #e94560; }
    .meta-item .label { font-size: 12px; color: #888; text-transform: uppercase; }
    .scan-section { margin-bottom: 30px; background: #16213e; border-radius: 8px; overflow: hidden; }
    .scan-header { padding: 20px; background: linear-gradient(135deg, #0f3460 0%, #16213e 100%); border-left: 4px solid #e94560; }
    .scan-header h2 { color: #fff; font-size: 18px; margin-bottom: 5px; }
    .scan-header .target { color: #e94560; font-size: 14px; }
    .scan-body { padding: 20px; }
    .findings-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-bottom: 20px; }
    .finding-card { background: #1a1a2e; padding: 15px; border-radius: 6px; text-align: center; }
    .finding-card .number { font-size: 28px; font-weight: bold; }
    .finding-card .label { font-size: 11px; color: #888; text-transform: uppercase; }
    .finding-card.critical .number { color: #ff4757; }
    .finding-card.warning .number { color: #ffa502; }
    .finding-card.info .number { color: #3742fa; }
    .ai-section { background: #0f3460; padding: 20px; border-radius: 8px; margin-top: 20px; }
    .ai-section h3 { color: #a855f7; margin-bottom: 15px; display: flex; align-items: center; gap: 8px; }
    .ai-section h3::before { content: "🤖"; }
    .risk-badge { display: inline-block; padding: 5px 15px; border-radius: 20px; font-weight: bold; font-size: 12px; }
    .risk-high { background: #ff4757; color: #fff; }
    .risk-medium { background: #ffa502; color: #000; }
    .risk-low { background: #2ed573; color: #000; }
    .recommendations { margin-top: 15px; }
    .recommendations h4 { color: #aaa; font-size: 13px; margin-bottom: 10px; text-transform: uppercase; }
    .recommendations ul { list-style: none; padding-left: 0; }
    .recommendations li { padding: 8px 0; border-bottom: 1px solid #1a1a2e; color: #ccc; font-size: 14px; }
    .recommendations li::before { content: "→ "; color: #e94560; }
    .output-section { margin-top: 20px; }
    .output-section h4 { color: #888; font-size: 12px; margin-bottom: 10px; text-transform: uppercase; }
    .output-code { background: #0a0a15; padding: 15px; border-radius: 6px; font-family: 'Courier New', monospace; font-size: 11px; color: #0f0; overflow-x: auto; white-space: pre-wrap; max-height: 300px; overflow-y: auto; }
    .footer { text-align: center; margin-top: 40px; padding-top: 20px; border-top: 1px solid #333; color: #666; font-size: 12px; }
    .cve-table { width: 100%; border-collapse: collapse; margin-top: 15px; }
    .cve-table th, .cve-table td { padding: 10px; text-align: left; border-bottom: 1px solid #1a1a2e; }
    .cve-table th { background: #1a1a2e; color: #888; font-size: 11px; text-transform: uppercase; }
    .cve-table td { font-size: 13px; }
    .severity-critical { color: #ff4757; }
    .severity-high { color: #ff6b81; }
    .severity-medium { color: #ffa502; }
    .severity-low { color: #2ed573; }
    @media print {
      body { background: #fff; color: #000; }
      .scan-section, .ai-section, .finding-card, .meta-info { background: #f5f5f5; }
      .output-code { background: #eee; color: #000; }
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>🛡️ Security Assessment Report</h1>
    <p class="subtitle">Generated by VAPT-Copilot • ${new Date().toLocaleString()}</p>
  </div>

  <div class="meta-info">
    <div class="meta-item">
      <div class="value">${results.length}</div>
      <div class="label">Total Scans</div>
    </div>
    <div class="meta-item">
      <div class="value">${results.reduce((acc, r) => acc + (r.findings || 0), 0)}</div>
      <div class="label">Total Findings</div>
    </div>
    <div class="meta-item">
      <div class="value">${new Set(results.map(r => r.tool)).size}</div>
      <div class="label">Tools Used</div>
    </div>
    <div class="meta-item">
      <div class="value">${new Set(results.map(r => r.target)).size}</div>
      <div class="label">Targets Scanned</div>
    </div>
  </div>

  ${results.map(result => `
    <div class="scan-section">
      <div class="scan-header">
        <h2>${result.tool}</h2>
        <div class="target">Target: ${result.target || 'N/A'} • ${result.timestamp}</div>
      </div>
      <div class="scan-body">
        <div class="findings-grid">
          <div class="finding-card critical">
            <div class="number">${result.findings || 0}</div>
            <div class="label">Findings</div>
          </div>
          <div class="finding-card warning">
            <div class="number">${result.status === 'completed' ? '✓' : '✗'}</div>
            <div class="label">Status</div>
          </div>
          <div class="finding-card info">
            <div class="number">${result.aiRecommendations ? '✓' : '—'}</div>
            <div class="label">AI Analysis</div>
          </div>
        </div>

        ${result.aiRecommendations ? `
          <div class="ai-section">
            <h3>AI Security Analysis</h3>
            <p>
              <span class="risk-badge ${result.aiRecommendations.riskAssessment?.toLowerCase().includes('high') ? 'risk-high' : result.aiRecommendations.riskAssessment?.toLowerCase().includes('medium') ? 'risk-medium' : 'risk-low'}">
                ${result.aiRecommendations.riskAssessment || 'Unknown Risk'}
              </span>
            </p>
            <p style="margin-top: 15px; color: #ccc; font-size: 14px;">${result.aiRecommendations.businessImpact || ''}</p>
            
            ${result.aiRecommendations.nextSteps?.length ? `
              <div class="recommendations">
                <h4>Recommended Next Steps</h4>
                <ul>
                  ${result.aiRecommendations.nextSteps.map(step => `<li>${step}</li>`).join('')}
                </ul>
              </div>
            ` : ''}

            ${result.aiRecommendations.remediationSteps?.length ? `
              <div class="recommendations">
                <h4>Remediation Steps</h4>
                <ul>
                  ${result.aiRecommendations.remediationSteps.map(step => `<li>${step}</li>`).join('')}
                </ul>
              </div>
            ` : ''}

            ${result.aiRecommendations.cveDetails && Object.keys(result.aiRecommendations.cveDetails).length ? `
              <div class="recommendations">
                <h4>CVE Details</h4>
                <table class="cve-table">
                  <thead>
                    <tr>
                      <th>CVE ID</th>
                      <th>Severity</th>
                      <th>CVSS</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${Object.entries(result.aiRecommendations.cveDetails).map(([cve, details]: [string, any]) => `
                      <tr>
                        <td>${cve}</td>
                        <td class="severity-${details.severity?.toLowerCase() || 'medium'}">${details.severity || 'N/A'}</td>
                        <td>${details.cvss || 'N/A'}</td>
                        <td>${details.description || 'N/A'}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : ''}
          </div>
        ` : ''}

        <div class="output-section">
          <h4>Raw Scan Output</h4>
          <div class="output-code">${result.output || 'No output available'}</div>
        </div>
      </div>
    </div>
  `).join('')}

  <div class="footer">
    <p>© ${new Date().getFullYear()} VAPT-Copilot Security Platform</p>
    <p>This report is confidential and intended for authorized personnel only.</p>
  </div>
</body>
</html>
`
        return html
    }

    const generateCSV = (results: ScanResult[]) => {
        const headers = ["ID", "Tool", "Target", "Findings", "Status", "Timestamp", "Risk Assessment", "Business Impact", "Next Steps", "Output"]
        const rows = results.map(r => [
            r.id,
            r.tool,
            r.target || "",
            r.findings?.toString() || "0",
            r.status,
            r.timestamp,
            r.aiRecommendations?.riskAssessment || "",
            r.aiRecommendations?.businessImpact || "",
            r.aiRecommendations?.nextSteps?.join("; ") || "",
            `"${(r.output || "").replace(/"/g, '""').substring(0, 500)}..."`
        ])

        return [headers.join(","), ...rows.map(r => r.join(","))].join("\n")
    }

    const handleExport = async () => {
        if (selectedScans.length === 0) {
            alert("Please select at least one scan to export")
            return
        }

        setIsExporting(true)

        try {
            const selectedResults = scanResults.filter(r => selectedScans.includes(r.id))

            if (exportFormat === "csv") {
                const csv = generateCSV(selectedResults)
                const blob = new Blob([csv], { type: "text/csv" })
                const url = URL.createObjectURL(blob)
                const a = document.createElement("a")
                a.href = url
                a.download = `${reportName}.csv`
                a.click()
                URL.revokeObjectURL(url)
            } else if (exportFormat === "html" || exportFormat === "pdf") {
                const html = generatePDFContent(selectedResults)

                if (exportFormat === "html") {
                    const blob = new Blob([html], { type: "text/html" })
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement("a")
                    a.href = url
                    a.download = `${reportName}.html`
                    a.click()
                    URL.revokeObjectURL(url)
                } else {
                    // For PDF, open in new window for print
                    const printWindow = window.open("", "_blank")
                    if (printWindow) {
                        printWindow.document.write(html)
                        printWindow.document.close()
                        setTimeout(() => {
                            printWindow.print()
                        }, 500)
                    }
                }
            }
        } catch (error) {
            console.error("Export failed:", error)
            alert("Failed to export report. Please try again.")
        } finally {
            setIsExporting(false)
        }
    }

    return (
        <div className="min-h-screen bg-gray-900 text-white">
            {/* Navigation */}


            <main className="max-w-7xl mx-auto py-8 px-4">
                {/* Header */}
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-white flex items-center mb-4">
                        <span className="text-purple-500 mr-3">📄</span>
                        Export Security Reports
                    </h1>
                    <p className="text-gray-400">
                        Generate professional PDF, HTML, or CSV reports from your scan results with AI-powered analysis.
                    </p>
                </div>

                {/* Export Controls */}
                <div className="bg-gray-800 rounded-xl p-6 mb-8 border border-gray-700">
                    <h2 className="text-xl font-semibold mb-4 flex items-center">
                        <span className="mr-2">⚙️</span>
                        Report Configuration
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {/* Report Name */}
                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">Report Name</label>
                            <input
                                type="text"
                                value={reportName}
                                onChange={(e) => setReportName(e.target.value)}
                                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-purple-500"
                                placeholder="Enter report name"
                            />
                        </div>

                        {/* Format Selection */}
                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">Export Format</label>
                            <div className="flex space-x-2">
                                {(["pdf", "html", "csv"] as const).map((format) => (
                                    <button
                                        key={format}
                                        onClick={() => setExportFormat(format)}
                                        className={`flex-1 py-2 px-4 rounded-lg font-medium transition-all ${exportFormat === format
                                            ? "bg-purple-600 text-white"
                                            : "bg-gray-700 text-gray-300 hover:bg-gray-600"
                                            }`}
                                    >
                                        {format.toUpperCase()}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Export Button */}
                        <div className="flex items-end">
                            <button
                                onClick={handleExport}
                                disabled={isExporting || selectedScans.length === 0}
                                className={`w-full py-3 px-6 rounded-lg font-bold transition-all flex items-center justify-center space-x-2 ${isExporting || selectedScans.length === 0
                                    ? "bg-gray-600 text-gray-400 cursor-not-allowed"
                                    : "bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white transform hover:scale-105"
                                    }`}
                            >
                                {isExporting ? (
                                    <>
                                        <span className="animate-spin">⏳</span>
                                        <span>Generating...</span>
                                    </>
                                ) : (
                                    <>
                                        <span>📥</span>
                                        <span>Export {selectedScans.length} Scan{selectedScans.length !== 1 ? 's' : ''}</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Scan Results Selection */}
                <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
                    <div className="p-4 border-b border-gray-700 flex items-center justify-between">
                        <h2 className="text-lg font-semibold flex items-center">
                            <span className="mr-2">📋</span>
                            Available Scan Results
                        </h2>
                        <button
                            onClick={selectAll}
                            className="text-sm text-purple-400 hover:text-purple-300 transition-colors"
                        >
                            {selectedScans.length === scanResults.length ? "Deselect All" : "Select All"}
                        </button>
                    </div>

                    {scanResults.length === 0 ? (
                        <div className="p-12 text-center text-gray-400">
                            <div className="text-5xl mb-4">📭</div>
                            <h3 className="text-xl font-semibold mb-2">No Scan Results Found</h3>
                            <p className="mb-4">Run some scans first to generate reports.</p>
                            <a
                                href="/recon"
                                className="inline-block bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg transition-colors"
                            >
                                Start Scanning →
                            </a>
                        </div>
                    ) : (
                        <div className="divide-y divide-gray-700">
                            {scanResults.map((result) => (
                                <div
                                    key={result.id}
                                    onClick={() => toggleScanSelection(result.id)}
                                    className={`p-4 cursor-pointer transition-all hover:bg-gray-750 ${selectedScans.includes(result.id) ? "bg-purple-900/20 border-l-4 border-purple-500" : ""
                                        }`}
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center space-x-4">
                                            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${selectedScans.includes(result.id)
                                                ? "bg-purple-600 border-purple-600"
                                                : "border-gray-500"
                                                }`}>
                                                {selectedScans.includes(result.id) && (
                                                    <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                                                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                                    </svg>
                                                )}
                                            </div>
                                            <div>
                                                <h3 className="font-semibold text-white">{result.tool}</h3>
                                                <p className="text-sm text-gray-400">Target: {result.target || 'N/A'}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center space-x-6">
                                            <div className="text-right">
                                                <div className="text-lg font-bold text-red-400">{result.findings || 0}</div>
                                                <div className="text-xs text-gray-500">Findings</div>
                                            </div>
                                            <div className="text-right">
                                                <div className={`text-sm font-medium ${result.status === 'completed' ? 'text-green-400' : 'text-red-400'}`}>
                                                    {result.status === 'completed' ? '✓ Completed' : '✗ Failed'}
                                                </div>
                                                <div className="text-xs text-gray-500">{result.timestamp}</div>
                                            </div>
                                            {result.aiRecommendations && (
                                                <div className="bg-purple-600/20 text-purple-400 px-2 py-1 rounded text-xs font-medium">
                                                    🤖 AI Analyzed
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Preview Section */}
                {selectedScans.length > 0 && (
                    <div className="mt-8 bg-gray-800 rounded-xl p-6 border border-gray-700">
                        <h2 className="text-lg font-semibold mb-4 flex items-center">
                            <span className="mr-2">👁️</span>
                            Report Preview
                        </h2>
                        <div className="bg-gray-900 rounded-lg p-4 border border-gray-700">
                            <p className="text-gray-400 text-sm mb-2">Your report will include:</p>
                            <ul className="text-gray-300 space-y-1 text-sm">
                                <li>• {selectedScans.length} scan result(s)</li>
                                <li>• {scanResults.filter(r => selectedScans.includes(r.id) && r.aiRecommendations).length} AI analysis report(s)</li>
                                <li>• Total {scanResults.filter(r => selectedScans.includes(r.id)).reduce((a, r) => a + (r.findings || 0), 0)} findings</li>
                                <li>• Executive summary with risk assessment</li>
                                <li>• Detailed remediation steps</li>
                                <li>• CVE details (where available)</li>
                            </ul>
                        </div>
                    </div>
                )}
            </main>
        </div>
    )
}
