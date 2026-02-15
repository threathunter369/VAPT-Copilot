# 🔒 Comprehensive Security Scanning Engine

A state-of-the-art security scanning engine that combines **AI-powered static analysis**, **dynamic testing**, **regex-based secret detection**, and integration with industry-leading tools like **Nuclei** to detect vulnerabilities, misconfigurations, exposed API keys, and credentials in web applications, servers, APIs, and websites.

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![Python](https://img.shields.io/badge/python-3.8%2B-brightgreen)
![License](https://img.shields.io/badge/license-MIT-green)

## 🌟 Features

### 🎯 Multi-Layer Detection

- **Secret Detection**: Regex and entropy-based detection for exposed credentials
  - AWS Keys, GitHub Tokens, API Keys (20+ patterns)
  - Database connection strings
  - Private keys (RSA, EC, DSA, OpenSSH)
  - High-entropy string analysis
  
- **Static Code Analysis**: Pattern-based vulnerability detection
  - SQL Injection
  - Cross-Site Scripting (XSS)
  - Command Injection
  - Path Traversal
  - Insecure Deserialization
  - Hardcoded Credentials
  - Weak Cryptography
  
- **Dynamic Web Scanning**: Active security testing
  - Security headers analysis
  - SSL/TLS configuration
  - Cookie security
  - CORS misconfiguration
  - Open redirect vulnerabilities
  - Reflected XSS detection
  
- **API Security Testing**: Specialized API vulnerability detection
  - Sensitive data exposure
  - Authentication bypass
  - Excessive data in responses
  
- **AI-Powered Analysis**: Contextual reasoning using LLMs
  - False positive reduction
  - Context-aware severity adjustment
  - Intelligent remediation suggestions
  
- **Nuclei Integration**: Template-based comprehensive scanning
  - CVE detection
  - Misconfiguration identification
  - Technology-specific vulnerabilities

## 📋 Requirements

- Python 3.8 or higher
- `aiohttp` for async HTTP operations
- `pyyaml` for configuration management
- (Optional) Nuclei for enhanced scanning

## 🚀 Quick Start

### Installation

```bash
# Clone the repository or download files
git clone <your-repo-url>
cd security-scanner

# Install Python dependencies
pip install aiohttp pyyaml --break-system-packages

# (Optional) Install Nuclei
# Linux/macOS
GO111MODULE=on go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest

# Or download from https://github.com/projectdiscovery/nuclei/releases
```

### Basic Usage

```bash
# Scan a directory
python3 scanner_cli.py --directory ./src

# Scan specific files
python3 scanner_cli.py --files app.py config.yaml credentials.json

# Scan a web application
python3 scanner_cli.py --url https://example.com

# Scan with HTML report
python3 scanner_cli.py --directory ./src --format json
python3 html_report_generator.py security_scan_report.json security_report.html
```

### Python API Usage

```python
import asyncio
from security_scanner_engine import ComprehensiveSecurityScanner

async def main():
    scanner = ComprehensiveSecurityScanner()
    
    targets = {
        'directories': ['./src'],
        'urls': ['https://example.com'],
        'apis': [{
            'base_url': 'https://api.example.com',
            'endpoints': [
                {'path': '/users', 'method': 'GET'},
                {'path': '/auth', 'method': 'POST'}
            ]
        }]
    }
    
    report = await scanner.run_comprehensive_scan(targets, enable_ai=True)
    
    print(f"Found {report['total_findings']} security issues")
    print(f"Critical: {report['severity_breakdown']['critical']}")

asyncio.run(main())
```

## 📊 Detection Capabilities

### Secret Patterns Detected

| Secret Type | Example Pattern | Severity |
|------------|----------------|----------|
| AWS Access Key | `AKIA...` | CRITICAL |
| GitHub Token | `ghp_...` | CRITICAL |
| Private Keys | `-----BEGIN PRIVATE KEY-----` | CRITICAL |
| Database URLs | `mongodb://user:pass@host` | CRITICAL |
| API Keys | Various service-specific patterns | HIGH |
| JWT Tokens | `eyJ...` | MEDIUM |
| High Entropy Strings | Entropy > 4.5 | MEDIUM |

### Vulnerability Categories

| Category | Detection Method | CWE Coverage |
|----------|-----------------|--------------|
| SQL Injection | Pattern matching | CWE-89 |
| XSS | Static + Dynamic | CWE-79 |
| Command Injection | Code analysis | CWE-78 |
| Path Traversal | Pattern detection | CWE-22 |
| Insecure Deserialization | Code patterns | CWE-502 |
| Security Misconfig | Header analysis | CWE-16 |
| CORS Issues | Dynamic testing | CWE-942 |
| Open Redirect | Parameter testing | CWE-601 |

## 📁 Project Structure

```
security-scanner/
├── security_scanner_engine.py    # Main scanning engine
├── scanner_cli.py                 # Command-line interface
├── html_report_generator.py      # HTML report generation
├── scanner_config.yaml            # Configuration file
├── USAGE_GUIDE.md                 # Detailed usage guide
├── README.md                      # This file
└── examples/
    ├── scan_example.py
    ├── api_endpoints.json
    └── ci_integration.sh
```

## 🎨 Report Formats

### JSON Report
```json
{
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
      "title": "AWS Access Key Detected",
      "affected_component": "config.py:15",
      "remediation": "Rotate credentials immediately..."
    }
  ]
}
```

### HTML Report
Beautiful, interactive HTML reports with:
- Executive summary dashboard
- Severity-based filtering
- Detailed finding cards
- Remediation guidance
- Print-friendly layout

### Text Report
Human-readable console output with:
- Color-coded severity levels
- Structured findings
- Quick summary statistics

## 🔧 Advanced Configuration

### Custom Secret Patterns

```python
from security_scanner_engine import RegexSecretDetector

detector = RegexSecretDetector()
detector.patterns['custom_key'] = {
    'regex': r'MYAPP_[A-Z0-9]{32}',
    'severity': 'CRITICAL',
    'description': 'Custom Application Key'
}
```

### Custom Vulnerability Rules

```python
from security_scanner_engine import StaticCodeAnalyzer

analyzer = StaticCodeAnalyzer()
analyzer.vulnerability_patterns['custom_vuln'] = {
    'patterns': [r'dangerousFunc\s*\('],
    'severity': 'HIGH',
    'cwe': 'CWE-XXX',
    'remediation': 'Avoid using dangerousFunc'
}
```

## 🔄 CI/CD Integration

### GitHub Actions

```yaml
name: Security Scan
on: [push, pull_request]

jobs:
  security-scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Run Security Scanner
        run: |
          pip install aiohttp pyyaml
          python3 scanner_cli.py --directory ./src --fail-on critical,high
```

### GitLab CI

```yaml
security_scan:
  script:
    - pip install aiohttp pyyaml
    - python3 scanner_cli.py --directory ./src --output security_report.json
  artifacts:
    reports:
      junit: security_report.json
```

### Jenkins

```groovy
stage('Security Scan') {
    steps {
        sh 'python3 scanner_cli.py --directory ./src --fail-on critical'
    }
}
```

## 📖 Command Line Options

```bash
# Input Options
-f, --files              Files to scan
-d, --directory          Directory to scan
-u, --url                URL to scan
--api-base               API base URL
--api-endpoints          JSON file with endpoints

# Scan Options
--extensions             File extensions (.py,.js)
--exclude                Exclude directories
--no-ai                  Disable AI analysis
--no-nuclei              Disable Nuclei
--timeout                Request timeout (seconds)

# Filtering
--min-severity           Minimum severity (CRITICAL|HIGH|MEDIUM|LOW)
--category               Filter by category

# Output
-o, --output             Output file path
--format                 Output format (json|text|summary)
-v, --verbose            Verbose output
-q, --quiet              Quiet mode

# Exit Codes
--fail-on                Fail on severity levels (critical,high)
```

## 🎯 Use Cases

### 1. Pre-Commit Scanning
```bash
# In your pre-commit hook
python3 scanner_cli.py --files $(git diff --cached --name-only) --fail-on critical,high
```

### 2. Continuous Integration
```bash
# In your CI pipeline
python3 scanner_cli.py --directory ./src --min-severity HIGH --output scan_results.json
```

### 3. API Security Audit
```bash
# Scan API endpoints
python3 scanner_cli.py --api-base https://api.example.com --api-endpoints endpoints.json
```

### 4. Infrastructure Scanning
```bash
# Scan configuration files
python3 scanner_cli.py --directory ./infrastructure --extensions .yaml,.yml,.tf
```

## 🛡️ Security Best Practices

1. **Regular Scans**: Run scans on every commit and before deployments
2. **Immediate Response**: Rotate exposed credentials immediately
3. **Prioritization**: Address CRITICAL and HIGH findings first
4. **Integration**: Integrate with your issue tracking system
5. **Continuous Improvement**: Review and update detection patterns regularly
6. **False Positive Review**: Manually verify findings in test/example files
7. **Secure Storage**: Protect scan reports as they may contain sensitive information

## 🤝 Contributing

Contributions are welcome! Areas for improvement:
- Additional secret patterns
- New vulnerability detection rules
- Language-specific analyzers
- Integration with more security tools
- Enhanced AI analysis capabilities

## 📝 License

This project is provided for security testing purposes. Ensure you have proper authorization before scanning any systems.

## 🔗 Resources

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [CWE Database](https://cwe.mitre.org/)
- [Nuclei Templates](https://github.com/projectdiscovery/nuclei-templates)
- [Security Headers](https://securityheaders.com/)

## 📞 Support

For issues, questions, or feature requests:
1. Check the USAGE_GUIDE.md for detailed documentation
2. Review existing examples
3. Create an issue with detailed information

## 🎓 Training Resources

- **Static Analysis**: Understanding code vulnerability patterns
- **Dynamic Testing**: OWASP Testing Guide
- **Secret Management**: Best practices for credential handling
- **AI Security**: Leveraging LLMs for security analysis

---

**⚠️ Disclaimer**: This tool is for authorized security testing only. Always obtain proper permission before scanning systems you don't own.

**🔒 Security Notice**: Scan results may contain sensitive information. Store and transmit reports securely.

Made with ❤️ for security engineers and developers
