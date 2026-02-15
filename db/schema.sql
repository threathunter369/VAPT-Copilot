-- Enterprise Multi-Tenant SaaS Database Schema
-- Supports strict tenant isolation with row-level security

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Tenants table (top-level isolation boundary)
CREATE TABLE tenants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'trial', 'cancelled')),
    tier VARCHAR(20) DEFAULT 'free' CHECK (tier IN ('free', 'pro', 'enterprise')),
    
    -- Subscription fields
    stripe_customer_id VARCHAR(255),
    stripe_subscription_id VARCHAR(255),
    subscription_status VARCHAR(20) DEFAULT 'none' CHECK (subscription_status IN ('active', 'canceled', 'past_due', 'trialing', 'none')),
    current_period_end TIMESTAMP WITH TIME ZONE,
    trial_ends_at TIMESTAMP WITH TIME ZONE,
    
    -- Resource quotas
    max_scans_per_month INTEGER DEFAULT 10,
    max_scan_duration_minutes INTEGER DEFAULT 30,
    max_concurrent_scans INTEGER DEFAULT 1,
    max_storage_gb INTEGER DEFAULT 5,
    
    -- Security
    encryption_key_id VARCHAR(255),
    allowed_ip_ranges TEXT[], -- IP allowlist for enterprise
    mfa_required BOOLEAN DEFAULT FALSE,
    
    -- Metadata
    settings JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE -- Soft delete
);

-- Users table with tenant isolation
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    
    -- Auth
    email VARCHAR(255) NOT NULL,
    email_verified BOOLEAN DEFAULT FALSE,
    password_hash VARCHAR(255),
    firebase_uid VARCHAR(255) UNIQUE,
    
    -- Profile
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    display_name VARCHAR(255),
    avatar_url TEXT,
    
    -- Role and permissions
    role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('super_admin', 'admin', 'member', 'viewer')),
    permissions JSONB DEFAULT '{}',
    
    -- Security
    mfa_enabled BOOLEAN DEFAULT FALSE,
    mfa_secret_encrypted TEXT,
    last_login_at TIMESTAMP WITH TIME ZONE,
    last_login_ip INET,
    failed_login_attempts INTEGER DEFAULT 0,
    locked_until TIMESTAMP WITH TIME ZONE,
    password_changed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Status
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE,
    
    UNIQUE(tenant_id, email)
);

-- API Tokens for CI/CD integration
CREATE TABLE api_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    
    name VARCHAR(255) NOT NULL,
    token_hash VARCHAR(255) UNIQUE NOT NULL, -- SHA-256 hash of token
    token_prefix VARCHAR(20) NOT NULL, -- First 8 chars for identification
    
    -- Scopes and permissions
    scopes TEXT[] DEFAULT '{}',
    permissions JSONB DEFAULT '{}',
    
    -- Usage tracking
    last_used_at TIMESTAMP WITH TIME ZONE,
    last_used_ip INET,
    usage_count INTEGER DEFAULT 0,
    
    -- Expiration
    expires_at TIMESTAMP WITH TIME ZONE,
    revoked_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

-- Scan targets (domains, IPs, applications)
CREATE TABLE scan_targets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN ('domain', 'ip', 'webapp', 'api', 'network', 'cloud')),
    
    -- Target details
    target_value TEXT NOT NULL, -- URL, IP, domain, etc.
    target_metadata JSONB DEFAULT '{}',
    
    -- Validation
    is_validated BOOLEAN DEFAULT FALSE,
    validated_at TIMESTAMP WITH TIME ZONE,
    validation_method VARCHAR(50),
    
    -- Grouping
    folder_id UUID,
    tags TEXT[],
    
    -- Status
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
    last_scan_at TIMESTAMP WITH TIME ZONE,
    next_scan_scheduled_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

