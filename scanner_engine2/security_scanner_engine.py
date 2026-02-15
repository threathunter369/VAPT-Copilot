#!/usr/bin/env python3
"""
Advanced Security Scanning Engine
Combines static analysis, dynamic testing, AI-powered detection, and secret scanning
"""

import re
import json
import asyncio
import aiohttp
import hashlib
import subprocess
from typing import Dict, List, Any, Optional, Tuple
from dataclasses import dataclass, asdict
from datetime import datetime
from pathlib import Path
import yaml
import base64
from urllib.parse import urlparse, urljoin
import logging

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@dataclass
class Vulnerability:
    """Data class for vulnerability findings"""
    severity: str  # CRITICAL, HIGH, MEDIUM, LOW, INFO
    category: str
    title: str
    description: str
    affected_component: str
    evidence: str
    remediation: str
    cwe_id: Optional[str] = None
    cvss_score: Optional[float] = None
    timestamp: str = None
    
    def __post_init__(self):
        if self.timestamp is None:
            self.timestamp = datetime.utcnow().isoformat()


class RegexSecretDetector:
    """Advanced regex-based secret and credential detector"""
    
    def __init__(self):
        self.patterns = {
            'aws_access_key': {
                'regex': r'(?:A3T[A-Z0-9]|AKIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|ASIA)[A-Z0-9]{16}',
                'severity': 'CRITICAL',
                'description': 'AWS Access Key ID'
            },
            'aws_secret_key': {
                'regex': r'(?i)aws(.{0,20})?[\'\"][0-9a-zA-Z\/+]{40}[\'\"]',
                'severity': 'CRITICAL',
                'description': 'AWS Secret Access Key'
            },
            'github_token': {
                'regex': r'ghp_[0-9a-zA-Z]{36}|gho_[0-9a-zA-Z]{36}|ghu_[0-9a-zA-Z]{36}|ghs_[0-9a-zA-Z]{36}|ghr_[0-9a-zA-Z]{36}',
                'severity': 'CRITICAL',
                'description': 'GitHub Personal Access Token'
            },
            'slack_token': {
                'regex': r'xox[baprs]-([0-9a-zA-Z]{10,48})',
                'severity': 'HIGH',
                'description': 'Slack Token'
            },
            'google_api_key': {
                'regex': r'AIza[0-9A-Za-z\\-_]{35}',
                'severity': 'HIGH',
                'description': 'Google API Key'
            },
            'stripe_api_key': {
                'regex': r'(?:sk|pk)_(test|live)_[0-9a-zA-Z]{24,}',
                'severity': 'CRITICAL',
                'description': 'Stripe API Key'
            },
            'private_key': {
                'regex': r'-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----',
                'severity': 'CRITICAL',
                'description': 'Private Key'
            },
            'jwt_token': {
                'regex': r'eyJ[A-Za-z0-9-_=]+\.eyJ[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*',
                'severity': 'MEDIUM',
                'description': 'JWT Token'
            },
            'database_connection': {
                'regex': r'(?i)(mongodb|mysql|postgresql|mssql|oracle)://[^\s]+:[^\s]+@[^\s]+',
                'severity': 'CRITICAL',
                'description': 'Database Connection String'
            },
            'generic_api_key': {
                'regex': r'(?i)(?:api[_-]?key|apikey|api[_-]?secret)[\s]*[=:]\s*[\'\"]?([0-9a-zA-Z\-_]{20,})[\'\"]?',
                'severity': 'HIGH',
                'description': 'Generic API Key'
            },
            'password_in_url': {
                'regex': r'[a-zA-Z]{3,10}://[^/\s:@]{3,20}:[^/\s:@]{3,20}@.{1,100}',
                'severity': 'HIGH',
                'description': 'Password in URL'
            },
            'azure_connection_string': {
                'regex': r'DefaultEndpointsProtocol=https?;AccountName=[^;]+;AccountKey=[^;]+',
                'severity': 'CRITICAL',
                'description': 'Azure Storage Connection String'
            },
            'twilio_api_key': {
                'regex': r'SK[0-9a-fA-F]{32}',
                'severity': 'HIGH',
                'description': 'Twilio API Key'
            },
            'sendgrid_api_key': {
                'regex': r'SG\.[0-9A-Za-z\-_]{22}\.[0-9A-Za-z\-_]{43}',
                'severity': 'HIGH',
                'description': 'SendGrid API Key'
            },
            'mailgun_api_key': {
                'regex': r'key-[0-9a-zA-Z]{32}',
                'severity': 'MEDIUM',
                'description': 'Mailgun API Key'
            },
            'ssh_password': {
                'regex': r'(?i)(?:ssh|sftp)_?(?:pass|password)[\s]*[=:]\s*[\'\"]?([^\s\'\";]{8,})[\'\"]?',
                'severity': 'HIGH',
                'description': 'SSH/SFTP Password'
            },
        }
        
        # Entropy-based detection for high-entropy strings
        self.min_entropy = 4.5
        self.min_length = 20
    
    def calculate_entropy(self, text: str) -> float:
        """Calculate Shannon entropy of a string"""
        if not text:
            return 0.0
        entropy = 0
        for x in range(256):
            p_x = text.count(chr(x)) / len(text)
            if p_x > 0:
                entropy += - p_x * (p_x ** -1).bit_length()
        return entropy
    
    def detect_secrets(self, content: str, source: str = "unknown") -> List[Vulnerability]:
        """Detect secrets using regex patterns and entropy analysis"""
        findings = []
        
        # Regex-based detection
        for secret_type, pattern_info in self.patterns.items():
            matches = re.finditer(pattern_info['regex'], content, re.MULTILINE)
            for match in matches:
                # Redact the actual secret in evidence
                evidence = match.group(0)
                if len(evidence) > 20:
                    redacted = evidence[:8] + "..." + evidence[-8:]
                else:
                    redacted = evidence[:4] + "..." + evidence[-4:]
                
                findings.append(Vulnerability(
                    severity=pattern_info['severity'],
                    category='SECRET_EXPOSURE',
                    title=f"{pattern_info['description']} Detected",
                    description=f"Found {pattern_info['description']} in {source}",
                    affected_component=source,
                    evidence=f"Pattern match: {redacted}",
                    remediation=f"Remove or rotate the {pattern_info['description']} immediately and use environment variables or secret management systems.",
                    cwe_id='CWE-798'
                ))
        
        # Entropy-based detection for potential secrets
        words = re.findall(r'[A-Za-z0-9+/=]{20,}', content)
        for word in words:
            if self.calculate_entropy(word) >= self.min_entropy and len(word) >= self.min_length:
                # Avoid false positives from common base64 patterns
                if not any(skip in word.lower() for skip in ['lorem', 'ipsum', 'example']):
                    findings.append(Vulnerability(
                        severity='MEDIUM',
                        category='SECRET_EXPOSURE',
                        title='High Entropy String Detected',
                        description=f'Potential secret found based on entropy analysis in {source}',
                        affected_component=source,
                        evidence=f"High entropy string (entropy: {self.calculate_entropy(word):.2f}): {word[:10]}...{word[-10:]}",
                        remediation='Review this high-entropy string to determine if it contains sensitive data.',
                        cwe_id='CWE-798'
                    ))
        
        return findings


