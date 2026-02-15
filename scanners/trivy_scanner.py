#!/usr/bin/env python3
"""
Trivy Scanner for VAPTCopilot
Comprehensive security scanner for containers, filesystem, and repositories
"""

import subprocess
import json
import sys
import os
import argparse
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Any, Optional


class TrivyScanner:
    """Trivy security scanner wrapper"""
    
    def __init__(self, target: str, output_dir: str = "/tmp/scan-output", scan_type: str = "image"):
        self.target = target
        self.scan_type = scan_type  # image, fs, repo, sbom
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.results: List[Dict] = []
        self.scan_id = f"trivy_{scan_type}_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        self.output_file = self.output_dir / f"{self.scan_id}.json"
        
    def validate_target(self) -> bool:
        """Validate target based on scan type"""
        if not self.target:
            return False
        return True
    
    def run_scan(
        self,
        severity: Optional[List[str]] = None,
        scanners: Optional[List[str]] = None,
        timeout: int = 300
    ) -> Dict[str, Any]:
        """Execute Trivy scan"""
        
        if not self.validate_target():
            return {"error": "Invalid target", "success": False}
        
        # Build command based on scan type
        cmd = [
            "trivy",
            self.scan_type,
            self.target,
            "-f", "json",
            "-o", str(self.output_file),
            "--quiet"
        ]
        
        # Add scanners (vuln, misconfig, secret, license)
        if scanners:
            cmd.extend(["--scanners", ",".join(scanners)])
        else:
            # Default to all scanners
            cmd.extend(["--scanners", "vuln,misconfig,secret"])
        
        # Add severity filter
        if severity:
            cmd.extend(["--severity", ",".join(severity)])
        else:
            cmd.extend(["--severity", "CRITICAL,HIGH,MEDIUM"])
        
        try:
            # Execute scan
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True
            )
            
            stdout, stderr = process.communicate(timeout=timeout)
            
            # Parse results from output file
            findings = self._parse_results()
            
            return {
                "success": True,
                "scan_id": self.scan_id,
                "target": self.target,
                "scan_type": self.scan_type,
                "tool": "trivy",
                "findings_count": len(findings),
                "findings": findings,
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
                "error": "Trivy not found. Please install Trivy: https://github.com/aquasecurity/trivy",
                "success": False
            }
        except Exception as e:
            return {
                "error": str(e),
                "success": False,
                "scan_id": self.scan_id
            }
    
    def _parse_results(self) -> List[Dict]:
        """Parse Trivy JSON output"""
        findings = []
        
        if not self.output_file.exists():
            return findings
        
        try:
            with open(self.output_file, 'r') as f:
                data = json.load(f)
            
            # Process vulnerabilities
            results = data.get("Results", [])
            
            for result in results:
                target_path = result.get("Target", "unknown")
                
                # Parse vulnerabilities
                vulns = result.get("Vulnerabilities", [])
                for vuln in vulns:
                    finding = {
                        "type": "Vulnerability",
                        "id": vuln.get("VulnerabilityID", "unknown"),
                        "severity": vuln.get("Severity", "Unknown"),
                        "description": vuln.get("Description", "No description available"),
                        "impact": f"Package: {vuln.get('PkgName', 'unknown')}@{vuln.get('InstalledVersion', 'unknown')}",
                        "package": vuln.get("PkgName", "unknown"),
                        "version": vuln.get("InstalledVersion", "unknown"),
                        "fix_version": vuln.get("FixedVersion", "N/A"),
                        "cve": vuln.get("VulnerabilityID", ""),
                        "cvss_score": vuln.get("CVSS", {}).get("nvd", {}).get("V3Score", 0) if vuln.get("CVSS") else 0,
                        "references": vuln.get("References", []),
                        "primary_url": vuln.get("PrimaryURL", ""),
                        "target": target_path,
                        "class": vuln.get("Class", "os-pkg"),
                        "tool": "trivy"
                    }
                    findings.append(finding)
                
                # Parse misconfigurations
                misconfigs = result.get("Misconfigurations", [])
                for misconfig in misconfigs:
                    finding = {
                        "type": "Misconfiguration",
                        "id": misconfig.get("ID", "unknown"),
                        "severity": misconfig.get("Severity", "Unknown"),
                        "description": misconfig.get("Description", "No description available"),
                        "impact": f"Title: {misconfig.get('Title', 'unknown')}",
                        "title": misconfig.get("Title", ""),
                        "message": misconfig.get("Message", ""),
                        "resolution": misconfig.get("Resolution", ""),
                        "target": target_path,
                        "tool": "trivy"
                    }
                    findings.append(finding)
                
                # Parse secrets
                secrets = result.get("Secrets", [])
                for secret in secrets:
                    finding = {
                        "type": "Secret",
                        "id": secret.get("RuleID", "unknown"),
                        "severity": secret.get("Severity", "High"),
                        "description": f"Secret detected: {secret.get('Title', 'Unknown')}",
                        "impact": secret.get("Title", ""),
                        "target": target_path,
                        "start_line": secret.get("StartLine", 0),
                        "end_line": secret.get("EndLine", 0),
                        "tool": "trivy"
                    }
                    findings.append(finding)
                    
        except json.JSONDecodeError:
            pass
        except Exception as e:
            print(f"Error parsing Trivy results: {e}", file=sys.stderr)
        
        return findings
    
    def stream_scan(
        self,
        severity: Optional[List[str]] = None,
        scanners: Optional[List[str]] = None
    ):
        """Stream scan results in real-time (generator)"""
        
        if not self.validate_target():
            yield json.dumps({"error": "Invalid target format", "success": False})
            return
        
        cmd = [
            "trivy",
            self.scan_type,
            self.target,
            "-f", "json",
            "-o", str(self.output_file),
            "--quiet"
        ]
        
        if scanners:
            cmd.extend(["--scanners", ",".join(scanners)])
        else:
            cmd.extend(["--scanners", "vuln,misconfig,secret"])
        
        if severity:
            cmd.extend(["--severity", ",".join(severity)])
        else:
            cmd.extend(["--severity", "CRITICAL,HIGH,MEDIUM"])
        
        try:
            yield json.dumps({
                "type": "status",
                "message": f"Trivy {self.scan_type} scan started - comprehensive security analysis",
                "scan_id": self.scan_id,
                "target": self.target,
                "tool": "trivy"
            })
            
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1
            )
            
            stdout, _ = process.communicate()
            
            # Read and parse results from file
            if self.output_file.exists():
                try:
                    with open(self.output_file, 'r') as f:
                        data = json.load(f)
                    
                    results = data.get("Results", [])
                    for result in results:
                        target_path = result.get("Target", "unknown")
                        
                        # Yield vulnerabilities
                        for vuln in result.get("Vulnerabilities", []):
                            finding = {
                                "type": "finding",
                                "id": vuln.get("VulnerabilityID", "unknown"),
                                "title": f"{vuln.get('VulnerabilityID', 'CVE')}: {vuln.get('PkgName', 'package')}",
                                "severity": vuln.get("Severity", "Unknown"),
                                "host": self.target,
                                "matched_at": target_path,
                                "description": vuln.get("Description", "Vulnerability detected")[:200],
                                "package": vuln.get("PkgName", "unknown"),
                                "tool": "trivy"
                            }
                            yield json.dumps(finding)
                        
                        # Yield misconfigurations
                        for misconfig in result.get("Misconfigurations", []):
                            finding = {
                                "type": "finding",
                                "id": misconfig.get("ID", "unknown"),
                                "title": misconfig.get("Title", "Misconfiguration"),
                                "severity": misconfig.get("Severity", "Medium"),
                                "host": self.target,
                                "matched_at": target_path,
                                "description": misconfig.get("Description", "Configuration issue detected")[:200],
                                "category": "Misconfiguration",
                                "tool": "trivy"
                            }
                            yield json.dumps(finding)
                        
                        # Yield secrets
                        for secret in result.get("Secrets", []):
                            finding = {
                                "type": "finding",
                                "id": secret.get("RuleID", "unknown"),
                                "title": f"Secret: {secret.get('Title', 'Detected')}",
                                "severity": secret.get("Severity", "High"),
                                "host": self.target,
                                "matched_at": f"{target_path}:{secret.get('StartLine', 0)}",
                                "description": f"Sensitive data exposure detected: {secret.get('Title', '')}",
                                "category": "Secret Detection",
                                "tool": "trivy"
                            }
                            yield json.dumps(finding)
                            
                except json.JSONDecodeError:
                    pass
            
            yield json.dumps({
                "type": "complete",
                "success": True,
                "scan_id": self.scan_id,
                "tool": "trivy"
            })
            
        except Exception as e:
            yield json.dumps({
                "type": "error",
                "error": str(e),
                "tool": "trivy"
            })


