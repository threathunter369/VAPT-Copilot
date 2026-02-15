#!/usr/bin/env python3
"""
HexStrike AI Scanner Wrapper for VAPTCopilot
Standardizes findings from HexStrike AI framework
"""

import subprocess
import json
import sys
import os
import argparse
from datetime import datetime
from pathlib import Path

class HexStrikeScanner:
    def __init__(self, target, output_dir="/tmp/scan-output"):
        self.target = target
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.scan_id = f"hexstrike_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        
    def run_scan(self, stream=False):
        # HexStrike AI usually takes a target and runs its agents
        # Since HexStrike is an MCP server / multi-agent framework, 
        # we call its main entry point (assuming hexstrike command or main.py)
        
        cmd = ["python3", "/opt/hexstrike/main.py", "--target", self.target, "--json"]
        
        try:
            if stream:
                return self._stream_cmd(cmd)
            else:
                result = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
                if result.returncode != 0:
                    return {"error": result.stderr or "Scan failed", "success": False}
                
                try:
                    findings = json.loads(result.stdout)
                    return {
                        "success": True,
                        "scan_id": self.scan_id,
                        "findings": findings,
                        "tool": "hexstrike"
                    }
                except json.JSONDecodeError:
                    return {"error": "Failed to parse HexStrike output", "success": False, "raw": result.stdout}
        except Exception as e:
            return {"error": str(e), "success": False}

    def _stream_cmd(self, cmd):
        process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, bufsize=1)
        
        yield json.dumps({"type": "status", "message": "HexStrike AI analysis started", "tool": "hexstrike"})
        
        if process.stdout is None:
            yield json.dumps({"type": "error", "message": "Failed to capture stdout", "tool": "hexstrike"})
            return

        for line in iter(process.stdout.readline, ''):
            clean_line = line.strip()
            if clean_line:
                try:
                    data = json.loads(clean_line)
                    if isinstance(data, dict) and "vulnerability" in data:
                        yield json.dumps({
                            "type": "finding",
                            "tool": "hexstrike",
                            "severity": data.get("severity", "Medium"),
                            "title": data.get("vulnerability", "HexStrike Finding"),
                            "description": data.get("description", ""),
                            "impact": data.get("impact", "")
                        })
                except json.JSONDecodeError:
                    if "Analyzing" in clean_line or "Found" in clean_line:
                        yield json.dumps({"type": "status", "message": clean_line, "tool": "hexstrike"})
        
        process.wait()
        yield json.dumps({"type": "complete", "success": process.returncode == 0, "tool": "hexstrike"})

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("target")
    parser.add_argument("--stream", action="store_true")
    args = parser.parse_args()
    
    scanner = HexStrikeScanner(args.target)
    if args.stream:
        for res in scanner.run_scan(stream=True):
            print(res, flush=True)
    else:
        print(json.dumps(scanner.run_scan()))

if __name__ == "__main__":
    main()
