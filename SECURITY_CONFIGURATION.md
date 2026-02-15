# Security Configuration Guide

## 🔐 Security Fixes Implemented

This document outlines all security improvements made to the AI Bug Bounty & VAPT Copilot platform.

---

## ✅ Critical Fixes Applied

### 1. **Fixed Hardcoded Secret Keys**

**Before:**
```python
app.secret_key = 'your-secret-key-here'
```

**After:**
```python
app.secret_key = os.environ.get('FLASK_SECRET_KEY', os.urandom(32).hex())
```

**Action Required:**
```bash
# Generate secure secret key
python -c "import secrets; print('FLASK_SECRET_KEY=' + secrets.token_hex(32))" >> .env.local

# Or use OpenSSL
openssl rand -hex 32
```

---

### 2. **Fixed Command Injection Vulnerabilities**

**Locations Fixed:**
- `app.py` - subprocess.run now uses argument lists instead of shell=True
- `microservices/server.js` - execFile instead of exec with input validation

**Changes:**
- ✅ Input validation and sanitization
- ✅ Tool whitelisting
- ✅ No shell spawning with user input
- ✅ Argument array parsing
- ✅ Request size limits

---

### 3. **Secured CORS Configuration**

**Before:**
```python
allow_origins=["*"]  # Dangerous!
```

**After:**
```python
allowed_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
allow_origins=allowed_origins
```

**Implemented in:**
- `backend/main.py`
- `gateway/index.js`

**Production Configuration:**
```bash
# Add to .env.production
ALLOWED_ORIGINS=https://yourapp.com,https://www.yourapp.com
```

---

### 4. **Enhanced .gitignore**

**Added exclusions for:**
- Firebase service account keys
- SSL certificates
- API keys and secrets
- Scan results
- Backup files
- OS-specific files

---

## 🛡️ Security Best Practices Implemented

### Input Validation

**Microservices (server.js):**
```javascript
// Type checking
if (!tool || typeof tool !== 'string') {
  return res.status(400).json({ error: "Invalid tool parameter" })
}

// Whitelist validation
const ALLOWED_TOOLS = ['subfinder', 'nuclei', 'nmap', ...]
const isToolAllowed = ALLOWED_TOOLS.some(allowed => tool.includes(allowed))
if (!isToolAllowed) {
  return res.status(403).json({ error: "Tool not allowed" })
}
```

### Request Size Limits

```javascript
app.use(express.json({ limit: '10mb' }))
```

### CORS Restrictions

```javascript
app.use(cors({
  origin: function (origin, callback) {
    if (allowedOrigins.indexOf(origin) === -1) {
      return callback(new Error('CORS not allowed'), false)
    }
    return callback(null, true)
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}))
```

---

## 🔑 Environment Variables Setup

### Required Secrets

Create these secrets in your `.env.local` file:

```bash
# 1. Flask Secret Key (64 characters minimum)
python -c "import secrets; print(secrets.token_hex(32))"
FLASK_SECRET_KEY=<output_from_above>

# 2. NextAuth Secret (32 bytes base64)
openssl rand -base64 32
NEXTAUTH_SECRET=<output_from_above>

# 3. Firebase Configuration (from Firebase Console)
NEXT_PUBLIC_FIREBASE_API_KEY=your_key_here
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_domain
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
# ... etc

# 4. Gemini API Key (from Google AI Studio)
GEMINI_API_KEY=your_gemini_key

# 5. CORS Origins (production)
ALLOWED_ORIGINS=https://yourapp.com,https://api.yourapp.com
```

### GitHub Secrets Configuration

For CI/CD, add these secrets in GitHub Settings > Secrets and variables > Actions:

1. **Firebase Configuration:**
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
   - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`

2. **Docker Hub Credentials:**
   - `DOCKER_USERNAME`
   - `DOCKER_PASSWORD`

3. **Security Scanning:**
   - `SNYK_TOKEN` (optional, from snyk.io)
   - `GITLEAKS_LICENSE` (optional)

4. **Deployment:**
   - SSH keys or cloud provider credentials as needed

---

## 🚨 Critical Actions Required

### 1. Remove Firebase Service Account from Repository

**IMMEDIATELY:**
```bash
# Remove the file from git history
git rm --cached pentest-me-5210b-firebase-adminsdk-fbsvc-37248a635f.json

