"""
Test Suite for Sentinel Scanner
Run with: pytest test_scanner.py -v
"""

import pytest
import asyncio
from unittest.mock import Mock, patch, AsyncMock
from datetime import datetime

from core_scanner_production import (
    SentinelProductionScanner,
    ScanConfiguration,
    ScanProfile,
    Vulnerability,
    Severity,
    OWASPCategory,
)


# ======================
# Configuration Tests
# ======================

def test_scan_configuration_defaults():
    """Test default scan configuration"""
    config = ScanConfiguration()
    assert config.profile == ScanProfile.STANDARD
    assert config.max_depth == 3
    assert config.max_urls == 500
    assert config.rate_limit == 10
    assert config.enable_ai_checks == True


def test_scan_configuration_validation():
    """Test configuration validation"""
    with pytest.raises(ValueError):
        ScanConfiguration(max_depth=15)  # Should fail - max is 10
    
    with pytest.raises(ValueError):
        ScanConfiguration(max_urls=20000)  # Should fail - max is 10000


# ======================
# Scanner Initialization Tests
# ======================

def test_scanner_initialization():
    """Test scanner initialization"""
    scanner = SentinelProductionScanner(
        target="https://example.com",
        config=ScanConfiguration()
    )
    
    assert scanner.target == "https://example.com"
    assert scanner.domain == "example.com"
    assert len(scanner.findings) == 0


def test_scanner_normalize_target():
    """Test target URL normalization"""
    scanner = SentinelProductionScanner(target="example.com")
    assert scanner.target == "https://example.com"
    
    scanner2 = SentinelProductionScanner(target="http://example.com/")
    assert scanner2.target == "http://example.com"


# ======================
# Vulnerability Tests
# ======================

def test_vulnerability_creation():
    """Test vulnerability model creation"""
    vuln = Vulnerability(
        name="SQL Injection",
        description="Test vulnerability",
        severity=Severity.CRITICAL,
        category=OWASPCategory.INJECTION,
        evidence="Test evidence",
        remediation="Use parameterized queries",
        cvss_score=9.8,
        location="https://example.com/test",
    )
    
    assert vuln.name == "SQL Injection"
    assert vuln.severity == Severity.CRITICAL
    assert vuln.cvss_score == 9.8
    assert vuln.id is not None  # UUID should be generated


def test_vulnerability_validation():
    """Test vulnerability validation"""
    # CVSS score must match severity
    with pytest.raises(ValueError):
        Vulnerability(
            name="Test",
            description="Test",
            severity=Severity.CRITICAL,  # Requires CVSS >= 9.0
            category=OWASPCategory.INJECTION,
            evidence="Test",
            remediation="Test",
            cvss_score=5.0,  # Too low for critical
            location="https://example.com",
        )


# ======================
# URL Parsing Tests
# ======================

def test_extract_links():
    """Test link extraction from HTML"""
    scanner = SentinelProductionScanner(target="https://example.com")
    
    html = '''
    <html>
        <a href="/page1">Link 1</a>
        <a href="https://example.com/page2">Link 2</a>
        <img src="/image.jpg">
    </html>
    '''
    
    links = scanner._extract_links(html, "https://example.com")
    
    assert "https://example.com/page1" in links
    assert "https://example.com/page2" in links
    assert "https://example.com/image.jpg" in links


def test_parse_forms():
    """Test form parsing from HTML"""
    scanner = SentinelProductionScanner(target="https://example.com")
    
    html = '''
    <form action="/login" method="post">
        <input type="text" name="username">
        <input type="password" name="password">
        <input type="submit">
    </form>
    '''
    
    forms = scanner._parse_forms(html, "https://example.com")
    
    assert len(forms) == 1
    assert forms[0]["action"] == "https://example.com/login"
    assert forms[0]["method"] == "post"
    assert len(forms[0]["inputs"]) == 2


# ======================
# Injection Tests
# ======================

def test_inject_param():
    """Test parameter injection"""
    scanner = SentinelProductionScanner(target="https://example.com")
    
    url = "https://example.com/search?q=test&page=1"
    injected = scanner._inject_param(url, "q", "' OR 1=1--")
    
    assert "' OR 1=1--" in injected or "%27%20OR%201%3D1--" in injected


# ======================
# Fingerprinting Tests
# ======================

def test_fingerprint_wordpress():
    """Test WordPress detection"""
    scanner = SentinelProductionScanner(target="https://example.com")
    
    html = "<html><link rel='stylesheet' href='/wp-content/themes/theme.css'></html>"
    headers = {"Server": "nginx"}
    
    tech = scanner._fingerprint(html, headers)
    
    assert "WordPress" in tech["cms"]
    assert tech["server"] == "nginx"


def test_fingerprint_ai():
    """Test AI detection"""
    scanner = SentinelProductionScanner(target="https://example.com")
    
    html = "<html>Powered by GPT-4 and OpenAI</html>"
    headers = {}
    
    tech = scanner._fingerprint(html, headers)
    
    assert tech["ai_enabled"] == True


# ======================
# Async Tests
# ======================

