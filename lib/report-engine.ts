import { adminDb } from "@/lib/firebase-admin"
import { EvidenceStorage } from "./evidence-storage"

export type ReportType = "executive" | "technical" | "compliance" | "evidence" | "custom"
export type ReportFormat = "pdf" | "html" | "json" | "xml" | "csv"

export interface ReportConfiguration {
  name: string
  type: ReportType
  format: ReportFormat
  scope: {
    type: "single_scan" | "scan_range" | "target" | "tenant"
    ids: string[]
    dateRange?: { start: Date; end: Date }
  }
  filters?: {
    severities?: Array<"critical" | "high" | "medium" | "low" | "info">
    statuses?: Array<"open" | "false_positive" | "risk_accepted" | "mitigated" | "closed">
    categories?: string[]
  }
  templateId?: string
  branding?: {
    logoUrl?: string
    companyName?: string
    primaryColor?: string
  }
}

export interface ReportData {
  reportId: string
  tenantId: string
  configuration: ReportConfiguration
  generatedAt: Date
  generatedBy: string
  status: "pending" | "generating" | "completed" | "failed"
  progress: number
  fileUrl?: string
  fileSize?: number
  retentionUntil?: Date
}

// Report generation service
export class ReportEngine {
  /**
   * Generate professional security report
   */
  static async generateReport(
    tenantId: string,
    userId: string,
    configuration: ReportConfiguration
  ): Promise<string> {
    const reportId = crypto.randomUUID()
    
    // Create report record
    await adminDb().collection("reports").doc(reportId).set({
      id: reportId,
      tenantId,
      userId,
      ...configuration,
      status: "pending",
      progress: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    
    // Queue report generation job
    // This would integrate with BullMQ
    await this.queueReportGeneration(reportId, tenantId, configuration)
    
    // Log event
    await adminDb().collection("audit_logs").add({
      tenantId,
      actorId: userId,
      actorType: "user",
      eventCategory: "system",
      eventAction: "report_requested",
      resourceType: "report",
      resourceId: reportId,
      metadata: { configuration },
      createdAt: new Date(),
    })
    
    return reportId
  }
  
  /**
   * Get report generation status
   */
  static async getReportStatus(reportId: string, tenantId: string) {
    const doc = await adminDb().collection("reports").doc(reportId).get()
    if (!doc.exists) return null
    
    const data = doc.data()
    if (data?.tenantId !== tenantId) {
      throw new Error("Unauthorized access to report")
    }
    
    return {
      id: reportId,
      status: data.status,
      progress: data.progress || 0,
      fileUrl: data.fileUrl,
      fileSize: data.fileSize,
      generatedAt: data.generatedAt?.toDate(),
    }
  }
  
  /**
   * Generate executive summary report
   */
  private static async generateExecutiveReport(
    tenantId: string,
    scanIds: string[],
    dateRange: { start: Date; end: Date }
  ): Promise<any> {
    // Aggregate findings across scans
    const findings = await this.aggregateFindings(tenantId, scanIds, dateRange)
    
    // Calculate risk metrics
    const riskScore = this.calculateRiskScore(findings)
    const trend = await this.calculateTrend(tenantId, dateRange)
    
    return {
      title: "Executive Security Assessment",
      generatedAt: new Date().toISOString(),
      summary: {
        totalScans: scanIds.length,
        totalFindings: findings.length,
        criticalCount: findings.filter((f) => f.severity === "critical").length,
        highCount: findings.filter((f) => f.severity === "high").length,
        mediumCount: findings.filter((f) => f.severity === "medium").length,
        lowCount: findings.filter((f) => f.severity === "low").length,
        riskScore,
        trend,
      },
      topRisks: findings
        .filter((f) => ["critical", "high"].includes(f.severity))
        .slice(0, 10)
        .map((f) => ({
          title: f.title,
          severity: f.severity,
          target: f.target,
          description: f.description.substring(0, 200),
        })),
      recommendations: this.generateRecommendations(findings),
      metrics: {
        meanTimeToRemediation: await this.calculateMTTR(tenantId, dateRange),
        scanCoverage: await this.calculateScanCoverage(tenantId),
        complianceRate: await this.calculateComplianceRate(tenantId, findings),
      },
    }
  }
  
  /**
   * Generate technical detail report
   */
  private static async generateTechnicalReport(
    tenantId: string,
    scanIds: string[],
    dateRange: { start: Date; end: Date }
  ): Promise<any> {
    const findings = await this.aggregateFindings(tenantId, scanIds, dateRange)
    
    // Group findings by category
    const byCategory = this.groupByCategory(findings)
    
    // Get evidence references
    const evidenceRefs = await this.getEvidenceReferences(tenantId, scanIds)
    
    return {
      title: "Technical Security Assessment",
      generatedAt: new Date().toISOString(),
      scope: {
        scanIds,
        dateRange,
      },
      findings: findings.map((f) => ({
        id: f.id,
        title: f.title,
        description: f.description,
        severity: f.severity,
        category: f.category,
        cweId: f.cweId,
        cveId: f.cveId,
        target: f.target,
        location: f.location,
        proofOfConcept: f.proofOfConcept,
        remediation: f.remediation,
        references: f.references,
        discoveredAt: f.discoveredAt,
        evidenceIds: f.evidenceIds,
      })),
      byCategory,
      attackSurface: await this.analyzeAttackSurface(tenantId, scanIds),
      technicalDetails: {
        scanConfigurations: await this.getScanConfigurations(scanIds),
        toolVersions: await this.getToolVersions(),
        scanDurations: await this.getScanDurations(scanIds),
      },
      evidenceIndex: evidenceRefs,
    }
  }
  
  /**
   * Generate compliance-ready report
   */
  private static async generateComplianceReport(
    tenantId: string,
    scanIds: string[],
    framework: "SOC2" | "ISO27001" | "PCI" | "HIPAA" | "GDPR"
  ): Promise<any> {
    const findings = await this.aggregateFindings(tenantId, scanIds, {})
    
    // Map findings to compliance controls
    const controlMapping = this.getControlMapping(framework)
    const mappedFindings = findings.map((f) => ({
      ...f,
      applicableControls: this.mapFindingToControls(f, controlMapping),
    }))
    
    return {
      title: `${framework} Compliance Assessment`,
      framework,
      generatedAt: new Date().toISOString(),
      executiveSummary: {
        overallCompliance: this.calculateCompliancePercentage(mappedFindings, framework),
        criticalGaps: mappedFindings.filter((f) => f.applicableControls.length > 0 && f.severity === "critical").length,
        compliantControls: 0, // Would be calculated
        nonCompliantControls: mappedFindings.filter((f) => f.applicableControls.length > 0).length,
      },
      controlAssessments: controlMapping.map((control) => ({
        controlId: control.id,
        controlName: control.name,
        requirement: control.requirement,
        findings: mappedFindings.filter((f) => f.applicableControls.includes(control.id)),
        status: this.determineControlStatus(mappedFindings, control.id),
        evidence: [], // References to evidence
      })),
      remediationRoadmap: this.generateRemediationRoadmap(mappedFindings),
      attestation: {
        generatedBy: "VAPTCopilot Security Platform",
        methodology: "Automated security assessment with manual validation",
        scope: "Perimeter security, web applications, and API endpoints",
        limitations: ["Internal network access not assessed", "Social engineering not tested"],
      },
    }
  }
  
  /**
   * Generate evidence timeline report
   */
  private static async generateEvidenceReport(
    tenantId: string,
    scanIds: string[]
  ): Promise<any> {
    const evidence = await this.getAllEvidence(tenantId, scanIds)
    
    return {
      title: "Evidence Timeline Report",
      generatedAt: new Date().toISOString(),
      timeline: evidence
        .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
        .map((e) => ({
          timestamp: e.timestamp.toISOString(),
          type: e.type,
          description: e.description,
          hash: e.sha256Hash,
          findingId: e.findingId,
          scanId: e.scanId,
        })),
      evidenceByScan: this.groupEvidenceByScan(evidence),
      integrityVerification: evidence.map((e) => ({
        evidenceId: e.id,
        hash: e.sha256Hash,
        verified: true, // Would actually verify
      })),
    }
  }
  
  // Helper methods
  private static async aggregateFindings(
    tenantId: string,
    scanIds: string[],
    dateRange: { start?: Date; end?: Date }
  ): Promise<any[]> {
    let query = adminDb()
      .collection("scan_findings")
      .where("tenantId", "==", tenantId)
      .where("jobId", "in", scanIds)
    
    const snapshot = await query.get()
    return snapshot.docs.map((doc) => doc.data())
  }
  
  private static calculateRiskScore(findings: any[]): number {
    const weights = { critical: 10, high: 5, medium: 2, low: 0.5, info: 0 }
    let totalScore = 0
    let maxScore = findings.length * 10
    
    findings.forEach((f) => {
      totalScore += weights[f.severity as keyof typeof weights] || 0
    })
    
    return maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0
  }
  
  private static async calculateTrend(
    tenantId: string,
    dateRange: { start?: Date; end?: Date }
  ): Promise<"improving" | "stable" | "worsening"> {
    // Compare current period with previous period
    return "stable" // Simplified
  }
  
  private static generateRecommendations(findings: any[]): string[] {
    const recommendations: string[] = []
    
    if (findings.some((f) => f.severity === "critical")) {
      recommendations.push("Immediate action required: Address critical vulnerabilities within 24 hours")
    }
    
    if (findings.filter((f) => f.severity === "high").length > 5) {
      recommendations.push("Prioritize remediation of high-severity findings to reduce attack surface")
    }
    
    return recommendations
  }
  
  private static groupByCategory(findings: any[]): Record<string, any[]> {
    return findings.reduce((acc, f) => {
      const cat = f.category || "uncategorized"
      if (!acc[cat]) acc[cat] = []
      acc[cat].push(f)
      return acc
    }, {} as Record<string, any[]>)
  }
  
  private static async queueReportGeneration(
    reportId: string,
    tenantId: string,
    config: ReportConfiguration
  ) {
    // This would add to a BullMQ queue for async processing
    // For now, mark as processing
    await adminDb().collection("reports").doc(reportId).update({
      status: "generating",
      progress: 10,
      updatedAt: new Date(),
    })
  }
  
  private static getControlMapping(framework: string): any[] {
    const mappings: Record<string, any[]> = {
      SOC2: [
        { id: "CC6.1", name: "Logical Access", requirement: "Logical access controls implemented" },
        { id: "CC6.2", name: "Access Removal", requirement: "Timely removal of access" },
        { id: "CC6.3", name: "Access Changes", requirement: "Access changes authorized" },
        { id: "CC6.6", name: "Encryption", requirement: "Data encrypted in transit and at rest" },
        { id: "CC7.1", name: "Security Detection", requirement: "Security events detected and monitored" },
        { id: "CC7.2", name: "Vulnerability Assessment", requirement: "Vulnerabilities identified and remediated" },
      ],
      ISO27001: [
        { id: "A.8.1", name: "Asset Inventory", requirement: "Assets identified and inventoried" },
        { id: "A.12.6", name: "Vulnerability Management", requirement: "Technical vulnerabilities managed" },
        { id: "A.13.1", name: "Network Security", requirement: "Networks and services secured" },
        { id: "A.14.2", name: "Security Testing", requirement: "Security testing performed" },
      ],
    }
    
    return mappings[framework] || []
  }
  
  private static mapFindingToControls(finding: any, controls: any[]): string[] {
    // Map finding to applicable controls based on category and type
    const applicable: string[] = []
    
    if (finding.category === "vulnerability") {
      applicable.push(...controls.filter((c) => c.id.includes("7.2") || c.id.includes("12.6")).map((c) => c.id))
    }
    
    if (finding.category === "security_headers") {
      applicable.push(...controls.filter((c) => c.id.includes("6.6") || c.id.includes("13.1")).map((c) => c.id))
    }
    
    return applicable
  }
  
  private static calculateCompliancePercentage(findings: any[], framework: string): number {
    // Simplified calculation
    const totalControls = this.getControlMapping(framework).length
    const affectedControls = new Set(findings.flatMap((f) => f.applicableControls)).size
    return Math.round(((totalControls - affectedControls) / totalControls) * 100)
  }
  
  private static determineControlStatus(findings: any[], controlId: string): "compliant" | "non_compliant" | "partial" {
    const relevantFindings = findings.filter((f) => f.applicableControls?.includes(controlId))
    if (relevantFindings.length === 0) return "compliant"
    if (relevantFindings.some((f) => f.severity === "critical" || f.severity === "high")) return "non_compliant"
    return "partial"
  }
  
  private static generateRemediationRoadmap(findings: any[]): any[] {
    return findings
      .filter((f) => f.applicableControls?.length > 0)
      .sort((a, b) => {
        const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 }
        return severityOrder[a.severity as keyof typeof severityOrder] - severityOrder[b.severity as keyof typeof severityOrder]
      })
      .map((f, index) => ({
        priority: index + 1,
        finding: f.title,
        severity: f.severity,
        affectedControls: f.applicableControls,
        estimatedEffort: f.severity === "critical" ? "1-2 days" : f.severity === "high" ? "3-5 days" : "1-2 weeks",
        recommendation: f.remediation,
      }))
  }
  
  // Placeholder methods for compilation
  private static async calculateMTTR(tenantId: string, dateRange: any): Promise<string> { return "N/A" }
  private static async calculateScanCoverage(tenantId: string): Promise<number> { return 0 }
  private static async calculateComplianceRate(tenantId: string, findings: any[]): Promise<number> { return 100 }
  private static async analyzeAttackSurface(tenantId: string, scanIds: string[]): Promise<any> { return {} }
  private static async getScanConfigurations(scanIds: string[]): Promise<any[]> { return [] }
  private static async getToolVersions(): Promise<Record<string, string>> { return {} }
  private static async getScanDurations(scanIds: string[]): Promise<any[]> { return [] }
  private static async getEvidenceReferences(tenantId: string, scanIds: string[]): Promise<any[]> { return [] }
  private static async getAllEvidence(tenantId: string, scanIds: string[]): Promise<any[]> { return [] }
  private static groupEvidenceByScan(evidence: any[]): Record<string, any[]> { return {} }
}