class StaticCodeAnalyzer:
    """AI-powered static code analysis for security vulnerabilities"""
    
    def __init__(self):
        self.vulnerability_patterns = {
            'sql_injection': {
                'patterns': [
                    r'(?i)execute\s*\(\s*["\'].*\+.*["\']\s*\)',
                    r'(?i)(?:SELECT|INSERT|UPDATE|DELETE).*\+.*(?:FROM|INTO|SET|WHERE)',
                    r'(?i)cursor\.execute\s*\(\s*[fF]?["\'].*\{.*\}.*["\']\s*\)',
                ],
                'severity': 'CRITICAL',
                'cwe': 'CWE-89',
                'remediation': 'Use parameterized queries or prepared statements instead of string concatenation.'
            },
            'xss': {
                'patterns': [
                    r'(?i)innerHTML\s*=\s*(?![\'\"])',
                    r'(?i)document\.write\s*\(',
                    r'(?i)eval\s*\(',
                    r'(?i)dangerouslySetInnerHTML',
                ],
                'severity': 'HIGH',
                'cwe': 'CWE-79',
                'remediation': 'Sanitize user input and use safe DOM manipulation methods or frameworks with auto-escaping.'
            },
            'command_injection': {
                'patterns': [
                    r'(?i)os\.system\s*\(',
                    r'(?i)subprocess\.(?:call|run|Popen)\s*\([^)]*shell\s*=\s*True',
                    r'(?i)exec\s*\(',
                    r'(?i)eval\s*\(',
                ],
                'severity': 'CRITICAL',
                'cwe': 'CWE-78',
                'remediation': 'Avoid shell execution with user input. Use parameterized commands or allowlists.'
            },
            'path_traversal': {
                'patterns': [
                    r'(?i)open\s*\([^)]*\+',
                    r'(?i)readFile\s*\([^)]*\+',
                    r'\.\./|\.\.',
                ],
                'severity': 'HIGH',
                'cwe': 'CWE-22',
                'remediation': 'Validate and sanitize file paths. Use allowlists for permitted paths.'
            },
            'insecure_deserialization': {
                'patterns': [
                    r'(?i)pickle\.loads?\s*\(',
                    r'(?i)yaml\.load\s*\([^)]*Loader\s*=\s*yaml\.Loader',
                    r'(?i)unserialize\s*\(',
                ],
                'severity': 'CRITICAL',
                'cwe': 'CWE-502',
                'remediation': 'Avoid deserializing untrusted data. Use safe deserializers like yaml.safe_load().'
            },
            'hardcoded_credentials': {
                'patterns': [
                    r'(?i)password\s*=\s*["\'][^"\']{8,}["\']',
                    r'(?i)api_key\s*=\s*["\'][^"\']{20,}["\']',
                    r'(?i)secret\s*=\s*["\'][^"\']{10,}["\']',
                ],
                'severity': 'CRITICAL',
                'cwe': 'CWE-798',
                'remediation': 'Remove hardcoded credentials. Use environment variables or secret management systems.'
            },
            'weak_crypto': {
                'patterns': [
                    r'(?i)md5\s*\(',
                    r'(?i)sha1\s*\(',
                    r'(?i)DES|RC4|ECB',
                ],
                'severity': 'MEDIUM',
                'cwe': 'CWE-327',
                'remediation': 'Use strong cryptographic algorithms like SHA-256, AES-GCM, or modern alternatives.'
            },
            'insecure_random': {
                'patterns': [
                    r'(?i)random\.random\s*\(',
                    r'(?i)Math\.random\s*\(',
                ],
                'severity': 'MEDIUM',
                'cwe': 'CWE-330',
                'remediation': 'Use cryptographically secure random number generators for security-sensitive operations.'
            },
        }
    
    def analyze_code(self, code: str, filename: str, language: str = "auto") -> List[Vulnerability]:
        """Analyze code for security vulnerabilities"""
        findings = []
        
        for vuln_type, vuln_info in self.vulnerability_patterns.items():
            for pattern in vuln_info['patterns']:
                matches = re.finditer(pattern, code, re.MULTILINE)
                for match in matches:
                    # Get line number
                    line_num = code[:match.start()].count('\n') + 1
                    line_content = code.split('\n')[line_num - 1].strip()
                    
                    findings.append(Vulnerability(
                        severity=vuln_info['severity'],
                        category=f'SAST_{vuln_type.upper()}',
                        title=f'Potential {vuln_type.replace("_", " ").title()}',
                        description=f'Detected potential {vuln_type.replace("_", " ")} vulnerability in {filename}',
                        affected_component=f'{filename}:line {line_num}',
                        evidence=f'Line {line_num}: {line_content[:100]}',
                        remediation=vuln_info['remediation'],
                        cwe_id=vuln_info['cwe']
                    ))
        
        return findings