@pytest.mark.asyncio
async def test_rate_limiter():
    """Test rate limiter"""
    from core_scanner_production import RateLimiter
    
    limiter = RateLimiter(rate=10, per=1.0)
    
    start = asyncio.get_event_loop().time()
    
    # First request should be instant
    await limiter.acquire()
    first_time = asyncio.get_event_loop().time() - start
    
    assert first_time < 0.1  # Should be very fast


@pytest.mark.asyncio
async def test_scanner_progress_tracking():
    """Test scan progress updates"""
    config = ScanConfiguration(max_urls=10)
    scanner = SentinelProductionScanner(
        target="https://example.com",
        config=config
    )
    
    await scanner._update_progress("Test Phase", 50.0)
    
    assert scanner.progress.current_phase == "Test Phase"
    assert scanner.progress.progress_percentage == 50.0


# ======================
# Finding Deduplication Tests
# ======================

def test_add_finding_deduplication():
    """Test that duplicate findings are not added"""
    scanner = SentinelProductionScanner(target="https://example.com")
    
    vuln1 = Vulnerability(
        name="SQL Injection",
        description="Test",
        severity=Severity.CRITICAL,
        category=OWASPCategory.INJECTION,
        evidence="SELECT * FROM users WHERE id=1",
        remediation="Fix it",
        cvss_score=9.8,
        location="https://example.com/test",
    )
    
    vuln2 = Vulnerability(
        name="SQL Injection",
        description="Test",
        severity=Severity.CRITICAL,
        category=OWASPCategory.INJECTION,
        evidence="SELECT * FROM users WHERE id=1",  # Same evidence
        remediation="Fix it",
        cvss_score=9.8,
        location="https://example.com/test",  # Same location
    )
    
    scanner._add_finding(vuln1)
    scanner._add_finding(vuln2)
    
    # Should only have 1 finding due to deduplication
    assert len(scanner.findings) == 1


# ======================
# Report Generation Tests
# ======================

@pytest.mark.asyncio
async def test_generate_report():
    """Test report generation"""
    scanner = SentinelProductionScanner(target="https://example.com")
    scanner.stats["start_time"] = datetime.utcnow()
    scanner.stats["end_time"] = datetime.utcnow()
    
    # Add some test findings
    scanner._add_finding(
        Vulnerability(
            name="Test Vulnerability",
            description="Test",
            severity=Severity.HIGH,
            category=OWASPCategory.INJECTION,
            evidence="Test",
            remediation="Test",
            cvss_score=7.5,
            location="https://example.com",
        )
    )
    
    report = await scanner._generate_report()
    
    assert report.scan_id == scanner.scan_id
    assert report.target == "https://example.com"
    assert report.summary["total_findings"] == 1
    assert report.summary["high"] == 1
    assert len(report.findings) == 1


# ======================
# Export Tests
# ======================

def test_report_to_json():
    """Test JSON export"""
    from core_scanner_production import ScanReport, ScanProgress
    
    progress = ScanProgress(
        scan_id="test-123",
        status="completed",
        progress_percentage=100.0,
        current_phase="Complete"
    )
    
    report = ScanReport(
        scan_id="test-123",
        target="https://example.com",
        domain="example.com",
        timestamp=datetime.utcnow().isoformat(),
        configuration=ScanConfiguration(),
        progress=progress,
        tech_stack={},
        summary={"total_findings": 0},
        findings=[],
        compliance={},
        attack_paths=[],
        recommendations=[],
    )
    
    json_str = report.to_json()
    
    assert "test-123" in json_str
    assert "example.com" in json_str


# ======================
# Integration Tests
# ======================

@pytest.mark.asyncio
@pytest.mark.integration
async def test_full_scan_mock():
    """Test full scan with mocked HTTP requests"""
    
    config = ScanConfiguration(
        max_urls=5,
        max_depth=1,
        enable_ai_checks=False,
        enable_credential_scan=False,
    )
    
    scanner = SentinelProductionScanner(
        target="https://example.com",
        config=config
    )
    
    # Mock the session
    with patch.object(scanner, '_init_session', new_callable=AsyncMock):
        with patch.object(scanner, '_safe_request', new_callable=AsyncMock) as mock_request:
            # Mock response
            mock_response = Mock()
            mock_response.status = 200
            mock_response.headers = {"Server": "nginx"}
            mock_response.text = AsyncMock(return_value="<html><body>Test</body></html>")
            mock_request.return_value = mock_response
            
            # Run scan
            report = await scanner.scan()
            
            assert report is not None
            assert report.domain == "example.com"


# ======================
# Performance Tests
# ======================

@pytest.mark.performance
@pytest.mark.asyncio
async def test_concurrent_requests():
    """Test concurrent request handling"""
    from core_scanner_production import RequestQueue
    
    queue = RequestQueue(max_concurrent=5)
    
    async def dummy_task(n):
        await asyncio.sleep(0.1)
        return n
    
    # Add 10 tasks
    for i in range(10):
        await queue.add(priority=i, task_id=f"task-{i}", coro=dummy_task(i))
    
    # Process queue
    await queue.process()
    
    assert len(queue.results) == 10


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
