# api/main.py
from fastapi import FastAPI, HTTPException, BackgroundTasks, Depends, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
import asyncio
import redis
import json
import re
from datetime import datetime, date
import uuid
from enum import Enum

# Import central logic
from sentinel_scanner_engine.core_scanner_production import SentinelProductionScanner, ScanConfiguration
from sentinel_scanner_engine.ai_analyzer import AIThreatAnalyzer, Finding
from sentinel_agents.sentinel_elite_agent import EliteSecurityAgent
import os
from dotenv import load_dotenv
import logging

logger = logging.getLogger(__name__)

# Load environment variables from .env.local (try both root and backend dirs)
env_paths = [
    os.path.join(os.path.dirname(__file__), '..', '..', '.env.local'),  # From backend/api/ to root
    os.path.join(os.path.dirname(__file__), '..', '.env.local'),  # From backend/api/ to backend/
    '.env.local'  # Current directory
]
for path in env_paths:
    if os.path.exists(path):
        load_dotenv(dotenv_path=path)
        break

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY") or os.getenv("AI_STUDIO_API_KEY") or os.getenv("AI_Studio_API_KEY")
if not GEMINI_API_KEY:
    raise ValueError("Gemini API key not found. Set GEMINI_API_KEY (or AI_STUDIO_API_KEY) in .env.local")

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-1.5-flash-8b")

class AgentChatRequest(BaseModel):
    query: str
    finding_id: Optional[str] = None
    scan_id: Optional[str] = None
    history: List[Dict] = []

app = FastAPI(title="Sentinel AI API", version="2.0.0")

# Redis with fallback to in-memory for dev/demo
class MemoryStore:
    def __init__(self):
        self.data = {}
        self.queue = []
    def setex(self, key, time, val): self.data[key] = val
    def get(self, key): return self.data.get(key)
    def lpush(self, key, val): self.queue.append(val)

try:
    redis_client = redis.Redis(host='localhost', port=6379, db=0, decode_responses=True)
    redis_client.ping()
    print("Redis connected successfully")
except:
    print("Redis not available, falling back to in-memory store")
    redis_client = MemoryStore()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict this
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ScanStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"

class ScanRequest(BaseModel):
    target: str
    scan_type: str = "full"
    depth: int = 2

class ScanResponse(BaseModel):
    scan_id: str
    status: ScanStatus
    message: str

class AIConsultRequest(BaseModel):
    finding_id: str
    scan_id: str
    context: Optional[str] = ""

security = HTTPBearer()

async def verify_token(credentials: HTTPAuthorizationCredentials = Security(security)):
    # Simple pass-through for demo, implement real JWT check here
    return credentials.credentials if credentials else "anonymous"

def json_serialize_datetime(obj: Any) -> Any:
    """Recursively convert datetime objects and Enums to JSON-serializable formats"""
    if isinstance(obj, datetime):
        return obj.isoformat()
    elif isinstance(obj, date):
        return obj.isoformat()
    elif isinstance(obj, Enum):
        return obj.value
    elif isinstance(obj, dict):
        return {key: json_serialize_datetime(value) for key, value in obj.items()}
    elif isinstance(obj, list):
        return [json_serialize_datetime(item) for item in obj]
    elif isinstance(obj, BaseModel):
        # Handle Pydantic models
        return json_serialize_datetime(obj.model_dump())
    elif hasattr(obj, '__dict__'):
        # Handle other objects with __dict__
        return json_serialize_datetime(obj.__dict__)
    else:
        return obj

@app.post("/api/v1/scans", response_model=ScanResponse)
async def create_scan(request: ScanRequest, background_tasks: BackgroundTasks):
    scan_id = str(uuid.uuid4())
    
    # Simple validation
    if not request.target.startswith(('http://', 'https://')):
        request.target = f"https://{request.target}"
    
    job_data = {
        'scan_id': scan_id,
        'target': request.target,
        'status': ScanStatus.QUEUED,
        'progress': 0,
        'stage': 'initializing',
        'created_at': datetime.utcnow().isoformat(),
        'config': request.model_dump()
    }
    
    # Ensure all values are JSON serializable
    job_data_serialized = json_serialize_datetime(job_data)
    redis_client.setex(f"scan:{scan_id}", 86400, json.dumps(job_data_serialized))
    background_tasks.add_task(process_scan, scan_id)
    
    return ScanResponse(
        scan_id=scan_id,
        status=ScanStatus.QUEUED,
        message="Scan initiated"
    )

@app.get("/api/v1/scans/{scan_id}/status")
async def get_scan_status(scan_id: str):
    data = redis_client.get(f"scan:{scan_id}")
    if not data:
        raise HTTPException(status_code=404, detail="Scan not found")
    return json.loads(data)

@app.get("/api/v1/scans/{scan_id}/report")
async def get_scan_report(scan_id: str):
    report_data = redis_client.get(f"report:{scan_id}")
    if not report_data:
        raise HTTPException(status_code=404, detail="Report not ready or not found")
    return json.loads(report_data)

@app.post("/api/v1/ai/consult")
async def ai_consult(request: AIConsultRequest):
    """Specific endpoint for AI-powered security advice on a finding"""
    report_data = redis_client.get(f"report:{request.scan_id}")
    if not report_data:
        raise HTTPException(status_code=404, detail="Scan data not found")
    
    report = json.loads(report_data)
    finding = next((f for f in report['findings'] if f['id'] == request.finding_id), None)
    
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found")

    # This is where we'd call an LLM. For now, we simulate AI reasoning.
    return {
        "finding_id": request.finding_id,
        "analysis": f"Based on our analysis of {finding['name']}, this is a critical structural vulnerability. "
                    f"It affects {finding['location']} and could lead to unauthorized data access.",
        "recommendation": f"STRICT ACTION REQUIRED: {finding['remediation']}. Also recommend checking for "
                         f"similar patterns across all {report['tech_stack'].get('framework', 'application')} files.",
        "fix_command": f"sentinel-shield apply-patch --finding {request.finding_id}"
    }

