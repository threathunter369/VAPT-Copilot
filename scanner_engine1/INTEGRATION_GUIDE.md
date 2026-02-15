# 🔗 Integration Guide: Security Scanner with Next.js SaaS + Docker Backend

This guide shows how to integrate the security scanner into your existing Next.js SaaS application with a Docker-based backend.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     Next.js Frontend                        │
│  (Dashboard, Scan Triggers, Report Viewer)                  │
└────────────────┬────────────────────────────────────────────┘
                 │ REST API / GraphQL
┌────────────────▼────────────────────────────────────────────┐
│                   Backend API Layer                         │
│  (Node.js/Express or Python FastAPI)                        │
└────────────────┬────────────────────────────────────────────┘
                 │
┌────────────────▼────────────────────────────────────────────┐
│              Security Scanner Service                       │
│                  (Docker Container)                         │
│  - Runs scanning engine                                     │
│  - Processes scan requests                                  │
│  - Stores results in database                               │
└─────────────────────────────────────────────────────────────┘
```

## Option 1: Docker Microservice (Recommended)

This approach runs the scanner as a separate Docker microservice.

### Step 1: Create Scanner API Service

Create `scanner-service/api.py`:

```python
#!/usr/bin/env python3
"""
Security Scanner API Service
FastAPI-based REST API for the security scanner
"""

from fastapi import FastAPI, BackgroundTasks, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, HttpUrl
from typing import List, Optional, Dict, Any
import asyncio
import uuid
import json
from datetime import datetime
from pathlib import Path
import tempfile
import shutil

# Import your scanner
from security_scanner_engine import ComprehensiveSecurityScanner

app = FastAPI(title="Security Scanner API", version="1.0.0")

# CORS configuration for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "https://your-app.com"],  # Update with your frontend URLs
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory storage (replace with database in production)
scan_results = {}
scan_status = {}

# Models
class ScanRequest(BaseModel):
    scan_type: str  # "file", "url", "repository", "api"
    targets: Dict[str, Any]
    options: Optional[Dict[str, Any]] = {}
    user_id: str
    project_id: Optional[str] = None

class ScanResponse(BaseModel):
    scan_id: str
    status: str
    message: str

class ScanStatusResponse(BaseModel):
    scan_id: str
    status: str  # "pending", "running", "completed", "failed"
    progress: int  # 0-100
    started_at: Optional[str]
    completed_at: Optional[str]
    total_findings: Optional[int]
    severity_breakdown: Optional[Dict[str, int]]

# Background task to run scans
async def run_scan_task(scan_id: str, scan_request: ScanRequest):
    """Background task to execute security scan"""
    try:
        scan_status[scan_id] = {
            "status": "running",
            "progress": 10,
            "started_at": datetime.utcnow().isoformat()
        }
        
        scanner = ComprehensiveSecurityScanner()
        
        # Update progress
        scan_status[scan_id]["progress"] = 30
        
        # Run the scan
        report = await scanner.run_comprehensive_scan(
            scan_request.targets,
            enable_ai=scan_request.options.get("enable_ai", True)
        )
        
        # Update progress
        scan_status[scan_id]["progress"] = 90
        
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
        
    except Exception as e:
        scan_status[scan_id] = {
            "status": "failed",
            "progress": 0,
            "error": str(e),
            "started_at": scan_status[scan_id].get("started_at"),
            "completed_at": datetime.utcnow().isoformat()
        }

# Endpoints
@app.get("/")
async def root():
    return {"service": "Security Scanner API", "version": "1.0.0", "status": "running"}

@app.post("/api/scans", response_model=ScanResponse)
async def create_scan(scan_request: ScanRequest, background_tasks: BackgroundTasks):
    """Initiate a new security scan"""
    scan_id = str(uuid.uuid4())
    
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
        message="Scan initiated successfully"
    )

@app.get("/api/scans/{scan_id}/status", response_model=ScanStatusResponse)
async def get_scan_status(scan_id: str):
    """Get the status of a scan"""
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
        severity_breakdown=status_data.get("severity_breakdown")
    )

@app.get("/api/scans/{scan_id}/results")
async def get_scan_results(scan_id: str):
    """Get the results of a completed scan"""
    if scan_id not in scan_results:
        raise HTTPException(status_code=404, detail="Scan results not found")
    
    return scan_results[scan_id]["report"]

