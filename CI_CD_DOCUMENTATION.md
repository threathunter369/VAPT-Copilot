# CI/CD Pipeline Documentation

## Overview

This project uses GitHub Actions for continuous integration and continuous deployment. The pipeline includes automated testing, security scanning, Docker image building, and deployment to staging and production environments.

---

## 📁 Workflow Files

### 1. **Main CI/CD Pipeline** (`.github/workflows/ci-cd.yml`)

**Triggers:**
- Push to `main` or `develop` branches
- Pull requests to `main` or `develop`

**Jobs:**
1. **Security Scan** - Trivy and Snyk vulnerability scanning
2. **Frontend Build** - Next.js build and type checking
3. **Backend Test** - Python tests and linting
4. **Docker Build** - Multi-service Docker image creation
5. **Deploy Staging** - Automatic deployment to staging (develop branch)
6. **Deploy Production** - Automatic deployment to production (main branch)
7. **Notify** - Build status notifications

### 2. **Security Checks** (`.github/workflows/security.yml`)

**Triggers:**
- Daily scheduled run (2 AM UTC)
- Push to main/develop
- Pull requests to main

**Security Scans:**
- **Dependency Check** - npm audit, Python safety
- **Secret Scanning** - TruffleHog, GitLeaks
- **SAST** - Semgrep, CodeQL
- **Container Scan** - Trivy, Hadolint
- **License Compliance** - License checker
- **IaC Scan** - Checkov
- **API Security** - OWASP ZAP

### 3. **Dependabot** (`.github/dependabot.yml`)

**Automated Updates:**
- npm packages (weekly on Monday)
- Python packages (weekly on Monday)
- Docker base images (weekly on Tuesday)
- GitHub Actions (weekly on Wednesday)

---

## 🔧 Setup Instructions

### 1. GitHub Secrets Configuration

Navigate to: **Repository Settings > Secrets and variables > Actions**

Add the following secrets:

#### Firebase Configuration
```
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID
```

#### Docker Hub
```
DOCKER_USERNAME - Your Docker Hub username
DOCKER_PASSWORD - Your Docker Hub access token
```

#### Security Tools (Optional)
```
SNYK_TOKEN - From snyk.io
GITLEAKS_LICENSE - GitLeaks Pro license (optional)
```

#### Deployment (Add as needed)
```
SSH_PRIVATE_KEY - For SSH deployments
AWS_ACCESS_KEY_ID - For AWS deployments
AWS_SECRET_ACCESS_KEY - For AWS deployments
KUBECONFIG - For Kubernetes deployments
```

### 2. Environment Configuration

Create environment protection rules:

**Settings > Environments**

#### Staging Environment
- **Name:** staging
- **URL:** https://staging.yourapp.com
- **Required reviewers:** None (auto-deploy)
- **Wait timer:** 0 minutes
- **Deployment branches:** develop only

#### Production Environment
- **Name:** production
- **URL:** https://yourapp.com
- **Required reviewers:** Add team members
- **Wait timer:** 5 minutes
- **Deployment branches:** main only

### 3. Branch Protection Rules

**Settings > Branches > Add rule**

#### Main Branch
- [x] Require pull request reviews before merging
- [x] Require status checks to pass before merging
  - security-scan
  - frontend-build
  - backend-test
- [x] Require branches to be up to date before merging
- [x] Require conversation resolution before merging
- [x] Include administrators

#### Develop Branch
- [x] Require pull request reviews before merging
- [x] Require status checks to pass before merging
  - security-scan
  - frontend-build

---

## 🚀 Deployment Workflow

### Development Flow

```
1. Create feature branch from develop
   git checkout -b feature/my-feature develop

2. Make changes and commit
   git add .
   git commit -m "feat: add new feature"

3. Push to GitHub
   git push origin feature/my-feature

4. Create Pull Request to develop
   - CI/CD pipeline runs automatically
   - Security scans execute
   - Code review required

5. Merge to develop
   - Automatic deployment to staging
   - Smoke tests run

6. Test on staging environment
   https://staging.yourapp.com
```

### Production Deployment

```
1. Create PR from develop to main
   - Full security audit
   - Required reviews
   - Status checks must pass

2. Merge to main
   - Docker images built and tagged
   - Production deployment initiated
   - 5-minute wait timer
   - Required approvers notified

3. Production deployment
   - Blue/green deployment (if configured)
   - Health checks
   - Rollback on failure

4. Release created
   - Automatic versioning
   - Release notes generated
```

---

## 📊 Monitoring Build Status

### GitHub Actions Dashboard

View all workflow runs:
```
https://github.com/YOUR_USERNAME/YOUR_REPO/actions
```

### Build Badges

Add to your README.md:

```markdown
![CI/CD](https://github.com/YOUR_USERNAME/YOUR_REPO/workflows/CI%2FCD%20Pipeline/badge.svg)
![Security](https://github.com/YOUR_USERNAME/YOUR_REPO/workflows/Security%20Checks/badge.svg)
```

### Notifications

Configure in GitHub:
**Settings > Notifications > Actions**

---

## 🐛 Troubleshooting

### Common Issues

#### 1. Build Failures

**Issue:** TypeScript errors
```bash
# Fix locally
npm run build

# If intentional, update tsconfig.json or fix code
```

**Issue:** Docker build fails
```bash
# Test locally
docker build -f Dockerfile.frontend -t test .

# Check Dockerfile syntax
```

#### 2. Security Scan Failures

**Issue:** High severity vulnerabilities
```bash
# Update dependencies
pnpm update

# Or specific package
pnpm update vulnerable-package

# If no fix available, add to ignore list (carefully!)
```

**Issue:** Secrets detected
```bash
# Remove from history
git filter-branch --force --index-filter \
  "git rm --cached --ignore-unmatch path/to/secret" \
  --prune-empty --tag-name-filter cat -- --all

# Then rotate the secret immediately
```

#### 3. Deployment Failures

**Issue:** Environment secrets missing
```bash
# Verify secrets are set in GitHub
# Check workflow file for correct secret names
```

**Issue:** Service won't start
```bash
# Check logs
# Verify environment variables
# Test locally with docker-compose
```

---

## 🔄 Workflow Customization

### Modify Build Steps

Edit `.github/workflows/ci-cd.yml`:

```yaml
# Add custom build step
- name: Custom build step
  run: |
    echo "Running custom command"
    npm run custom-script
```

### Add New Deployment Target

```yaml
deploy-custom:
  name: Deploy to Custom Environment
  runs-on: ubuntu-latest
  needs: docker-build
  environment:
    name: custom
    url: https://custom.yourapp.com
  
  steps:
    - name: Deploy
      run: |
        # Your deployment script
```

### Slack Notifications

Add to workflow:

```yaml
- name: Slack Notification
  uses: 8398a7/action-slack@v3
  with:
    status: ${{ job.status }}
    text: 'Build ${{ job.status }}'
    webhook_url: ${{ secrets.SLACK_WEBHOOK }}
  if: always()
```

---

## 📈 Performance Optimization

### Caching

The pipeline uses caching for:
- pnpm dependencies
- pip packages
- Docker layers
- npm modules

### Parallel Execution

Jobs run in parallel where possible:
- Frontend build ∥ Backend test
- Multiple Docker builds (matrix strategy)
- Independent security scans

### Conditional Execution

- Docker builds only on push (not PR)
- Deployments only on specific branches
- Security scans can continue on error (configurable)

---

## 🔒 Security Best Practices

### Secret Management

- ✅ Never commit secrets to repository
- ✅ Use GitHub Secrets for sensitive data
- ✅ Rotate secrets regularly
- ✅ Use environment-specific secrets
- ✅ Limit secret access per environment

### Container Security

- ✅ Scan images before deployment
- ✅ Use specific image tags (not :latest)
- ✅ Sign Docker images
- ✅ Use minimal base images
- ✅ Run as non-root user

### Access Control

- ✅ Require reviews for production
- ✅ Use environment protection rules
- ✅ Implement wait timers
- ✅ Audit deployment logs
- ✅ Restrict who can approve deployments

---

## 📚 Additional Resources

### GitHub Actions Documentation
- [GitHub Actions Docs](https://docs.github.com/en/actions)
- [Workflow Syntax](https://docs.github.com/en/actions/reference/workflow-syntax-for-github-actions)
- [Encrypted Secrets](https://docs.github.com/en/actions/security-guides/encrypted-secrets)

### Security Tools
- [Trivy](https://github.com/aquasecurity/trivy)
- [Snyk](https://snyk.io/)
- [Semgrep](https://semgrep.dev/)
- [CodeQL](https://codeql.github.com/)
- [OWASP ZAP](https://www.zaproxy.org/)

### Docker
- [Docker Best Practices](https://docs.docker.com/develop/dev-best-practices/)
- [Dockerfile Reference](https://docs.docker.com/engine/reference/builder/)

---

## 🆘 Support

If you encounter issues:

1. Check workflow logs in GitHub Actions tab
2. Review this documentation
3. Check security scan results
4. Verify secrets are correctly configured
5. Test locally before pushing

For urgent issues:
- Create an issue in the repository
- Contact the DevOps team
- Check #ci-cd channel (if using Slack)

---

**Last Updated:** 2026-02-11  
**Maintained by:** DevOps Team  
**Version:** 1.0.0
