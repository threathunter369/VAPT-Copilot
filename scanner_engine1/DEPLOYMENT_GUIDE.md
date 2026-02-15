# 🚀 Deployment Guide - Security Scanner with Next.js

## Quick Deployment (5 minutes)

### Step 1: Copy Files to Your Project

```bash
# In your Next.js project root
mkdir scanner-service
cd scanner-service

# Copy all docker-integration files here
cp /path/to/docker-integration/* .
cp /path/to/security_scanner_engine.py .
cp /path/to/html_report_generator.py .
```

### Step 2: Configure Environment

```bash
# Copy and edit environment file
cp .env.example .env

# Edit .env with your settings
nano .env
```

### Step 3: Build and Run

```bash
# Build and start services
docker-compose up -d

# Check logs
docker-compose logs -f scanner-service

# Test the API
curl http://localhost:8000/health
```

### Step 4: Test from Next.js

```typescript
// In your Next.js app
const response = await fetch('http://localhost:8000/api/v1/scans', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': 'your-api-key'
  },
  body: JSON.stringify({
    scan_type: 'url',
    targets: {
      urls: ['https://example.com']
    },
    user_id: 'test-user'
  })
});

const data = await response.json();
console.log('Scan ID:', data.scan_id);
```

## Full Integration Guide

### Architecture

```
┌──────────────────────────────────────────────────────┐
│                  Next.js Frontend                    │
│              (Port 3000)                             │
└────────────────────┬─────────────────────────────────┘
                     │ HTTP/REST API
┌────────────────────▼─────────────────────────────────┐
│              Scanner API Service                     │
│              (FastAPI - Port 8000)                   │
└────────────────────┬─────────────────────────────────┘
                     │
          ┌──────────┼──────────┐
          │          │          │
┌─────────▼───┐ ┌───▼────┐ ┌──▼──────┐
│  PostgreSQL │ │ Redis  │ │ Scanner │
│   (5432)    │ │ (6379) │ │ Engine  │
└─────────────┘ └────────┘ └─────────┘
```

### Directory Structure

```
your-nextjs-project/
├── scanner-service/           # Scanner API service
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── requirements.txt
│   ├── .env
│   ├── api.py
│   ├── security_scanner_engine.py
│   └── html_report_generator.py
├── app/                       # Next.js app directory
│   ├── api/
│   │   └── scanner/
│   │       ├── scan/
│   │       │   └── route.ts   # Proxy to scanner service
│   │       └── webhook/
│   │           └── route.ts   # Receive scan updates
│   └── dashboard/
│       └── scanner/
│           └── page.tsx       # Scanner UI
├── lib/
│   ├── scanner-client.ts      # API client
│   └── hooks/
│       └── useScanner.ts      # React hooks
└── prisma/
    └── schema.prisma          # Database schema
```

### Step-by-Step Integration

## 1. Backend Setup (Scanner Service)

### 1.1 Create Scanner Service Directory

```bash
cd your-nextjs-project
mkdir -p scanner-service
cd scanner-service
```

### 1.2 Copy Scanner Files

```bash
# Copy all necessary files
cp /path/to/docker-integration/* .
cp /path/to/security_scanner_engine.py .
cp /path/to/html_report_generator.py .
```

### 1.3 Configure Environment

```bash
cp .env.example .env

# Edit with your values:
# - API_KEY: Generate a secure random key
# - ALLOWED_ORIGINS: Your Next.js frontend URL
# - Database credentials if using PostgreSQL
```

### 1.4 Start Services

```bash
# Build and start
docker-compose up -d

# Verify services are running
docker-compose ps

# Check logs
docker-compose logs -f
```

## 2. Next.js Frontend Integration

### 2.1 Create API Client

Create `lib/scanner-client.ts`:

