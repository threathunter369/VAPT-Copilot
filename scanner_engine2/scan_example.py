#!/usr/bin/env python3
"""
Example: Comprehensive Security Scan
Demonstrates various scanning capabilities
"""

import asyncio
import json
from pathlib import Path
import sys

# Add parent directory to path to import scanner
sys.path.insert(0, str(Path(__file__).parent.parent))

from security_scanner_engine import ComprehensiveSecurityScanner
from html_report_generator import HTMLReportGenerator


async def example_1_file_scan():
    """Example 1: Scan specific files for secrets and vulnerabilities"""
    print("\n" + "="*80)
    print("EXAMPLE 1: Scanning specific files")
    print("="*80)
    
    scanner = ComprehensiveSecurityScanner()
    
    # Create a sample file with vulnerabilities for demonstration
    sample_code = '''
import mysql.connector
import os

# SECURITY ISSUE: Hardcoded credentials
DB_PASSWORD = "MySecretPassword123!"
API_KEY = "sk_test_FAKEKEY_FOR_DEMO_ONLY_NOT_REAL"

# SECURITY ISSUE: SQL Injection vulnerability
def get_user(user_id):
    query = "SELECT * FROM users WHERE id = " + user_id
    cursor.execute(query)
    return cursor.fetchone()

# SECURITY ISSUE: Command injection
def backup_database(backup_name):
    os.system("mysqldump -u root > " + backup_name)

# SECURITY ISSUE: Weak cryptography
import hashlib
def hash_password(password):
    return hashlib.md5(password.encode()).hexdigest()
'''
    
    # Write sample file
    sample_file = Path('sample_vulnerable_code.py')
    sample_file.write_text(sample_code)
    
    targets = {
        'files': [str(sample_file)]
    }
    
    report = await scanner.run_comprehensive_scan(targets, enable_ai=False)
    
    print(f"\n✅ Scan Complete!")
    print(f"   Total Findings: {report['total_findings']}")
    print(f"   Critical: {report['severity_breakdown']['critical']}")
    print(f"   High: {report['severity_breakdown']['high']}")
    print(f"   Medium: {report['severity_breakdown']['medium']}")
    
    # Show some findings
    if report['findings']:
        print(f"\n📋 Sample Findings:")
        for finding in report['findings'][:3]:
            print(f"   - [{finding['severity']}] {finding['title']}")
    
    # Cleanup
    sample_file.unlink()
    
    return report


async def example_2_web_scan():
    """Example 2: Scan a website for security issues"""
    print("\n" + "="*80)
    print("EXAMPLE 2: Scanning a website")
    print("="*80)
    
    scanner = ComprehensiveSecurityScanner()
    
    # Scan a public test site (you can replace with your own URL)
    targets = {
        'urls': [
            'http://testphp.vulnweb.com/',  # Public vulnerable site for testing
        ]
    }
    
    print("\n🔍 Scanning website for security headers and common vulnerabilities...")
    
    report = await scanner.run_comprehensive_scan(targets, enable_ai=False)
    
    print(f"\n✅ Scan Complete!")
    print(f"   Total Findings: {report['total_findings']}")
    
    # Show security header issues
    header_findings = [f for f in report['findings'] if 'Header' in f['title']]
    if header_findings:
        print(f"\n🔐 Security Header Issues ({len(header_findings)}):")
        for finding in header_findings[:5]:
            print(f"   - {finding['title']}")
    
    return report


async def example_3_api_scan():
    """Example 3: Scan API endpoints"""
    print("\n" + "="*80)
    print("EXAMPLE 3: Scanning API endpoints")
    print("="*80)
    
    scanner = ComprehensiveSecurityScanner()
    
    # Example API endpoints
    targets = {
        'apis': [
            {
                'base_url': 'https://jsonplaceholder.typicode.com',
                'endpoints': [
                    {'path': '/posts', 'method': 'GET'},
                    {'path': '/users', 'method': 'GET'},
                    {'path': '/comments', 'method': 'GET'},
                ]
            }
        ]
    }
    
    print("\n🔍 Scanning API endpoints...")
    
    report = await scanner.run_comprehensive_scan(targets, enable_ai=False)
    
    print(f"\n✅ Scan Complete!")
    print(f"   Total Findings: {report['total_findings']}")
    
    return report


