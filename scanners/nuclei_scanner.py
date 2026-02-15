#!/usr/bin/env python3
"""
Nuclei Scan Runner for VAPTCopilot
Executes Nuclei vulnerability scans with real-time output streaming
"""

import subprocess
import json
import sys
import os
import re
import argparse
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Any, Optional


class NucleiScanner:
    """Nuclei vulnerability scanner wrapper"""
    
    def __init__(self, target: str, output_dir: str = "/tmp/scan-output"):
        self.target = target
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.results: List[Dict] = []
        self.scan_id = f"nuclei_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        self.output_file = self.output_dir / f"{self.scan_id}.json"
        
    def validate_target(self) -> bool:
        """Validate target URL/domain/IP"""
        # URL pattern
        url_pattern = re.compile(
            r'^https?://'  # http:// or https://
            r'(?:(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+[A-Z]{2,6}\.?|'  # domain
            r'localhost|'  # localhost
            r'\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})'  # or IP
            r'(?::\d+)?'  # optional port
            r'(?:/?|[/?]\S+)$', re.IGNORECASE
        )
        
        # Domain pattern
        domain_pattern = re.compile(
            r'^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$'
        )
        
        # IP pattern
        ip_pattern = re.compile(
            r'^(\d{1,3}\.){3}\d{1,3}$'
        )
        
        target = self.target.strip()
        
        if url_pattern.match(target):
            return True
        if domain_pattern.match(target):
            return True
        if ip_pattern.match(target):
            return True
            
        return False
    
    def run_scan(
        self,
        templates: Optional[List[str]] = None,
        severity: Optional[List[str]] = None,
        rate_limit: int = 150,
        timeout: int = 300,
        auth_cookies: Optional[str] = None,
        auth_headers: Optional[Dict[str, str]] = None,
        proxy: Optional[str] = None
    ) -> Dict[str, Any]:
        """Execute Nuclei scan"""
        
        if not self.validate_target():
            return {"error": "Invalid target format", "success": False}
        
        cmd = [
            "nuclei",
            "-u", self.target,
            "-json",
            "-o", str(self.output_file),
            "-rate-limit", str(rate_limit),
            "-timeout", str(timeout),
            "-silent"
        ]
        
        # Add template filters
        if templates:
            for template in templates:
                cmd.extend(["-t", template])
        else:
            # Default to common templates
            cmd.extend(["-t", "cves,exposures,misconfiguration,vulnerabilities"])
        
        # Add severity filter
        if severity:
            cmd.extend(["-severity", ",".join(severity)])
        else:
            cmd.extend(["-severity", "critical,high,medium"])
        
        # Add authentication
        if auth_cookies:
            cookie_file = self.output_dir / f"{self.scan_id}_cookies.txt"
            cookie_file.write_text(auth_cookies)
            cmd.extend(["-H", f"Cookie: {auth_cookies}"])
        
        if auth_headers:
            for key, value in auth_headers.items():
                cmd.extend(["-H", f"{key}: {value}"])
        
        # Add proxy if specified
        if proxy:
            cmd.extend(["-proxy", proxy])
        
        try:
            # Execute scan
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True
            )
            
            stdout, stderr = process.communicate(timeout=timeout)
            
            if process.returncode != 0 and process.returncode != 1:  # Nuclei returns 1 when findings exist
                return {
                    "error": stderr or "Scan failed",
                    "success": False,
                    "return_code": process.returncode
                }
            
            # Parse results
            findings = self._parse_results()
            
            return {
                "success": True,
                "scan_id": self.scan_id,
                "target": self.target,
                "findings_count": len(findings),
                "findings": findings,
                "output_file": str(self.output_file),
                "scan_time": datetime.now().isoformat()
            }
            
        except subprocess.TimeoutExpired:
            process.kill()
            return {
                "error": "Scan timeout exceeded",
                "success": False,
                "scan_id": self.scan_id
            }
        except FileNotFoundError:
            return {
                "error": "Nuclei not found. Please install Nuclei: https://docs.projectdiscovery.io/tools/nuclei/install",
                "success": False
            }
        except Exception as e:
            return {
                "error": str(e),
                "success": False,
                "scan_id": self.scan_id
            }
    
    def _parse_results(self) -> List[Dict]:
        """Parse Nuclei JSON output"""
        findings = []
        
        if not self.output_file.exists():
            return findings
        
        try:
            with open(self.output_file, 'r') as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        result = json.loads(line)
                        finding = {
                            "id": result.get("template-id", "unknown"),
                            "type": result.get("info", {}).get("name", "Unknown Vulnerability"),
                            "severity": result.get("info", {}).get("severity", "info").capitalize(),
                            "description": result.get("info", {}).get("description", ""),
                            "impact": result.get("info", {}).get("impact", "Unknown impact"),
                            "host": result.get("host", ""),
                            "matched_at": result.get("matched-at", ""),
                            "template": result.get("template", ""),
                            "tags": result.get("info", {}).get("tags", []),
                            "reference": result.get("info", {}).get("reference", []),
                            "cve": result.get("info", {}).get("classification", {}).get("cve-id", []),
                            "cwe": result.get("info", {}).get("classification", {}).get("cwe-id", []),
                            "cvss_score": result.get("info", {}).get("classification", {}).get("cvss-score", 0),
                            "extracted_results": result.get("extracted-results", []),
                            "request": result.get("request", ""),
                            "response": result.get("response", "")
                        }
                        findings.append(finding)
                    except json.JSONDecodeError:
                        continue
        except Exception as e:
            print(f"Error parsing results: {e}", file=sys.stderr)
        
        return findings
    
    def stream_scan(
        self,
        templates: Optional[List[str]] = None,
        severity: Optional[List[str]] = None,
        rate_limit: int = 150,
        auth_cookies: Optional[str] = None,
        auth_headers: Optional[Dict[str, str]] = None
    ):
        """Stream scan results in real-time (generator)"""
        
        if not self.validate_target():
            yield json.dumps({"error": "Invalid target format", "success": False})
            return
        
        cmd = [
            "nuclei",
            "-u", self.target,
            "-json",
            "-rate-limit", str(rate_limit),
            "-silent"
        ]
        
        if templates:
            for template in templates:
                cmd.extend(["-t", template])
        else:
            cmd.extend(["-t", "cves,exposures,misconfiguration,vulnerabilities"])
        
        if severity:
            cmd.extend(["-severity", ",".join(severity)])
        else:
            cmd.extend(["-severity", "critical,high,medium"])
        
        if auth_cookies:
            cmd.extend(["-H", f"Cookie: {auth_cookies}"])
        
        if auth_headers:
            for key, value in auth_headers.items():
                cmd.extend(["-H", f"{key}: {value}"])
        
        try:
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1,
                universal_newlines=True
            )
            
            yield json.dumps({
                "type": "status",
                "message": "Scan started",
                "scan_id": self.scan_id,
                "target": self.target
            })
            
            for line in iter(process.stdout.readline, ''):
                line = line.strip()
                if not line:
                    continue
                try:
                    result = json.loads(line)
                    finding = {
                        "type": "finding",
                        "id": result.get("template-id", "unknown"),
                        "title": result.get("info", {}).get("name", "Unknown"),
                        "severity": result.get("info", {}).get("severity", "info").capitalize(),
                        "host": result.get("host", ""),
                        "matched_at": result.get("matched-at", ""),
                        "description": result.get("info", {}).get("description", "")[:200]
                    }
                    yield json.dumps(finding)
                except json.JSONDecodeError:
                    continue
            
            process.wait()
            
            yield json.dumps({
                "type": "complete",
                "success": process.returncode == 0 or process.returncode == 1,
                "scan_id": self.scan_id
            })
            
        except Exception as e:
            yield json.dumps({
                "type": "error",
                "error": str(e)
            })