def main():
    parser = argparse.ArgumentParser(description="Trivy Scanner for VAPTCopilot")
    parser.add_argument("target", help="Target container image, filesystem path, or repository")
    parser.add_argument("--scan-type", default="image", 
                       choices=["image", "fs", "repo", "sbom"],
                       help="Type of scan to perform")
    parser.add_argument("--severity", nargs="+", default=["CRITICAL", "HIGH", "MEDIUM"],
                       help="Severity levels to scan for")
    parser.add_argument("--scanners", nargs="+", default=["vuln", "misconfig", "secret"],
                       help="Scanners to enable: vuln, misconfig, secret, license")
    parser.add_argument("--timeout", type=int, default=300, help="Scan timeout (seconds)")
    parser.add_argument("--output", default="/tmp/scan-output", help="Output directory")
    parser.add_argument("--stream", action="store_true", help="Stream results in real-time")
    
    args = parser.parse_args()
    
    scanner = TrivyScanner(args.target, args.output, args.scan_type)
    
    if args.stream:
        for result in scanner.stream_scan(
            severity=args.severity,
            scanners=args.scanners
        ):
            print(result, flush=True)
    else:
        result = scanner.run_scan(
            severity=args.severity,
            scanners=args.scanners,
            timeout=args.timeout
        )
        print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
