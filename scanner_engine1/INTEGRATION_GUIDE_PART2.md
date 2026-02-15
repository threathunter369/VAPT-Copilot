# Integration Guide Part 2: Database & Advanced Features

## Database Setup with Prisma (Recommended)

### Step 1: Install Prisma

```bash
npm install @prisma/client
npm install -D prisma
npx prisma init
```

### Step 2: Define Schema

Create/update `prisma/schema.prisma`:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id        String   @id @default(cuid())
  email     String   @unique
  scans     SecurityScan[]
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model Project {
  id          String   @id @default(cuid())
  name        String
  description String?
  userId      String
  scans       SecurityScan[]
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model SecurityScan {
  id                String   @id @default(cuid())
  scanId            String   @unique
  userId            String
  user              User     @relation(fields: [userId], references: [id])
  projectId         String?
  project           Project? @relation(fields: [projectId], references: [id])
  
  scanType          String   // "file", "url", "repository", "api"
  status            String   // "pending", "running", "completed", "failed"
  progress          Int      @default(0)
  
  targets           Json
  options           Json?
  
  totalFindings     Int?
  criticalCount     Int?
  highCount         Int?
  mediumCount       Int?
  lowCount          Int?
  infoCount         Int?
  
  findings          Finding[]
  results           Json?
  error             String?
  
  startedAt         DateTime?
  completedAt       DateTime?
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt
  
  @@index([userId])
  @@index([projectId])
  @@index([status])
}

model Finding {
  id              String   @id @default(cuid())
  scanId          String
  scan            SecurityScan @relation(fields: [scanId], references: [id], onDelete: Cascade)
  
  severity        String
  category        String
  title           String
  description     String   @db.Text
  affectedComponent String @db.Text
  evidence        String   @db.Text
  remediation     String   @db.Text
  cweId           String?
  cvssScore       Float?
  
  status          String   @default("open") // "open", "resolved", "ignored"
  assignedTo      String?
  notes           String?  @db.Text
  
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  
  @@index([scanId])
  @@index([severity])
  @@index([status])
}
```

### Step 3: Generate Prisma Client

```bash
npx prisma migrate dev --name init
npx prisma generate
```

### Step 4: Update API Route with Database

Update `app/api/scanner/scan/route.ts`:

```typescript
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Update storeResults function
async function storeResults(
  scanId: string,
  results: any,
  userId: string,
  projectId?: string
) {
  await prisma.securityScan.update({
    where: { scanId },
    data: {
      status: 'completed',
      progress: 100,
      completedAt: new Date(),
      totalFindings: results.total_findings,
      criticalCount: results.severity_breakdown.critical,
      highCount: results.severity_breakdown.high,
      mediumCount: results.severity_breakdown.medium,
      lowCount: results.severity_breakdown.low,
      infoCount: results.severity_breakdown.info,
      results: results,
    },
  });

  // Store individual findings
  await prisma.finding.createMany({
    data: results.findings.map((finding: any) => ({
      scanId: scanId,
      severity: finding.severity,
      category: finding.category,
      title: finding.title,
      description: finding.description,
      affectedComponent: finding.affected_component,
      evidence: finding.evidence,
      remediation: finding.remediation,
      cweId: finding.cwe_id,
      cvssScore: finding.cvss_score,
    })),
  });
}
```

## Option 3: Queue-Based Processing (Production)

For production, use a job queue like BullMQ or RabbitMQ.

### Step 1: Install BullMQ

```bash
npm install bullmq ioredis
```

### Step 2: Create Queue Service

Create `lib/scanner-queue.ts`:

```typescript
import { Queue, Worker, QueueEvents } from 'bullmq';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs/promises';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const connection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
};

// Create queue
export const scanQueue = new Queue('security-scans', { connection });

// Queue events
const queueEvents = new QueueEvents('security-scans', { connection });

