from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List
import asyncio
import uuid
from datetime import datetime
import random

app = FastAPI(title="Sentinel AI Local", version="2.0.0")

# Enable CORS for local development (Vite default port 5173, CRA 3000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory storage for demo
scans_db = {}
findings_db = {}

class ScanRequest(BaseModel):
    target: str
    scan_type: str = "full"

class ScanResponse(BaseModel):
    scan_id: str
    status: str
    message: str

@app.post("/api/v1/scans", response_model=ScanResponse)
async def create_scan(request: ScanRequest, background_tasks: BackgroundTasks):
    scan_id = str(uuid.uuid4())[:8]
    
    scans_db[scan_id] = {
        "id": scan_id,
        "target": request.target,
        "status": "running",
        "progress": 0,
        "start_time": datetime.now().isoformat()
    }
    
    # Run scan in background
    background_tasks.add_task(run_mock_scan, scan_id, request.target)
    
    return ScanResponse(
        scan_id=scan_id,
        status="running",
        message=f"Scan started for {request.target}"
    )

async def run_mock_scan(scan_id: str, target: str):
    """Simulate a scan with progress updates"""
    stages = [
        ("Reconnaissance", 20),
        ("Crawling", 40),
        ("Vulnerability Testing", 70),
        ("AI Analysis", 90),
        ("Report Generation", 100)
    ]
    
    for stage, progress in stages:
        await asyncio.sleep(2)  # Simulate work
        scans_db[scan_id]["stage"] = stage
        scans_db[scan_id]["progress"] = progress
    
    # Generate mock findings
    findings = generate_mock_findings(target)
    findings_db[scan_id] = findings
    
    scans_db[scan_id]["status"] = "completed"
    scans_db[scan_id]["completed_at"] = datetime.now().isoformat()

def generate_mock_findings(target: str) -> List[dict]:
    """Generate realistic mock findings"""
    vuln_types = [
        {
            "name": "SQL Injection (Time-Based Blind)",
            "severity": "critical",
            "cvss": 9.8,
            "category": "A01:2021-Injection",
            "description": "Time delay detected with payload: ' AND SLEEP(5)--",
            "location": f"{target}/search?q=test",
            "remediation": "Use parameterized queries and prepared statements"
        },
        {
            "name": "Exposed API Key",
            "severity": "critical",
            "cvss": 9.0,
            "category": "A02:2021-Cryptographic_Failures",
            "description": "Hardcoded AWS Access Key found in JavaScript bundle",
            "location": f"{target}/static/app.js",
            "remediation": "Move credentials to environment variables"
        },
        {
            "name": "Missing Security Headers",
            "severity": "medium",
            "cvss": 5.3,
            "category": "A05:2021-Security_Misconfiguration",
            "description": "Content-Security-Policy header not implemented",
            "location": target,
            "remediation": "Add CSP header to all responses"
        },
        {
            "name": "AI Prompt Injection",
            "severity": "high",
            "cvss": 8.1,
            "category": "AI:2025-AI_Specific_Vulnerabilities",
            "description": "LLM endpoint accepts malicious prompt injection",
            "location": f"{target}/api/chat",
            "remediation": "Implement input validation and prompt sanitization"
        }
    ]
    
    # Randomly select 2-4 findings
    import random
    return random.sample(vuln_types, k=random.randint(2, 4))

@app.get("/api/v1/scans/{scan_id}/status")
async def get_scan_status(scan_id: str):
    if scan_id not in scans_db:
        raise HTTPException(status_code=404, detail="Scan not found")
    return scans_db[scan_id]

@app.get("/api/v1/scans/{scan_id}/report")
async def get_scan_report(scan_id: str):
    if scan_id not in scans_db:
        raise HTTPException(status_code=404, detail="Scan not found")
    
    scan = scans_db[scan_id]
    findings = findings_db.get(scan_id, [])
    
    # Calculate ML priority scores (mock)
    for finding in findings:
        finding["ml_priority_score"] = round(
            finding["cvss"] * random.uniform(0.9, 1.1), 2
        )
        finding["predicted_exploit_days"] = random.randint(1, 30)
    
    return {
        "scan_id": scan_id,
        "target": scan["target"],
        "status": scan["status"],
        "summary": {
            "total": len(findings),
            "critical": len([f for f in findings if f["severity"] == "critical"]),
            "high": len([f for f in findings if f["severity"] == "high"]),
            "medium": len([f for f in findings if f["severity"] == "medium"]),
            "low": len([f for f in findings if f["severity"] == "low"])
        },
        "findings": sorted(findings, key=lambda x: x["cvss"], reverse=True),
        "ai_analysis": {
            "attack_chains": [
                {
                    "name": "Data Exfiltration via SQLi + API Key",
                    "description": "SQL Injection allows database access, exposed API keys enable cloud resource access",
                    "risk_score": 9.5
                }
            ],
            "strategic_recommendations": [
                "Immediate: Rotate exposed API keys",
                "24h: Deploy WAF rules for SQL injection",
                "7d: Implement comprehensive input validation"
            ]
        }
    }

