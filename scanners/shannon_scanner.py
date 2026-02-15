#!/usr/bin/env python3
"""
Shannon AI Scanner Wrapper for VAPTCopilot
"""

import subprocess
import json
import argparse

class ShannonScanner:
    def __init__(self, target):
        self.target = target
        
    def run_scan(self, stream=False):
        # Shannon usually runs via docker, but if we have its core as a CLI:
        cmd = ["python3", "/opt/shannon/main.py", "--url", self.target]
        
        try:
            if stream:
                return self._stream_cmd(cmd)
            else:
                result = subprocess.run(cmd, capture_output=True, text=True, timeout=900)
                return {"success": True, "output": result.stdout, "tool": "shannon"}
        except Exception as e:
            return {"error": str(e), "success": False}

    def _stream_cmd(self, cmd):
        process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        yield json.dumps({"type": "status", "message": "Shannon autonomous AI pentesting started", "tool": "shannon"})
        if process.stdout is None:
            return
        for line in iter(process.stdout.readline, ''):
            if "found" in line.lower() or "vuln" in line.lower():
                yield json.dumps({"type": "finding", "tool": "shannon", "description": line.strip()})
        process.wait()
        yield json.dumps({"type": "complete", "tool": "shannon"})

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("target")
    parser.add_argument("--stream", action="store_true")
    args = parser.parse_args()
    scanner = ShannonScanner(args.target)
    if args.stream:
        for res in scanner.run_scan(stream=True):
            print(res, flush=True)
    else:
        print(json.dumps(scanner.run_scan()))

if __name__ == "__main__":
    main()
