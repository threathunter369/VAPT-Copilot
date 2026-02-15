# Security Scanner Engine - Usage Guide

## Overview

This comprehensive security scanning engine provides:
- **Static Code Analysis**: Detects vulnerabilities in source code
- **Dynamic Web Testing**: Active scanning of web applications
- **Secret Detection**: Regex and entropy-based credential detection
- **AI-Powered Analysis**: Contextual reasoning using LLMs
- **Nuclei Integration**: Template-based vulnerability scanning
- **API Security Testing**: Specialized API endpoint analysis

## Installation

### Prerequisites

```bash
# Python 3.8+
python3 --version

# Install required packages
pip install aiohttp pyyaml --break-system-packages

# Optional: Install Nuclei for enhanced scanning
# Linux/macOS
GO111MODULE=on go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest

# Or download binary from https://github.com/projectdiscovery/nuclei/releases
```

### Setup

```bash
# Clone or download the scanner
cd /path/to/scanner

# Make executable
chmod +x security_scanner_engine.py
```

## Quick Start

### Example 1: Scan a Single File

```python
import asyncio
from security_scanner_engine import ComprehensiveSecurityScanner

async def scan_file_example():
    scanner = ComprehensiveSecurityScanner()
    
    targets = {
        'files': ['app.py', 'config.yaml']
    }
    
    report = await scanner.run_comprehensive_scan(targets)
    
    print(f"Total findings: {report['total_findings']}")
    print(f"Critical: {report['severity_breakdown']['critical']}")
    print(f"High: {report['severity_breakdown']['high']}")

asyncio.run(scan_file_example())
```

### Example 2: Scan a Directory

```python
async def scan_directory_example():
    scanner = ComprehensiveSecurityScanner()
    
    targets = {
        'directories': ['/path/to/your/project']
    }
    
    report = await scanner.run_comprehensive_scan(targets, enable_ai=True)
    
    # Save report
    import json
    with open('security_report.json', 'w') as f:
        json.dump(report, f, indent=2)

asyncio.run(scan_directory_example())
```

### Example 3: Scan a Web Application

```python
async def scan_web_app_example():
    scanner = ComprehensiveSecurityScanner()
    
    targets = {
        'urls': [
            'https://example.com',
            'https://example.com/admin',
            'https://example.com/api'
        ]
    }
    
    report = await scanner.run_comprehensive_scan(targets)
    print(report['summary'])

asyncio.run(scan_web_app_example())
```

### Example 4: Scan API Endpoints

```python
async def scan_api_example():
    scanner = ComprehensiveSecurityScanner()
    
    targets = {
        'apis': [
            {
                'base_url': 'https://api.example.com',
                'endpoints': [
                    {'path': '/v1/users', 'method': 'GET'},
                    {'path': '/v1/auth/login', 'method': 'POST'},
                    {'path': '/v1/admin/settings', 'method': 'GET'},
                    {'path': '/v1/data/export', 'method': 'POST'}
                ]
            }
        ]
    }
    
    report = await scanner.run_comprehensive_scan(targets)
    
    # Filter critical findings
    critical = [f for f in report['findings'] if f['severity'] == 'CRITICAL']
    for finding in critical:
        print(f"⚠️  {finding['title']}")
        print(f"   Component: {finding['affected_component']}")
        print(f"   Fix: {finding['remediation']}\n")

asyncio.run(scan_api_example())
```

### Example 5: Comprehensive Multi-Target Scan

```python
async def comprehensive_scan_example():
    scanner = ComprehensiveSecurityScanner()
    
    targets = {
        'files': [
            'src/config/database.py',
            'src/auth/credentials.js'
        ],
        'directories': [
            'src/',
            'config/'
        ],
        'urls': [
            'https://app.example.com',
            'https://admin.example.com'
        ],
        'apis': [
            {
                'base_url': 'https://api.example.com',
                'endpoints': [
                    {'path': '/health', 'method': 'GET'},
                    {'path': '/users', 'method': 'GET'},
                    {'path': '/auth', 'method': 'POST'}
                ]
            }
        ]
    }
    
    report = await scanner.run_comprehensive_scan(
        targets, 
        enable_ai=True  # Enable AI-powered analysis
    )
    
    # Generate HTML report (implement separately)
    generate_html_report(report, 'security_report.html')

asyncio.run(comprehensive_scan_example())
```

## Advanced Usage

### Custom Secret Patterns

```python
from security_scanner_engine import RegexSecretDetector

detector = RegexSecretDetector()

# Add custom pattern
detector.patterns['custom_token'] = {
    'regex': r'MYAPP_TOKEN_[A-Za-z0-9]{40}',
    'severity': 'CRITICAL',
    'description': 'My Application Token'
}

# Scan content
findings = detector.detect_secrets(file_content, 'custom_app.py')
```

### Custom Static Analysis Rules

```python
from security_scanner_engine import StaticCodeAnalyzer

analyzer = StaticCodeAnalyzer()

# Add custom vulnerability pattern
analyzer.vulnerability_patterns['custom_vuln'] = {
    'patterns': [
        r'dangerousFunction\s*\([^)]*userInput'
    ],
    'severity': 'HIGH',
    'cwe': 'CWE-749',
    'remediation': 'Avoid using dangerousFunction with user input'
}

findings = analyzer.analyze_code(code, 'app.js')
```

### Integration with CI/CD

