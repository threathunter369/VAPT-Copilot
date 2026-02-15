# Enterprise Multi-Tenant SaaS Platform

## Architecture Overview

This is an enterprise-grade, multi-tenant SaaS security scanning platform with the following characteristics:

### Core Architecture
- **Multi-tenant isolation**: Row-level security with tenant-based partitioning
- **Async distributed scanning**: Message queue-based job dispatch with auto-scaling workers
- **Zero-trust execution**: Sandboxed scan environments with no RCE possibilities
- **Enterprise security**: SOC 2 and ISO 27001 aligned with comprehensive audit logging

### Security Model
- Strict tenant isolation at database, storage, and compute levels
- Sandboxed scan execution (gVisor/Firecracker microVMs)
- Read-only base container images
- Ephemeral scan workers with automatic destruction
- Network egress filtering and resource quotas per tenant

### Components
1. **API Layer**: Stateless Next.js API with tenant context middleware
2. **Message Queue**: Redis-based BullMQ for job dispatch
3. **Scan Workers**: Containerized sandboxed environments
4. **Evidence Storage**: Immutable S3-compatible object storage
5. **Billing**: Stripe integration with usage metering
6. **Admin**: Multi-tenant management dashboard

## Quick Start

```bash
# Install dependencies
pnpm install

# Set up environment variables
cp .env.example .env.local
# Edit .env.local with your credentials

# Run database migrations
pnpm db:migrate

# Start development server
pnpm dev

# Start worker processes
pnpm worker
```

## Deployment

See `k8s/` directory for Kubernetes deployment manifests.