@app.get("/api/scans/{scan_id}/report/html")
async def get_html_report(scan_id: str):
    """Generate and return HTML report"""
    if scan_id not in scan_results:
        raise HTTPException(status_code=404, detail="Scan results not found")
    
    from html_report_generator import HTMLReportGenerator
    
    report = scan_results[scan_id]["report"]
    generator = HTMLReportGenerator()
    
    # Generate HTML
    html = generator.template.format(
        timestamp=datetime.fromisoformat(report['scan_timestamp']).strftime('%B %d, %Y at %I:%M %p UTC'),
        total_findings=report['total_findings'],
        critical=report['severity_breakdown']['critical'],
        high=report['severity_breakdown']['high'],
        medium=report['severity_breakdown']['medium'],
        low=report['severity_breakdown']['low'],
        summary=report['summary'],
        findings_html="".join([generator.generate_finding_html(f) for f in report['findings']])
    )
    
    from fastapi.responses import HTMLResponse
    return HTMLResponse(content=html)

@app.post("/api/scans/file")
async def scan_uploaded_file(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    user_id: str = None,
    project_id: str = None
):
    """Scan an uploaded file"""
    scan_id = str(uuid.uuid4())
    
    # Save uploaded file temporarily
    temp_dir = tempfile.mkdtemp()
    file_path = Path(temp_dir) / file.filename
    
    with file_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    # Create scan request
    scan_request = ScanRequest(
        scan_type="file",
        targets={"files": [str(file_path)]},
        options={"enable_ai": True},
        user_id=user_id or "anonymous",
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
        message=f"File {file.filename} uploaded and scan initiated"
    )

@app.get("/api/scans/user/{user_id}")
async def get_user_scans(user_id: str):
    """Get all scans for a user"""
    user_scans = []
    
    for scan_id, result in scan_results.items():
        if result["user_id"] == user_id:
            user_scans.append({
                "scan_id": scan_id,
                "scan_type": result["scan_type"],
                "completed_at": result["completed_at"],
                "total_findings": result["report"]["total_findings"],
                "severity_breakdown": result["report"]["severity_breakdown"]
            })
    
    return {"user_id": user_id, "scans": user_scans}

@app.delete("/api/scans/{scan_id}")
async def delete_scan(scan_id: str):
    """Delete a scan and its results"""
    if scan_id in scan_results:
        del scan_results[scan_id]
    if scan_id in scan_status:
        del scan_status[scan_id]
    
    return {"message": f"Scan {scan_id} deleted successfully"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
```

### Step 2: Create Dockerfile

Create `scanner-service/Dockerfile`:

```dockerfile
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    git \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy scanner files
COPY security_scanner_engine.py .
COPY html_report_generator.py .
COPY api.py .

# Optional: Install Nuclei
RUN curl -L https://github.com/projectdiscovery/nuclei/releases/download/v3.0.0/nuclei_3.0.0_linux_amd64.zip -o nuclei.zip \
    && unzip nuclei.zip \
    && mv nuclei /usr/local/bin/ \
    && rm nuclei.zip

EXPOSE 8000

CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000"]
```

### Step 3: Create requirements.txt

Create `scanner-service/requirements.txt`:

```txt
fastapi==0.104.1
uvicorn[standard]==0.24.0
aiohttp==3.9.0
pyyaml==6.0.1
python-multipart==0.0.6
pydantic==2.5.0
```

### Step 4: Docker Compose Integration

Update your `docker-compose.yml`:

```yaml
version: '3.8'

services:
  # Your existing services...
  
  scanner-service:
    build: ./scanner-service
    container_name: security-scanner
    ports:
      - "8000:8000"
    environment:
      - ENVIRONMENT=production
      - DATABASE_URL=postgresql://user:pass@db:5432/scanner_db
    volumes:
      - scanner-data:/app/data
      - /var/run/docker.sock:/var/run/docker.sock  # If scanning Docker containers
    networks:
      - app-network
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/"]
      interval: 30s
      timeout: 10s
      retries: 3

  # Optional: PostgreSQL for storing scan results
  scanner-db:
    image: postgres:15
    container_name: scanner-postgres
    environment:
      - POSTGRES_DB=scanner_db
      - POSTGRES_USER=scanner_user
      - POSTGRES_PASSWORD=your_password_here
    volumes:
      - scanner-db-data:/var/lib/postgresql/data
    networks:
      - app-network

volumes:
  scanner-data:
  scanner-db-data:

networks:
  app-network:
    driver: bridge
```

## Option 2: Next.js API Routes Integration

Integrate directly into your Next.js API routes.

### Step 1: Create API Route

Create `pages/api/scanner/scan.ts` or `app/api/scanner/scan/route.ts`:

```typescript
// app/api/scanner/scan/route.ts (Next.js 13+ App Router)
import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs/promises';
import path from 'path';

// Store for tracking scan jobs (use Redis in production)
const scanJobs = new Map();

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { scanType, targets, userId, projectId } = body;

    const scanId = uuidv4();
    
    // Initialize scan job
    scanJobs.set(scanId, {
      status: 'pending',
      progress: 0,
      createdAt: new Date().toISOString(),
    });

    // Start scan in background
    runScan(scanId, scanType, targets, userId, projectId);

    return NextResponse.json({
      scanId,
      status: 'pending',
      message: 'Scan initiated successfully',
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to initiate scan' },
      { status: 500 }
    );
  }
}

