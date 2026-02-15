/**
 * Neo4j Client for Attack Path Graphs
 * 
 * Provides graph database operations for mapping vulnerability chains,
 * attack paths, and relationship between findings.
 * 
 * Requires: NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD env vars
 */

// Neo4j connection config
const NEO4J_URI = process.env.NEO4J_URI || "bolt://localhost:7687"
const NEO4J_USER = process.env.NEO4J_USER || "neo4j"
const NEO4J_PASSWORD = process.env.NEO4J_PASSWORD || ""
const NEO4J_HTTP_URL = NEO4J_URI.replace("bolt://", "http://").replace(":7687", ":7474")

interface Neo4jNode {
    id: string
    labels: string[]
    properties: Record<string, any>
}

interface Neo4jRelationship {
    id: string
    type: string
    startNodeId: string
    endNodeId: string
    properties: Record<string, any>
}

interface AttackNode {
    id: string
    type: "vulnerability" | "asset" | "technique" | "impact" | "finding"
    name: string
    severity?: "critical" | "high" | "medium" | "low" | "info"
    description?: string
    tool?: string
    tenantId: string
    scanId?: string
    owaspCategory?: string
    mitreId?: string
    metadata?: Record<string, any>
}

interface AttackPath {
    nodes: AttackNode[]
    relationships: { from: string; to: string; type: string; properties?: Record<string, any> }[]
}

// HTTP-based Neo4j client (no driver dependency needed)
async function neo4jQuery(cypher: string, parameters: Record<string, any> = {}): Promise<any> {
    try {
        const response = await fetch(`${NEO4J_HTTP_URL}/db/neo4j/tx/commit`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": "Basic " + Buffer.from(`${NEO4J_USER}:${NEO4J_PASSWORD}`).toString("base64"),
            },
            body: JSON.stringify({
                statements: [{ statement: cypher, parameters }],
            }),
        })

        if (!response.ok) {
            const errorText = await response.text()
            throw new Error(`Neo4j HTTP error ${response.status}: ${errorText}`)
        }

        const data = await response.json()

        if (data.errors && data.errors.length > 0) {
            throw new Error(`Neo4j query error: ${data.errors.map((e: any) => e.message).join(", ")}`)
        }

        return data.results?.[0] || { data: [] }
    } catch (error: any) {
        if (error.message?.includes("ECONNREFUSED") || error.message?.includes("fetch failed")) {
            console.warn("[Neo4j] Connection refused — Neo4j may not be running. Start with: docker-compose --profile databases up neo4j")
            return { data: [], _connectionError: true }
        }
        throw error
    }
}

/**
 * Check if Neo4j is available
 */
export async function isNeo4jAvailable(): Promise<boolean> {
    try {
        const result = await neo4jQuery("RETURN 1 AS check")
        return !result._connectionError
    } catch {
        return false
    }
}

/**
 * Initialize schema indexes for performance
 */
export async function initializeNeo4jSchema(): Promise<void> {
    const queries = [
        "CREATE INDEX IF NOT EXISTS FOR (n:Vulnerability) ON (n.id)",
        "CREATE INDEX IF NOT EXISTS FOR (n:Asset) ON (n.id)",
        "CREATE INDEX IF NOT EXISTS FOR (n:Technique) ON (n.id)",
        "CREATE INDEX IF NOT EXISTS FOR (n:Finding) ON (n.tenantId)",
        "CREATE INDEX IF NOT EXISTS FOR (n:Finding) ON (n.scanId)",
    ]

    for (const query of queries) {
        await neo4jQuery(query)
    }
}

/**
 * Create an attack node (vulnerability, asset, technique, etc.)
 */
