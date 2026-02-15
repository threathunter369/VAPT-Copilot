# Bug Bounty Microservices Platform

A distributed SaaS vulnerability scanning platform built with Next.js, Node.js Gateway, and specialized tool containers.

## High-Level Architecture

┌──────────────┐
│  Frontend    │  http://localhost:3000
│  (Next.js)   │
└──────┬───────┘
       │ REST
┌──────▼──────────────────────────┐
│ API Gateway (Node.js / Express) │  http://localhost:4000
│ - Job routing                   │
│ - Health checks                 │
└──────┬───────────┬──────────────┘
       │           │
┌──────▼───┐ ┌─────▼─────┐ ┌──────▼────────┐
│ Recon    │ │ Scanning  │ │ Exploitation  │
│ Tools    │ │ Tools     │ │ Tools         │
│ (:4001)  │ │ (:4002)   │ │ (:4003)       │
└──────────┘ └───────────┘ └───────────────┘

## Service Components

### 1. API Gateway (:4000)
- Entry point for all tool execution requests.
- Routes requests to the correct worker container based on the tool name.

### 2. Recon Service (:4001)
- **Tools**: subfinder, httpx, katana, naabu, gau, amass, waybackurls, gobuster, gitleaks, spiderfoot, shodan.

### 3. Scanning Service (:4002)
- **Tools**: nuclei, nmap, rustscan, ffuf, feroxbuster, wfuzz, wpscan, cmseek, whatweb, trufflehog, secretfinder, dirbuster.

### 4. Exploitation Service (:4003)
- **Tools**: sqlmap, ghauri, xsstrike, dalfox, hashcat.

## How to Run

### Prerequisites
- Docker & Docker Compose
- Node.js (for local dev)

### Deployment

1. **Build and Start All Services**:
   ```bash
   docker-compose up --build
   ```

2. **Access the Application**:
   - Frontend: [http://localhost:3000](http://localhost:3000)
   - API Gateway Health: [http://localhost:4000/health](http://localhost:4000/health)
   - Frontend Health: [http://localhost:3000/api/health](http://localhost:3000/api/health)

## Monitoring & Health Checks
Each container is equipped with a health check endpoint:
- **Gateway**: `http://localhost:4000/health`
- **Recon**: `http://localhost:4001/health`
- **Scanning**: `http://localhost:4002/health`
- **Exploitation**: `http://localhost:4003/health`
- **Frontend**: `http://localhost:3000/api/health`
