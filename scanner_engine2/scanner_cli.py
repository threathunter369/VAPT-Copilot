#!/usr/bin/env python3
"""
Command-line interface for the Security Scanner Engine
"""

import asyncio
import argparse
import json
import sys
from pathlib import Path
from security_scanner_engine import ComprehensiveSecurityScanner


def parse_arguments():
    """Parse command-line arguments"""
    parser = argparse.ArgumentParser(
        description='Comprehensive Security Scanner - Detect vulnerabilities, misconfigurations, and exposed secrets',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Scan a directory
  python3 scanner_cli.py --directory ./src
  
  # Scan specific files
  python3 scanner_cli.py --files app.py config.yaml
  
  # Scan a web application
  python3 scanner_cli.py --url https://example.com
  
  # Scan with minimum severity threshold
  python3 scanner_cli.py --directory ./src --min-severity HIGH
  
  # Disable AI analysis for faster scanning
  python3 scanner_cli.py --directory ./src --no-ai
  
  # Output to custom file
  python3 scanner_cli.py --directory ./src --output custom_report.json
        """
    )
    
    # Input targets
    input_group = parser.add_argument_group('Input Targets')
    input_group.add_argument('-f', '--files', nargs='+', help='Files to scan')
    input_group.add_argument('-d', '--directory', help='Directory to scan recursively')
    input_group.add_argument('-u', '--url', help='Web application URL to scan')
    input_group.add_argument('--api-base', help='API base URL for endpoint scanning')
    input_group.add_argument('--api-endpoints', help='JSON file containing API endpoints')
    
    # Scan options
    scan_group = parser.add_argument_group('Scan Options')
    scan_group.add_argument('--extensions', help='Comma-separated file extensions to scan (e.g., .py,.js,.java)')
    scan_group.add_argument('--exclude', help='Comma-separated directories to exclude')
    scan_group.add_argument('--no-ai', action='store_true', help='Disable AI-powered analysis')
    scan_group.add_argument('--no-nuclei', action='store_true', help='Disable Nuclei integration')
    scan_group.add_argument('--timeout', type=int, default=30, help='Request timeout in seconds (default: 30)')
    
    # Filtering options
    filter_group = parser.add_argument_group('Filtering Options')
    filter_group.add_argument('--min-severity', choices=['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'],
                             help='Minimum severity level to report')
    filter_group.add_argument('--category', help='Filter by vulnerability category (e.g., SECRET_EXPOSURE,XSS)')
    
    # Output options
    output_group = parser.add_argument_group('Output Options')
    output_group.add_argument('-o', '--output', default='security_scan_report.json',
                            help='Output file path (default: security_scan_report.json)')
    output_group.add_argument('--format', choices=['json', 'text', 'summary'], default='json',
                            help='Output format (default: json)')
    output_group.add_argument('--verbose', '-v', action='store_true', help='Verbose output')
    output_group.add_argument('--quiet', '-q', action='store_true', help='Quiet mode, only show summary')
    
    # Exit code options
    exit_group = parser.add_argument_group('Exit Code Options')
    exit_group.add_argument('--fail-on', help='Exit with code 1 if issues found (e.g., critical,high)')
    
    return parser.parse_args()


def load_api_endpoints(filepath: str):
    """Load API endpoints from JSON file"""
    try:
        with open(filepath, 'r') as f:
            return json.load(f)
    except Exception as e:
        print(f"Error loading API endpoints file: {e}", file=sys.stderr)
        return []


def filter_findings(findings, min_severity=None, category=None):
    """Filter findings based on criteria"""
    severity_order = {'CRITICAL': 0, 'HIGH': 1, 'MEDIUM': 2, 'LOW': 3, 'INFO': 4}
    
    filtered = findings
    
    if min_severity:
        min_level = severity_order[min_severity]
        filtered = [f for f in filtered if severity_order.get(f['severity'], 99) <= min_level]
    
    if category:
        categories = [c.strip().upper() for c in category.split(',')]
        filtered = [f for f in filtered if f['category'] in categories]
    
    return filtered


def format_output_text(report, verbose=False):
    """Format report as human-readable text"""
    output = []
    
    # Summary
    output.append("\n" + "="*80)
    output.append("SECURITY SCAN REPORT")
    output.append("="*80 + "\n")
    output.append(report['summary'])
    output.append("\n" + "-"*80 + "\n")
    
    # Findings
    if verbose and report['findings']:
        output.append("DETAILED FINDINGS:\n")
        
        for i, finding in enumerate(report['findings'], 1):
            severity_symbol = {
                'CRITICAL': '🔴',
                'HIGH': '🟠',
                'MEDIUM': '🟡',
                'LOW': '🟢',
                'INFO': '🔵'
            }.get(finding['severity'], '⚪')
            
            output.append(f"{i}. {severity_symbol} [{finding['severity']}] {finding['title']}")
            output.append(f"   Category: {finding['category']}")
            output.append(f"   Component: {finding['affected_component']}")
            output.append(f"   Description: {finding['description']}")
            output.append(f"   Evidence: {finding['evidence']}")
            output.append(f"   Remediation: {finding['remediation']}")
            if finding.get('cwe_id'):
                output.append(f"   CWE: {finding['cwe_id']}")
            output.append("")
    
    return "\n".join(output)


def should_fail(report, fail_on):
    """Determine if scan should fail based on findings"""
    if not fail_on:
        return False
    
    fail_severities = [s.strip().upper() for s in fail_on.split(',')]
    
    for finding in report['findings']:
        if finding['severity'] in fail_severities:
            return True
    
    return False


async def main():
    """Main CLI entry point"""
    args = parse_arguments()
    
    # Validate input
    if not any([args.files, args.directory, args.url, args.api_base]):
        print("Error: No scan targets specified. Use --help for usage information.", file=sys.stderr)
        sys.exit(1)
    
    # Build targets dictionary
    targets = {}
    
    if args.files:
        targets['files'] = args.files
    
    if args.directory:
        targets['directories'] = [args.directory]
    
    if args.url:
        targets['urls'] = [args.url]
    
    if args.api_base:
        if args.api_endpoints:
            endpoints = load_api_endpoints(args.api_endpoints)
            targets['apis'] = [{
                'base_url': args.api_base,
                'endpoints': endpoints
            }]
        else:
            print("Warning: --api-base specified but no --api-endpoints file provided", file=sys.stderr)
    
    # Initialize scanner
    config = {
        'timeout': args.timeout
    }
    scanner = ComprehensiveSecurityScanner(config)
    
    # Run scan
    if not args.quiet:
        print("🔍 Starting security scan...\n")
    
    try:
        report = await scanner.run_comprehensive_scan(
            targets,
            enable_ai=not args.no_ai
        )
    except Exception as e:
        print(f"Error during scan: {e}", file=sys.stderr)
        sys.exit(1)
    
    # Filter findings
    if args.min_severity or args.category:
        original_count = len(report['findings'])
        report['findings'] = filter_findings(
            report['findings'],
            min_severity=args.min_severity,
            category=args.category
        )
        report['total_findings'] = len(report['findings'])
        
        if not args.quiet:
            print(f"Filtered {original_count - report['total_findings']} findings based on criteria\n")
    
    # Output results
    if args.format == 'json':
        with open(args.output, 'w') as f:
            json.dump(report, f, indent=2)
        
        if not args.quiet:
            print(f"✅ Scan complete! Report saved to: {args.output}")
            print(f"\nSummary:")
            print(f"  Total Findings: {report['total_findings']}")
            print(f"  Critical: {report['severity_breakdown']['critical']}")
            print(f"  High: {report['severity_breakdown']['high']}")
            print(f"  Medium: {report['severity_breakdown']['medium']}")
            print(f"  Low: {report['severity_breakdown']['low']}")
    
    elif args.format == 'text':
        output_text = format_output_text(report, verbose=args.verbose)
        
        with open(args.output, 'w') as f:
            f.write(output_text)
        
        if not args.quiet:
            print(output_text)
    
    elif args.format == 'summary':
        print(report['summary'])
    
    # Determine exit code
    if should_fail(report, args.fail_on):
        if not args.quiet:
            print(f"\n❌ Scan failed: Found issues matching fail criteria ({args.fail_on})")
        sys.exit(1)
    else:
        if not args.quiet:
            print("\n✅ Scan passed!")
        sys.exit(0)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n\nScan interrupted by user.", file=sys.stderr)
        sys.exit(130)
    except Exception as e:
        print(f"\nFatal error: {e}", file=sys.stderr)
        sys.exit(1)