export async function createAttackNode(node: AttackNode): Promise<string> {
    const label = node.type.charAt(0).toUpperCase() + node.type.slice(1)

    const result = await neo4jQuery(
        `MERGE (n:${label} {id: $id})
     SET n.name = $name,
         n.severity = $severity,
         n.description = $description,
         n.tool = $tool,
         n.tenantId = $tenantId,
         n.scanId = $scanId,
         n.owaspCategory = $owaspCategory,
         n.mitreId = $mitreId,
         n.updatedAt = datetime()
     RETURN n.id AS id`,
        {
            id: node.id,
            name: node.name,
            severity: node.severity || null,
            description: node.description || null,
            tool: node.tool || null,
            tenantId: node.tenantId,
            scanId: node.scanId || null,
            owaspCategory: node.owaspCategory || null,
            mitreId: node.mitreId || null,
        }
    )

    return node.id
}

/**
 * Create a relationship between two attack nodes
 */
export async function createAttackRelationship(
    fromId: string,
    toId: string,
    type: string,
    properties: Record<string, any> = {}
): Promise<void> {
    const safeType = type.replace(/[^A-Z_]/gi, "_").toUpperCase()

    await neo4jQuery(
        `MATCH (a {id: $fromId}), (b {id: $toId})
     MERGE (a)-[r:${safeType}]->(b)
     SET r += $properties, r.updatedAt = datetime()`,
        { fromId, toId, properties }
    )
}

/**
 * Store complete scan findings as an attack graph
 */
export async function storeScanAsAttackGraph(
    tenantId: string,
    scanId: string,
    target: string,
    findings: Array<{
        id: string
        name: string
        severity: string
        tool: string
        description: string
        owaspCategory?: string
        mitreId?: string
    }>
): Promise<{ nodesCreated: number; relationshipsCreated: number }> {
    let nodesCreated = 0
    let relationshipsCreated = 0

    // Create target asset node
    const assetId = `asset_${scanId}_${target}`
    await createAttackNode({
        id: assetId,
        type: "asset",
        name: target,
        tenantId,
        scanId,
    })
    nodesCreated++

    // Create finding nodes and link to asset
    for (const finding of findings) {
        await createAttackNode({
            id: finding.id,
            type: "finding",
            name: finding.name,
            severity: finding.severity as any,
            description: finding.description,
            tool: finding.tool,
            tenantId,
            scanId,
            owaspCategory: finding.owaspCategory,
            mitreId: finding.mitreId,
        })
        nodesCreated++

        // Link finding to asset
        await createAttackRelationship(finding.id, assetId, "AFFECTS", {
            scanId,
            discoveredAt: new Date().toISOString(),
        })
        relationshipsCreated++

        // If OWASP category exists, create technique node and link
        if (finding.owaspCategory) {
            const techniqueId = `owasp_${finding.owaspCategory}`
            await createAttackNode({
                id: techniqueId,
                type: "technique",
                name: finding.owaspCategory,
                tenantId,
            })
            await createAttackRelationship(finding.id, techniqueId, "CLASSIFIED_AS")
            nodesCreated++
            relationshipsCreated++
        }

        // If MITRE ID exists, create technique node and link
        if (finding.mitreId) {
            const mitreNodeId = `mitre_${finding.mitreId}`
            await createAttackNode({
                id: mitreNodeId,
                type: "technique",
                name: finding.mitreId,
                tenantId,
            })
            await createAttackRelationship(finding.id, mitreNodeId, "MAPS_TO")
            nodesCreated++
            relationshipsCreated++
        }
    }

    // Create relationships between findings based on severity chains
    const sortedFindings = [...findings].sort((a, b) => {
        const severityOrder: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1, info: 0 }
        return (severityOrder[b.severity] || 0) - (severityOrder[a.severity] || 0)
    })

    for (let i = 0; i < sortedFindings.length - 1; i++) {
        // Chain from lower severity to higher severity (escalation path)
        await createAttackRelationship(
            sortedFindings[i + 1].id,
            sortedFindings[i].id,
            "ESCALATES_TO",
            { probability: 0.7 }
        )
        relationshipsCreated++
    }

    return { nodesCreated, relationshipsCreated }
}

/**
 * Get attack paths for a specific scan
 */
