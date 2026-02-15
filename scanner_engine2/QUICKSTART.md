# 🚀 Quick Start Guide - Security Scanner

Get started with the security scanner in 5 minutes!

## Step 1: Installation (30 seconds)

```bash
# Install required Python packages
pip install aiohttp pyyaml --break-system-packages

# Verify Python version (need 3.8+)
python3 --version
```

## Step 2: Basic Usage (2 minutes)

### Scan a Directory
```bash
python3 scanner_cli.py --directory /path/to/your/code
```

### Scan Specific Files
```bash
python3 scanner_cli.py --files app.py config.yaml secrets.json
```

### Scan a Website
```bash
python3 scanner_cli.py --url https://your-website.com
```

## Step 3: View Results

The scanner generates a JSON report by default: `security_scan_report.json`

### Generate Beautiful HTML Report
```bash
python3 html_report_generator.py security_scan_report.json report.html
# Open report.html in your browser
```

## Step 4: Run Example (1 minute)

```bash
cd examples
python3 scan_example.py
```

This will:
- Create sample vulnerable code
- Scan it for issues
- Generate both JSON and HTML reports
- Show you exactly what the scanner finds

## Common Use Cases

### Pre-Commit Hook
```bash
# Scan only modified files
python3 scanner_cli.py --files $(git diff --cached --name-only) --fail-on critical,high
```

### CI/CD Integration
```bash
# Fail build on critical/high severity issues
python3 scanner_cli.py --directory ./src --fail-on critical,high
```

### Focus on Secrets Only
```bash
# Lower minimum severity to catch secrets
python3 scanner_cli.py --directory ./src --category SECRET_EXPOSURE
```

### Comprehensive Audit
```bash
# Full scan with HTML report
python3 scanner_cli.py --directory ./src --format json --verbose
python3 html_report_generator.py security_scan_report.json audit_report.html
```

## Understanding Results

### Severity Levels
- 🔴 **CRITICAL**: Immediate action required (exposed credentials, critical vulnerabilities)
- 🟠 **HIGH**: Should be fixed soon (security misconfigurations, injection flaws)
- 🟡 **MEDIUM**: Should be addressed (weak crypto, missing headers)
- 🟢 **LOW**: Good to fix (minor issues, best practice violations)

### Common Findings

**Exposed Secrets**
- AWS keys, GitHub tokens, API keys
- Database passwords
- Private keys

**Code Vulnerabilities**
- SQL injection
- XSS (Cross-Site Scripting)
- Command injection
- Path traversal

**Misconfigurations**
- Missing security headers
- Insecure cookies
- CORS issues
- Weak SSL/TLS

## Next Steps

1. ✅ Review the findings in your report
2. 🔄 Fix critical and high severity issues first
3. 🔐 Rotate any exposed credentials immediately
4. 📋 Integrate into your CI/CD pipeline
5. 🎯 Customize patterns for your specific needs

## Need Help?

- Check **USAGE_GUIDE.md** for detailed documentation
- See **README.md** for full feature list
- Run examples in the **examples/** directory
- Review **scanner_config.yaml** for configuration options

## Pro Tips

💡 **Faster scans**: Use `--no-ai` flag to disable AI analysis
💡 **Filter results**: Use `--min-severity HIGH` to see only important issues
💡 **Custom patterns**: Modify `security_scanner_engine.py` to add your own detection rules
💡 **Automation**: Use the provided `ci_integration.sh` script

---

**Ready to scan?** Just run:
```bash
python3 scanner_cli.py --directory ./your-code-here
```

**Found an issue?** The scanner tells you exactly how to fix it! 🎯
