/**
 * ClickHouse Client for Findings Analytics
 * 
 * Provides fast analytical queries over scan findings data.
 * Uses HTTP interface (no external dependencies).
 * 
 * Requires: CLICKHOUSE_URL, CLICKHOUSE_DATABASE, CLICKHOUSE_USER, CLICKHOUSE_PASSWORD env vars
 */

const CLICKHOUSE_URL = process.env.CLICKHOUSE_URL || "http://localhost:8123"
const CLICKHOUSE_DATABASE = process.env.CLICKHOUSE_DATABASE || "vapt_analytics"
const CLICKHOUSE_USER = process.env.CLICKHOUSE_USER || "default"
const CLICKHOUSE_PASSWORD = process.env.CLICKHOUSE_PASSWORD || ""

interface Finding {
    id: string
    scan_id: string
    tenant_id: string
    target: string
    tool: string
    finding_type: string
    severity: "critical" | "high" | "medium" | "low" | "info"
    title: string
    description: string
    owasp_category?: string
    mitre_id?: string
    cvss_score?: number
    evidence?: string
    remediation?: string
    created_at?: string
}

interface AnalyticsSummary {
    total_findings: number
    by_severity: Record<string, number>
    by_tool: Record<string, number>
    by_owasp: Record<string, number>
    recent_scans: Array<{ scan_id: string; target: string; findings_count: number; timestamp: string }>
    trend_data: Array<{ date: string; critical: number; high: number; medium: number; low: number }>
}

/**
 * Execute a ClickHouse query via HTTP interface
 */
async function clickhouseQuery(query: string, format: string = "JSONEachRow"): Promise<any[]> {
    try {
        const params = new URLSearchParams({
            database: CLICKHOUSE_DATABASE,
            user: CLICKHOUSE_USER,
            password: CLICKHOUSE_PASSWORD,
        })

        // For SELECT queries, append FORMAT
        const isSelect = query.trim().toUpperCase().startsWith("SELECT")
        const fullQuery = isSelect ? `${query} FORMAT ${format}` : query

        const response = await fetch(`${CLICKHOUSE_URL}/?${params.toString()}`, {
            method: "POST",
            body: fullQuery,
            headers: { "Content-Type": "text/plain" },
        })

        if (!response.ok) {
            const errorText = await response.text()
            throw new Error(`ClickHouse error ${response.status}: ${errorText}`)
        }

        if (!isSelect) return []

        const text = await response.text()
        if (!text.trim()) return []

        return text.trim().split("\n").map((line) => JSON.parse(line))
    } catch (error: any) {
        if (error.message?.includes("ECONNREFUSED") || error.message?.includes("fetch failed")) {
            console.warn("[ClickHouse] Connection refused — ClickHouse may not be running. Start with: docker-compose --profile databases up clickhouse")
            return []
        }
        throw error
    }
}

/**
 * Check if ClickHouse is available
 */
export async function isClickHouseAvailable(): Promise<boolean> {
    try {
        const response = await fetch(`${CLICKHOUSE_URL}/ping`, {
            signal: AbortSignal.timeout(3000),
        })
        return response.ok
    } catch {
        return false
    }
}

/**
 * Initialize ClickHouse database and tables
 */
export async function initializeClickHouseSchema(): Promise<void> {
    // Create database
    await clickhouseQuery(`CREATE DATABASE IF NOT EXISTS ${CLICKHOUSE_DATABASE}`)

    // Create findings table (MergeTree for analytics)
    await clickhouseQuery(`
    CREATE TABLE IF NOT EXISTS findings (
      id String,
      scan_id String,
      tenant_id String,
      target String,
      tool String,
      finding_type String,
      severity Enum8('info' = 0, 'low' = 1, 'medium' = 2, 'high' = 3, 'critical' = 4),
      title String,
      description String,
      owasp_category Nullable(String),
      mitre_id Nullable(String),
      cvss_score Nullable(Float32),
      evidence Nullable(String),
      remediation Nullable(String),
      created_at DateTime DEFAULT now()
    ) ENGINE = MergeTree()
    ORDER BY (tenant_id, created_at, severity)
    PARTITION BY toYYYYMM(created_at)
  `)

    // Create scan_events table for tracking scan history
    await clickhouseQuery(`
    CREATE TABLE IF NOT EXISTS scan_events (
      scan_id String,
      tenant_id String,
      target String,
      tool String,
      status Enum8('started' = 0, 'running' = 1, 'completed' = 2, 'failed' = 3),
      findings_count UInt32 DEFAULT 0,
      duration_seconds UInt32 DEFAULT 0,
      created_at DateTime DEFAULT now()
    ) ENGINE = MergeTree()
    ORDER BY (tenant_id, created_at)
    PARTITION BY toYYYYMM(created_at)
  `)
}

