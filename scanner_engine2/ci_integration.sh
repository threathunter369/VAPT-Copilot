#!/bin/bash
#
# CI/CD Security Scanning Script
# Integrate this into your continuous integration pipeline
#
# Exit codes:
#   0 - Scan passed (no critical/high issues or --fail-on not triggered)
#   1 - Scan failed (found issues matching --fail-on criteria)
#   2 - Script error
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
SCANNER_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPORT_DIR="${SCANNER_DIR}/reports"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
JSON_REPORT="${REPORT_DIR}/security_scan_${TIMESTAMP}.json"
HTML_REPORT="${REPORT_DIR}/security_scan_${TIMESTAMP}.html"

# Default scan targets
TARGET_DIR="${TARGET_DIR:-./src}"
FAIL_ON="${FAIL_ON:-critical,high}"
MIN_SEVERITY="${MIN_SEVERITY:-MEDIUM}"

# Function to print colored output
print_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to check dependencies
check_dependencies() {
    print_info "Checking dependencies..."
    
    # Check Python
    if ! command -v python3 &> /dev/null; then
        print_error "Python 3 is not installed"
        exit 2
    fi
    
    # Check required Python packages
    python3 -c "import aiohttp" 2>/dev/null || {
        print_warning "aiohttp not found, installing..."
        pip install aiohttp --break-system-packages
    }
    
    python3 -c "import yaml" 2>/dev/null || {
        print_warning "pyyaml not found, installing..."
        pip install pyyaml --break-system-packages
    }
    
    # Check for Nuclei (optional)
    if command -v nuclei &> /dev/null; then
        print_success "Nuclei found: $(nuclei -version 2>&1 | head -n1)"
    else
        print_warning "Nuclei not found - advanced scanning features will be limited"
        print_info "Install from: https://github.com/projectdiscovery/nuclei"
    fi
}

# Function to create report directory
setup_reports() {
    mkdir -p "${REPORT_DIR}"
    print_success "Report directory: ${REPORT_DIR}"
}

# Function to run security scan
run_scan() {
    print_info "Starting security scan..."
    print_info "Target: ${TARGET_DIR}"
    print_info "Fail on: ${FAIL_ON}"
    print_info "Min severity: ${MIN_SEVERITY}"
    
    cd "${SCANNER_DIR}"
    
    # Run the scanner
    python3 scanner_cli.py \
        --directory "${TARGET_DIR}" \
        --output "${JSON_REPORT}" \
        --format json \
        --min-severity "${MIN_SEVERITY}" \
        --fail-on "${FAIL_ON}" \
        --verbose
    
    SCAN_EXIT_CODE=$?
    
    return $SCAN_EXIT_CODE
}

# Function to generate HTML report
generate_html_report() {
    print_info "Generating HTML report..."
    
    cd "${SCANNER_DIR}"
    
    python3 html_report_generator.py "${JSON_REPORT}" "${HTML_REPORT}"
    
    if [ -f "${HTML_REPORT}" ]; then
        print_success "HTML report generated: ${HTML_REPORT}"
    else
        print_warning "Failed to generate HTML report"
    fi
}

# Function to parse and display results
display_results() {
    if [ ! -f "${JSON_REPORT}" ]; then
        print_error "Report file not found: ${JSON_REPORT}"
        return 1
    fi
    
    # Extract summary using Python
    python3 << EOF
import json

with open('${JSON_REPORT}', 'r') as f:
    report = json.load(f)

print("\n" + "="*80)
print("SECURITY SCAN RESULTS")
print("="*80)
print(f"\nTotal Findings: {report['total_findings']}")
print(f"\nSeverity Breakdown:")
print(f"  🔴 Critical: {report['severity_breakdown']['critical']}")
print(f"  🟠 High:     {report['severity_breakdown']['high']}")
print(f"  🟡 Medium:   {report['severity_breakdown']['medium']}")
print(f"  🟢 Low:      {report['severity_breakdown']['low']}")
print(f"  🔵 Info:     {report['severity_breakdown']['info']}")

# Show top issues
critical = [f for f in report['findings'] if f['severity'] == 'CRITICAL']
high = [f for f in report['findings'] if f['severity'] == 'HIGH']

if critical:
    print(f"\n🚨 CRITICAL ISSUES ({len(critical)}):")
    for i, finding in enumerate(critical[:5], 1):
        print(f"  {i}. {finding['title']}")
        print(f"     Location: {finding['affected_component']}")

if high:
    print(f"\n⚠️  HIGH SEVERITY ISSUES ({len(high)}):")
    for i, finding in enumerate(high[:5], 1):
        print(f"  {i}. {finding['title']}")
        print(f"     Location: {finding['affected_component']}")

print("\n" + "="*80)
EOF
}