// Worker to process scans
const worker = new Worker(
  'security-scans',
  async (job) => {
    const { scanId, scanType, targets, userId, projectId } = job.data;

    try {
      // Update status to running
      await prisma.securityScan.update({
        where: { scanId },
        data: {
          status: 'running',
          progress: 10,
          startedAt: new Date(),
        },
      });

      // Update progress
      await job.updateProgress(20);

      // Run scanner
      const scannerPath = path.join(process.cwd(), 'scanner', 'scanner_cli.py');
      const targetsFile = `/tmp/targets-${scanId}.json`;
      const outputFile = `/tmp/scan-${scanId}.json`;

      await fs.writeFile(targetsFile, JSON.stringify(targets));

      await new Promise((resolve, reject) => {
        const python = spawn('python3', [
          scannerPath,
          '--targets-file',
          targetsFile,
          '--output',
          outputFile,
          '--format',
          'json',
        ]);

        let errorOutput = '';

        python.stderr.on('data', (data) => {
          errorOutput += data.toString();
        });

        python.on('close', async (code) => {
          if (code === 0) {
            resolve(true);
          } else {
            reject(new Error(errorOutput));
          }
        });
      });

      await job.updateProgress(80);

      // Read and store results
      const results = JSON.parse(await fs.readFile(outputFile, 'utf-8'));

      await prisma.securityScan.update({
        where: { scanId },
        data: {
          status: 'completed',
          progress: 100,
          completedAt: new Date(),
          totalFindings: results.total_findings,
          criticalCount: results.severity_breakdown.critical,
          highCount: results.severity_breakdown.high,
          mediumCount: results.severity_breakdown.medium,
          lowCount: results.severity_breakdown.low,
          infoCount: results.severity_breakdown.info,
          results: results,
        },
      });

      // Store findings
      await prisma.finding.createMany({
        data: results.findings.map((finding: any) => ({
          scanId: scanId,
          severity: finding.severity,
          category: finding.category,
          title: finding.title,
          description: finding.description,
          affectedComponent: finding.affected_component,
          evidence: finding.evidence,
          remediation: finding.remediation,
          cweId: finding.cwe_id,
          cvssScore: finding.cvss_score,
        })),
      });

      // Cleanup
      await fs.unlink(targetsFile).catch(() => {});
      await fs.unlink(outputFile).catch(() => {});

      return { success: true };
    } catch (error) {
      await prisma.securityScan.update({
        where: { scanId },
        data: {
          status: 'failed',
          error: error.message,
          completedAt: new Date(),
        },
      });

      throw error;
    }
  },
  { connection }
);