export async function getAttackPaths(
    tenantId: string,
    scanId?: string
): Promise<AttackPath> {
    const whereClause = scanId
        ? "WHERE n.tenantId = $tenantId AND n.scanId = $scanId"
        : "WHERE n.tenantId = $tenantId"

    const result = await neo4jQuery(
        `MATCH (n) ${whereClause}
     OPTIONAL MATCH (n)-[r]->(m)
     RETURN n, labels(n) AS nodeLabels, r, m, labels(m) AS targetLabels
     LIMIT 500`,
        { tenantId, scanId: scanId || null }
    )

    const nodes: Map<string, AttackNode> = new Map()
    const relationships: AttackPath["relationships"] = []

    if (result.data) {
        for (const row of result.data) {
            const [nodeData, nodeLabels, relData, targetData, targetLabels] = row.row || []

            if (nodeData?.id) {
                nodes.set(nodeData.id, {
                    id: nodeData.id,
                    type: (nodeLabels?.[0]?.toLowerCase() || "finding") as any,
                    name: nodeData.name || nodeData.id,
                    severity: nodeData.severity,
                    description: nodeData.description,
                    tool: nodeData.tool,
                    tenantId: nodeData.tenantId,
                    scanId: nodeData.scanId,
                    owaspCategory: nodeData.owaspCategory,
                    mitreId: nodeData.mitreId,
                })
            }

            if (targetData?.id) {
                nodes.set(targetData.id, {
                    id: targetData.id,
                    type: (targetLabels?.[0]?.toLowerCase() || "finding") as any,
                    name: targetData.name || targetData.id,
                    severity: targetData.severity,
                    tenantId: targetData.tenantId,
                    scanId: targetData.scanId,
                })
            }

            if (relData && nodeData?.id && targetData?.id) {
                relationships.push({
                    from: nodeData.id,
                    to: targetData.id,
                    type: relData.type || "RELATED",
                })
            }
        }
    }

    return {
        nodes: Array.from(nodes.values()),
        relationships,
    }
}

/**
 * Get attack graph summary for analytics
 */
export async function getAttackGraphSummary(tenantId: string): Promise<{
    totalNodes: number
    totalRelationships: number
    severityCounts: Record<string, number>
    topAttackPaths: Array<{ path: string[]; risk: string }>
}> {
    const nodeCountResult = await neo4jQuery(
        "MATCH (n) WHERE n.tenantId = $tenantId RETURN count(n) AS total",
        { tenantId }
    )

    const relCountResult = await neo4jQuery(
        "MATCH (n)-[r]->(m) WHERE n.tenantId = $tenantId RETURN count(r) AS total",
        { tenantId }
    )

    const severityResult = await neo4jQuery(
        `MATCH (n:Finding) WHERE n.tenantId = $tenantId AND n.severity IS NOT NULL
     RETURN n.severity AS severity, count(n) AS count`,
        { tenantId }
    )

    const severityCounts: Record<string, number> = {}
    if (severityResult.data) {
        for (const row of severityResult.data) {
            severityCounts[row.row[0]] = row.row[1]
        }
    }

    // Find longest attack chains
    const pathResult = await neo4jQuery(
        `MATCH path = (start:Finding)-[:ESCALATES_TO*1..5]->(end:Finding)
     WHERE start.tenantId = $tenantId
     RETURN [n IN nodes(path) | n.name] AS pathNames, end.severity AS risk
     ORDER BY length(path) DESC
     LIMIT 5`,
        { tenantId }
    )

    const topAttackPaths = (pathResult.data || []).map((row: any) => ({
        path: row.row[0] || [],
        risk: row.row[1] || "unknown",
    }))

    return {
        totalNodes: nodeCountResult.data?.[0]?.row?.[0] || 0,
        totalRelationships: relCountResult.data?.[0]?.row?.[0] || 0,
        severityCounts,
        topAttackPaths,
    }
}

/**
 * Delete all data for a specific scan (cleanup)
 */
export async function deleteAttackGraph(tenantId: string, scanId: string): Promise<void> {
    await neo4jQuery(
        "MATCH (n) WHERE n.tenantId = $tenantId AND n.scanId = $scanId DETACH DELETE n",
        { tenantId, scanId }
    )
}