```typescript
const SCANNER_API_URL = process.env.NEXT_PUBLIC_SCANNER_API_URL || 'http://localhost:8000';
const API_KEY = process.env.SCANNER_API_KEY;

export class ScannerClient {
  private baseUrl: string;
  private apiKey?: string;

  constructor(baseUrl = SCANNER_API_URL, apiKey = API_KEY) {
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
  }

  private async request(endpoint: string, options: RequestInit = {}) {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (this.apiKey) {
      headers['X-API-Key'] = this.apiKey;
    }

    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || 'Request failed');
    }

    return response.json();
  }

  async startScan(request: {
    scan_type: string;
    targets: any;
    user_id: string;
    project_id?: string;
    options?: any;
  }) {
    return this.request('/api/v1/scans', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  async getScanStatus(scanId: string) {
    return this.request(`/api/v1/scans/${scanId}/status`);
  }

  async getScanResults(scanId: string) {
    return this.request(`/api/v1/scans/${scanId}/results`);
  }

  async getScanFindings(scanId: string, filters?: {
    severity?: string;
    category?: string;
    limit?: number;
  }) {
    const params = new URLSearchParams(filters as any);
    return this.request(`/api/v1/scans/${scanId}/findings?${params}`);
  }

  async getUserScans(userId: string, limit = 50) {
    return this.request(`/api/v1/users/${userId}/scans?limit=${limit}`);
  }

  async uploadAndScan(file: File, userId: string, projectId?: string) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('user_id', userId);
    if (projectId) formData.append('project_id', projectId);

    const headers: HeadersInit = {};
    if (this.apiKey) {
      headers['X-API-Key'] = this.apiKey;
    }

    const response = await fetch(`${this.baseUrl}/api/v1/scans/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });

    if (!response.ok) throw new Error('Upload failed');
    return response.json();
  }

  getHtmlReportUrl(scanId: string) {
    return `${this.baseUrl}/api/v1/scans/${scanId}/report/html`;
  }
}

export const scannerClient = new ScannerClient();
```

### 2.2 Create React Hook

Create `lib/hooks/useScanner.ts`:

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { scannerClient } from '@/lib/scanner-client';

export function useScanner() {
  const queryClient = useQueryClient();

  const startScan = useMutation({
    mutationFn: (request: any) => scannerClient.startScan(request),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scans'] });
    },
  });

  const useScanStatus = (scanId: string | null) => {
    return useQuery({
      queryKey: ['scan-status', scanId],
      queryFn: () => scannerClient.getScanStatus(scanId!),
      enabled: !!scanId,
      refetchInterval: (data) => {
        if (data?.status === 'completed' || data?.status === 'failed') {
          return false;
        }
        return 2000; // Poll every 2 seconds
      },
    });
  };

  const useScanResults = (scanId: string | null) => {
    return useQuery({
      queryKey: ['scan-results', scanId],
      queryFn: () => scannerClient.getScanResults(scanId!),
      enabled: !!scanId,
    });
  };

  const useUserScans = (userId: string) => {
    return useQuery({
      queryKey: ['user-scans', userId],
      queryFn: () => scannerClient.getUserScans(userId),
      staleTime: 30000, // 30 seconds
    });
  };

  return {
    startScan,
    useScanStatus,
    useScanResults,
    useUserScans,
  };
}
```

### 2.3 Create Scanner UI Component

Create `app/dashboard/scanner/page.tsx`:

```typescript
'use client';

import { useState } from 'react';
import { useScanner } from '@/lib/hooks/useScanner';
import { scannerClient } from '@/lib/scanner-client';

export default function ScannerPage() {
  const [scanId, setScanId] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const { startScan, useScanStatus, useScanResults } = useScanner();

  const { data: status } = useScanStatus(scanId);
  const { data: results } = useScanResults(
    status?.status === 'completed' ? scanId : null
  );

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const result = await startScan.mutateAsync({
        scan_type: 'url',
        targets: { urls: [url] },
        user_id: 'current-user-id', // Get from auth
        options: { enable_ai: true },
      });

      setScanId(result.scan_id);
    } catch (error) {
      console.error('Failed to start scan:', error);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-8">Security Scanner</h1>

      {/* Scan Form */}
      <div className="bg-white rounded-lg shadow-lg p-6 mb-8">
        <h2 className="text-xl font-semibold mb-4">Start New Scan</h2>
        <form onSubmit={handleScan} className="flex gap-4">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com"
            className="flex-1 px-4 py-2 border rounded-lg"
            required
          />
          <button
            type="submit"
            disabled={startScan.isPending}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {startScan.isPending ? 'Starting...' : 'Scan'}
          </button>
        </form>
      </div>

      {/* Scan Progress */}
      {status && (
        <div className="bg-white rounded-lg shadow-lg p-6 mb-8">
          <h2 className="text-xl font-semibold mb-4">Scan Progress</h2>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="font-medium">Status:</span>
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                status.status === 'completed' ? 'bg-green-100 text-green-800' :
                status.status === 'failed' ? 'bg-red-100 text-red-800' :
                'bg-blue-100 text-blue-800'
              }`}>
                {status.status.toUpperCase()}
              </span>
            </div>

            <div className="w-full bg-gray-200 rounded-full h-4">
              <div
                className="bg-blue-600 h-4 rounded-full transition-all duration-300"
                style={{ width: `${status.progress}%` }}
              />
            </div>
            <p className="text-sm text-gray-600">{status.progress}% Complete</p>
          </div>
        </div>
      )}

      {/* Results */}
      {results && (
        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-semibold">Results</h2>
            <button
              onClick={() => window.open(scannerClient.getHtmlReportUrl(scanId!), '_blank')}
              className="px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-900"
            >
              View Full Report
            </button>
          </div>

          {/* Severity Summary */}
          <div className="grid grid-cols-5 gap-4 mb-6">
            <div className="bg-gray-100 p-4 rounded-lg text-center">
              <div className="text-3xl font-bold">{results.total_findings}</div>
              <div className="text-sm text-gray-600">Total</div>
            </div>
            <div className="bg-red-100 p-4 rounded-lg text-center">
              <div className="text-3xl font-bold text-red-800">
                {results.severity_breakdown.critical}
              </div>
              <div className="text-sm text-gray-600">Critical</div>
            </div>
            <div className="bg-orange-100 p-4 rounded-lg text-center">
              <div className="text-3xl font-bold text-orange-800">
                {results.severity_breakdown.high}
              </div>
              <div className="text-sm text-gray-600">High</div>
            </div>
            <div className="bg-yellow-100 p-4 rounded-lg text-center">
              <div className="text-3xl font-bold text-yellow-800">
                {results.severity_breakdown.medium}
              </div>
              <div className="text-sm text-gray-600">Medium</div>
            </div>
            <div className="bg-green-100 p-4 rounded-lg text-center">
              <div className="text-3xl font-bold text-green-800">
                {results.severity_breakdown.low}
              </div>
              <div className="text-sm text-gray-600">Low</div>
            </div>
          </div>

          {/* Findings List */}
          <div className="space-y-4">
            {results.findings.slice(0, 10).map((finding: any, i: number) => (
              <div
                key={i}
                className={`border-l-4 p-4 rounded ${
                  finding.severity === 'CRITICAL' ? 'border-red-500 bg-red-50' :
                  finding.severity === 'HIGH' ? 'border-orange-500 bg-orange-50' :
                  finding.severity === 'MEDIUM' ? 'border-yellow-500 bg-yellow-50' :
                  'border-green-500 bg-green-50'
                }`}
              >
                <div className="flex justify-between">
                  <div>
                    <h3 className="font-semibold">{finding.title}</h3>
                    <p className="text-sm text-gray-600 mt-1">{finding.description}</p>
                    <p className="text-xs text-gray-500 mt-2">
                      {finding.affected_component}
                    </p>
                  </div>
                  <span className="text-xs font-bold px-2 py-1 h-fit rounded bg-white">
                    {finding.severity}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
```

## 3. Environment Setup

### 3.1 Next.js Environment Variables

Add to `.env.local`:

```env
# Scanner API
NEXT_PUBLIC_SCANNER_API_URL=http://localhost:8000
SCANNER_API_KEY=your-secret-api-key

# Database
DATABASE_URL=postgresql://scanner_user:changeme@localhost:5432/scanner_db
```

### 3.2 Update next.config.js

```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return [
      {
        source: '/scanner-api/:path*',
        destination: 'http://localhost:8000/:path*',
      },
    ];
  },
};

module.exports = nextConfig;
```

## 4. Production Deployment

### 4.1 Docker Compose for Production

Update `docker-compose.yml` for production:

```yaml
version: '3.8'

services:
  nextjs:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - NEXT_PUBLIC_SCANNER_API_URL=http://scanner-service:8000
      - SCANNER_API_KEY=${SCANNER_API_KEY}
    depends_on:
      - scanner-service
    networks:
      - app-network

  scanner-service:
    build: ./scanner-service
    environment:
      - API_KEY=${SCANNER_API_KEY}
      - ALLOWED_ORIGINS=${ALLOWED_ORIGINS}
    networks:
      - app-network
    volumes:
      - scanner-data:/app/data

  postgres:
    image: postgres:15-alpine
    environment:
      - POSTGRES_DB=scanner_db
      - POSTGRES_USER=scanner_user
      - POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
    volumes:
      - postgres-data:/var/lib/postgresql/data
    networks:
      - app-network

networks:
  app-network:
    driver: bridge

volumes:
  scanner-data:
  postgres-data:
```

### 4.2 Deploy to Production

```bash
# Build all services
docker-compose build

# Start in production mode
docker-compose up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f
```

## 5. Testing

```bash
# Test scanner API
curl http://localhost:8000/health

# Test from Next.js (visit in browser)
http://localhost:3000/dashboard/scanner
```

## 6. Monitoring & Maintenance

### View Logs
```bash
docker-compose logs -f scanner-service
```

### Restart Service
```bash
docker-compose restart scanner-service
```

### Update Scanner
```bash
docker-compose pull
docker-compose up -d
```

Your security scanner is now fully integrated! 🎉
