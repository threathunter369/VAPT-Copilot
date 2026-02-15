#!/usr/bin/env python3
"""
Strix AI Scanner Wrapper for VAPTCopilot
"""

import subprocess
import json
import sys
import argparse

class StrixScanner:
    def __init__(self, target):
        self.target = target
        
    def run_scan(self, stream=False):
        # Strix: strix scan <target>
        cmd = ["strix", "scan", self.target, "--json"]
        
        try:
            if stream:
                return self._stream_cmd(cmd)
            else:
                result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
                try:
                    findings = json.loads(result.stdout)
                    return {"success": True, "findings": findings, "tool": "strix"}
                except:
                    return {"error": "Failed to parse Strix output", "success": False}
        except Exception as e:
            return {"error": str(e), "success": False}

    def _stream_cmd(self, cmd):
        process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        yield json.dumps({"type": "status", "message": "Strix security detection started", "tool": "strix"})
        if process.stdout is None:
            return
        for line in iter(process.stdout.readline, ''):
            if "found" in line.lower():
                yield json.dumps({"type": "finding", "tool": "strix", "description": line.strip()})
        process.wait()
        yield json.dumps({"type": "complete", "tool": "strix"})

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("target")
    parser.add_argument("--stream", action="store_true")
    args = parser.parse_args()
    scanner = StrixScanner(args.target)
    if args.stream:
        for res in scanner.run_scan(stream=True):
            print(res, flush=True)
    else:
        print(json.dumps(scanner.run_scan()))

if __name__ == "__main__":
    main()
