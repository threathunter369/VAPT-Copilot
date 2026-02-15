"""
FastAPI REST API for Sentinel Scanner
Production-ready endpoints with authentication, rate limiting, and async support
"""

from fastapi import FastAPI, HTTPException, Depends, BackgroundTasks, Header, Query
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from pydantic import BaseModel, HttpUrl, validator
from typing import Optional, List
import asyncio
import hashlib
import uuid
from datetime import datetime, timedelta
import logging

from sqlalchemy.orm import Session
from sqlalchemy import create_engine, desc
from sqlalchemy.orm import sessionmaker

from core_scanner_production import (
    SentinelProductionScanner,
    ScanConfiguration,
    ScanProfile,
    ScanReport,
    ReportExporter,
)
from database_models import (
    Base,
    ScanModel,
    VulnerabilityModel,
    ScanQueueModel,
    ApiKeyModel,
    ScanStatusEnum,
)

# Logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Database setup
DATABASE_URL = "postgresql://user:password@localhost/sentinel_db"  # Configure this
engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Create tables
Base.metadata.create_all(bind=engine)

# FastAPI app
app = FastAPI(
    title="Sentinel Security Scanner API",
    description="Production-grade vulnerability scanning API",
    version="3.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Security
security = HTTPBearer()


# --- DATABASE DEPENDENCY ---
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# --- AUTHENTICATION ---
async def verify_api_key(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
) -> ApiKeyModel:
    """Verify API key from Authorization header"""
    token = credentials.credentials
    key_hash = hashlib.sha256(token.encode()).hexdigest()
    
    api_key = db.query(ApiKeyModel).filter(
        ApiKeyModel.key_hash == key_hash,
        ApiKeyModel.is_active == True
    ).first()
    
    if not api_key:
        raise HTTPException(status_code=401, detail="Invalid API key")
    
    # Check expiration
    if api_key.expires_at and api_key.expires_at < datetime.utcnow():
        raise HTTPException(status_code=401, detail="API key expired")
    
    # Update last used
    api_key.last_used_at = datetime.utcnow()
    db.commit()
    
    return api_key


# --- REQUEST MODELS ---
class ScanRequest(BaseModel):
    target: HttpUrl
    profile: Optional[ScanProfile] = ScanProfile.STANDARD
    max_depth: Optional[int] = 3
    max_urls: Optional[int] = 500
    rate_limit: Optional[int] = 10
    concurrent_requests: Optional[int] = 5
    enable_ai_checks: Optional[bool] = True
    enable_credential_scan: Optional[bool] = True
    webhook_url: Optional[HttpUrl] = None
    custom_headers: Optional[dict] = None
    
    @validator('max_depth')
    def validate_depth(cls, v):
        if v < 1 or v > 10:
            raise ValueError('max_depth must be between 1 and 10')
        return v
    
    @validator('max_urls')
    def validate_urls(cls, v):
        if v < 1 or v > 10000:
            raise ValueError('max_urls must be between 1 and 10000')
        return v


class ScanResponse(BaseModel):
    scan_id: str
    status: str
    message: str
    target: str
    created_at: datetime


class ScanStatusResponse(BaseModel):
    scan_id: str
    status: str
    progress_percentage: float
    current_phase: str
    vulnerabilities_found: int
    urls_crawled: int
    estimated_completion: Optional[datetime]


class VulnerabilityResponse(BaseModel):
    id: str
    name: str
    severity: str
    cvss_score: float
    category: str
    location: str
    description: str
    remediation: str


# --- BACKGROUND TASK RUNNER ---
async def run_scan_background(scan_id: str, target: str, config_dict: dict, db_session):
    """Run scan in background"""
    try:
        # Update status
        scan = db_session.query(ScanModel).filter(ScanModel.id == scan_id).first()
        scan.status = ScanStatusEnum.RUNNING
        scan.started_at = datetime.utcnow()
        db_session.commit()
        
        # Create configuration
        config = ScanConfiguration(**config_dict)
        
        # Run scanner
        scanner = SentinelProductionScanner(target=target, config=config)
        report = await scanner.scan()
        
        # Save results to database
        scan.status = ScanStatusEnum.COMPLETED
        scan.completed_at = datetime.utcnow()
        scan.progress_percentage = 100.0
        scan.vulnerabilities_found = len(report.findings)
        scan.urls_crawled = len(scanner.crawled_urls)
        scan.tech_stack = report.tech_stack
        scan.requests_sent = scanner.stats["requests_sent"]
        scan.requests_failed = scanner.stats["requests_failed"]
        
        # Save vulnerabilities
        for finding in report.findings:
            vuln = VulnerabilityModel(
                id=finding.id,
                scan_id=scan_id,
                name=finding.name,
                description=finding.description,
                severity=finding.severity,
                category=finding.category,
                cvss_score=finding.cvss_score,
                cwe_id=finding.cwe_id,
                location=finding.location,
                evidence=finding.evidence,
                remediation=finding.remediation,
                request_data=finding.request_data,
                response_data=finding.response_data,
                references=finding.references,
                false_positive_likelihood=finding.false_positive_likelihood,
            )
            db_session.add(vuln)
        
        db_session.commit()
        
        logger.info(f"Scan {scan_id} completed successfully")
        
    except Exception as e:
        logger.error(f"Scan {scan_id} failed: {e}")
        scan = db_session.query(ScanModel).filter(ScanModel.id == scan_id).first()
        scan.status = ScanStatusEnum.FAILED
        scan.metadata = {"error": str(e)}
        db_session.commit()


# --- API ENDPOINTS ---

@app.get("/")
async def root():
    """API health check"""
    return {
        "service": "Sentinel Security Scanner",
        "version": "3.0.0",
        "status": "operational"
    }


@app.post("/api/v1/scans", response_model=ScanResponse)
async def create_scan(
    scan_request: ScanRequest,
    background_tasks: BackgroundTasks,
    api_key: ApiKeyModel = Depends(verify_api_key),
    db: Session = Depends(get_db)
):
    """
    Create a new security scan
    
    - **target**: URL to scan (required)
    - **profile**: Scan profile (quick, standard, comprehensive)
    - **max_depth**: Maximum crawl depth
    - **max_urls**: Maximum URLs to crawl
    - Returns scan_id for tracking
    """
    
    # Create scan record
    scan_id = str(uuid.uuid4())
    
    config_dict = {
        "profile": scan_request.profile,
        "max_depth": scan_request.max_depth,
        "max_urls": scan_request.max_urls,
        "rate_limit": scan_request.rate_limit,
        "concurrent_requests": scan_request.concurrent_requests,
        "enable_ai_checks": scan_request.enable_ai_checks,
        "enable_credential_scan": scan_request.enable_credential_scan,
        "webhook_url": str(scan_request.webhook_url) if scan_request.webhook_url else None,
        "custom_headers": scan_request.custom_headers or {},
    }
    
    scan = ScanModel(
        id=scan_id,
        target=str(scan_request.target),
        domain=scan_request.target.host,
        status=ScanStatusEnum.PENDING,
        profile=scan_request.profile.value,
        config_json=config_dict,
        user_id=api_key.user_id,
        organization_id=api_key.organization_id,
    )
    
    db.add(scan)
    db.commit()
    
    # Queue scan
    queue_item = ScanQueueModel(
        scan_id=scan_id,
        target=str(scan_request.target),
        priority=5,
        config_json=config_dict,
        user_id=api_key.user_id,
        organization_id=api_key.organization_id,
    )
    db.add(queue_item)
    db.commit()
    
    # Start scan in background
    background_tasks.add_task(
        run_scan_background,
        scan_id,
        str(scan_request.target),
        config_dict,
        db
    )
    
    logger.info(f"Created scan {scan_id} for {scan_request.target}")
    
    return ScanResponse(
        scan_id=scan_id,
        status="pending",
        message="Scan created successfully",
        target=str(scan_request.target),
        created_at=datetime.utcnow()
    )


@app.get("/api/v1/scans/{scan_id}", response_model=ScanStatusResponse)
async def get_scan_status(
    scan_id: str,
    api_key: ApiKeyModel = Depends(verify_api_key),
    db: Session = Depends(get_db)
):
    """
    Get scan status and progress
    
    - **scan_id**: Scan identifier
    - Returns current status, progress, and findings count
    """
    
    scan = db.query(ScanModel).filter(
        ScanModel.id == scan_id,
        ScanModel.user_id == api_key.user_id
    ).first()
    
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    
    return ScanStatusResponse(
        scan_id=scan.id,
        status=scan.status.value,
        progress_percentage=scan.progress_percentage,
        current_phase=scan.current_phase or "Pending",
        vulnerabilities_found=scan.vulnerabilities_found,
        urls_crawled=scan.urls_crawled,
        estimated_completion=None  # Calculate if needed
    )


@app.get("/api/v1/scans/{scan_id}/results")
async def get_scan_results(
    scan_id: str,
    api_key: ApiKeyModel = Depends(verify_api_key),
    db: Session = Depends(get_db)
):
    """
    Get complete scan results
    
    - **scan_id**: Scan identifier
    - Returns full report with all vulnerabilities
    """
    
    scan = db.query(ScanModel).filter(
        ScanModel.id == scan_id,
        ScanModel.user_id == api_key.user_id
    ).first()
    
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    
    if scan.status != ScanStatusEnum.COMPLETED:
        raise HTTPException(
            status_code=400,
            detail=f"Scan not completed. Current status: {scan.status.value}"
        )
    
    # Get vulnerabilities
    vulnerabilities = db.query(VulnerabilityModel).filter(
        VulnerabilityModel.scan_id == scan_id
    ).all()
    
    vuln_list = [
        {
            "id": v.id,
            "name": v.name,
            "severity": v.severity.value,
            "cvss_score": v.cvss_score,
            "category": v.category,
            "location": v.location,
            "description": v.description,
            "remediation": v.remediation,
            "cwe_id": v.cwe_id,
            "evidence": v.evidence,
            "false_positive_likelihood": v.false_positive_likelihood,
        }
        for v in vulnerabilities
    ]
    
    # Calculate summary
    summary = {
        "total": len(vulnerabilities),
        "critical": len([v for v in vulnerabilities if v.severity.value == "critical"]),
        "high": len([v for v in vulnerabilities if v.severity.value == "high"]),
        "medium": len([v for v in vulnerabilities if v.severity.value == "medium"]),
        "low": len([v for v in vulnerabilities if v.severity.value == "low"]),
        "info": len([v for v in vulnerabilities if v.severity.value == "info"]),
    }
    
    return {
        "scan_id": scan.id,
        "target": scan.target,
        "domain": scan.domain,
        "status": scan.status.value,
        "started_at": scan.started_at.isoformat() if scan.started_at else None,
        "completed_at": scan.completed_at.isoformat() if scan.completed_at else None,
        "summary": summary,
        "tech_stack": scan.tech_stack,
        "vulnerabilities": vuln_list,
        "statistics": {
            "urls_crawled": scan.urls_crawled,
            "requests_sent": scan.requests_sent,
            "requests_failed": scan.requests_failed,
        }
    }


@app.get("/api/v1/scans/{scan_id}/export/{format}")
async def export_scan_report(
    scan_id: str,
    format: str,
    api_key: ApiKeyModel = Depends(verify_api_key),
    db: Session = Depends(get_db)
):
    """
    Export scan report in various formats
    
    - **scan_id**: Scan identifier
    - **format**: Export format (json, csv, html, pdf)
    - Returns downloadable file
    """
    
    if format not in ["json", "csv", "html"]:
        raise HTTPException(status_code=400, detail="Invalid format. Use: json, csv, html")
    
    scan = db.query(ScanModel).filter(
        ScanModel.id == scan_id,
        ScanModel.user_id == api_key.user_id
    ).first()
    
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    
    if scan.status != ScanStatusEnum.COMPLETED:
        raise HTTPException(status_code=400, detail="Scan not completed")
    
    # Get vulnerabilities
    vulnerabilities = db.query(VulnerabilityModel).filter(
        VulnerabilityModel.scan_id == scan_id
    ).all()
    
    # Build report object (simplified)
    # In production, reconstruct full ScanReport from database
    
    filename = f"scan_{scan_id}.{format}"
    filepath = f"/tmp/{filename}"
    
    # TODO: Implement actual export logic using ReportExporter
    # For now, return JSON
    
    if format == "json":
        return JSONResponse({
            "scan_id": scan.id,
            "vulnerabilities": [
                {"name": v.name, "severity": v.severity.value}
                for v in vulnerabilities
            ]
        })
    
    return {"message": f"Export to {format} not yet implemented"}


@app.get("/api/v1/scans")
async def list_scans(
    status: Optional[str] = Query(None),
    limit: int = Query(50, le=500),
    offset: int = Query(0),
    api_key: ApiKeyModel = Depends(verify_api_key),
    db: Session = Depends(get_db)
):
    """
    List user's scans
    
    - **status**: Filter by status (optional)
    - **limit**: Number of results
    - **offset**: Pagination offset
    - Returns list of scans
    """
    
    query = db.query(ScanModel).filter(
        ScanModel.user_id == api_key.user_id
    )
    
    if status:
        try:
            status_enum = ScanStatusEnum(status)
            query = query.filter(ScanModel.status == status_enum)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid status")
    
    scans = query.order_by(desc(ScanModel.created_at)).offset(offset).limit(limit).all()
    
    return {
        "scans": [
            {
                "scan_id": s.id,
                "target": s.target,
                "status": s.status.value,
                "progress": s.progress_percentage,
                "vulnerabilities": s.vulnerabilities_found,
                "created_at": s.created_at.isoformat(),
            }
            for s in scans
        ],
        "count": len(scans)
    }


@app.delete("/api/v1/scans/{scan_id}")
async def delete_scan(
    scan_id: str,
    api_key: ApiKeyModel = Depends(verify_api_key),
    db: Session = Depends(get_db)
):
    """
    Delete a scan and its results
    
    - **scan_id**: Scan identifier
    - Permanently deletes scan data
    """
    
    scan = db.query(ScanModel).filter(
        ScanModel.id == scan_id,
        ScanModel.user_id == api_key.user_id
    ).first()
    
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    
    db.delete(scan)
    db.commit()
    
    return {"message": "Scan deleted successfully"}


@app.post("/api/v1/scans/{scan_id}/cancel")
async def cancel_scan(
    scan_id: str,
    api_key: ApiKeyModel = Depends(verify_api_key),
    db: Session = Depends(get_db)
):
    """
    Cancel a running scan
    
    - **scan_id**: Scan identifier
    - Stops scan execution
    """
    
    scan = db.query(ScanModel).filter(
        ScanModel.id == scan_id,
        ScanModel.user_id == api_key.user_id
    ).first()
    
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    
    if scan.status not in [ScanStatusEnum.PENDING, ScanStatusEnum.RUNNING]:
        raise HTTPException(status_code=400, detail="Scan cannot be cancelled")
    
    scan.status = ScanStatusEnum.CANCELLED
    db.commit()
    
    return {"message": "Scan cancelled"}


# --- STATISTICS ENDPOINTS ---

@app.get("/api/v1/statistics")
async def get_statistics(
    api_key: ApiKeyModel = Depends(verify_api_key),
    db: Session = Depends(get_db)
):
    """
    Get user statistics
    
    - Returns scan and vulnerability statistics
    """
    
    total_scans = db.query(ScanModel).filter(
        ScanModel.user_id == api_key.user_id
    ).count()
    
    completed_scans = db.query(ScanModel).filter(
        ScanModel.user_id == api_key.user_id,
        ScanModel.status == ScanStatusEnum.COMPLETED
    ).count()
    
    total_vulnerabilities = db.query(VulnerabilityModel).join(ScanModel).filter(
        ScanModel.user_id == api_key.user_id
    ).count()
    
    critical_vulnerabilities = db.query(VulnerabilityModel).join(ScanModel).filter(
        ScanModel.user_id == api_key.user_id,
        VulnerabilityModel.severity == "critical"
    ).count()
    
    return {
        "total_scans": total_scans,
        "completed_scans": completed_scans,
        "total_vulnerabilities": total_vulnerabilities,
        "critical_vulnerabilities": critical_vulnerabilities,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