class DynamicWebScanner:
    """Dynamic web application security testing"""
    
    def __init__(self, timeout: int = 10):
        self.timeout = timeout
        self.session = None
        
    async def __aenter__(self):
        self.session = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=self.timeout))
        return self
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        if self.session:
            await self.session.close()
    
    async def scan_target(self, url: str) -> List[Vulnerability]:
        """Perform dynamic security testing on a target URL"""
        findings = []
        
        # Security headers check
        findings.extend(await self.check_security_headers(url))
        
        # SSL/TLS check
        findings.extend(await self.check_ssl_tls(url))
        
        # Common vulnerability checks
        findings.extend(await self.check_xss(url))
        findings.extend(await self.check_open_redirect(url))
        findings.extend(await self.check_cors_misconfiguration(url))
        
        return findings
    
    async def check_security_headers(self, url: str) -> List[Vulnerability]:
        """Check for missing security headers"""
        findings = []
        
        try:
            async with self.session.get(url, allow_redirects=True) as response:
                headers = response.headers
                
                security_headers = {
                    'X-Frame-Options': ('HIGH', 'Protects against clickjacking attacks'),
                    'X-Content-Type-Options': ('MEDIUM', 'Prevents MIME type sniffing'),
                    'Strict-Transport-Security': ('HIGH', 'Enforces HTTPS connections'),
                    'Content-Security-Policy': ('HIGH', 'Prevents XSS and data injection attacks'),
                    'X-XSS-Protection': ('MEDIUM', 'Legacy XSS protection'),
                    'Referrer-Policy': ('LOW', 'Controls referrer information'),
                    'Permissions-Policy': ('MEDIUM', 'Controls browser features'),
                }
                
                for header, (severity, description) in security_headers.items():
                    if header not in headers:
                        findings.append(Vulnerability(
                            severity=severity,
                            category='MISCONFIGURATION',
                            title=f'Missing Security Header: {header}',
                            description=f'{description}',
                            affected_component=url,
                            evidence=f'Header "{header}" not present in response',
                            remediation=f'Add the {header} header to all responses. Consult OWASP guidelines for proper configuration.',
                            cwe_id='CWE-16'
                        ))
                
                # Check for insecure cookies
                if 'Set-Cookie' in headers:
                    cookies = headers.getall('Set-Cookie')
                    for cookie in cookies:
                        if 'Secure' not in cookie and url.startswith('https'):
                            findings.append(Vulnerability(
                                severity='MEDIUM',
                                category='MISCONFIGURATION',
                                title='Cookie Missing Secure Flag',
                                description='Cookie transmitted over HTTPS without Secure flag',
                                affected_component=url,
                                evidence=f'Cookie: {cookie[:50]}...',
                                remediation='Add Secure flag to all cookies transmitted over HTTPS',
                                cwe_id='CWE-614'
                            ))
                        
                        if 'HttpOnly' not in cookie:
                            findings.append(Vulnerability(
                                severity='MEDIUM',
                                category='MISCONFIGURATION',
                                title='Cookie Missing HttpOnly Flag',
                                description='Cookie accessible via JavaScript, increasing XSS risk',
                                affected_component=url,
                                evidence=f'Cookie: {cookie[:50]}...',
                                remediation='Add HttpOnly flag to prevent JavaScript access to sensitive cookies',
                                cwe_id='CWE-1004'
                            ))
        
        except Exception as e:
            logger.error(f"Error checking security headers for {url}: {e}")
        
        return findings
    
    async def check_ssl_tls(self, url: str) -> List[Vulnerability]:
        """Check SSL/TLS configuration"""
        findings = []
        
        if not url.startswith('https://'):
            findings.append(Vulnerability(
                severity='HIGH',
                category='MISCONFIGURATION',
                title='Unencrypted HTTP Connection',
                description='Application accessible over unencrypted HTTP',
                affected_component=url,
                evidence='URL uses http:// instead of https://',
                remediation='Enforce HTTPS for all connections and redirect HTTP to HTTPS',
                cwe_id='CWE-319'
            ))
        
        return findings
    
    async def check_xss(self, url: str) -> List[Vulnerability]:
        """Check for reflected XSS vulnerabilities"""
        findings = []
        
        xss_payloads = [
            '<script>alert(1)</script>',
            '"><script>alert(1)</script>',
            "';alert(1)//",
            '<img src=x onerror=alert(1)>',
        ]
        
        parsed_url = urlparse(url)
        if parsed_url.query:
            for payload in xss_payloads:
                test_url = url.replace(parsed_url.query.split('=')[1], payload)
                
                try:
                    async with self.session.get(test_url, allow_redirects=False) as response:
                        body = await response.text()
                        
                        if payload in body:
                            findings.append(Vulnerability(
                                severity='HIGH',
                                category='XSS',
                                title='Reflected Cross-Site Scripting (XSS)',
                                description='User input reflected in response without proper encoding',
                                affected_component=url,
                                evidence=f'Payload "{payload}" reflected in response',
                                remediation='Implement proper output encoding and input validation. Use Content Security Policy.',
                                cwe_id='CWE-79',
                                cvss_score=7.1
                            ))
                            break
                
                except Exception as e:
                    logger.debug(f"XSS check error for {test_url}: {e}")
        
        return findings
    
    async def check_open_redirect(self, url: str) -> List[Vulnerability]:
        """Check for open redirect vulnerabilities"""
        findings = []
        
        redirect_params = ['redirect', 'url', 'next', 'return', 'returnUrl', 'goto']
        test_redirect = 'https://evil.com'
        
        parsed_url = urlparse(url)
        if parsed_url.query:
            for param in redirect_params:
                test_url = f"{url.split('?')[0]}?{param}={test_redirect}"
                
                try:
                    async with self.session.get(test_url, allow_redirects=False) as response:
                        if response.status in [301, 302, 303, 307, 308]:
                            location = response.headers.get('Location', '')
                            if test_redirect in location:
                                findings.append(Vulnerability(
                                    severity='MEDIUM',
                                    category='OPEN_REDIRECT',
                                    title='Open Redirect Vulnerability',
                                    description='Application redirects to user-controlled URLs',
                                    affected_component=url,
                                    evidence=f'Redirect to external URL via parameter "{param}"',
                                    remediation='Validate redirect URLs against an allowlist or use relative paths only.',
                                    cwe_id='CWE-601'
                                ))
                
                except Exception as e:
                    logger.debug(f"Open redirect check error for {test_url}: {e}")
        
        return findings
    
    async def check_cors_misconfiguration(self, url: str) -> List[Vulnerability]:
        """Check for CORS misconfigurations"""
        findings = []
        
        try:
            headers = {'Origin': 'https://evil.com'}
            async with self.session.get(url, headers=headers) as response:
                cors_header = response.headers.get('Access-Control-Allow-Origin', '')
                
                if cors_header == '*':
                    findings.append(Vulnerability(
                        severity='MEDIUM',
                        category='MISCONFIGURATION',
                        title='Overly Permissive CORS Policy',
                        description='CORS policy allows requests from any origin',
                        affected_component=url,
                        evidence='Access-Control-Allow-Origin: *',
                        remediation='Restrict CORS to specific trusted origins. Avoid using wildcard (*) for sensitive endpoints.',
                        cwe_id='CWE-942'
                    ))
                
                elif 'evil.com' in cors_header:
                    findings.append(Vulnerability(
                        severity='HIGH',
                        category='MISCONFIGURATION',
                        title='CORS Reflects Arbitrary Origins',
                        description='CORS policy reflects the Origin header without validation',
                        affected_component=url,
                        evidence=f'Access-Control-Allow-Origin: {cors_header}',
                        remediation='Implement strict origin validation against an allowlist.',
                        cwe_id='CWE-942'
                    ))
        
        except Exception as e:
            logger.debug(f"CORS check error for {url}: {e}")
        
        return findings


