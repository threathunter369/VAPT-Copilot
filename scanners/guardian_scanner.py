#!/usr/bin/env python3
"""
Guardian CLI Scanner Wrapper for VAPTCopilot
"""

import subprocess
import json
import sys
import argparse
from datetime import datetime
from pathlib import Path

class GuardianScanner:
    def __init__(self, target, output_dir="/tmp/scan-output"):
        self.target = target
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        
    def run_scan(self, stream=False):
        # Guardian CLI: guardian scan <target>
        cmd = ["python3", "/opt/guardian/main.py", "scan", "--url", self.target, "--format", "json"]
        
        try:
            if stream:
                return self._stream_cmd(cmd)
            else:
                result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
                try:
                    findings = json.loads(result.stdout)
                    return {"success": True, "findings": findings, "tool": "guardian"}
                except:
                    return {"error": "Failed to parse Guardian output", "success": False}
        except Exception as e:
            return {"error": str(e), "success": False}

    def _stream_cmd(self, cmd):
        process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        yield json.dumps({"type": "status", "message": "Guardian CLI scan started", "tool": "guardian"})
        if process.stdout is None:
            return
        for line in iter(process.stdout.readline, ''):
            if "[+]" in line or "Finding" in line:
                yield json.dumps({"type": "finding", "tool": "guardian", "description": line.strip()})
        process.wait()
        yield json.dumps({"type": "complete", "tool": "guardian"})

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("target")
    parser.add_argument("--stream", action="store_true")
    args = parser.parse_args()
    scanner = GuardianScanner(args.target)
    if args.stream:
        for res in scanner.run_scan(stream=True):
            print(res, flush=True)
    else:
        print(json.dumps(scanner.run_scan()))

if __name__ == "__main__":
    main()