@app.post("/api/v2/agi/analyze")
async def agi_analyze(scan_id: str):
    """AGI deep analysis endpoint"""
    findings = findings_db.get(scan_id, [])
    
    return {
        "scan_id": scan_id,
        "agi_insights": """
## AGI Security Analysis

Based on my analysis of the scan results, I've identified a **critical attack chain** that poses immediate risk:

### 🔥 Critical Findings
1. **SQL Injection (Time-Based Blind)** - CVSS 9.8
   - The application is vulnerable to time-based blind SQL injection
   - This allows attackers to extract database contents without direct output
   - **Exploit Prediction**: High likelihood of automated exploitation within 7 days

2. **Exposed AWS API Keys** - CVSS 9.0
   - Credentials found in client-side JavaScript
   - Could allow unauthorized cloud resource access
   - **Immediate Action Required**: Key rotation within 4 hours

### 🎯 Attack Scenario: "Cloud Takeover"
**Steps:**
1. Attacker discovers API keys in JavaScript (passive reconnaissance)
2. Uses SQL injection to escalate privileges in application database
3. Combines database credentials with AWS keys for lateral movement
4. Achieves full cloud environment compromise

**Business Impact:** Critical - Potential data breach affecting all customers

### 🤖 AGI Recommendations
- **Auto-Remediation**: Deploy WAF rules immediately (available)
- **Manual Review**: Code review for all database queries (scheduled)
- **Monitoring**: Enhanced logging on /search endpoint (deployed)
        """,
        "ml_prioritized": findings,
        "predicted_threats": [
            {
                "type": "Automated SQLi exploitation",
                "likelihood": 0.85,
                "timeline": "7 days"
            }
        ]
    }

@app.get("/api/v2/self-healing/status")
async def self_healing_status():
    return {
        "status": "active",
        "health_score": 98.5,
        "monitored_assets": 150,
        "healing_actions_today": 12,
        "prevented_incidents": 3,
        "active_defenses": [
            "automated_patching",
            "dynamic_isolation",
            "threat_intelligence_integration"
        ]
    }

@app.websocket("/api/v2/agi/chat")
async def agi_chat(websocket):
    await websocket.accept()
    
    await websocket.send_json({
        "type": "system",
        "content": "🛡️ Sentinel AGI Security Assistant connected. How can I help you today?"
    })
    
    try:
        while True:
            message = await websocket.receive_text()
            data = json.loads(message)
            
            if data.get("type") == "query":
                # Simulate AGI thinking
                await asyncio.sleep(1)
                
                response = generate_agi_response(data.get("content", ""))
                await websocket.send_json({
                    "type": "response",
                    "content": response,
                    "confidence": 0.95,
                    "suggested_actions": [
                        "Run detailed scan",
                        "View attack simulation",
                        "Generate remediation plan"
                    ]
                })
                
    except Exception as e:
        print(f"WebSocket error: {e}")

def generate_agi_response(query: str) -> str:
    """Generate contextual AGI responses"""
    query_lower = query.lower()
    
    if "sql" in query_lower or "injection" in query_lower:
        return """
**SQL Injection Analysis:**

I've analyzed your application's SQL injection vulnerability. Here's my assessment:

**Root Cause:** Dynamic query construction without parameterization in the search functionality.

**Exploitation Risk:** 
- Current: **CRITICAL** - Can be exploited by basic automated tools
- Time to exploit: Estimated 2-5 days for widespread scanning
- Sophistication required: Low (script kiddie level)

**Automated Fix Available:**
```python
# BEFORE (Vulnerable)
cursor.execute(f"SELECT * FROM users WHERE id = {user_id}")

# AFTER (Secure)
cursor.execute("SELECT * FROM users WHERE id = %s", (user_id,))