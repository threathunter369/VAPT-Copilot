"""
Database Models for Sentinel Scanner
SQLAlchemy ORM models for scan persistence
"""

from sqlalchemy import (
    Column, String, Integer, Float, DateTime, JSON, 
    Text, Enum as SQLEnum, ForeignKey, Boolean, Index
)
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relationship
from datetime import datetime
import enum

Base = declarative_base()


class ScanStatusEnum(enum.Enum):
    PENDING = "pending"
    RUNNING = "running"
    PAUSED = "paused"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class SeverityEnum(enum.Enum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


class ScanModel(Base):
    """Main scan record"""
    __tablename__ = "scans"
    
    id = Column(String(36), primary_key=True)
    target = Column(String(500), nullable=False, index=True)
    domain = Column(String(255), nullable=False, index=True)
    status = Column(SQLEnum(ScanStatusEnum), default=ScanStatusEnum.PENDING, index=True)
    
    # Configuration
    profile = Column(String(50))
    config_json = Column(JSON)
    
    # Progress
    progress_percentage = Column(Float, default=0.0)
    current_phase = Column(String(100))
    urls_crawled = Column(Integer, default=0)
    vulnerabilities_found = Column(Integer, default=0)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    started_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Tech stack & metadata
    tech_stack = Column(JSON)
    metadata = Column(JSON)
    
    # Statistics
    requests_sent = Column(Integer, default=0)
    requests_failed = Column(Integer, default=0)
    
    # User association (for multi-tenant SaaS)
    user_id = Column(String(36), nullable=True, index=True)
    organization_id = Column(String(36), nullable=True, index=True)
    
    # Relationships
    vulnerabilities = relationship("VulnerabilityModel", back_populates="scan", cascade="all, delete-orphan")
    
    __table_args__ = (
        Index('idx_user_created', 'user_id', 'created_at'),
        Index('idx_org_created', 'organization_id', 'created_at'),
    )


class VulnerabilityModel(Base):
    """Vulnerability findings"""
    __tablename__ = "vulnerabilities"
    
    id = Column(String(36), primary_key=True)
    scan_id = Column(String(36), ForeignKey('scans.id'), nullable=False, index=True)
    
    # Vulnerability details
    name = Column(String(255), nullable=False)
    description = Column(Text)
    severity = Column(SQLEnum(SeverityEnum), nullable=False, index=True)
    category = Column(String(100), index=True)
    
    # Technical details
    cvss_score = Column(Float)
    cwe_id = Column(String(20))
    location = Column(String(1000))
    evidence = Column(Text)
    remediation = Column(Text)
    
    # Additional data
    request_data = Column(JSON)
    response_data = Column(JSON)
    references = Column(JSON)
    
    # Risk assessment
    false_positive_likelihood = Column(Float, default=0.0)
    verified = Column(Boolean, default=False)
    
    # Timestamps
    discovered_at = Column(DateTime, default=datetime.utcnow)
    
    # User actions
    status = Column(String(50), default="open")  # open, acknowledged, fixed, false_positive
    assigned_to = Column(String(36), nullable=True)
    notes = Column(Text, nullable=True)
    
    # Relationships
    scan = relationship("ScanModel", back_populates="vulnerabilities")
    
    __table_args__ = (
        Index('idx_severity_cvss', 'severity', 'cvss_score'),
    )


class ScanQueueModel(Base):
    """Queue for pending scans"""
    __tablename__ = "scan_queue"
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    scan_id = Column(String(36), unique=True, nullable=False)
    target = Column(String(500), nullable=False)
    priority = Column(Integer, default=5)  # 1-10, lower = higher priority
    config_json = Column(JSON)
    
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    scheduled_for = Column(DateTime, nullable=True)
    attempts = Column(Integer, default=0)
    last_error = Column(Text, nullable=True)
    
    user_id = Column(String(36), nullable=True)
    organization_id = Column(String(36), nullable=True)


class ApiKeyModel(Base):
    """API keys for authentication"""
    __tablename__ = "api_keys"
    
    id = Column(String(36), primary_key=True)
    key_hash = Column(String(64), unique=True, nullable=False)  # SHA-256 hash
    name = Column(String(100))
    
    # Permissions
    user_id = Column(String(36), nullable=False, index=True)
    organization_id = Column(String(36), nullable=True)
    
    # Rate limiting
    rate_limit_per_hour = Column(Integer, default=100)
    rate_limit_per_day = Column(Integer, default=1000)
    
    # Status
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_used_at = Column(DateTime, nullable=True)
    expires_at = Column(DateTime, nullable=True)


class ScanReportModel(Base):
    """Generated reports"""
    __tablename__ = "scan_reports"
    
    id = Column(String(36), primary_key=True)
    scan_id = Column(String(36), ForeignKey('scans.id'), nullable=False)
    
    format = Column(String(20))  # json, pdf, html, csv
    file_path = Column(String(500))
    file_size = Column(Integer)
    
    generated_at = Column(DateTime, default=datetime.utcnow)
    expires_at = Column(DateTime, nullable=True)


class WebhookModel(Base):
    """Webhook configurations"""
    __tablename__ = "webhooks"
    
    id = Column(String(36), primary_key=True)
    user_id = Column(String(36), nullable=False, index=True)
    organization_id = Column(String(36), nullable=True)
    
    url = Column(String(500), nullable=False)
    secret = Column(String(100))  # For signature verification
    
    # Events to trigger on
    events = Column(JSON)  # ["scan.started", "scan.completed", "vulnerability.critical"]
    
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_triggered_at = Column(DateTime, nullable=True)