/**
 * Insert a single finding
 */
export async function insertFinding(finding: Finding): Promise<void> {
    const escapedValues = [
        finding.id,
        finding.scan_id,
        finding.tenant_id,
        finding.target,
        finding.tool,
        finding.finding_type,
        finding.severity,
        finding.title.replace(/'/g, "\\'"),
        finding.description.replace(/'/g, "\\'"),
        finding.owasp_category || "",
        finding.mitre_id || "",
        finding.cvss_score?.toString() || "0",
        (finding.evidence || "").replace(/'/g, "\\'"),
        (finding.remediation || "").replace(/'/g, "\\'"),
        finding.created_at || new Date().toISOString().replace("T", " ").substring(0, 19),
    ]

    await clickhouseQuery(`
    INSERT INTO findings (id, scan_id, tenant_id, target, tool, finding_type, severity, title, description, owasp_category, mitre_id, cvss_score, evidence, remediation, created_at)
    VALUES ('${escapedValues.join("', '")}')
  `)
}

/**
 * Insert multiple findings in batch
 */
export async function insertFindingsBatch(findings: Finding[]): Promise<void> {
    if (findings.length === 0) return

    const values = findings.map((f) => {
        const created = f.created_at || new Date().toISOString().replace("T", " ").substring(0, 19)
        return `('${f.id}', '${f.scan_id}', '${f.tenant_id}', '${f.target}', '${f.tool}', '${f.finding_type}', '${f.severity}', '${f.title.replace(/'/g, "\\'")}', '${f.description.replace(/'/g, "\\'")}', '${f.owasp_category || ""}', '${f.mitre_id || ""}', ${f.cvss_score || 0}, '${(f.evidence || "").replace(/'/g, "\\'")}', '${(f.remediation || "").replace(/'/g, "\\'")}', '${created}')`
    })

    await clickhouseQuery(`
    INSERT INTO findings (id, scan_id, tenant_id, target, tool, finding_type, severity, title, description, owasp_category, mitre_id, cvss_score, evidence, remediation, created_at)
    VALUES ${values.join(",\n")}
  `)
}

/**
 * Record a scan event
 */
export async function recordScanEvent(event: {
    scan_id: string
    tenant_id: string
    target: string
    tool: string
    status: "started" | "running" | "completed" | "failed"
    findings_count?: number
    duration_seconds?: number
}): Promise<void> {
    const created = new Date().toISOString().replace("T", " ").substring(0, 19)

    await clickhouseQuery(`
    INSERT INTO scan_events (scan_id, tenant_id, target, tool, status, findings_count, duration_seconds, created_at)
    VALUES ('${event.scan_id}', '${event.tenant_id}', '${event.target}', '${event.tool}', '${event.status}', ${event.findings_count || 0}, ${event.duration_seconds || 0}, '${created}')
  `)
}

/**
 * Query findings with filters
 */
export async function queryFindings(filters: {
    tenant_id: string
    scan_id?: string
    severity?: string
    tool?: string
    target?: string
    limit?: number
    offset?: number
}): Promise<Finding[]> {
    const conditions = [`tenant_id = '${filters.tenant_id}'`]
    if (filters.scan_id) conditions.push(`scan_id = '${filters.scan_id}'`)
    if (filters.severity) conditions.push(`severity = '${filters.severity}'`)
    if (filters.tool) conditions.push(`tool = '${filters.tool}'`)
    if (filters.target) conditions.push(`target = '${filters.target}'`)

    const limit = filters.limit || 100
    const offset = filters.offset || 0

    return await clickhouseQuery(`
    SELECT * FROM findings
    WHERE ${conditions.join(" AND ")}
    ORDER BY created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `)
}

/**
 * Get comprehensive analytics summary for a tenant
 */
export async function getAnalyticsSummary(tenantId: string): Promise<AnalyticsSummary> {
    // Total findings
    const totalResult = await clickhouseQuery(
        `SELECT count() AS total FROM findings WHERE tenant_id = '${tenantId}'`
    )
    const total_findings = totalResult[0]?.total || 0

    // By severity
    const severityResult = await clickhouseQuery(
        `SELECT severity, count() AS cnt FROM findings WHERE tenant_id = '${tenantId}' GROUP BY severity ORDER BY severity`
    )
    const by_severity: Record<string, number> = {}
    for (const row of severityResult) {
        by_severity[row.severity] = row.cnt
    }

    // By tool
    const toolResult = await clickhouseQuery(
        `SELECT tool, count() AS cnt FROM findings WHERE tenant_id = '${tenantId}' GROUP BY tool ORDER BY cnt DESC LIMIT 20`
    )
    const by_tool: Record<string, number> = {}
    for (const row of toolResult) {
        by_tool[row.tool] = row.cnt
    }

    // By OWASP category
    const owaspResult = await clickhouseQuery(
        `SELECT owasp_category, count() AS cnt FROM findings WHERE tenant_id = '${tenantId}' AND owasp_category != '' GROUP BY owasp_category ORDER BY cnt DESC`
    )
    const by_owasp: Record<string, number> = {}
    for (const row of owaspResult) {
        by_owasp[row.owasp_category] = row.cnt
    }

    // Recent scans
    const recentResult = await clickhouseQuery(
        `SELECT scan_id, any(target) AS target, count() AS findings_count, max(created_at) AS timestamp
     FROM findings WHERE tenant_id = '${tenantId}'
     GROUP BY scan_id
     ORDER BY timestamp DESC
     LIMIT 10`
    )
    const recent_scans = recentResult.map((r) => ({
        scan_id: r.scan_id,
        target: r.target,
        findings_count: r.findings_count,
        timestamp: r.timestamp,
    }))

    // Trend data (last 30 days)
    const trendResult = await clickhouseQuery(
        `SELECT toDate(created_at) AS date,
       countIf(severity = 'critical') AS critical,
       countIf(severity = 'high') AS high,
       countIf(severity = 'medium') AS medium,
       countIf(severity = 'low') AS low
     FROM findings
     WHERE tenant_id = '${tenantId}' AND created_at >= today() - 30
     GROUP BY date
     ORDER BY date`
    )
    const trend_data = trendResult.map((r) => ({
        date: r.date,
        critical: r.critical,
        high: r.high,
        medium: r.medium,
        low: r.low,
    }))

    return {
        total_findings,
        by_severity,
        by_tool,
        by_owasp,
        recent_scans,
        trend_data,
    }
}

/**
 * Get trend data for specific time range
 */
export async function getTrendData(
    tenantId: string,
    days: number = 30
): Promise<Array<{ date: string; total: number; critical: number; high: number }>> {
    const result = await clickhouseQuery(
        `SELECT toDate(created_at) AS date,
       count() AS total,
       countIf(severity = 'critical') AS critical,
       countIf(severity = 'high') AS high
     FROM findings
     WHERE tenant_id = '${tenantId}' AND created_at >= today() - ${days}
     GROUP BY date
     ORDER BY date`
    )

    return result.map((r) => ({
        date: r.date,
        total: r.total,
        critical: r.critical,
        high: r.high,
    }))
}

/**
 * Get top vulnerable targets for a tenant
 */
export async function getTopVulnerableTargets(
    tenantId: string,
    limit: number = 10
): Promise<Array<{ target: string; total: number; critical: number; high: number }>> {
    return await clickhouseQuery(
        `SELECT target,
       count() AS total,
       countIf(severity = 'critical') AS critical,
       countIf(severity = 'high') AS high
     FROM findings
     WHERE tenant_id = '${tenantId}'
     GROUP BY target
     ORDER BY critical DESC, high DESC, total DESC
     LIMIT ${limit}`
    )
}
