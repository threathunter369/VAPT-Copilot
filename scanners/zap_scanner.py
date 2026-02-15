#!/usr/bin/env python3
"""
OWASP ZAP Scanner for VAPTCopilot
Executes comprehensive web application security scans using ZAP API
"""

import json
import sys
import os
import re
import argparse
import time
import requests
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Any, Optional
from urllib.parse import urlparse


class ZAPScanner:
    """OWASP ZAP scanner wrapper"""
    
    def __init__(
        self,
        target: str,
        zap_url: str = "http://localhost:8080",
        api_key: Optional[str] = None,
        output_dir: str = "/tmp/scan-output"
    ):
        self.target = target
        self.zap_url = zap_url.rstrip('/')
        self.api_key = api_key
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.scan_id = f"zap_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        self.output_file = self.output_dir / f"{self.scan_id}.json"
        self.session_name = f"vapt_session_{self.scan_id}"
        
    def validate_target(self) -> bool:
        """Validate target URL"""
        url_pattern = re.compile(
            r'^https?://'
            r'(?:(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+[A-Z]{2,6}\.?|'
            r'localhost|'
            r'\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})'
            r'(?::\d+)?'
            r'(?:/?|[/?]\S+)$', re.IGNORECASE
        )
        return bool(url_pattern.match(self.target.strip()))
    
    def _zap_api_call(
        self,
        endpoint: str,
        params: Optional[Dict] = None,
        method: str = "GET"
    ) -> Dict:
        """Make ZAP API call"""
        url = f"{self.zap_url}/JSON/{endpoint}"
        
        if params is None:
            params = {}
        
        if self.api_key:
            params["apikey"] = self.api_key
        
        try:
            if method == "GET":
                response = requests.get(url, params=params, timeout=30)
            else:
                response = requests.post(url, data=params, timeout=30)
            
            response.raise_for_status()
            return response.json()
        except requests.exceptions.ConnectionError:
            return {"error": "Cannot connect to ZAP. Is ZAP running?"}
        except requests.exceptions.Timeout:
            return {"error": "ZAP API timeout"}
        except Exception as e:
            return {"error": str(e)}
    
    def start_zap_daemon(self) -> bool:
        """Start ZAP in daemon mode if not running"""
        try:
            # Check if ZAP is running
            response = requests.get(f"{self.zap_url}/JSON/core/view/version", timeout=5)
            if response.status_code == 200:
                return True
        except:
            pass
        
        # Try to start ZAP
        try:
            zap_path = os.environ.get("ZAP_PATH", "/usr/share/zaproxy/zap.sh")
            cmd = [
                zap_path,
                "-daemon",
                "-host", "0.0.0.0",
                "-port", "8080",
                "-config", "api.disablekey=true",
                "-config", "scanner.scanOnlyInScope=true"
            ]
            
            subprocess.Popen(
                cmd,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                start_new_session=True
            )
            
            # Wait for ZAP to start
            for _ in range(30):
                try:
                    response = requests.get(
                        f"{self.zap_url}/JSON/core/view/version",
                        timeout=5
                    )
                    if response.status_code == 200:
                        time.sleep(2)  # Give it a moment to fully initialize
                        return True
                except:
                    pass
                time.sleep(1)
            
            return False
        except Exception as e:
            print(f"Failed to start ZAP: {e}", file=sys.stderr)
            return False
    
    def new_session(self) -> bool:
        """Create a new ZAP session"""
        result = self._zap_api_call(
            "core/action/newSession",
            {"name": self.session_name, "overwrite": "true"}
        )
        return "Result" in result and result["Result"] == "OK"
    
    def access_target(self, auth_cookies: Optional[str] = None) -> bool:
        """Access target URL through ZAP proxy"""
        headers = {}
        if auth_cookies:
            headers["Cookie"] = auth_cookies
        
        try:
            # Make request through ZAP proxy
            proxies = {
                "http": self.zap_url.replace("http://", "http://").replace("https://", "http://"),
                "https": self.zap_url.replace("http://", "http://").replace("https://", "http://")
            }
            
            response = requests.get(
                self.target,
                headers=headers,
                proxies=proxies,
                timeout=30,
                verify=False
            )
            return response.status_code < 500
        except Exception as e:
            print(f"Error accessing target: {e}", file=sys.stderr)
            return False
    
    def spider_scan(self, max_children: int = 100) -> Dict:
        """Run spider scan to discover URLs"""
        # Start spider
        result = self._zap_api_call(
            "spider/action/scan",
            {"url": self.target, "maxChildren": str(max_children)},
            "POST"
        )
        
        if "scan" not in result:
            return {"error": "Failed to start spider scan", "result": result}
        
        scan_id = result["scan"]
        
        # Wait for spider to complete
        while True:
            status = self._zap_api_call(
                "spider/view/status",
                {"scanId": scan_id}
            )
            
            if "status" in status:
                progress = int(status["status"])
                yield {
                    "type": "progress",
                    "tool": "zap_spider",
                    "progress": progress,
                    "message": f"Spidering: {progress}%"
                }
                
                if progress >= 100:
                    break
            
            time.sleep(1)
        
        # Get spider results
        urls = self._zap_api_call("spider/view/allUrls")
        return {
            "type": "complete",
            "tool": "zap_spider",
            "urls_found": len(urls.get("urls", [])),
            "urls": urls.get("urls", [])[:50]  # Limit to 50 URLs
        }
    
    def active_scan(
        self,
        scan_policy: Optional[str] = None,
        auth_cookies: Optional[str] = None
    ):
        """Run active vulnerability scan (generator for streaming)"""
        
        yield {
            "type": "status",
            "tool": "zap_active",
            "message": "Starting active scan",
            "target": self.target
        }
        
        # Include target in scope
        parsed = urlparse(self.target)
        scope = f"{parsed.scheme}://{parsed.netlocation}/*"
        
        self._zap_api_call(
            "core/action/includeInContext",
            {"contextName": "Default Context", "regex": scope},
            "POST"
        )
        
        # Start active scan
        params = {"url": self.target}
        if scan_policy:
            params["scanPolicyName"] = scan_policy
        
        result = self._zap_api_call(
            "ascan/action/scan",
            params,
            "POST"
        )
        
        if "scan" not in result:
            yield {
                "type": "error",
                "tool": "zap_active",
                "error": "Failed to start active scan",
                "details": result
            }
            return
        
        scan_id = result["scan"]
        
        # Monitor scan progress
        last_alert_count = 0
        while True:
            status = self._zap_api_call(
                "ascan/view/status",
                {"scanId": scan_id}
            )
            
            if "status" in status:
                progress = int(status["status"])
                
                # Get current alerts
                alerts = self._zap_api_call("core/view/alerts")
                current_alerts = alerts.get("alerts", [])
                new_alerts = current_alerts[last_alert_count:]
                
                for alert in new_alerts:
                    finding = self._format_alert(alert)
                    yield {
                        "type": "finding",
                        "tool": "zap_active",
                        **finding
                    }
                
                last_alert_count = len(current_alerts)
                
                yield {
                    "type": "progress",
                    "tool": "zap_active",
                    "progress": progress,
                    "message": f"Active scanning: {progress}%",
                    "findings_so_far": last_alert_count
                }
                
                if progress >= 100:
                    break
            
            time.sleep(2)
        
        # Final results
        final_alerts = self._zap_api_call("core/view/alerts")
        findings = [self._format_alert(a) for a in final_alerts.get("alerts", [])]
        
        yield {
            "type": "complete",
            "tool": "zap_active",
            "success": True,
            "findings_count": len(findings),
            "findings": findings
        }
    
    def _format_alert(self, alert: Dict) -> Dict:
        """Format ZAP alert to standardized finding format"""
        risk_map = {
            "0": "Informational",
            "1": "Low",
            "2": "Medium",
            "3": "High"
        }
        
        severity = risk_map.get(str(alert.get("risk", "0")), "Low")
        
        return {
            "id": alert.get("pluginId", "unknown"),
            "type": alert.get("name", "Unknown Issue"),
            "severity": severity,
            "description": alert.get("description", ""),
            "impact": alert.get("riskdesc", ""),
            "solution": alert.get("solution", ""),
            "reference": alert.get("reference", ""),
            "url": alert.get("url", ""),
            "method": alert.get("method", ""),
            "param": alert.get("param", ""),
            "attack": alert.get("attack", ""),
            "evidence": alert.get("evidence", ""),
            "cweid": alert.get("cweid", ""),
            "wascid": alert.get("wascid", "")
        }
    
    def run_full_scan(
        self,
        auth_cookies: Optional[str] = None,
        scan_policy: Optional[str] = None,
        max_children: int = 100
    ):
        """Run complete ZAP scan (spider + active) - generator for streaming"""
        
        # Check ZAP availability
        if not self.start_zap_daemon():
            yield json.dumps({
                "type": "error",
                "error": "ZAP is not running and could not be started"
            })
            return
        
        # Create new session
        self.new_session()
        
        yield json.dumps({
            "type": "status",
            "message": "ZAP initialized, starting spider scan",
            "scan_id": self.scan_id,
            "target": self.target
        })
        
        # Run spider
        for spider_result in self.spider_scan(max_children):
            yield json.dumps(spider_result)
        
        yield json.dumps({
            "type": "status",
            "message": "Spider complete, starting active scan"
        })
        
        # Run active scan
        for active_result in self.active_scan(scan_policy, auth_cookies):
            yield json.dumps(active_result)
        
        # Save results to file
        final_result = {
            "success": True,
            "scan_id": self.scan_id,
            "target": self.target,
            "scan_time": datetime.now().isoformat()
        }
        
        with open(self.output_file, 'w') as f:
            json.dump(final_result, f, indent=2)
        
        yield json.dumps({
            "type": "complete",
            "success": True,
            "scan_id": self.scan_id,
            "output_file": str(self.output_file)
        })
    
    def api_security_scan(
        self,
        openapi_file: str,
        auth_cookies: Optional[str] = None,
        auth_headers: Optional[Dict[str, str]] = None
    ):
        """Scan API using OpenAPI/Swagger specification"""
        
        yield json.dumps({
            "type": "status",
            "message": "Starting API security scan",
            "scan_id": self.scan_id
        })
        
        # Import OpenAPI definition
        result = self._zap_api_call(
            "openapi/action/importFile",
            {"file": openapi_file},
            "POST"
        )
        
        if "Result" not in result or result["Result"] != "OK":
            yield json.dumps({
                "type": "error",
                "error": "Failed to import OpenAPI file",
                "details": result
            })
            return
        
        yield json.dumps({
            "type": "status",
            "message": "OpenAPI imported, starting API security tests"
        })
        
        # Run active scan on API endpoints
        for result in self.active_scan(auth_cookies=auth_cookies):
            yield json.dumps(result)


def main():
    parser = argparse.ArgumentParser(description="OWASP ZAP Scanner for VAPTCopilot")
    parser.add_argument("target", help="Target URL to scan")
    parser.add_argument("--zap-url", default="http://localhost:8080", help="ZAP API URL")
    parser.add_argument("--api-key", help="ZAP API key")
    parser.add_argument("--output", default="/tmp/scan-output", help="Output directory")
    parser.add_argument("--cookies", help="Authentication cookies")
    parser.add_argument("--openapi", help="OpenAPI/Swagger file for API scanning")
    parser.add_argument("--policy", help="Scan policy name")
    parser.add_argument("--max-children", type=int, default=100, help="Max URLs to spider")
    
    args = parser.parse_args()
    
    scanner = ZAPScanner(args.target, args.zap_url, args.api_key, args.output)
    
    if args.openapi:
        # API security scan
        for result in scanner.api_security_scan(args.openapi, args.cookies):
            print(result, flush=True)
    else:
        # Full web application scan
        for result in scanner.run_full_scan(
            auth_cookies=args.cookies,
            scan_policy=args.policy,
            max_children=args.max_children
        ):
            print(result, flush=True)


if __name__ == "__main__":
    main()