# Function to upload results to artifact storage (customize for your CI/CD)
upload_artifacts() {
    print_info "Artifacts available:"
    echo "  - JSON Report: ${JSON_REPORT}"
    echo "  - HTML Report: ${HTML_REPORT}"
    
    # Example: GitHub Actions
    if [ -n "${GITHUB_ACTIONS}" ]; then
        print_info "Detected GitHub Actions environment"
        # Artifacts are typically uploaded via actions/upload-artifact
        echo "::set-output name=json_report::${JSON_REPORT}"
        echo "::set-output name=html_report::${HTML_REPORT}"
    fi
    
    # Example: GitLab CI
    if [ -n "${GITLAB_CI}" ]; then
        print_info "Detected GitLab CI environment"
        # Reports are defined in .gitlab-ci.yml
    fi
    
    # Example: Jenkins
    if [ -n "${JENKINS_HOME}" ]; then
        print_info "Detected Jenkins environment"
        # Archive artifacts using Jenkins archiveArtifacts
    fi
}

# Function to send notifications (customize for your setup)
send_notifications() {
    local exit_code=$1
    
    # Example: Slack notification
    if [ -n "${SLACK_WEBHOOK_URL}" ]; then
        if [ $exit_code -eq 0 ]; then
            curl -X POST "${SLACK_WEBHOOK_URL}" \
                -H 'Content-Type: application/json' \
                -d "{\"text\":\"✅ Security scan passed for ${CI_PROJECT_NAME:-project}\"}"
        else
            curl -X POST "${SLACK_WEBHOOK_URL}" \
                -H 'Content-Type: application/json' \
                -d "{\"text\":\"❌ Security scan failed for ${CI_PROJECT_NAME:-project}. Check reports for details.\"}"
        fi
    fi
    
    # Add more notification methods as needed
}

# Main execution
main() {
    print_info "Security Scanner CI/CD Integration"
    echo ""
    
    # Check dependencies
    check_dependencies
    
    # Setup
    setup_reports
    
    # Run scan
    if run_scan; then
        FINAL_EXIT_CODE=0
        print_success "Security scan completed successfully"
    else
        FINAL_EXIT_CODE=1
        print_error "Security scan failed - issues found matching fail criteria"
    fi
    
    # Generate HTML report
    generate_html_report
    
    # Display results
    display_results
    
    # Upload artifacts
    upload_artifacts
    
    # Send notifications
    send_notifications $FINAL_EXIT_CODE
    
    # Exit with appropriate code
    if [ $FINAL_EXIT_CODE -eq 0 ]; then
        print_success "Pipeline security check passed ✅"
        exit 0
    else
        print_error "Pipeline security check failed ❌"
        print_info "Review the security report and fix critical/high severity issues"
        exit 1
    fi
}

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --target)
            TARGET_DIR="$2"
            shift 2
            ;;
        --fail-on)
            FAIL_ON="$2"
            shift 2
            ;;
        --min-severity)
            MIN_SEVERITY="$2"
            shift 2
            ;;
        --help)
            echo "Usage: $0 [OPTIONS]"
            echo ""
            echo "Options:"
            echo "  --target DIR          Directory to scan (default: ./src)"
            echo "  --fail-on SEVERITIES  Fail on severities (default: critical,high)"
            echo "  --min-severity LEVEL  Minimum severity to report (default: MEDIUM)"
            echo "  --help               Show this help message"
            echo ""
            echo "Environment Variables:"
            echo "  TARGET_DIR           Same as --target"
            echo "  FAIL_ON              Same as --fail-on"
            echo "  MIN_SEVERITY         Same as --min-severity"
            echo "  SLACK_WEBHOOK_URL    Slack webhook for notifications"
            exit 0
            ;;
        *)
            print_error "Unknown option: $1"
            exit 2
            ;;
    esac
done

# Run main function
main