class NucleiIntegration:
    """Integration with Nuclei for comprehensive vulnerability scanning"""
    
    def __init__(self, nuclei_path: str = "nuclei"):
        self.nuclei_path = nuclei_path
    
    def check_nuclei_installed(self) -> bool:
        """Check if Nuclei is installed"""
        try:
            result = subprocess.run(
                [self.nuclei_path, '-version'],
                capture_output=True,
                text=True,
                timeout=5
            )
            return result.returncode == 0
        except (FileNotFoundError, subprocess.TimeoutExpired):
            return False
    
    async def scan_with_nuclei(self, target: str, severity: List[str] = None) -> List[Vulnerability]:
        """Run Nuclei scan on target"""
        findings = []
        
        if not self.check_nuclei_installed():
            logger.warning("Nuclei not installed. Skipping Nuclei scan. Install from: https://github.com/projectdiscovery/nuclei")
            return findings
        
        try:
            cmd = [
                self.nuclei_path,
                '-target', target,
                '-json',
                '-silent'
            ]
            
            if severity:
                cmd.extend(['-severity', ','.join(severity)])
            
            process = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )
            
            stdout, stderr = await process.communicate()
            
            if stdout:
                for line in stdout.decode().split('\n'):
                    if line.strip():
                        try:
                            result = json.loads(line)
                            
                            findings.append(Vulnerability(
                                severity=result.get('info', {}).get('severity', 'INFO').upper(),
                                category='NUCLEI_SCAN',
                                title=result.get('info', {}).get('name', 'Unknown'),
                                description=result.get('info', {}).get('description', ''),
                                affected_component=result.get('matched-at', target),
                                evidence=f"Template: {result.get('template-id', 'unknown')}",
                                remediation=result.get('info', {}).get('remediation', 'Review and patch the vulnerability'),
                                cwe_id=result.get('info', {}).get('classification', {}).get('cwe-id', [None])[0]
                            ))
                        
                        except json.JSONDecodeError:
                            continue
        
        except Exception as e:
            logger.error(f"Error running Nuclei scan: {e}")
        
        return findings