async function runScan(
  scanId: string,
  scanType: string,
  targets: any,
  userId: string,
  projectId?: string
) {
  try {
    scanJobs.set(scanId, {
      ...scanJobs.get(scanId),
      status: 'running',
      progress: 10,
    });

    // Path to your Python scanner
    const scannerPath = path.join(process.cwd(), 'scanner', 'scanner_cli.py');
    
    // Create temporary file for targets
    const targetsFile = `/tmp/targets-${scanId}.json`;
    await fs.writeFile(targetsFile, JSON.stringify(targets));

    // Run Python scanner
    const python = spawn('python3', [
      scannerPath,
      '--targets-file',
      targetsFile,
      '--output',
      `/tmp/scan-${scanId}.json`,
    ]);

    let output = '';
    let errorOutput = '';

    python.stdout.on('data', (data) => {
      output += data.toString();
      // Update progress based on output
      scanJobs.set(scanId, {
        ...scanJobs.get(scanId),
        progress: 50,
      });
    });

    python.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    python.on('close', async (code) => {
      if (code === 0) {
        // Read results
        const results = JSON.parse(
          await fs.readFile(`/tmp/scan-${scanId}.json`, 'utf-8')
        );

        scanJobs.set(scanId, {
          status: 'completed',
          progress: 100,
          completedAt: new Date().toISOString(),
          results,
        });

        // Store in database
        await storeResults(scanId, results, userId, projectId);
      } else {
        scanJobs.set(scanId, {
          status: 'failed',
          progress: 0,
          error: errorOutput,
          completedAt: new Date().toISOString(),
        });
      }

      // Cleanup
      await fs.unlink(targetsFile).catch(() => {});
      await fs.unlink(`/tmp/scan-${scanId}.json`).catch(() => {});
    });
  } catch (error) {
    scanJobs.set(scanId, {
      status: 'failed',
      progress: 0,
      error: error.message,
    });
  }
}

async function storeResults(
  scanId: string,
  results: any,
  userId: string,
  projectId?: string
) {
  // Store in your database (Prisma, MongoDB, etc.)
  // Example with Prisma:
  /*
  await prisma.securityScan.create({
    data: {
      scanId,
      userId,
      projectId,
      results: results,
      totalFindings: results.total_findings,
      severityBreakdown: results.severity_breakdown,
      completedAt: new Date(),
    },
  });
  */
}

// Get scan status endpoint
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const scanId = searchParams.get('scanId');

  if (!scanId || !scanJobs.has(scanId)) {
    return NextResponse.json(
      { error: 'Scan not found' },
      { status: 404 }
    );
  }

  return NextResponse.json(scanJobs.get(scanId));
}
```

### Step 2: Create React Hook

Create `hooks/useSecurityScan.ts`:

```typescript
import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

interface ScanRequest {
  scanType: 'file' | 'url' | 'repository' | 'api';
  targets: any;
  userId: string;
  projectId?: string;
}

interface ScanStatus {
  scanId: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  totalFindings?: number;
  severityBreakdown?: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    info: number;
  };
}

export function useSecurityScan() {
  const queryClient = useQueryClient();

  // Start a new scan
  const startScan = useMutation({
    mutationFn: async (request: ScanRequest) => {
      const response = await fetch('/api/scanner/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        throw new Error('Failed to start scan');
      }

      return response.json();
    },
  });

  // Get scan status
  const useScanStatus = (scanId: string | null, enabled = true) => {
    return useQuery({
      queryKey: ['scanStatus', scanId],
      queryFn: async () => {
        const response = await fetch(`/api/scanner/scan?scanId=${scanId}`);
        if (!response.ok) throw new Error('Failed to fetch status');
        return response.json() as Promise<ScanStatus>;
      },
      enabled: enabled && !!scanId,
      refetchInterval: (data) => {
        // Stop polling if completed or failed
        if (data?.status === 'completed' || data?.status === 'failed') {
          return false;
        }
        return 2000; // Poll every 2 seconds
      },
    });
  };

  // Get scan results
  const useScanResults = (scanId: string | null) => {
    return useQuery({
      queryKey: ['scanResults', scanId],
      queryFn: async () => {
        const response = await fetch(`/api/scanner/results/${scanId}`);
        if (!response.ok) throw new Error('Failed to fetch results');
        return response.json();
      },
      enabled: !!scanId,
    });
  };

  return {
    startScan,
    useScanStatus,
    useScanResults,
  };
}
```

### Step 3: Create Scanner Dashboard Component

Create `components/SecurityScanner/ScannerDashboard.tsx`:

```typescript
'use client';

