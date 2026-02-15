import { NextRequest, NextResponse } from "next/server"
import {
    isNeo4jAvailable,
    getAttackPaths,
    storeScanAsAttackGraph,
    getAttackGraphSummary,
    deleteAttackGraph,
} from "@/lib/neo4j-client"

// GET /api/attack-paths?tenantId=xxx&scanId=yyy
export async function GET(request: NextRequest) {
    try {
        const tenantId = request.nextUrl.searchParams.get("tenantId")
        const scanId = request.nextUrl.searchParams.get("scanId")
        const summary = request.nextUrl.searchParams.get("summary")

        if (!tenantId) {
            return NextResponse.json({ error: "tenantId is required" }, { status: 400 })
        }

        // Check Neo4j availability
        const available = await isNeo4jAvailable()
        if (!available) {
            return NextResponse.json({
                error: "Neo4j is not available",
                hint: "Start Neo4j with: docker-compose --profile databases up neo4j",
                data: { nodes: [], relationships: [] },
            }, { status: 503 })
        }

        if (summary === "true") {
            const graphSummary = await getAttackGraphSummary(tenantId)
            return NextResponse.json({ data: graphSummary })
        }

        const attackPaths = await getAttackPaths(tenantId, scanId || undefined)
        return NextResponse.json({ data: attackPaths })
    } catch (error: any) {
        console.error("[Attack Paths API] Error:", error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}

// POST /api/attack-paths — Store scan findings as attack graph
export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { tenantId, scanId, target, findings } = body

        if (!tenantId || !scanId || !target || !findings) {
            return NextResponse.json(
                { error: "tenantId, scanId, target, and findings are required" },
                { status: 400 }
            )
        }

        const available = await isNeo4jAvailable()
        if (!available) {
            return NextResponse.json({
                error: "Neo4j is not available",
                hint: "Start Neo4j with: docker-compose --profile databases up neo4j",
            }, { status: 503 })
        }

        const result = await storeScanAsAttackGraph(tenantId, scanId, target, findings)
        return NextResponse.json({
            status: "success",
            ...result,
        })
    } catch (error: any) {
        console.error("[Attack Paths API] Error:", error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}

// DELETE /api/attack-paths?tenantId=xxx&scanId=yyy
export async function DELETE(request: NextRequest) {
    try {
        const tenantId = request.nextUrl.searchParams.get("tenantId")
        const scanId = request.nextUrl.searchParams.get("scanId")

        if (!tenantId || !scanId) {
            return NextResponse.json(
                { error: "tenantId and scanId are required" },
                { status: 400 }
            )
        }

        const available = await isNeo4jAvailable()
        if (!available) {
            return NextResponse.json({
                error: "Neo4j is not available",
            }, { status: 503 })
        }

        await deleteAttackGraph(tenantId, scanId)
        return NextResponse.json({ status: "deleted" })
    } catch (error: any) {
        console.error("[Attack Paths API] Error:", error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