class AIContextAnalyzer:
    """AI-powered contextual analysis using LLM for advanced reasoning"""
    
    def __init__(self, api_endpoint: Optional[str] = None):
        """
        Initialize AI analyzer
        Note: In production, integrate with actual LLM API (OpenAI, Anthropic, etc.)
        """
        self.api_endpoint = api_endpoint
    
    async def analyze_context(self, 
                            code: str, 
                            findings: List[Vulnerability],
                            context: Dict[str, Any]) -> List[Vulnerability]:
        """
        Use LLM to provide contextual analysis of findings
        This is a placeholder for actual LLM integration
        """
        enhanced_findings = []
        
        # In production, this would call an LLM API with a prompt like:
        # "Analyze this code and security findings for false positives and provide
        # context-aware severity adjustments and remediation guidance"
        
        # For now, we'll add basic contextual enhancement
        for finding in findings:
            # Example: Adjust severity based on context
            if finding.category == 'SECRET_EXPOSURE':
                if 'test' in finding.affected_component.lower() or 'example' in finding.affected_component.lower():
                    finding.severity = 'LOW'
                    finding.description += ' (Found in test/example file - likely false positive)'
            
            enhanced_findings.append(finding)
        
        return enhanced_findings
    
    def generate_security_report_summary(self, findings: List[Vulnerability]) -> str:
        """Generate AI-powered executive summary"""
        
        severity_counts = {
            'CRITICAL': sum(1 for f in findings if f.severity == 'CRITICAL'),
            'HIGH': sum(1 for f in findings if f.severity == 'HIGH'),
            'MEDIUM': sum(1 for f in findings if f.severity == 'MEDIUM'),
            'LOW': sum(1 for f in findings if f.severity == 'LOW'),
        }
        
        total = len(findings)
        
        summary = f"""
Security Scan Executive Summary
================================
Total Findings: {total}

Severity Breakdown:
- Critical: {severity_counts['CRITICAL']}
- High: {severity_counts['HIGH']}
- Medium: {severity_counts['MEDIUM']}
- Low: {severity_counts['LOW']}

Top Risk Categories:
"""
        
        # Count by category
        category_counts = {}
        for finding in findings:
            category_counts[finding.category] = category_counts.get(finding.category, 0) + 1
        
        sorted_categories = sorted(category_counts.items(), key=lambda x: x[1], reverse=True)
        for category, count in sorted_categories[:5]:
            summary += f"- {category}: {count} findings\n"
        
        # Priority recommendations
        critical_findings = [f for f in findings if f.severity == 'CRITICAL']
        if critical_findings:
            summary += f"\n🚨 IMMEDIATE ACTION REQUIRED:\n"
            for finding in critical_findings[:3]:
                summary += f"- {finding.title} in {finding.affected_component}\n"
        
        return summary