def main():
    parser = argparse.ArgumentParser(description="Nuclei Scanner for VAPTCopilot")
    parser.add_argument("target", help="Target URL, domain, or IP")
    parser.add_argument("--templates", nargs="+", help="Specific templates to run")
    parser.add_argument("--severity", nargs="+", default=["critical", "high", "medium"],
                       help="Severity levels to scan for")
    parser.add_argument("--rate-limit", type=int, default=150, help="Rate limit (requests/sec)")
    parser.add_argument("--timeout", type=int, default=300, help="Scan timeout (seconds)")
    parser.add_argument("--output", default="/tmp/scan-output", help="Output directory")
    parser.add_argument("--cookies", help="Authentication cookies")
    parser.add_argument("--stream", action="store_true", help="Stream results in real-time")
    
    args = parser.parse_args()
    
    scanner = NucleiScanner(args.target, args.output)
    
    if args.stream:
        for result in scanner.stream_scan(
            templates=args.templates,
            severity=args.severity,
            rate_limit=args.rate_limit,
            auth_cookies=args.cookies
        ):
            print(result, flush=True)
    else:
        result = scanner.run_scan(
            templates=args.templates,
            severity=args.severity,
            rate_limit=args.rate_limit,
            timeout=args.timeout,
            auth_cookies=args.cookies
        )
        print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
