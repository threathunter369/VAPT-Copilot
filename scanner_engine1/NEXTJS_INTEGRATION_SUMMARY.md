# 🎯 Next.js + Docker Integration - Quick Summary

## What You Got

A complete, production-ready security scanner integration for your Next.js SaaS application with Docker backend.

## Three Integration Options

### ✅ Option 1: Docker Microservice (Recommended)
Run scanner as a separate Docker container with FastAPI REST API.

**Pros:**
- Isolated service
- Scales independently
- Easy to deploy
- Best for production

**Setup Time:** 10 minutes

### ⚡ Option 2: Next.js API Routes
Integrate directly into Next.js API routes.

**Pros:**
- Same codebase
- Simpler architecture
- Good for small teams

**Setup Time:** 15 minutes

### 🚀 Option 3: Queue-Based (Production)
Use BullMQ/Redis for job processing.

**Pros:**
- Production-grade
- Background processing
- Handles high load
- Best for scale

**Setup Time:** 20 minutes

---

## 🚀 Quick Start (Option 1 - Recommended)

### 1. Copy Files to Your Project

```bash
cd your-nextjs-project

# Create scanner service directory
mkdir scanner-service

# Copy Docker integration files
cp -r /path/to/docker-integration/* scanner-service/
```

**Your structure:**
```
your-nextjs-project/
├── scanner-service/
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── api.py
│   ├── security_scanner_engine.py
│   ├── html_report_generator.py
│   ├── requirements.txt
│   └── .env.example
├── app/
│   └── ... (your Next.js app)
└── package.json
```

### 2. Configure Environment

```bash
cd scanner-service
cp .env.example .env

# Edit .env - Set these values:
# - API_KEY: Generate random key with: openssl rand -hex 32
# - ALLOWED_ORIGINS: Your Next.js URL (e.g., http://localhost:3000)
```

### 3. Start Scanner Service

```bash
# Build and start
docker-compose up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f scanner-service

# Test
curl http://localhost:8000/health
```

### 4. Install Next.js Dependencies

```bash
cd .. # Back to project root
npm install @tanstack/react-query
```

### 5. Create Scanner Client

Create `lib/scanner-client.ts`:

```typescript
const API_URL = process.env.NEXT_PUBLIC_SCANNER_API_URL || 'http://localhost:8000';
const API_KEY = process.env.SCANNER_API_KEY;

export const scannerClient = {
  async startScan(data: any) {
    const response = await fetch(`${API_URL}/api/v1/scans`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY || '',
      },
      body: JSON.stringify(data),
    });
    return response.json();
  },

  async getScanStatus(scanId: string) {
    const response = await fetch(`${API_URL}/api/v1/scans/${scanId}/status`);
    return response.json();
  },

  async getScanResults(scanId: string) {
    const response = await fetch(`${API_URL}/api/v1/scans/${scanId}/results`);
    return response.json();
  },

  getReportUrl(scanId: string) {
    return `${API_URL}/api/v1/scans/${scanId}/report/html`;
  },
};
```

### 6. Create Scanner Page

Create `app/scanner/page.tsx`:

```typescript
'use client';

import { useState } from 'react';
import { scannerClient } from '@/lib/scanner-client';

export default function ScannerPage() {
  const [scanId, setScanId] = useState('');
  const [status, setStatus] = useState<any>(null);

  const startScan = async () => {
    const result = await scannerClient.startScan({
      scan_type: 'url',
      targets: { urls: ['https://example.com'] },
      user_id: 'test-user',
      options: { enable_ai: true },
    });
    
    setScanId(result.scan_id);
    pollStatus(result.scan_id);
  };

  const pollStatus = async (id: string) => {
    const interval = setInterval(async () => {
      const statusData = await scannerClient.getScanStatus(id);
      setStatus(statusData);
      
      if (statusData.status === 'completed' || statusData.status === 'failed') {
        clearInterval(interval);
      }
    }, 2000);
  };

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">Security Scanner</h1>
      
      <button
        onClick={startScan}
        className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700"
      >
        Start Scan
      </button>

      {status && (
        <div className="mt-8 bg-white rounded-lg shadow p-6">
          <p className="mb-2">Status: <strong>{status.status}</strong></p>
          <div className="w-full bg-gray-200 rounded-full h-4">
            <div
              className="bg-blue-600 h-4 rounded-full"
              style={{ width: `${status.progress}%` }}
            />
          </div>
          
          {status.status === 'completed' && (
            <div className="mt-4">
              <p className="text-lg">Total Findings: {status.total_findings}</p>
              <a
                href={scannerClient.getReportUrl(scanId)}
                target="_blank"
                className="mt-4 inline-block bg-gray-800 text-white px-6 py-2 rounded"
              >
                View Full Report
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
```