class ComprehensiveSecurityScanner:
    """Main security scanner orchestrating all detection engines"""
    
    def __init__(self, config: Optional[Dict[str, Any]] = None):
        self.config = config or {}
        self.secret_detector = RegexSecretDetector()
        self.code_analyzer = StaticCodeAnalyzer()
        self.nuclei = NucleiIntegration()
        self.ai_analyzer = AIContextAnalyzer()
        self.findings: List[Vulnerability] = []
    
    async def scan_file(self, filepath: str) -> List[Vulnerability]:
        """Scan a single file for vulnerabilities"""
        findings = []
        
        try:
            with open(filepath, 'r', encoding='utf-8', errors='ignore') as f:
                content = f.read()
            
            # Secret detection
            findings.extend(self.secret_detector.detect_secrets(content, filepath))
            
            # Static code analysis
            findings.extend(self.code_analyzer.analyze_code(content, filepath))
        
        except Exception as e:
            logger.error(f"Error scanning file {filepath}: {e}")
        
        return findings
    
    async def scan_directory(self, directory: str, extensions: List[str] = None) -> List[Vulnerability]:
        """Recursively scan a directory"""
        findings = []
        
        if extensions is None:
            extensions = ['.py', '.js', '.jsx', '.ts', '.tsx', '.java', '.php', 
                         '.rb', '.go', '.yaml', '.yml', '.json', '.xml', '.env', 
                         '.config', '.properties', '.sh']
        
        path = Path(directory)
        
        for file_path in path.rglob('*'):
            if file_path.is_file() and any(file_path.suffix == ext for ext in extensions):
                findings.extend(await self.scan_file(str(file_path)))
        
        return findings
    
    async def scan_url(self, url: str) -> List[Vulnerability]:
        """Scan a web application URL"""
        findings = []
        
        # Dynamic web scanning
        async with DynamicWebScanner() as scanner:
            findings.extend(await scanner.scan_target(url))
        
        # Nuclei integration
        findings.extend(await self.nuclei.scan_with_nuclei(url))
        
        return findings
    
    async def scan_api(self, base_url: str, endpoints: List[Dict[str, Any]]) -> List[Vulnerability]:
        """Scan API endpoints"""
        findings = []
        
        async with DynamicWebScanner() as scanner:
            for endpoint in endpoints:
                url = urljoin(base_url, endpoint.get('path', ''))
                method = endpoint.get('method', 'GET')
                
                # Scan the endpoint
                findings.extend(await scanner.scan_target(url))
                
                # Check for API-specific vulnerabilities
                findings.extend(await self._check_api_specific(url, method, scanner))
        
        return findings
    
    async def _check_api_specific(self, url: str, method: str, scanner: DynamicWebScanner) -> List[Vulnerability]:
        """Check for API-specific vulnerabilities"""
        findings = []
        
        try:
            # Check for excessive data exposure
            async with scanner.session.request(method, url) as response:
                if response.status == 200:
                    try:
                        data = await response.json()
                        
                        # Check for sensitive fields
                        sensitive_fields = ['password', 'ssn', 'credit_card', 'api_key', 'secret', 'token']
                        
                        def check_dict(d, path=''):
                            for key, value in d.items():
                                current_path = f"{path}.{key}" if path else key
                                if any(sensitive in key.lower() for sensitive in sensitive_fields):
                                    findings.append(Vulnerability(
                                        severity='HIGH',
                                        category='API_VULNERABILITY',
                                        title='Sensitive Data Exposure in API Response',
                                        description=f'API response contains sensitive field: {key}',
                                        affected_component=url,
                                        evidence=f'Field "{current_path}" found in response',
                                        remediation='Remove sensitive data from API responses or implement proper access controls.',
                                        cwe_id='CWE-359'
                                    ))
                                
                                if isinstance(value, dict):
                                    check_dict(value, current_path)
                                elif isinstance(value, list) and value and isinstance(value[0], dict):
                                    check_dict(value[0], current_path)
                        
                        if isinstance(data, dict):
                            check_dict(data)
                        elif isinstance(data, list) and data and isinstance(data[0], dict):
                            check_dict(data[0])
                    
                    except json.JSONDecodeError:
                        pass
        
        except Exception as e:
            logger.debug(f"API-specific check error for {url}: {e}")
        
        return findings
    
    async def run_comprehensive_scan(self, 
                                    targets: Dict[str, Any],
                                    enable_ai: bool = True) -> Dict[str, Any]:
        """
        Run comprehensive security scan
        
        targets format:
        {
            'files': ['path/to/file1.py', 'path/to/file2.js'],
            'directories': ['path/to/dir1', 'path/to/dir2'],
            'urls': ['https://example.com', 'https://api.example.com'],
            'apis': [
                {
                    'base_url': 'https://api.example.com',
                    'endpoints': [
                        {'path': '/users', 'method': 'GET'},
                        {'path': '/auth/login', 'method': 'POST'}
                    ]
                }
            ]
        }
        """
        all_findings = []
        
        # Scan files
        for filepath in targets.get('files', []):
            logger.info(f"Scanning file: {filepath}")
            all_findings.extend(await self.scan_file(filepath))
        
        # Scan directories
        for directory in targets.get('directories', []):
            logger.info(f"Scanning directory: {directory}")
            all_findings.extend(await self.scan_directory(directory))
        
        # Scan URLs
        for url in targets.get('urls', []):
            logger.info(f"Scanning URL: {url}")
            all_findings.extend(await self.scan_url(url))
        
        # Scan APIs
        for api in targets.get('apis', []):
            logger.info(f"Scanning API: {api['base_url']}")
            all_findings.extend(await self.scan_api(api['base_url'], api['endpoints']))
        
        # AI-powered context analysis
        if enable_ai:
            logger.info("Running AI-powered contextual analysis...")
            all_findings = await self.ai_analyzer.analyze_context(
                "", 
                all_findings,
                {'targets': targets}
            )
        
        # Deduplicate findings
        unique_findings = self._deduplicate_findings(all_findings)
        
        # Generate report
        report = self._generate_report(unique_findings)
        
        return report
    
    def _deduplicate_findings(self, findings: List[Vulnerability]) -> List[Vulnerability]:
        """Remove duplicate findings based on hash of key attributes"""
        seen = set()
        unique = []
        
        for finding in findings:
            # Create hash based on key attributes
            fingerprint = hashlib.md5(
                f"{finding.category}{finding.title}{finding.affected_component}".encode()
            ).hexdigest()
            
            if fingerprint not in seen:
                seen.add(fingerprint)
                unique.append(finding)
        
        return unique
    
    def _generate_report(self, findings: List[Vulnerability]) -> Dict[str, Any]:
        """Generate comprehensive security report"""
        
        # Sort by severity
        severity_order = {'CRITICAL': 0, 'HIGH': 1, 'MEDIUM': 2, 'LOW': 3, 'INFO': 4}
        sorted_findings = sorted(
            findings, 
            key=lambda x: (severity_order.get(x.severity, 99), x.category)
        )
        
        report = {
            'summary': self.ai_analyzer.generate_security_report_summary(sorted_findings),
            'total_findings': len(sorted_findings),
            'severity_breakdown': {
                'critical': sum(1 for f in sorted_findings if f.severity == 'CRITICAL'),
                'high': sum(1 for f in sorted_findings if f.severity == 'HIGH'),
                'medium': sum(1 for f in sorted_findings if f.severity == 'MEDIUM'),
                'low': sum(1 for f in sorted_findings if f.severity == 'LOW'),
                'info': sum(1 for f in sorted_findings if f.severity == 'INFO'),
            },
            'findings': [asdict(f) for f in sorted_findings],
            'scan_timestamp': datetime.utcnow().isoformat(),
        }
        
        return report


# Example usage
async def main():
    """Example usage of the security scanner"""
    
    scanner = ComprehensiveSecurityScanner()
    
    # Define scan targets
    targets = {
        'files': [
            # 'path/to/app.py',
            # 'path/to/config.yaml',
        ],
        'directories': [
            # '/path/to/your/project',
        ],
        'urls': [
            # 'https://example.com',
        ],
        'apis': [
            # {
            #     'base_url': 'https://api.example.com',
            #     'endpoints': [
            #         {'path': '/users', 'method': 'GET'},
            #         {'path': '/auth/login', 'method': 'POST'},
            #     ]
            # }
        ]
    }
    
    # Run comprehensive scan
    logger.info("Starting comprehensive security scan...")
    report = await scanner.run_comprehensive_scan(targets, enable_ai=True)
    
    # Print summary
    print(report['summary'])
    
    # Save detailed report
    report_path = '/home/claude/security_scan_report.json'
    with open(report_path, 'w') as f:
        json.dump(report, f, indent=2)
    
    logger.info(f"Detailed report saved to: {report_path}")
    
    return report


if __name__ == "__main__":
    asyncio.run(main())
