import { NextRequest, NextResponse } from "next/server"
import {
    isClickHouseAvailable,
    getAnalyticsSummary,
    queryFindings,
    getTrendData,
    getTopVulnerableTargets,
} from "@/lib/clickhouse-client"

// GET /api/analytics?tenantId=xxx&type=summary|findings|trends|targets
export async function GET(request: NextRequest) {
    try {
        const tenantId = request.nextUrl.searchParams.get("tenantId")
        const type = request.nextUrl.searchParams.get("type") || "summary"

        if (!tenantId) {
            return NextResponse.json({ error: "tenantId is required" }, { status: 400 })
        }

        // Check ClickHouse availability
        const available = await isClickHouseAvailable()
        if (!available) {
            return NextResponse.json({
                error: "ClickHouse is not available",
                hint: "Start ClickHouse with: docker-compose --profile databases up clickhouse",
                data: null,
            }, { status: 503 })
        }

        switch (type) {
            case "summary": {
                const summary = await getAnalyticsSummary(tenantId)
                return NextResponse.json({ data: summary })
            }

            case "findings": {
                const scanId = request.nextUrl.searchParams.get("scanId") || undefined
                const severity = request.nextUrl.searchParams.get("severity") || undefined
                const tool = request.nextUrl.searchParams.get("tool") || undefined
                const limit = parseInt(request.nextUrl.searchParams.get("limit") || "100")

                const findings = await queryFindings({
                    tenant_id: tenantId,
                    scan_id: scanId,
                    severity,
                    tool,
                    limit,
                })
                return NextResponse.json({ data: findings })
            }

            case "trends": {
                const days = parseInt(request.nextUrl.searchParams.get("days") || "30")
                const trends = await getTrendData(tenantId, days)
                return NextResponse.json({ data: trends })
            }

            case "targets": {
                const targetLimit = parseInt(request.nextUrl.searchParams.get("limit") || "10")
                const targets = await getTopVulnerableTargets(tenantId, targetLimit)
                return NextResponse.json({ data: targets })
            }

            default:
                return NextResponse.json({ error: `Unknown type: ${type}` }, { status: 400 })
        }
    } catch (error: any) {
        console.error("[Analytics API] Error:", error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