```bash
#!/bin/bash
# ci_security_scan.sh

echo "Running security scan..."

python3 security_scanner_engine.py \
    --target ./src \
    --output security_report.json \
    --fail-on critical,high

# Check exit code
if [ $? -ne 0 ]; then
    echo "Security scan failed! Critical or high severity issues found."
    exit 1
fi

echo "Security scan passed!"
```

### GitHub Actions Integration

```yaml
# .github/workflows/security-scan.yml
name: Security Scan

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]

jobs:
  security-scan:
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Set up Python
      uses: actions/setup-python@v4
      with:
        python-version: '3.11'
    
    - name: Install dependencies
      run: |
        pip install aiohttp pyyaml
    
    - name: Run Security Scanner
      run: |
        python3 security_scanner_engine.py
    
    - name: Upload Security Report
      uses: actions/upload-artifact@v3
      with:
        name: security-report
        path: security_scan_report.json
    
    - name: Check for Critical Issues
      run: |
        CRITICAL=$(jq '.severity_breakdown.critical' security_scan_report.json)
        if [ "$CRITICAL" -gt 0 ]; then
          echo "::error::Found $CRITICAL critical security issues"
          exit 1
        fi
```

## Vulnerability Categories Detected

### 1. Secret Exposure
- AWS Access Keys & Secret Keys
- GitHub Personal Access Tokens
- Google API Keys
- Stripe API Keys
- Private Keys (RSA, EC, DSA)
- JWT Tokens
- Database Connection Strings
- Azure Storage Connection Strings
- API Keys (Generic and Service-specific)
- Passwords in URLs
- High-entropy strings

### 2. Static Code Analysis
- SQL Injection
- Cross-Site Scripting (XSS)
- Command Injection
- Path Traversal
- Insecure Deserialization
- Hardcoded Credentials
- Weak Cryptography
- Insecure Random Number Generation

### 3. Web Application Security
- Missing Security Headers
- Insecure Cookies
- Unencrypted HTTP
- Open Redirect
- CORS Misconfiguration
- Reflected XSS

### 4. API Security
- Sensitive Data Exposure
- Excessive Data in Responses
- Missing Authentication
- Missing Rate Limiting

## Report Structure

```json
{
  "summary": "Executive summary text...",
  "total_findings": 42,
  "severity_breakdown": {
    "critical": 5,
    "high": 12,
    "medium": 15,
    "low": 8,
    "info": 2
  },
  "findings": [
    {
      "severity": "CRITICAL",
      "category": "SECRET_EXPOSURE",
      "title": "AWS Access Key ID Detected",
      "description": "Found AWS Access Key ID in config.py",
      "affected_component": "config.py",
      "evidence": "Pattern match: AKIA****...****ABCD",
      "remediation": "Remove or rotate the AWS Access Key ID...",
      "cwe_id": "CWE-798",
      "cvss_score": null,
      "timestamp": "2024-02-04T10:30:00.000000"
    }
  ],
  "scan_timestamp": "2024-02-04T10:30:00.000000"
}
```

## Best Practices

1. **Regular Scans**: Run scans on every commit and before deployments
2. **Progressive Enhancement**: Start with basic scans, gradually enable all features
3. **False Positive Review**: Manually review findings, especially in test files
4. **Secret Rotation**: Immediately rotate any exposed credentials
5. **Prioritization**: Focus on CRITICAL and HIGH severity issues first
6. **Integration**: Integrate with your issue tracking system
7. **Automation**: Automate scans in CI/CD pipeline

## Performance Optimization

```python
# For large codebases, use parallel scanning
targets = {
    'directories': ['src/', 'lib/', 'api/']
}

# Scanner automatically handles parallel processing
report = await scanner.run_comprehensive_scan(targets)
```

## Troubleshooting

### Issue: Nuclei not found
```bash
# Install Nuclei
wget https://github.com/projectdiscovery/nuclei/releases/download/v3.0.0/nuclei_3.0.0_linux_amd64.zip
unzip nuclei_3.0.0_linux_amd64.zip
sudo mv nuclei /usr/local/bin/
```

### Issue: Too many false positives
```python
# Adjust entropy threshold for secret detection
scanner.secret_detector.min_entropy = 5.0  # Higher = fewer false positives
```

### Issue: Timeout errors
```python
# Increase timeout for dynamic scanning
config = {'timeout': 60}
scanner = ComprehensiveSecurityScanner(config)
```

## CLI Interface (Future Enhancement)

```bash
# Basic scan
python3 security_scanner_engine.py --target ./src

# Scan specific file types
python3 security_scanner_engine.py --target ./src --extensions .py,.js

# Output formats
python3 security_scanner_engine.py --target ./src --output json,html

# Severity filtering
python3 security_scanner_engine.py --target ./src --min-severity HIGH

# With Nuclei
python3 security_scanner_engine.py --url https://example.com --enable-nuclei
```

## Security Considerations

- **Credential Handling**: Never log or store actual credentials found
- **Network Scanning**: Ensure you have permission to scan target systems
- **Rate Limiting**: Respect rate limits when scanning web applications
- **Data Privacy**: Handle scan results securely, they may contain sensitive info

## Support and Contributing

For issues, feature requests, or contributions:
- Review the code documentation
- Check existing issues before creating new ones
- Follow secure coding practices when contributing

## License

This tool is provided for security testing purposes. Ensure you have proper authorization before scanning any systems.