### 7. Add Environment Variables

Add to `.env.local`:

```env
NEXT_PUBLIC_SCANNER_API_URL=http://localhost:8000
SCANNER_API_KEY=your-api-key-from-scanner-service-env
```

### 8. Test It!

```bash
# Start Next.js
npm run dev

# Visit http://localhost:3000/scanner
# Click "Start Scan"
# Watch the progress bar
# View the full HTML report!
```

---

## 📊 API Endpoints Reference

```
POST   /api/v1/scans              - Start new scan
GET    /api/v1/scans/{id}/status  - Get scan status
GET    /api/v1/scans/{id}/results - Get scan results
GET    /api/v1/scans/{id}/report/html - Get HTML report
POST   /api/v1/scans/upload       - Upload and scan file
GET    /api/v1/users/{id}/scans   - Get user's scans
DELETE /api/v1/scans/{id}         - Delete scan
GET    /api/v1/stats              - Get statistics
```

## 🔒 Security Best Practices

1. **API Key**: Always use API key authentication in production
2. **CORS**: Configure ALLOWED_ORIGINS to your frontend domain
3. **Rate Limiting**: Add rate limiting middleware
4. **Input Validation**: Validate all user inputs
5. **HTTPS**: Use HTTPS in production
6. **Secrets**: Never commit .env files

## 🎨 UI Components Included

All integration guides include ready-to-use React components:
- Scanner Dashboard
- Progress Bar
- Results Display
- Finding Cards
- Severity Badges
- HTML Report Viewer

## 📚 Complete Documentation

- **INTEGRATION_GUIDE.md** - Step-by-step integration (FastAPI service)
- **INTEGRATION_GUIDE_PART2.md** - Database setup, WebSocket, Queue processing
- **DEPLOYMENT_GUIDE.md** - Production deployment guide
- **docker-integration/** - Complete Docker setup

## 🐛 Troubleshooting

### Scanner service not starting?
```bash
docker-compose logs scanner-service
# Check for port conflicts or missing files
```

### CORS errors?
```bash
# Update ALLOWED_ORIGINS in scanner-service/.env
ALLOWED_ORIGINS=http://localhost:3000,https://your-domain.com
docker-compose restart scanner-service
```

### Can't connect from Next.js?
```bash
# Make sure scanner service is running
curl http://localhost:8000/health

# Check Next.js environment variables
cat .env.local
```

## 🚀 Production Deployment

### Quick Deploy with Docker Compose

```bash
# Build for production
docker-compose -f docker-compose.yml build

# Start all services
docker-compose up -d

# Check status
docker-compose ps
```

### Deploy to Cloud

**AWS ECS / Fargate:**
- Use provided Dockerfile
- Configure task definitions
- Set environment variables in secrets manager

**Google Cloud Run:**
```bash
gcloud builds submit --tag gcr.io/PROJECT_ID/scanner-service
gcloud run deploy scanner-service --image gcr.io/PROJECT_ID/scanner-service
```

**Kubernetes:**
- Create deployment from Dockerfile
- Use ConfigMaps for configuration
- Set up ingress for external access

## 📈 Monitoring

Add health checks to your monitoring:

```bash
# Kubernetes
livenessProbe:
  httpGet:
    path: /health
    port: 8000

# Docker Compose (already included)
healthcheck:
  test: ["CMD", "curl", "-f", "http://localhost:8000/health"]
```

## 🎯 Next Steps

1. ✅ Test locally with provided examples
2. ✅ Customize UI components for your brand
3. ✅ Add database persistence (see INTEGRATION_GUIDE_PART2.md)
4. ✅ Set up scheduled scans
5. ✅ Configure alerts for critical findings
6. ✅ Deploy to production

## 💡 Pro Tips

- **Performance**: Use Redis caching for repeated scans
- **Scalability**: Run multiple scanner service instances
- **Storage**: Use S3/Cloud Storage for scan reports
- **Notifications**: Integrate Slack/Email webhooks
- **Analytics**: Track scan metrics in your analytics platform

---

## 🆘 Need Help?

1. Check the detailed guides:
   - INTEGRATION_GUIDE.md
   - DEPLOYMENT_GUIDE.md
   
2. Review example code in the guides

3. Test with provided cURL commands

4. Check Docker logs: `docker-compose logs -f`

---

**You're all set!** 🎉 

Your Next.js SaaS now has enterprise-grade security scanning capabilities. Start scanning for vulnerabilities, secrets, and misconfigurations right away!