# If already committed, use BFG Repo-Cleaner or git-filter-repo
# Download BFG: https://rtyley.github.io/bfg-repo-cleaner/
java -jar bfg.jar --delete-files pentest-me-5210b-firebase-adminsdk-fbsvc-37248a635f.json
git reflog expire --expire=now --all && git gc --prune=now --aggressive
```

**Then:**
1. **Rotate the Firebase service account key** in Firebase Console
2. Download new service account key
3. Store it securely (NOT in repository)
4. Use environment variable: `GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json`

### 2. Generate Secure Secrets

```bash
# Run these commands and update .env.local
echo "FLASK_SECRET_KEY=$(python -c 'import secrets; print(secrets.token_hex(32))')"
echo "NEXTAUTH_SECRET=$(openssl rand -base64 32)"
```

### 3. Rotate Exposed API Keys

If any of these were committed to a public repository:
- ✅ Firebase API keys (rotate in Firebase Console)
- ✅ Gemini API keys (rotate in Google AI Studio)  
- ✅ OpenAI API keys (rotate in OpenAI dashboard)

---

## 🔒 Additional Security Recommendations

### 1. Enable Security Headers

Add to your Next.js app (create `middleware.ts`):

```typescript
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export function middleware(request: NextRequest) {
  const response = NextResponse.next()
  
  // Security headers
  response.headers.set('X-DNS-Prefetch-Control', 'on')
  response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-XSS-Protection', '1; mode=block')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  
  return response
}

export const config = {
  matcher: '/:path*',
}
```

### 2. Implement Rate Limiting

Install and configure:
```bash
pnpm add express-rate-limit
```

```javascript
import rateLimit from 'express-rate-limit'

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests, please try again later.'
})

app.use('/api/', limiter)
```

### 3. Enable Firebase Security Rules

```javascript
// Firestore Security Rules
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users can only read/write their own data
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Scan results - user-specific
    match /scan_results/{scanId} {
      allow read: if request.auth != null && resource.data.user_id == request.auth.uid;
      allow write: if request.auth != null;
    }
  }
}
```

### 4. Setup Content Security Policy

```typescript
// next.config.mjs
const ContentSecurityPolicy = `
  default-src 'self';
  script-src 'self' 'unsafe-eval' 'unsafe-inline' *.googletagmanager.com;
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: https:;
  font-src 'self';
  connect-src 'self' *.googleapis.com *.firebaseio.com wss://localhost:*;
  frame-ancestors 'none';
`

const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: ContentSecurityPolicy.replace(/\s{2,}/g, ' ').trim()
  }
]

export default {
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ]
  },
}
```

### 5. Implement Logging and Monitoring

```javascript
// Add to Express apps
import morgan from 'morgan'
import winston from 'winston'

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
})

app.use(morgan('combined', { stream: logger.stream }))

// Log security events
logger.warn('Unauthorized tool access attempt', { tool, ip: req.ip })
```

---

## 📋 Security Checklist

### Pre-Deployment
- [ ] All secrets moved to environment variables
- [ ] Firebase service account removed from repository  
- [ ] API keys rotated if exposed
- [ ] Strong secrets generated
- [ ] CORS restricted to specific origins
- [ ] Input validation on all endpoints
- [ ] Request size limits configured
- [ ] Security headers enabled
- [ ] Rate limiting implemented
- [ ] Firebase security rules configured

### CI/CD
- [ ] GitHub secrets configured
- [ ] Security scanning enabled
- [ ] Dependency updates automated
- [ ] Docker images scanned
- [ ] SAST tools configured

### Monitoring
- [ ] Logging configured
- [ ] Error tracking setup (Sentry, etc.)
- [ ] Security alerts configured
- [ ] Firewall rules configured
- [ ] SSL/TLS certificates installed

---

## 🔍 Security Testing

### Manual Testing
```bash
# Test CORS
curl -H "Origin: https://malicious.com" http://localhost:4000/health

# Test rate limiting
for i in {1..150}; do curl http://localhost:4000/api/run; done

# Test input validation
curl -X POST http://localhost:4000/api/run -H "Content-Type: application/json" \
  -d '{"tool": "rm -rf /", "args": ""}'
```

### Automated Security Scans
```bash
# Run locally
npm install -g snyk
snyk test

# Docker scan
docker scan bugbounty-frontend:latest

# OWASP ZAP
docker run -t owasp/zap2docker-stable zap-baseline.py -t http://localhost:3000
```

---

## 📞 Incident Response

If a security issue is discovered:

1. **Immediately rotate all secrets**
2. **Review logs for unauthorized access**
3. **Notify affected users if data breach**
4. **Document the incident**
5. **Implement fixes**
6. **Conduct post-mortem**

---

## 📚 References

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [CWE Top 25](https://cwe.mitre.org/top25/)
- [Next.js Security](https://nextjs.org/docs/advanced-features/security-headers)
- [Firebase Security Rules](https://firebase.google.com/docs/rules)
- [Docker Security Best Practices](https://docs.docker.com/develop/security-best-practices/)

---

**Last Updated:** 2026-02-11  
**Security Review:** CRITICAL FIXES APPLIED  
**Next Review:** 2026-03-11