// Event listeners
worker.on('completed', (job) => {
  console.log(`Scan ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  console.error(`Scan ${job.id} failed:`, err);
});

export async function addScanJob(data: any) {
  const job = await scanQueue.add('scan', data, {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
  });

  return job.id;
}
```

### Step 3: Update API Route to Use Queue

```typescript
// app/api/scanner/scan/route.ts
import { addScanJob } from '@/lib/scanner-queue';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { scanType, targets, userId, projectId } = body;

  const scanId = crypto.randomUUID();

  // Create scan record
  await prisma.securityScan.create({
    data: {
      scanId,
      userId,
      projectId,
      scanType,
      targets,
      status: 'pending',
      progress: 0,
    },
  });

  // Add to queue
  await addScanJob({
    scanId,
    scanType,
    targets,
    userId,
    projectId,
  });

  return NextResponse.json({
    scanId,
    status: 'pending',
    message: 'Scan queued successfully',
  });
}
```

## WebSocket Real-Time Updates

### Step 1: Setup Socket.IO

```bash
npm install socket.io socket.io-client
```

### Step 2: Create WebSocket Server

Create `lib/socket-server.ts`:

```typescript
import { Server as HTTPServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export function initializeSocketServer(httpServer: HTTPServer) {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: process.env.NEXT_PUBLIC_APP_URL,
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    socket.on('subscribe-scan', async (scanId: string) => {
      socket.join(`scan-${scanId}`);
      
      // Send current status
      const scan = await prisma.securityScan.findUnique({
        where: { scanId },
      });
      
      if (scan) {
        socket.emit('scan-update', {
          scanId,
          status: scan.status,
          progress: scan.progress,
        });
      }
    });

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
  });

  return io;
}

// Emit scan updates
export async function emitScanUpdate(io: SocketIOServer, scanId: string, update: any) {
  io.to(`scan-${scanId}`).emit('scan-update', {
    scanId,
    ...update,
  });
}
```

### Step 3: Use in React Component

```typescript
'use client';

import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';

export function useScanWebSocket(scanId: string | null) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [scanUpdate, setScanUpdate] = useState<any>(null);

  useEffect(() => {
    if (!scanId) return;

    const newSocket = io(process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:3000');

    newSocket.on('connect', () => {
      newSocket.emit('subscribe-scan', scanId);
    });

    newSocket.on('scan-update', (update) => {
      setScanUpdate(update);
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, [scanId]);

  return scanUpdate;
}
```

## Environment Variables

Create `.env.local`:

```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/scanner_db"

# Redis (for queues)
REDIS_HOST="localhost"
REDIS_PORT="6379"

# Scanner Service
SCANNER_API_URL="http://localhost:8000"

# App
NEXT_PUBLIC_APP_URL="http://localhost:3000"
NEXT_PUBLIC_SOCKET_URL="http://localhost:3000"

# Optional: External integrations
SLACK_WEBHOOK_URL=""
GITHUB_TOKEN=""
```

## Docker Compose Full Stack

Complete `docker-compose.yml`:

```yaml
version: '3.8'

services:
  nextjs:
    build: .
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=postgresql://scanner:password@postgres:5432/scanner_db
      - REDIS_HOST=redis
      - SCANNER_API_URL=http://scanner-service:8000
    depends_on:
      - postgres
      - redis
      - scanner-service
    networks:
      - app-network

  scanner-service:
    build: ./scanner-service
    ports:
      - "8000:8000"
    environment:
      - DATABASE_URL=postgresql://scanner:password@postgres:5432/scanner_db
    volumes:
      - scanner-data:/app/data
    networks:
      - app-network
    restart: unless-stopped

  postgres:
    image: postgres:15
    environment:
      - POSTGRES_DB=scanner_db
      - POSTGRES_USER=scanner
      - POSTGRES_PASSWORD=password
    volumes:
      - postgres-data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    networks:
      - app-network

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis-data:/data
    networks:
      - app-network

volumes:
  scanner-data:
  postgres-data:
  redis-data:

networks:
  app-network:
    driver: bridge
```

## Scheduled Scans with Cron

Create `lib/scheduled-scans.ts`:

```typescript
import cron from 'node-cron';
import { PrismaClient } from '@prisma/client';
import { addScanJob } from './scanner-queue';

const prisma = new PrismaClient();

export function initializeScheduledScans() {
  // Run scheduled scans every day at 2 AM
  cron.schedule('0 2 * * *', async () => {
    console.log('Running scheduled security scans...');

    // Get all projects with scheduled scans enabled
    const projects = await prisma.project.findMany({
      where: {
        scheduledScansEnabled: true,
      },
    });

    for (const project of projects) {
      await addScanJob({
        scanId: crypto.randomUUID(),
        scanType: 'repository',
        targets: project.scanTargets,
        userId: project.userId,
        projectId: project.id,
      });
    }
  });
}
```

## Testing

Create `__tests__/scanner.test.ts`:

```typescript
import { describe, it, expect } from '@jest/globals';

describe('Security Scanner Integration', () => {
  it('should create a scan job', async () => {
    const response = await fetch('http://localhost:3000/api/scanner/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scanType: 'url',
        targets: { urls: ['https://example.com'] },
        userId: 'test-user',
      }),
    });

    expect(response.ok).toBe(true);
    const data = await response.json();
    expect(data.scanId).toBeDefined();
  });
});
```

## Deployment Checklist

- [ ] Set up PostgreSQL database
- [ ] Configure Redis for queues
- [ ] Set environment variables
- [ ] Build and deploy scanner-service container
- [ ] Build and deploy Next.js app
- [ ] Set up database migrations
- [ ] Configure CORS properly
- [ ] Set up monitoring and logging
- [ ] Configure backup strategy
- [ ] Test scheduled scans
- [ ] Set up alerts for critical findings

## Security Best Practices

1. **Authentication**: Ensure all API endpoints are protected
2. **Rate Limiting**: Prevent abuse of scan endpoints
3. **Input Validation**: Validate all user inputs
4. **Secrets Management**: Use environment variables
5. **Audit Logging**: Log all scan activities
6. **Access Control**: Implement role-based permissions
7. **Data Encryption**: Encrypt sensitive scan results

Your security scanner is now fully integrated with your Next.js SaaS application! 🎉