import { useState } from 'react';
import { useSecurityScan } from '@/hooks/useSecurityScan';

export default function ScannerDashboard() {
  const [scanId, setScanId] = useState<string | null>(null);
  const { startScan, useScanStatus, useScanResults } = useSecurityScan();
  
  const { data: status } = useScanStatus(scanId);
  const { data: results } = useScanResults(
    status?.status === 'completed' ? scanId : null
  );

  const handleStartScan = async () => {
    const result = await startScan.mutateAsync({
      scanType: 'url',
      targets: { urls: ['https://your-app.com'] },
      userId: 'current-user-id',
    });
    
    setScanId(result.scanId);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">Security Scanner</h1>

      {/* Start Scan Button */}
      <button
        onClick={handleStartScan}
        disabled={startScan.isPending || status?.status === 'running'}
        className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 disabled:opacity-50"
      >
        {startScan.isPending ? 'Starting...' : 'Start Security Scan'}
      </button>

      {/* Scan Status */}
      {status && (
        <div className="mt-8 bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold mb-4">Scan Status</h2>
          
          <div className="mb-4">
            <div className="flex justify-between mb-2">
              <span className="font-medium">Status:</span>
              <span className={`
                ${status.status === 'completed' ? 'text-green-600' : ''}
                ${status.status === 'failed' ? 'text-red-600' : ''}
                ${status.status === 'running' ? 'text-blue-600' : ''}
              `}>
                {status.status.toUpperCase()}
              </span>
            </div>
            
            <div className="w-full bg-gray-200 rounded-full h-4">
              <div
                className="bg-blue-600 h-4 rounded-full transition-all"
                style={{ width: `${status.progress}%` }}
              />
            </div>
            <p className="text-sm text-gray-600 mt-1">
              {status.progress}% Complete
            </p>
          </div>
        </div>
      )}

      {/* Results Summary */}
      {results && (
        <div className="mt-8 bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold mb-4">Scan Results</h2>
          
          <div className="grid grid-cols-5 gap-4 mb-6">
            <StatCard
              label="Total"
              value={results.total_findings}
              color="gray"
            />
            <StatCard
              label="Critical"
              value={results.severity_breakdown.critical}
              color="red"
            />
            <StatCard
              label="High"
              value={results.severity_breakdown.high}
              color="orange"
            />
            <StatCard
              label="Medium"
              value={results.severity_breakdown.medium}
              color="yellow"
            />
            <StatCard
              label="Low"
              value={results.severity_breakdown.low}
              color="green"
            />
          </div>

          {/* Findings List */}
          <div className="space-y-4">
            <h3 className="font-semibold">Findings</h3>
            {results.findings.slice(0, 10).map((finding: any, index: number) => (
              <FindingCard key={index} finding={finding} />
            ))}
          </div>

          {/* View Full Report Button */}
          <button
            onClick={() => window.open(`/api/scanner/report/${scanId}`, '_blank')}
            className="mt-6 bg-gray-800 text-white px-6 py-2 rounded hover:bg-gray-900"
          >
            View Full HTML Report
          </button>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, color }: any) {
  const colors = {
    red: 'bg-red-100 text-red-800',
    orange: 'bg-orange-100 text-orange-800',
    yellow: 'bg-yellow-100 text-yellow-800',
    green: 'bg-green-100 text-green-800',
    gray: 'bg-gray-100 text-gray-800',
  };

  return (
    <div className={`${colors[color]} rounded-lg p-4 text-center`}>
      <div className="text-3xl font-bold">{value}</div>
      <div className="text-sm uppercase mt-1">{label}</div>
    </div>
  );
}

function FindingCard({ finding }: any) {
  const severityColors = {
    CRITICAL: 'border-red-500 bg-red-50',
    HIGH: 'border-orange-500 bg-orange-50',
    MEDIUM: 'border-yellow-500 bg-yellow-50',
    LOW: 'border-green-500 bg-green-50',
  };

  return (
    <div className={`border-l-4 p-4 rounded ${severityColors[finding.severity]}`}>
      <div className="flex justify-between items-start">
        <div>
          <h4 className="font-semibold">{finding.title}</h4>
          <p className="text-sm text-gray-600 mt-1">{finding.description}</p>
          <p className="text-xs text-gray-500 mt-2">
            {finding.affected_component}
          </p>
        </div>
        <span className="text-xs font-bold px-2 py-1 rounded bg-white">
          {finding.severity}
        </span>
      </div>
    </div>
  );
}
```

## Continue in next file...
