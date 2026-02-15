#!/usr/bin/env python3
"""
Grype Scanner for VAPTCopilot
Container and filesystem vulnerability scanner wrapper
"""

import subprocess
import json
import sys
import os
import argparse
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Any, Optional


class GrypeScanner:
    """Grype vulnerability scanner wrapper"""
    
    def __init__(self, target: str, output_dir: str = "/tmp/scan-output"):
        self.target = target
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.results: List[Dict] = []
        self.scan_id = f"grype_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        self.output_file = self.output_dir / f"{self.scan_id}.json"
        
    def validate_target(self) -> bool:
        """Validate target (URL, image name, or directory path)"""
        if not self.target:
            return False
        # Allow URLs, container image names, or paths
        return True
    
    def run_scan(
        self,
        severity: Optional[List[str]] = None,
        scope: str = "squashed",
        timeout: int = 300
    ) -> Dict[str, Any]:
        """Execute Grype scan"""
        
        if not self.validate_target():
            return {"error": "Invalid target", "success": False}
        
        # Determine target type and build command
        cmd = [
            "grype",
            self.target,
            "-o", "json",
            "--scope", scope
        ]
        
        # Add severity filter if specified
        if severity:
            cmd.extend(["--fail-on-severity", ",".join(severity)])
        
        try:
            # Execute scan
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True
            )
            
            stdout, stderr = process.communicate(timeout=timeout)
            
            # Grype returns non-zero if vulnerabilities found above threshold
            # This is expected behavior
            
            # Parse results
            findings = self._parse_results(stdout)
            
            return {
                "success": True,
                "scan_id": self.scan_id,
                "target": self.target,
                "tool": "grype",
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
                "error": "Grype not found. Please install Grype: https://github.com/anchore/grype",
                "success": False
            }
        except Exception as e:
            return {
                "error": str(e),
                "success": False,
                "scan_id": self.scan_id
            }
    
    def _parse_results(self, output: str) -> List[Dict]:
        """Parse Grype JSON output"""
        findings = []
        
        try:
            data = json.loads(output)
            matches = data.get("matches", [])
            
            for match in matches:
                vulnerability = match.get("vulnerability", {})
                artifact = match.get("artifact", {})
                
                finding = {
                    "type": "Vulnerability",
                    "id": vulnerability.get("id", "unknown"),
                    "severity": vulnerability.get("severity", "Unknown").capitalize(),
                    "description": vulnerability.get("description", "No description available"),
                    "impact": f"Affected package: {artifact.get('name', 'unknown')}@{artifact.get('version', 'unknown')}",
                    "package": artifact.get("name", "unknown"),
                    "version": artifact.get("version", "unknown"),
                    "fix_version": vulnerability.get("fix", {}).get("versions", ["N/A"])[0] if vulnerability.get("fix", {}).get("versions") else "N/A",
                    "cve": vulnerability.get("id", ""),
                    "cvss_score": vulnerability.get("cvss", [{}])[0].get("metrics", {}).get("baseScore", 0) if vulnerability.get("cvss") else 0,
                    "related_vulnerabilities": [v.get("id") for v in match.get("relatedVulnerabilities", [])],
                    "locations": [l.get("path") for l in artifact.get("locations", [])],
                    "tool": "grype"
                }
                findings.append(finding)
                
        except json.JSONDecodeError:
            pass
        except Exception as e:
            print(f"Error parsing Grype results: {e}", file=sys.stderr)
        
        return findings
    
    def stream_scan(
        self,
        severity: Optional[List[str]] = None,
        scope: str = "squashed"
    ):
        """Stream scan results in real-time (generator)"""
        
        if not self.validate_target():
            yield json.dumps({"error": "Invalid target format", "success": False})
            return
        
        cmd = [
            "grype",
            self.target,
            "-o", "json",
            "--scope", scope
        ]
        
        if severity:
            cmd.extend(["--fail-on-severity", ",".join(severity)])
        
        try:
            yield json.dumps({
                "type": "status",
                "message": "Grype scan started - analyzing container/filesystem vulnerabilities",
                "scan_id": self.scan_id,
                "target": self.target,
                "tool": "grype"
            })
            
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1
            )
            
            stdout, _ = process.communicate()
            
            # Parse and yield findings
            try:
                data = json.loads(stdout)
                matches = data.get("matches", [])
                
                for match in matches:
                    vulnerability = match.get("vulnerability", {})
                    artifact = match.get("artifact", {})
                    
                    finding = {
                        "type": "finding",
                        "id": vulnerability.get("id", "unknown"),
                        "title": f"{vulnerability.get('id', 'CVE')}: {artifact.get('name', 'package')}",
                        "severity": vulnerability.get("severity", "Unknown").capitalize(),
                        "host": self.target,
                        "matched_at": artifact.get("locations", [{}])[0].get("path", "unknown"),
                        "description": vulnerability.get("description", "Vulnerability detected")[:200],
                        "package": artifact.get("name", "unknown"),
                        "version": artifact.get("version", "unknown"),
                        "tool": "grype"
                    }
                    yield json.dumps(finding)
                    
            except json.JSONDecodeError:
                pass
            
            yield json.dumps({
                "type": "complete",
                "success": True,
                "scan_id": self.scan_id,
                "tool": "grype"
            })
            
        except Exception as e:
            yield json.dumps({
                "type": "error",
                "error": str(e),
                "tool": "grype"
            })


def main():
    parser = argparse.ArgumentParser(description="Grype Scanner for VAPTCopilot")
    parser.add_argument("target", help="Target container image, filesystem path, or URL")
    parser.add_argument("--severity", nargs="+", default=["critical", "high", "medium"],
                       help="Severity levels to scan for")
    parser.add_argument("--scope", default="squashed", 
                       help="Scan scope: squashed, all-layers")
    parser.add_argument("--timeout", type=int, default=300, help="Scan timeout (seconds)")
    parser.add_argument("--output", default="/tmp/scan-output", help="Output directory")
    parser.add_argument("--stream", action="store_true", help="Stream results in real-time")
    
    args = parser.parse_args()
    
    scanner = GrypeScanner(args.target, args.output)
    
    if args.stream:
        for result in scanner.stream_scan(
            severity=args.severity,
            scope=args.scope
        ):
            print(result, flush=True)
    else:
        result = scanner.run_scan(
            severity=args.severity,
            scope=args.scope,
            timeout=args.timeout
        )
        print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