@app.post("/api/v1/ai/agent/chat")
async def agent_chat(request: AgentChatRequest):
    """Real-time chat with Elite Security Agent using Gemini"""
    try:
        if not request.query or not request.query.strip():
            raise HTTPException(status_code=400, detail="Query cannot be empty")
        
        context = {}
        if request.scan_id:
            report_data = redis_client.get(f"report:{request.scan_id}")
            if report_data:
                try:
                    report = json.loads(report_data)
                    context['tech_stack'] = report.get('tech_stack', {})
                    if request.finding_id:
                        findings = report.get('findings', [])
                        finding = next((f for f in findings if f.get('id') == request.finding_id), None)
                        if finding:
                            context['finding_details'] = finding
                except json.JSONDecodeError:
                    logger.warning(f"Failed to parse report data for scan {request.scan_id}")

        # Initialize Elite Security Agent with Gemini
        # Create agent instance with minimal dependencies for chat
        agent = EliteSecurityAgent(
            agent_id="Sentinel-Elite-AI",
            api_key=GEMINI_API_KEY,
            model=GEMINI_MODEL
        )
        
        # Use conversation history from request (format: [{"role": "user|assistant", "content": "..."}])
        history = request.history if request.history else []
        
        # Get response from agent
        response_text = await agent.chat(
            message=request.query.strip(),
            context=context,
            history=history
        )
        
        if not response_text:
            response_text = "I apologize, but I couldn't generate a response. Please try rephrasing your question."
        
        return {
            "response": response_text,
            "agent_id": "Sentinel-Elite-AI",
            "timestamp": datetime.utcnow().isoformat()
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Agent chat error: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Failed to get agent response: {str(e)}"
        )

async def process_scan(scan_id: str):
    try:
        data = redis_client.get(f"scan:{scan_id}")
        if not data: return
        scan_data = json.loads(data)
        
        # Initialize Scanner with Production Config
        config = ScanConfiguration(
            max_depth=scan_data['config'].get('depth', 3),
            enable_ai_checks=True
        )
        
        async def update_redis_progress(phase: str, percentage: float):
            current_data_raw = redis_client.get(f"scan:{scan_id}")
            if not current_data_raw: return
            current_data = json.loads(current_data_raw)
            current_data['stage'] = phase
            current_data['progress'] = int(percentage)
            current_data['status'] = ScanStatus.RUNNING
            # Ensure all values are JSON serializable
            current_data_serialized = json_serialize_datetime(current_data)
            redis_client.setex(f"scan:{scan_id}", 86400, json.dumps(current_data_serialized))

        scanner = SentinelProductionScanner(
            target=scan_data['target'],
            config=config,
            on_progress=update_redis_progress
        )
        
        # Execute Production Scan Engine
        report_obj = await scanner.scan()
        
        # Intelligence Phase
        await update_redis_progress("AI Risk Correlation Engine", 90)
        
        analyzer_findings = []
        for v in report_obj.findings:
            analyzer_findings.append(Finding(
                id=str(v.id),
                category=v.category,
                description=v.description,
                cvss_score=v.cvss_score,
                evidence=v.evidence,
                asset_criticality='production'
            ))
        
        analyzer = AIThreatAnalyzer()
        ai_matrix = analyzer.analyze_findings(analyzer_findings, {'env': 'prod'})
        
        # Compile Enterprise Report
        final_report = {
            **report_obj.to_dict(),
            'ai_analysis': ai_matrix.model_dump(),
            'scan_id': scan_id,
            'completed_at': datetime.utcnow().isoformat()
        }
        
        # Convert datetime objects to ISO strings before JSON serialization
        final_report_serialized = json_serialize_datetime(final_report)
        
        # Atomic Persist to Intelligence Store
        redis_client.setex(f"report:{scan_id}", 86400 * 7, json.dumps(final_report_serialized))
        
        # Sync Final State
        final_scan_data_raw = redis_client.get(f"scan:{scan_id}")
        if final_scan_data_raw:
            final_scan_data = json.loads(final_scan_data_raw)
            final_scan_data['status'] = ScanStatus.COMPLETED
            final_scan_data['progress'] = 100
            final_scan_data['stage'] = 'Audit Finalized'
            final_scan_data['findings_count'] = len(report_obj.findings)
            # Ensure all values are JSON serializable
            final_scan_data_serialized = json_serialize_datetime(final_scan_data)
            redis_client.setex(f"scan:{scan_id}", 86400, json.dumps(final_scan_data_serialized))
        
    except Exception as e:
        print(f"CRITICAL SYSTEM ERROR in production scan {scan_id}: {e}")
        import traceback
        traceback.print_exc()
        error_data_raw = redis_client.get(f"scan:{scan_id}")
        if error_data_raw:
            error_data = json.loads(error_data_raw)
            error_data['status'] = ScanStatus.FAILED
            error_data['error'] = str(e)
            # Ensure all values are JSON serializable
            error_data_serialized = json_serialize_datetime(error_data)
            redis_client.setex(f"scan:{scan_id}", 86400, json.dumps(error_data_serialized))