-- Scan jobs (async job tracking)
CREATE TABLE scan_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    target_id UUID REFERENCES scan_targets(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    api_token_id UUID REFERENCES api_tokens(id) ON DELETE SET NULL,
    
    -- Job configuration
    job_type VARCHAR(50) NOT NULL, -- 'vulnerability', 'port_scan', 'web_app', 'compliance', etc.
    configuration JSONB NOT NULL DEFAULT '{}',
    
    -- Status tracking
    status VARCHAR(30) DEFAULT 'pending' CHECK (status IN (
        'pending', 'queued', 'running', 'paused', 
        'completed', 'failed', 'cancelled', 'timeout'
    )),
    priority INTEGER DEFAULT 5, -- 1-10, lower is higher priority
    
    -- Worker assignment
    worker_id VARCHAR(255),
    sandbox_id VARCHAR(255),
    
    -- Timing
    queued_at TIMESTAMP WITH TIME ZONE,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    estimated_duration_minutes INTEGER,
    actual_duration_minutes INTEGER,
    
    -- Progress
    progress_percent INTEGER DEFAULT 0,
    current_stage VARCHAR(100),
    stage_progress JSONB DEFAULT '{}',
    
    -- Results summary
    findings_count INTEGER DEFAULT 0,
    critical_count INTEGER DEFAULT 0,
    high_count INTEGER DEFAULT 0,
    medium_count INTEGER DEFAULT 0,
    low_count INTEGER DEFAULT 0,
    info_count INTEGER DEFAULT 0,
    
    -- Error tracking
    error_message TEXT,
    error_details JSONB,
    retry_count INTEGER DEFAULT 0,
    max_retries INTEGER DEFAULT 3,
    
    -- Resource usage
    compute_seconds INTEGER,
    memory_peak_mb INTEGER,
    storage_bytes BIGINT,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Scan findings/results
CREATE TABLE scan_findings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    job_id UUID NOT NULL REFERENCES scan_jobs(id) ON DELETE CASCADE,
    target_id UUID REFERENCES scan_targets(id) ON DELETE SET NULL,
    
    -- Finding details
    title VARCHAR(500) NOT NULL,
    description TEXT,
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low', 'info')),
    confidence VARCHAR(20) CHECK (confidence IN ('certain', 'firm', 'tentative', 'possible')),
    
    -- Categorization
    category VARCHAR(100),
    cwe_id VARCHAR(50),
    cve_id VARCHAR(50),
    owasp_category VARCHAR(100),
    
    -- Location
    target_url TEXT,
    target_path TEXT,
    target_parameter TEXT,
    line_number INTEGER,
    
    -- Technical details
    request_data TEXT,
    response_data TEXT,
    proof_of_concept TEXT,
    remediation TEXT,
    references TEXT[],
    
    -- Evidence (immutable storage references)
    evidence_ids UUID[], -- References to evidence_storage
    screenshots UUID[], -- References to evidence_storage
    
    -- Status
    status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open', 'false_positive', 'risk_accepted', 'mitigated', 'closed')),
    false_positive_reason TEXT,
    
    -- Assignment
    assigned_to UUID REFERENCES users(id),
    assigned_at TIMESTAMP WITH TIME ZONE,
    
    -- Timestamps
    discovered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    verified_at TIMESTAMP WITH TIME ZONE,
    resolved_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Evidence storage (immutable)
CREATE TABLE evidence_storage (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    job_id UUID REFERENCES scan_jobs(id) ON DELETE SET NULL,
    finding_id UUID REFERENCES scan_findings(id) ON DELETE SET NULL,
    
    -- Storage details
    storage_type VARCHAR(50) NOT NULL CHECK (storage_type IN ('s3', 'gcs', 'azure_blob', 'minio')),
    bucket_name VARCHAR(255) NOT NULL,
    object_key VARCHAR(1024) NOT NULL,
    object_url TEXT,
    
    -- Integrity
    sha256_hash VARCHAR(64) NOT NULL,
    size_bytes BIGINT NOT NULL,
    content_type VARCHAR(255),
    
    -- Metadata
    evidence_type VARCHAR(50) CHECK (evidence_type IN ('screenshot', 'http_request', 'http_response', 'log', 'scan_output', 'pcap', 'certificate')),
    description TEXT,
    metadata JSONB DEFAULT '{}',
    
    -- Immutability
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    uploaded_by UUID REFERENCES users(id),
    retention_until TIMESTAMP WITH TIME ZONE,
    
    -- Unique constraint for immutability
    UNIQUE(bucket_name, object_key)
);

-- Usage metering for billing
CREATE TABLE usage_metering (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    
    -- Metering period
    metered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    period_start TIMESTAMP WITH TIME ZONE NOT NULL,
    period_end TIMESTAMP WITH TIME ZONE NOT NULL,
    
    -- Usage metrics
    metric_type VARCHAR(50) NOT NULL CHECK (metric_type IN (
        'scan_count', 'scan_duration_minutes', 'storage_bytes', 
        'api_calls', 'compute_seconds', 'bandwidth_bytes'
    )),
    metric_value DECIMAL(20, 6) NOT NULL,
    
    -- Context
    job_id UUID REFERENCES scan_jobs(id),
    user_id UUID REFERENCES users(id),
    
    -- Billing
    billable BOOLEAN DEFAULT TRUE,
    stripe_usage_record_id VARCHAR(255),
    
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Audit logs (comprehensive security logging)
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL, -- Keep logs even if tenant deleted
    
    -- Event details
    event_type VARCHAR(100) NOT NULL,
    event_category VARCHAR(50) NOT NULL CHECK (event_category IN (
        'auth', 'access', 'data', 'admin', 'billing', 
        'security', 'scan', 'system', 'compliance'
    )),
    event_action VARCHAR(100) NOT NULL,
    
    -- Actor
    actor_type VARCHAR(50) NOT NULL CHECK (actor_type IN ('user', 'api_token', 'system', 'worker')),
    actor_id UUID, -- Can be user_id or api_token_id
    actor_email VARCHAR(255),
    
    -- Resource
    resource_type VARCHAR(100) NOT NULL,
    resource_id UUID,
    resource_name VARCHAR(255),
    
    -- Request context
    ip_address INET,
    user_agent TEXT,
    request_id VARCHAR(255),
    session_id VARCHAR(255),
    
    -- Event data
    before_state JSONB,
    after_state JSONB,
    changes JSONB,
    metadata JSONB,
    
    -- Severity
    severity VARCHAR(20) DEFAULT 'info' CHECK (severity IN ('debug', 'info', 'warning', 'error', 'critical')),
    
    -- Compliance
    gdpr_relevant BOOLEAN DEFAULT FALSE,
    hipaa_relevant BOOLEAN DEFAULT FALSE,
    pci_relevant BOOLEAN DEFAULT FALSE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Reports
CREATE TABLE reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id),
    
    -- Report configuration
    name VARCHAR(255) NOT NULL,
    report_type VARCHAR(50) NOT NULL CHECK (report_type IN (
        'executive', 'technical', 'compliance', 'evidence', 'custom'
    )),
    format VARCHAR(20) NOT NULL CHECK (format IN ('pdf', 'html', 'json', 'xml', 'csv')),
    
    -- Scope
    scope_type VARCHAR(50) NOT NULL, -- 'single_scan', 'scan_range', 'target', 'tenant'
    scope_ids UUID[], -- Job IDs or target IDs
    
    -- Filters
    severity_filter TEXT[],
    status_filter TEXT[],
    date_range_start TIMESTAMP WITH TIME ZONE,
    date_range_end TIMESTAMP WITH TIME ZONE,
    
    -- Generation
    template_id VARCHAR(100),
    configuration JSONB DEFAULT '{}',
    
    -- Status
    status VARCHAR(30) DEFAULT 'pending' CHECK (status IN ('pending', 'generating', 'completed', 'failed')),
    progress_percent INTEGER DEFAULT 0,
    
    -- Output
    file_url TEXT,
    file_size_bytes BIGINT,
    file_hash VARCHAR(64),
    
    -- Storage
    storage_path TEXT,
    retention_until TIMESTAMP WITH TIME ZONE,
    
    generated_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Notifications
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    
    type VARCHAR(50) NOT NULL CHECK (type IN (
        'scan_complete', 'finding_critical', 'subscription_expiring',
        'usage_limit', 'security_alert', 'system', 'billing'
    )),
    
    title VARCHAR(255) NOT NULL,
    message TEXT,
    
    -- Related entities
    related_job_id UUID REFERENCES scan_jobs(id),
    related_finding_id UUID REFERENCES scan_findings(id),
    
    -- Status
    read BOOLEAN DEFAULT FALSE,
    read_at TIMESTAMP WITH TIME ZONE,
    
    -- Delivery
    email_sent BOOLEAN DEFAULT FALSE,
    email_sent_at TIMESTAMP WITH TIME ZONE,
    push_sent BOOLEAN DEFAULT FALSE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_users_tenant_id ON users(tenant_id);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_firebase_uid ON users(firebase_uid);
CREATE INDEX idx_api_tokens_tenant_id ON api_tokens(tenant_id);
CREATE INDEX idx_api_tokens_token_hash ON api_tokens(token_hash);
CREATE INDEX idx_scan_targets_tenant_id ON scan_targets(tenant_id);
CREATE INDEX idx_scan_jobs_tenant_id ON scan_jobs(tenant_id);
CREATE INDEX idx_scan_jobs_status ON scan_jobs(status);
CREATE INDEX idx_scan_jobs_user_id ON scan_jobs(user_id);
CREATE INDEX idx_scan_findings_tenant_id ON scan_findings(tenant_id);
CREATE INDEX idx_scan_findings_job_id ON scan_findings(job_id);
CREATE INDEX idx_scan_findings_severity ON scan_findings(severity);
CREATE INDEX idx_scan_findings_status ON scan_findings(status);
CREATE INDEX idx_evidence_tenant_id ON evidence_storage(tenant_id);
CREATE INDEX idx_evidence_job_id ON evidence_storage(job_id);
CREATE INDEX idx_evidence_hash ON evidence_storage(sha256_hash);
CREATE INDEX idx_usage_metering_tenant_id ON usage_metering(tenant_id);
CREATE INDEX idx_usage_metering_period ON usage_metering(period_start, period_end);
CREATE INDEX idx_audit_logs_tenant_id ON audit_logs(tenant_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);
CREATE INDEX idx_audit_logs_event_type ON audit_logs(event_type);
CREATE INDEX idx_reports_tenant_id ON reports(tenant_id);
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications(read);

-- Row Level Security Policies

-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE scan_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE scan_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE scan_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_storage ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_metering ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Note: RLS policies would be created per-tenant context
-- These are applied dynamically based on the current tenant context

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply updated_at triggers
CREATE TRIGGER update_tenants_updated_at BEFORE UPDATE ON tenants
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_scan_targets_updated_at BEFORE UPDATE ON scan_targets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_scan_jobs_updated_at BEFORE UPDATE ON scan_jobs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_scan_findings_updated_at BEFORE UPDATE ON scan_findings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_reports_updated_at BEFORE UPDATE ON reports
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
