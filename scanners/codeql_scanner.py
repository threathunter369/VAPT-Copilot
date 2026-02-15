#!/usr/bin/env python3
"""
CodeQL Scanner for VAPTCopilot
Deep semantic code analysis for security vulnerabilities
"""

import subprocess
import json
import sys
import os
import argparse
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Any, Optional
import tempfile
import shutil


class CodeQLScanner:
    """CodeQL semantic code analysis scanner wrapper"""
    
    def __init__(self, target: str, output_dir: str = "/tmp/scan-output", language: str = "javascript"):
        self.target = target
        self.language = language
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.results: List[Dict] = []
        self.scan_id = f"codeql_{language}_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        self.db_dir = Path("/opt/codeql-databases") / self.scan_id
        self.output_file = self.output_dir / f"{self.scan_id}.sarif"
        
    def validate_target(self) -> bool:
        """Validate target (directory path with source code)"""
        if not self.target:
            return False
        return True
    
    def _create_database(self) -> bool:
        """Create CodeQL database for analysis"""
        try:
            self.db_dir.mkdir(parents=True, exist_ok=True)
            
            cmd = [
                "codeql", "database", "create",
                str(self.db_dir),
                "--language", self.language,
                "--source-root", self.target,
                "--overwrite"
            ]
            
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True
            )
            
            stdout, stderr = process.communicate(timeout=600)
            
            if process.returncode != 0:
                print(f"Database creation warning: {stderr}", file=sys.stderr)
                # Continue anyway as CodeQL might still work
            
            return True
            
        except Exception as e:
            print(f"Error creating CodeQL database: {e}", file=sys.stderr)
            return False
    
    def run_scan(
        self,
        queries: Optional[List[str]] = None,
        severity: Optional[List[str]] = None,
        timeout: int = 600
    ) -> Dict[str, Any]:
        """Execute CodeQL analysis"""
        
        if not self.validate_target():
            return {"error": "Invalid target", "success": False}
        
        try:
            # Create database
            db_created = self._create_database()
            
            if not db_created:
                return {
                    "success": False,
                    "error": "Failed to create CodeQL database",
                    "scan_id": self.scan_id
                }
            
            # Run analysis
            cmd = [
                "codeql", "database", "analyze",
                str(self.db_dir),
                "--format", "sarif-latest",
                "--output", str(self.output_file),
                "--sarif-add-snippets"
            ]
            
            # Use security queries
            if queries:
                for query in queries:
                    cmd.extend(["--queries", query])
            else:
                # Default to security queries
                cmd.append("security-extended")
            
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True
            )
            
            stdout, stderr = process.communicate(timeout=timeout)
            
            # Parse results
            findings = self._parse_results()
            
            # Filter by severity if specified
            if severity:
                findings = [f for f in findings if f.get("severity", "").lower() in [s.lower() for s in severity]]
            
            return {
                "success": True,
                "scan_id": self.scan_id,
                "target": self.target,
                "language": self.language,
                "tool": "codeql",
                "findings_count": len(findings),
                "findings": findings,
                "database_created": db_created,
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
                "error": "CodeQL not found. Please install CodeQL CLI: https://github.com/github/codeql-cli-binaries",
                "success": False
            }
        except Exception as e:
            return {
                "error": str(e),
                "success": False,
                "scan_id": self.scan_id
            }
    
    def _parse_results(self) -> List[Dict]:
        """Parse CodeQL SARIF output"""
        findings = []
        
        if not self.output_file.exists():
            return findings
        
        try:
            with open(self.output_file, 'r') as f:
                data = json.load(f)
            
            runs = data.get("runs", [])
            
            for run in runs:
                tool_info = run.get("tool", {}).get("driver", {})
                tool_name = tool_info.get("name", "CodeQL")
                
                results = run.get("results", [])
                
                for result in results:
                    rule_id = result.get("ruleId", "unknown")
                    message = result.get("message", {}).get("text", "No description available")
                    
                    # Get locations
                    locations = result.get("locations", [])
                    if not locations:
                        continue
                    
                    physical_location = locations[0].get("physicalLocation", {})
                    artifact = physical_location.get("artifactLocation", {})
                    region = physical_location.get("region", {})
                    
                    file_path = artifact.get("uri", "unknown")
                    start_line = region.get("startLine", 0)
                    start_col = region.get("startColumn", 0)
                    end_line = region.get("endLine", 0)
                    end_col = region.get("endColumn", 0)
                    
                    # Get snippet
                    snippet = ""
                    context_region = physical_location.get("contextRegion", {})
                    if context_region:
                        snippet = context_region.get("snippet", {}).get("text", "")
                    else:
                        snippet = region.get("snippet", {}).get("text", "")
                    
                    # Map severity
                    severity = "Medium"  # Default
                    properties = result.get("properties", {})
                    if properties:
                        tags = properties.get("tags", [])
                        if "security-severity-critical" in tags:
                            severity = "Critical"
                        elif "security-severity-high" in tags:
                            severity = "High"
                        elif "security-severity-medium" in tags:
                            severity = "Medium"
                        elif "security-severity-low" in tags:
                            severity = "Low"
                    
                    # Extract CWE from rule ID or tags
                    cwe_list = []
                    for tag in tags if properties else []:
                        if tag.startswith("cwe-"):
                            cwe_list.append(tag.upper().replace("CWE-", "CWE-"))
                    
                    finding = {
                        "type": "Code Vulnerability",
                        "id": rule_id,
                        "severity": severity,
                        "description": message,
                        "impact": f"Semantic analysis detected potential security issue in {file_path}",
                        "file": file_path,
                        "line": start_line,
                        "column": start_col,
                        "end_line": end_line,
                        "end_column": end_col,
                        "snippet": snippet[:500] if snippet else "",
                        "cwe": cwe_list,
                        "tags": tags if properties else [],
                        "tool": "codeql",
                        "language": self.language
                    }
                    findings.append(finding)
                
        except json.JSONDecodeError:
            pass
        except Exception as e:
            print(f"Error parsing CodeQL results: {e}", file=sys.stderr)
        
        return findings
    
    def stream_scan(
        self,
        queries: Optional[List[str]] = None,
        severity: Optional[List[str]] = None
    ):
        """Stream scan results in real-time (generator)"""
        
        if not self.validate_target():
            yield json.dumps({"error": "Invalid target format", "success": False})
            return
        
        try:
            yield json.dumps({
                "type": "status",
                "message": f"CodeQL analysis started - creating database for {self.language}",
                "scan_id": self.scan_id,
                "target": self.target,
                "tool": "codeql"
            })
            
            # Create database
            db_created = self._create_database()
            
            if not db_created:
                yield json.dumps({
                    "type": "error",
                    "error": "Failed to create CodeQL database",
                    "scan_id": self.scan_id
                })
                return
            
            yield json.dumps({
                "type": "status",
                "message": "CodeQL database created - running semantic analysis",
                "scan_id": self.scan_id,
                "tool": "codeql"
            })
            
            # Run analysis
            cmd = [
                "codeql", "database", "analyze",
                str(self.db_dir),
                "--format", "sarif-latest",
                "--output", str(self.output_file),
                "--sarif-add-snippets"
            ]
            
            if queries:
                for query in queries:
                    cmd.extend(["--queries", query])
            else:
                cmd.append("security-extended")
            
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
                    
                    for run in data.get("runs", []):
                        for result in run.get("results", []):
                            rule_id = result.get("ruleId", "unknown")
                            message = result.get("message", {}).get("text", "")[:150]
                            
                            locations = result.get("locations", [])
                            if not locations:
                                continue
                            
                            physical_location = locations[0].get("physicalLocation", {})
                            artifact = physical_location.get("artifactLocation", {})
                            region = physical_location.get("region", {})
                            
                            file_path = artifact.get("uri", "unknown")
                            start_line = region.get("startLine", 0)
                            
                            # Map severity
                            severity = "Medium"
                            properties = result.get("properties", {})
                            if properties:
                                tags = properties.get("tags", [])
                                if "security-severity-critical" in tags:
                                    severity = "Critical"
                                elif "security-severity-high" in tags:
                                    severity = "High"
                                elif "security-severity-medium" in tags:
                                    severity = "Medium"
                                elif "security-severity-low" in tags:
                                    severity = "Low"
                            
                            finding = {
                                "type": "finding",
                                "id": rule_id,
                                "title": rule_id.replace("-", " ").title(),
                                "severity": severity,
                                "host": self.target,
                                "matched_at": f"{file_path}:{start_line}",
                                "description": message if message else "Semantic vulnerability detected",
                                "file": file_path,
                                "line": start_line,
                                "category": "Semantic Analysis",
                                "tool": "codeql"
                            }
                            yield json.dumps(finding)
                            
                except json.JSONDecodeError:
                    pass
            
            yield json.dumps({
                "type": "complete",
                "success": True,
                "scan_id": self.scan_id,
                "tool": "codeql"
            })
            
        except Exception as e:
            yield json.dumps({
                "type": "error",
                "error": str(e),
                "tool": "codeql"
            })


def main():
    parser = argparse.ArgumentParser(description="CodeQL Scanner for VAPTCopilot")
    parser.add_argument("target", help="Target directory with source code")
    parser.add_argument("--language", default="javascript",
                       choices=["javascript", "python", "java", "go", "csharp", "cpp", "ruby"],
                       help="Programming language of the target")
    parser.add_argument("--queries", nargs="+", 
                       help="CodeQL query packs to run (e.g., security-extended, security-and-quality)")
    parser.add_argument("--severity", nargs="+", default=["Critical", "High", "Medium"],
                       help="Severity levels to include")
    parser.add_argument("--timeout", type=int, default=600, help="Scan timeout (seconds)")
    parser.add_argument("--output", default="/tmp/scan-output", help="Output directory")
    parser.add_argument("--stream", action="store_true", help="Stream results in real-time")
    
    args = parser.parse_args()
    
    scanner = CodeQLScanner(args.target, args.output, args.language)
    
    if args.stream:
        for result in scanner.stream_scan(
            queries=args.queries,
            severity=args.severity
        ):
            print(result, flush=True)
    else:
        result = scanner.run_scan(
            queries=args.queries,
            severity=args.severity,
            timeout=args.timeout
        )
        print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