async def example_4_comprehensive_scan():
    """Example 4: Comprehensive scan with multiple targets"""
    print("\n" + "="*80)
    print("EXAMPLE 4: Comprehensive multi-target scan")
    print("="*80)
    
    scanner = ComprehensiveSecurityScanner()
    
    # Create sample vulnerable files
    files_to_scan = []
    
    # JavaScript file with XSS vulnerability
    js_file = Path('sample_app.js')
    js_file.write_text('''
// SECURITY ISSUE: XSS vulnerability
function displayUserInput(input) {
    document.getElementById('output').innerHTML = input;
}

// SECURITY ISSUE: Exposed API key
const GITHUB_TOKEN = "ghp_FAKE_TOKEN_FOR_DEMO_ONLY_NOT_REAL";

// SECURITY ISSUE: eval usage
function executeCode(code) {
    eval(code);
}
''')
    files_to_scan.append(str(js_file))
    
    # Python file with vulnerabilities
    py_file = Path('sample_config.py')
    py_file.write_text('''
import pickle
import yaml

# SECURITY ISSUE: AWS credentials
AWS_ACCESS_KEY = "AKIAIOSFODNN7FAKEKEY"
AWS_SECRET_KEY = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEFAKE"

# SECURITY ISSUE: Insecure deserialization
def load_user_data(data):
    return pickle.loads(data)

# SECURITY ISSUE: YAML unsafe load
def load_config(config_file):
    return yaml.load(open(config_file), Loader=yaml.Loader)
''')
    files_to_scan.append(str(py_file))
    
    targets = {
        'files': files_to_scan,
        'urls': ['http://testphp.vulnweb.com/']
    }
    
    print("\n🔍 Running comprehensive scan...")
    print("   - Scanning code files for vulnerabilities")
    print("   - Detecting exposed secrets")
    print("   - Testing web application security")
    
    report = await scanner.run_comprehensive_scan(targets, enable_ai=True)
    
    print(f"\n✅ Scan Complete!")
    print(f"\n📊 Results Summary:")
    print(f"   Total Findings: {report['total_findings']}")
    print(f"   Critical: {report['severity_breakdown']['critical']}")
    print(f"   High: {report['severity_breakdown']['high']}")
    print(f"   Medium: {report['severity_breakdown']['medium']}")
    print(f"   Low: {report['severity_breakdown']['low']}")
    
    # Save detailed report
    report_path = 'comprehensive_security_report.json'
    with open(report_path, 'w') as f:
        json.dump(report, f, indent=2)
    
    print(f"\n💾 Detailed report saved to: {report_path}")
    
    # Generate HTML report
    html_generator = HTMLReportGenerator()
    html_path = html_generator.generate(report, 'comprehensive_security_report.html')
    print(f"📄 HTML report generated: {html_path}")
    
    # Show top critical findings
    critical_findings = [f for f in report['findings'] if f['severity'] == 'CRITICAL']
    if critical_findings:
        print(f"\n🚨 CRITICAL ISSUES ({len(critical_findings)}):")
        for i, finding in enumerate(critical_findings[:5], 1):
            print(f"   {i}. {finding['title']}")
            print(f"      Component: {finding['affected_component']}")
            print(f"      Fix: {finding['remediation'][:100]}...")
            print()
    
    # Cleanup
    for file in files_to_scan:
        Path(file).unlink()
    
    return report


async def example_5_custom_patterns():
    """Example 5: Using custom detection patterns"""
    print("\n" + "="*80)
    print("EXAMPLE 5: Custom pattern detection")
    print("="*80)
    
    from security_scanner_engine import RegexSecretDetector, StaticCodeAnalyzer
    
    # Create detector with custom pattern
    detector = RegexSecretDetector()
    
    # Add custom secret pattern
    detector.patterns['custom_token'] = {
        'regex': r'MYCOMPANY_TOKEN_[A-Za-z0-9]{40}',
        'severity': 'CRITICAL',
        'description': 'MyCompany Internal Token'
    }
    
    # Create analyzer with custom vulnerability pattern
    analyzer = StaticCodeAnalyzer()
    
    analyzer.vulnerability_patterns['custom_dangerous_func'] = {
        'patterns': [r'dangerousFunction\s*\([^)]*userInput'],
        'severity': 'HIGH',
        'cwe': 'CWE-749',
        'remediation': 'Never pass user input directly to dangerousFunction'
    }
    
    # Test content
    test_content = '''
    # Custom token
    token = "MYCOMPANY_TOKEN_FAKE_FOR_DEMO_ONLY_NOT_REAL"
    
    # Custom vulnerability
    result = dangerousFunction(userInput)
    '''
    
    findings = []
    findings.extend(detector.detect_secrets(test_content, 'custom_test.py'))
    findings.extend(analyzer.analyze_code(test_content, 'custom_test.py'))
    
    print(f"\n✅ Custom pattern detection complete!")
    print(f"   Found {len(findings)} issues using custom patterns")
    
    for finding in findings:
        print(f"\n   [{finding.severity}] {finding.title}")
        print(f"   Remediation: {finding.remediation}")
    
    return findings


async def main():
    """Run all examples"""
    print("\n🔒 Security Scanner Examples")
    print("Demonstrating various scanning capabilities\n")
    
    # Run examples
    await example_1_file_scan()
    
    # Uncomment to run web scanning (requires internet)
    # await example_2_web_scan()
    # await example_3_api_scan()
    
    await example_4_comprehensive_scan()
    await example_5_custom_patterns()
    
    print("\n" + "="*80)
    print("All examples completed!")
    print("="*80)
    print("\nNext steps:")
    print("1. Review the generated reports")
    print("2. Check comprehensive_security_report.html in your browser")
    print("3. Customize patterns for your specific needs")
    print("4. Integrate into your CI/CD pipeline")
    print()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n\nExecution interrupted by user.")
        sys.exit(0)
    except Exception as e:
        print(f"\nError: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        sys.exit(1)
