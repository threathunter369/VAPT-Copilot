"""
Configuration Management for Sentinel Scanner
Environment-based configuration with validation
"""

from pydantic import BaseSettings, validator, PostgresDsn, RedisDsn
from typing import Optional, List
import os


class Settings(BaseSettings):
    """Application settings with environment variable support"""
    
    # Application
    APP_NAME: str = "Sentinel Security Scanner"
    APP_VERSION: str = "3.0.0"
    ENVIRONMENT: str = "production"  # development, staging, production
    DEBUG: bool = False
    
    # API
    API_HOST: str = "0.0.0.0"
    API_PORT: int = 8000
    API_WORKERS: int = 4
    API_PREFIX: str = "/api/v1"
    
    # Security
    SECRET_KEY: str
    API_KEY_EXPIRY_DAYS: int = 365
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    ALLOWED_HOSTS: List[str] = ["*"]
    
    # Database
    DATABASE_URL: PostgresDsn
    DB_POOL_SIZE: int = 20
    DB_MAX_OVERFLOW: int = 40
    DB_ECHO: bool = False
    
    # Redis
    REDIS_URL: RedisDsn
    REDIS_MAX_CONNECTIONS: int = 50
    
    # Celery
    CELERY_BROKER_URL: Optional[str] = None
    CELERY_RESULT_BACKEND: Optional[str] = None
    CELERY_TASK_SERIALIZER: str = "json"
    CELERY_RESULT_SERIALIZER: str = "json"
    
    # Rate Limiting
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_PER_MINUTE: int = 60
    RATE_LIMIT_PER_HOUR: int = 1000
    RATE_LIMIT_PER_DAY: int = 10000
    
    # Scanning Defaults
    DEFAULT_SCAN_PROFILE: str = "standard"
    DEFAULT_MAX_URLS: int = 500
    DEFAULT_MAX_DEPTH: int = 3
    DEFAULT_TIMEOUT: int = 30
    DEFAULT_RATE_LIMIT: int = 10
    DEFAULT_CONCURRENT_REQUESTS: int = 5
    
    # Scan Limits (per plan tier)
    FREE_TIER_MAX_SCANS_PER_DAY: int = 3
    FREE_TIER_MAX_URLS: int = 100
    PRO_TIER_MAX_SCANS_PER_DAY: int = 50
    PRO_TIER_MAX_URLS: int = 1000
    ENTERPRISE_TIER_MAX_SCANS_PER_DAY: int = -1  # unlimited
    ENTERPRISE_TIER_MAX_URLS: int = 10000
    
    # Storage
    REPORT_STORAGE_PATH: str = "./reports"
    LOG_STORAGE_PATH: str = "./logs"
    MAX_REPORT_AGE_DAYS: int = 90
    
    # Logging
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "json"  # json or text
    SENTRY_DSN: Optional[str] = None
    
    # Email (for notifications)
    SMTP_HOST: Optional[str] = None
    SMTP_PORT: int = 587
    SMTP_USER: Optional[str] = None
    SMTP_PASSWORD: Optional[str] = None
    SMTP_FROM_EMAIL: str = "noreply@sentinel-scanner.com"
    
    # Webhooks
    WEBHOOK_TIMEOUT: int = 10
    WEBHOOK_MAX_RETRIES: int = 3
    
    # Monitoring
    PROMETHEUS_ENABLED: bool = False
    PROMETHEUS_PORT: int = 9090
    
    # Feature Flags
    ENABLE_AI_CHECKS: bool = True
    ENABLE_CREDENTIAL_SCAN: bool = True
    ENABLE_EXPORT_PDF: bool = True
    ENABLE_EXPORT_HTML: bool = True
    ENABLE_EXPORT_CSV: bool = True
    ENABLE_SCHEDULED_SCANS: bool = True
    
    # CORS
    CORS_ORIGINS: List[str] = ["*"]
    CORS_ALLOW_CREDENTIALS: bool = True
    
    @validator("CELERY_BROKER_URL", pre=True)
    def set_celery_broker(cls, v, values):
        if v is None and "REDIS_URL" in values:
            return values["REDIS_URL"]
        return v
    
    @validator("CELERY_RESULT_BACKEND", pre=True)
    def set_celery_backend(cls, v, values):
        if v is None and "REDIS_URL" in values:
            return values["REDIS_URL"]
        return v
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        case_sensitive = True


# Create global settings instance
settings = Settings()


# Scan profile configurations
SCAN_PROFILES = {
    "quick": {
        "max_depth": 2,
        "max_urls": 50,
        "timeout": 15,
        "rate_limit": 20,
        "concurrent_requests": 10,
        "enable_ai_checks": False,
        "enable_credential_scan": False,
    },
    "standard": {
        "max_depth": 3,
        "max_urls": 500,
        "timeout": 30,
        "rate_limit": 10,
        "concurrent_requests": 5,
        "enable_ai_checks": True,
        "enable_credential_scan": True,
    },
    "comprehensive": {
        "max_depth": 5,
        "max_urls": 2000,
        "timeout": 60,
        "rate_limit": 5,
        "concurrent_requests": 3,
        "enable_ai_checks": True,
        "enable_credential_scan": True,
    },
}


# User tier limits
USER_TIERS = {
    "free": {
        "max_scans_per_day": settings.FREE_TIER_MAX_SCANS_PER_DAY,
        "max_urls_per_scan": settings.FREE_TIER_MAX_URLS,
        "allowed_profiles": ["quick"],
        "export_formats": ["json"],
        "concurrent_scans": 1,
    },
    "pro": {
        "max_scans_per_day": settings.PRO_TIER_MAX_SCANS_PER_DAY,
        "max_urls_per_scan": settings.PRO_TIER_MAX_URLS,
        "allowed_profiles": ["quick", "standard"],
        "export_formats": ["json", "csv", "html"],
        "concurrent_scans": 3,
    },
    "enterprise": {
        "max_scans_per_day": settings.ENTERPRISE_TIER_MAX_SCANS_PER_DAY,
        "max_urls_per_scan": settings.ENTERPRISE_TIER_MAX_URLS,
        "allowed_profiles": ["quick", "standard", "comprehensive", "custom"],
        "export_formats": ["json", "csv", "html", "pdf"],
        "concurrent_scans": 10,
    },
}
