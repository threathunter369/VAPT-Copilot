#!/usr/bin/env python3
"""
Semgrep Scanner for VAPTCopilot
Static analysis security scanner for code
"""

import subprocess
import json
import sys
import os
import argparse
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Any, Optional


class SemgrepScanner:
    """Semgrep static analysis scanner wrapper"""
    
    def __init__(self, target: str, output_dir: str = "/tmp/scan-output"):
        self.target = target
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.results: List[Dict] = []
        self.scan_id = f"semgrep_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        self.output_file = self.output_dir / f"{self.scan_id}.json"
        
    def validate_target(self) -> bool:
        """Validate target (directory path or file)"""
        if not self.target:
            return False
        return True
    
    def run_scan(
        self,
        config: Optional[List[str]] = None,
        severity: Optional[List[str]] = None,
        timeout: int = 300,
        exclude_patterns: Optional[List[str]] = None
    ) -> Dict[str, Any]:
        """Execute Semgrep scan"""
        
        if not self.validate_target():
            return {"error": "Invalid target", "success": False}
        
        cmd = [
            "semgrep",
            "--config=auto",
            "--json",
            "--output", str(self.output_file),
            self.target
        ]
        
        # Add custom configs if specified
        if config:
            cmd = ["semgrep"] + [f"--config={c}" for c in config] + ["--json", "--output", str(self.output_file), self.target]
        
        # Add severity filter
        if severity:
            severity_str = ",".join([s.lower() for s in severity])
            cmd.extend(["--severity", severity_str])
        
        # Add exclude patterns
        if exclude_patterns:
            for pattern in exclude_patterns:
                cmd.extend(["--exclude", pattern])
        
        # Add additional options for better coverage
        cmd.extend([
            "--time",
            "--timeout", "300",
            "--max-target-bytes", "5000000"
        ])
        
        try:
            # Execute scan
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True
            )
            
            stdout, stderr = process.communicate(timeout=timeout)
            
            # Parse results
            findings = self._parse_results()
            
            return {
                "success": True,
                "scan_id": self.scan_id,
                "target": self.target,
                "tool": "semgrep",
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
                "error": "Semgrep not found. Please install Semgrep: https://semgrep.dev/docs/getting-started/",
                "success": False
            }
        except Exception as e:
            return {
                "error": str(e),
                "success": False,
                "scan_id": self.scan_id
            }
    
    def _parse_results(self) -> List[Dict]:
        """Parse Semgrep JSON output"""
        findings = []
        
        if not self.output_file.exists():
            return findings
        
        try:
            with open(self.output_file, 'r') as f:
                data = json.load(f)
            
            results = data.get("results", [])
            errors = data.get("errors", [])
            
            for result in results:
                check_id = result.get("check_id", "unknown")
                path = result.get("path", "unknown")
                start = result.get("start", {})
                end = result.get("end", {})
                extra = result.get("extra", {})
                
                # Map semgrep severity to standard severity
                semgrep_severity = extra.get("severity", "WARNING").upper()
                severity_map = {
                    "ERROR": "Critical",
                    "WARNING": "High",
                    "INFO": "Medium"
                }
                severity = severity_map.get(semgrep_severity, "Medium")
                
                finding = {
                    "type": "Code Vulnerability",
                    "id": check_id.replace("-", "_").upper(),
                    "severity": severity,
                    "description": extra.get("message", "No description available"),
                    "impact": extra.get("metadata", {}).get("impact", "Code security issue detected"),
                    "file": path,
                    "line": start.get("line", 0),
                    "column": start.get("col", 0),
                    "end_line": end.get("line", 0),
                    "end_column": end.get("col", 0),
                    "lines": extra.get("lines", ""),
                    "rule_url": extra.get("metadata", {}).get("source", ""),
                    "cwe": extra.get("metadata", {}).get("cwe", []),
                    "owasp": extra.get("metadata", {}).get("owasp", []),
                    "references": extra.get("metadata", {}).get("references", []),
                    "fix": extra.get("fix", ""),
                    "language": result.get("extra", {}).get("engine_kind", "") if isinstance(result.get("extra", {}).get("engine_kind"), str) else "",
                    "tool": "semgrep"
                }
                findings.append(finding)
                
        except json.JSONDecodeError:
            pass
        except Exception as e:
            print(f"Error parsing Semgrep results: {e}", file=sys.stderr)
        
        return findings
    
    def stream_scan(
        self,
        config: Optional[List[str]] = None,
        severity: Optional[List[str]] = None
    ):
        """Stream scan results in real-time (generator)"""
        
        if not self.validate_target():
            yield json.dumps({"error": "Invalid target format", "success": False})
            return
        
        cmd = [
            "semgrep",
            "--config=auto",
            "--json",
            "--output", str(self.output_file),
            self.target
        ]
        
        if config:
            cmd = ["semgrep"] + [f"--config={c}" for c in config] + ["--json", "--output", str(self.output_file), self.target]
        
        if severity:
            severity_str = ",".join([s.lower() for s in severity])
            cmd.extend(["--severity", severity_str])
        
        cmd.extend([
            "--time",
            "--timeout", "300",
            "--max-target-bytes", "5000000"
        ])
        
        try:
            yield json.dumps({
                "type": "status",
                "message": "Semgrep static analysis started - scanning code for vulnerabilities",
                "scan_id": self.scan_id,
                "target": self.target,
                "tool": "semgrep"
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
                    
                    results = data.get("results", [])
                    
                    for result in results:
                        check_id = result.get("check_id", "unknown")
                        path = result.get("path", "unknown")
                        start = result.get("start", {})
                        extra = result.get("extra", {})
                        
                        semgrep_severity = extra.get("severity", "WARNING").upper()
                        severity_map = {
                            "ERROR": "Critical",
                            "WARNING": "High",
                            "INFO": "Medium"
                        }
                        severity = severity_map.get(semgrep_severity, "Medium")
                        
                        finding = {
                            "type": "finding",
                            "id": check_id.replace("-", "_").upper(),
                            "title": check_id.split(".")[-1].replace("-", " ").title(),
                            "severity": severity,
                            "host": self.target,
                            "matched_at": f"{path}:{start.get('line', 0)}",
                            "description": extra.get("message", "Code vulnerability detected")[:200],
                            "file": path,
                            "line": start.get("line", 0),
                            "category": "Static Analysis",
                            "tool": "semgrep"
                        }
                        yield json.dumps(finding)
                        
                except json.JSONDecodeError:
                    pass
            
            yield json.dumps({
                "type": "complete",
                "success": True,
                "scan_id": self.scan_id,
                "tool": "semgrep"
            })
            
        except Exception as e:
            yield json.dumps({
                "type": "error",
                "error": str(e),
                "tool": "semgrep"
            })


def main():
    parser = argparse.ArgumentParser(description="Semgrep Scanner for VAPTCopilot")
    parser.add_argument("target", help="Target directory or file to scan")
    parser.add_argument("--config", nargs="+", help="Semgrep config (e.g., p/owasp-top-ten, p/ci)")
    parser.add_argument("--severity", nargs="+", default=["ERROR", "WARNING"],
                       help="Severity levels: ERROR, WARNING, INFO")
    parser.add_argument("--timeout", type=int, default=300, help="Scan timeout (seconds)")
    parser.add_argument("--output", default="/tmp/scan-output", help="Output directory")
    parser.add_argument("--stream", action="store_true", help="Stream results in real-time")
    parser.add_argument("--exclude", nargs="+", help="Patterns to exclude from scanning")
    
    args = parser.parse_args()
    
    scanner = SemgrepScanner(args.target, args.output)
    
    if args.stream:
        for result in scanner.stream_scan(
            config=args.config,
            severity=args.severity
        ):
            print(result, flush=True)
    else:
        result = scanner.run_scan(
            config=args.config,
            severity=args.severity,
            timeout=args.timeout,
            exclude_patterns=args.exclude
        )
        print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
