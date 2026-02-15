#!/usr/bin/env python3
"""
Security Scanner API Service - FastAPI
Production-ready REST API for the security scanner
"""

from fastapi import FastAPI, BackgroundTasks, HTTPException, UploadFile, File, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, HttpUrl, validator
from typing import List, Optional, Dict, Any
import asyncio
import uuid
import json
from datetime import datetime
from pathlib import Path
import tempfile
import shutil
import logging
import sys
import os

# Add parent directory to path for imports
sys.path.insert(0, os.path.dirname(__file__))

from security_scanner_engine import ComprehensiveSecurityScanner
from html_report_generator import HTMLReportGenerator

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# FastAPI app
app = FastAPI(
    title="Security Scanner API",
    description="AI-powered security scanning for vulnerabilities, secrets, and misconfigurations",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS configuration
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,https://your-app.com").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory storage (Use Redis or Database in production)
scan_results: Dict[str, Any] = {}
scan_status: Dict[str, Any] = {}

# Models
class ScanTargets(BaseModel):
    files: Optional[List[str]] = []
    directories: Optional[List[str]] = []
    urls: Optional[List[str]] = []
    apis: Optional[List[Dict[str, Any]]] = []

class ScanOptions(BaseModel):
    enable_ai: bool = True
    enable_nuclei: bool = False
    min_severity: Optional[str] = "LOW"
    categories: Optional[List[str]] = None

class ScanRequest(BaseModel):
    scan_type: str
    targets: ScanTargets
    options: Optional[ScanOptions] = ScanOptions()
    user_id: str
    project_id: Optional[str] = None
    
    @validator('scan_type')
    def validate_scan_type(cls, v):
        valid_types = ['file', 'directory', 'url', 'api', 'comprehensive']
        if v not in valid_types:
            raise ValueError(f'scan_type must be one of {valid_types}')
        return v

class ScanResponse(BaseModel):
    scan_id: str
    status: str
    message: str
    created_at: str

class ScanStatusResponse(BaseModel):
    scan_id: str
    status: str
    progress: int
    started_at: Optional[str]
    completed_at: Optional[str]
    total_findings: Optional[int]
    severity_breakdown: Optional[Dict[str, int]]
    error: Optional[str]

class FindingSummary(BaseModel):
    severity: str
    category: str
    title: str
    affected_component: str
    cwe_id: Optional[str]

# Dependency for API key authentication (optional)
async def verify_api_key(x_api_key: str = Header(None)):
    """Verify API key if authentication is enabled"""
    api_key = os.getenv("API_KEY")
    
    # If API_KEY is not set, skip authentication (for development)
    if not api_key:
        return True
    
    if x_api_key != api_key:
        raise HTTPException(status_code=401, detail="Invalid API key")
    
    return True

# Background task to run scans
async def run_scan_task(scan_id: str, scan_request: ScanRequest):
    """Background task to execute security scan"""
    try:
        logger.info(f"Starting scan {scan_id} for user {scan_request.user_id}")
        
        scan_status[scan_id].update({
            "status": "running",
            "progress": 10,
            "started_at": datetime.utcnow().isoformat()
        })
        
        # Initialize scanner
        scanner = ComprehensiveSecurityScanner()
        
        scan_status[scan_id]["progress"] = 20
        
        # Prepare targets
        targets = {}
        if scan_request.targets.files:
            targets['files'] = scan_request.targets.files
        if scan_request.targets.directories:
            targets['directories'] = scan_request.targets.directories
        if scan_request.targets.urls:
            targets['urls'] = scan_request.targets.urls
        if scan_request.targets.apis:
            targets['apis'] = scan_request.targets.apis
        
        scan_status[scan_id]["progress"] = 30
        logger.info(f"Scan {scan_id}: Running comprehensive scan...")
        
        # Run the scan
        report = await scanner.run_comprehensive_scan(
            targets,
            enable_ai=scan_request.options.enable_ai
        )
        
        scan_status[scan_id]["progress"] = 90
        
        # Filter results by severity if specified
        if scan_request.options.min_severity:
            severity_order = {'CRITICAL': 0, 'HIGH': 1, 'MEDIUM': 2, 'LOW': 3, 'INFO': 4}
            min_level = severity_order.get(scan_request.options.min_severity, 3)
            report['findings'] = [
                f for f in report['findings']
                if severity_order.get(f['severity'], 99) <= min_level
            ]
            report['total_findings'] = len(report['findings'])
        
        # Filter by categories if specified
        if scan_request.options.categories:
            report['findings'] = [
                f for f in report['findings']
                if f['category'] in scan_request.options.categories
            ]
            report['total_findings'] = len(report['findings'])
        
        # Store results
        scan_results[scan_id] = {
            "report": report,
            "user_id": scan_request.user_id,
            "project_id": scan_request.project_id,
            "scan_type": scan_request.scan_type,
            "completed_at": datetime.utcnow().isoformat()
        }
        
        scan_status[scan_id] = {
            "status": "completed",
            "progress": 100,
            "started_at": scan_status[scan_id]["started_at"],
            "completed_at": datetime.utcnow().isoformat(),
            "total_findings": report["total_findings"],
            "severity_breakdown": report["severity_breakdown"]
        }
        
        logger.info(f"Scan {scan_id} completed with {report['total_findings']} findings")
        
    except Exception as e:
        logger.error(f"Scan {scan_id} failed: {str(e)}", exc_info=True)
        scan_status[scan_id] = {
            "status": "failed",
            "progress": 0,
            "error": str(e),
            "started_at": scan_status[scan_id].get("started_at"),
            "completed_at": datetime.utcnow().isoformat()
        }

# Health check endpoint
@app.get("/")
async def root():
    """Health check endpoint"""
    return {
        "service": "Security Scanner API",
        "version": "1.0.0",
        "status": "running",
        "timestamp": datetime.utcnow().isoformat()
    }

@app.get("/health")
async def health_check():
    """Detailed health check"""
    return {
        "status": "healthy",
        "active_scans": sum(1 for s in scan_status.values() if s.get("status") == "running"),
        "total_scans": len(scan_status),
        "uptime": "unknown"  # Implement uptime tracking if needed
    }

@app.post("/api/v1/scans", response_model=ScanResponse, dependencies=[Depends(verify_api_key)])
async def create_scan(scan_request: ScanRequest, background_tasks: BackgroundTasks):
    """
    Initiate a new security scan
    
    - **scan_type**: Type of scan (file, directory, url, api, comprehensive)
    - **targets**: Scan targets (files, directories, URLs, API endpoints)
    - **options**: Scan options (AI analysis, Nuclei, severity filtering)
    - **user_id**: User initiating the scan
    - **project_id**: Optional project identifier
    """
    scan_id = str(uuid.uuid4())
    
    logger.info(f"Creating scan {scan_id} for user {scan_request.user_id}")
    
    # Initialize status
    scan_status[scan_id] = {
        "status": "pending",
        "progress": 0,
        "created_at": datetime.utcnow().isoformat()
    }
    
    # Add scan to background tasks
    background_tasks.add_task(run_scan_task, scan_id, scan_request)
    
    return ScanResponse(
        scan_id=scan_id,
        status="pending",
        message="Scan initiated successfully",
        created_at=datetime.utcnow().isoformat()
    )

@app.get("/api/v1/scans/{scan_id}/status", response_model=ScanStatusResponse)
async def get_scan_status(scan_id: str):
    """Get the current status of a scan"""
    if scan_id not in scan_status:
        raise HTTPException(status_code=404, detail="Scan not found")
    
    status_data = scan_status[scan_id]
    
    return ScanStatusResponse(
        scan_id=scan_id,
        status=status_data.get("status"),
        progress=status_data.get("progress", 0),
        started_at=status_data.get("started_at"),
        completed_at=status_data.get("completed_at"),
        total_findings=status_data.get("total_findings"),
        severity_breakdown=status_data.get("severity_breakdown"),
        error=status_data.get("error")
    )

@app.get("/api/v1/scans/{scan_id}/results")
async def get_scan_results(scan_id: str):
    """Get the detailed results of a completed scan"""
    if scan_id not in scan_results:
        raise HTTPException(status_code=404, detail="Scan results not found")
    
    return scan_results[scan_id]["report"]

@app.get("/api/v1/scans/{scan_id}/findings", response_model=List[FindingSummary])
async def get_scan_findings(
    scan_id: str,
    severity: Optional[str] = None,
    category: Optional[str] = None,
    limit: int = 100
):
    """Get findings from a scan with optional filtering"""
    if scan_id not in scan_results:
        raise HTTPException(status_code=404, detail="Scan results not found")
    
    findings = scan_results[scan_id]["report"]["findings"]
    
    # Filter by severity
    if severity:
        findings = [f for f in findings if f['severity'] == severity.upper()]
    
    # Filter by category
    if category:
        findings = [f for f in findings if f['category'] == category.upper()]
    
    # Limit results
    findings = findings[:limit]
    
    return [
        FindingSummary(
            severity=f['severity'],
            category=f['category'],
            title=f['title'],
            affected_component=f['affected_component'],
            cwe_id=f.get('cwe_id')
        )
        for f in findings
    ]

@app.get("/api/v1/scans/{scan_id}/report/html")
async def get_html_report(scan_id: str):
    """Generate and return an HTML report for the scan"""
    if scan_id not in scan_results:
        raise HTTPException(status_code=404, detail="Scan results not found")
    
    report = scan_results[scan_id]["report"]
    generator = HTMLReportGenerator()
    
    # Generate HTML
    findings_html = "".join([generator.generate_finding_html(f) for f in report['findings']])
    
    if not findings_html:
        findings_html = "<p style='text-align: center; padding: 40px; color: #28a745; font-size: 1.2em;'>✅ No security issues found!</p>"
    
    html = generator.template.format(
        timestamp=datetime.fromisoformat(report['scan_timestamp']).strftime('%B %d, %Y at %I:%M %p UTC'),
        total_findings=report['total_findings'],
        critical=report['severity_breakdown']['critical'],
        high=report['severity_breakdown']['high'],
        medium=report['severity_breakdown']['medium'],
        low=report['severity_breakdown']['low'],
        summary=report['summary'],
        findings_html=findings_html
    )
    
    return HTMLResponse(content=html)

@app.post("/api/v1/scans/upload", dependencies=[Depends(verify_api_key)])
async def scan_uploaded_file(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    user_id: str = "anonymous",
    project_id: Optional[str] = None,
    enable_ai: bool = True
):
    """Upload and scan a file"""
    scan_id = str(uuid.uuid4())
    
    logger.info(f"Uploading file {file.filename} for scan {scan_id}")
    
    # Save uploaded file temporarily
    temp_dir = tempfile.mkdtemp()
    file_path = Path(temp_dir) / file.filename
    
    try:
        with file_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        logger.error(f"Failed to save uploaded file: {e}")
        raise HTTPException(status_code=500, detail="Failed to save uploaded file")
    
    # Create scan request
    scan_request = ScanRequest(
        scan_type="file",
        targets=ScanTargets(files=[str(file_path)]),
        options=ScanOptions(enable_ai=enable_ai),
        user_id=user_id,
        project_id=project_id
    )
    
    # Initialize status
    scan_status[scan_id] = {
        "status": "pending",
        "progress": 0,
        "created_at": datetime.utcnow().isoformat()
    }
    
    # Add to background tasks
    background_tasks.add_task(run_scan_task, scan_id, scan_request)
    
    return ScanResponse(
        scan_id=scan_id,
        status="pending",
        message=f"File {file.filename} uploaded and scan initiated",
        created_at=datetime.utcnow().isoformat()
    )

@app.get("/api/v1/users/{user_id}/scans")
async def get_user_scans(user_id: str, limit: int = 50):
    """Get all scans for a specific user"""
    user_scans = []
    
    for scan_id, result in scan_results.items():
        if result["user_id"] == user_id:
            user_scans.append({
                "scan_id": scan_id,
                "scan_type": result["scan_type"],
                "completed_at": result["completed_at"],
                "total_findings": result["report"]["total_findings"],
                "severity_breakdown": result["report"]["severity_breakdown"],
                "project_id": result.get("project_id")
            })
    
    # Sort by completion time (most recent first)
    user_scans.sort(key=lambda x: x['completed_at'], reverse=True)
    
    return {
        "user_id": user_id,
        "total_scans": len(user_scans),
        "scans": user_scans[:limit]
    }

@app.delete("/api/v1/scans/{scan_id}", dependencies=[Depends(verify_api_key)])
async def delete_scan(scan_id: str):
    """Delete a scan and its results"""
    deleted = False
    
    if scan_id in scan_results:
        del scan_results[scan_id]
        deleted = True
    
    if scan_id in scan_status:
        del scan_status[scan_id]
        deleted = True
    
    if not deleted:
        raise HTTPException(status_code=404, detail="Scan not found")
    
    logger.info(f"Deleted scan {scan_id}")
    
    return {"message": f"Scan {scan_id} deleted successfully"}

@app.get("/api/v1/stats")
async def get_statistics():
    """Get overall scanning statistics"""
    total_scans = len(scan_results)
    active_scans = sum(1 for s in scan_status.values() if s.get("status") == "running")
    
    total_findings = sum(r["report"]["total_findings"] for r in scan_results.values())
    
    severity_totals = {
        "critical": 0,
        "high": 0,
        "medium": 0,
        "low": 0,
        "info": 0
    }
    
    for result in scan_results.values():
        breakdown = result["report"]["severity_breakdown"]
        for severity, count in breakdown.items():
            severity_totals[severity] += count
    
    return {
        "total_scans": total_scans,
        "active_scans": active_scans,
        "total_findings": total_findings,
        "severity_breakdown": severity_totals
    }

if __name__ == "__main__":
    import uvicorn
    
    port = int(os.getenv("PORT", 8000))
    
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=port,
        log_level="info"
    )
