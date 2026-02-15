#!/usr/bin/env python3
"""
HTML Report Generator for Security Scan Results
"""

import json
from datetime import datetime
from pathlib import Path


class HTMLReportGenerator:
    """Generate beautiful HTML reports from scan results"""
    
    def __init__(self):
        self.template = """
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Security Scan Report - {timestamp}</title>
    <style>
        * {{
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }}
        
        body {{
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            padding: 20px;
            color: #333;
        }}
        
        .container {{
            max-width: 1400px;
            margin: 0 auto;
            background: white;
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            overflow: hidden;
        }}
        
        .header {{
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 40px;
            text-align: center;
        }}
        
        .header h1 {{
            font-size: 2.5em;
            margin-bottom: 10px;
        }}
        
        .header .subtitle {{
            font-size: 1.1em;
            opacity: 0.9;
        }}
        
        .summary {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            padding: 40px;
            background: #f8f9fa;
        }}
        
        .summary-card {{
            background: white;
            padding: 25px;
            border-radius: 12px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            text-align: center;
            transition: transform 0.2s;
        }}
        
        .summary-card:hover {{
            transform: translateY(-5px);
            box-shadow: 0 8px 12px rgba(0,0,0,0.15);
        }}
        
        .summary-card .number {{
            font-size: 3em;
            font-weight: bold;
            margin-bottom: 10px;
        }}
        
        .summary-card .label {{
            font-size: 1.1em;
            color: #666;
            text-transform: uppercase;
            letter-spacing: 1px;
        }}
        
        .critical {{ color: #dc3545; }}
        .high {{ color: #fd7e14; }}
        .medium {{ color: #ffc107; }}
        .low {{ color: #28a745; }}
        .info {{ color: #17a2b8; }}
        
        .content {{
            padding: 40px;
        }}
        
        .section {{
            margin-bottom: 40px;
        }}
        
        .section h2 {{
            font-size: 1.8em;
            margin-bottom: 20px;
            color: #667eea;
            border-bottom: 3px solid #667eea;
            padding-bottom: 10px;
        }}
        
        .findings-grid {{
            display: grid;
            gap: 20px;
        }}
        
        .finding-card {{
            background: white;
            border-left: 5px solid #ddd;
            border-radius: 8px;
            padding: 25px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            transition: all 0.3s;
        }}
        
        .finding-card:hover {{
            box-shadow: 0 8px 16px rgba(0,0,0,0.15);
            transform: translateX(5px);
        }}
        
        .finding-card.critical {{
            border-left-color: #dc3545;
            background: linear-gradient(to right, #fff5f5 0%, white 10%);
        }}
        
        .finding-card.high {{
            border-left-color: #fd7e14;
            background: linear-gradient(to right, #fff8f0 0%, white 10%);
        }}
        
        .finding-card.medium {{
            border-left-color: #ffc107;
            background: linear-gradient(to right, #fffef0 0%, white 10%);
        }}
        
        .finding-card.low {{
            border-left-color: #28a745;
            background: linear-gradient(to right, #f0fff4 0%, white 10%);
        }}
        
        .finding-header {{
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 15px;
        }}
        
        .finding-title {{
            font-size: 1.3em;
            font-weight: bold;
            color: #333;
        }}
        
        .severity-badge {{
            padding: 6px 16px;
            border-radius: 20px;
            font-size: 0.85em;
            font-weight: bold;
            text-transform: uppercase;
            color: white;
        }}
        
        .severity-badge.critical {{ background: #dc3545; }}
        .severity-badge.high {{ background: #fd7e14; }}
        .severity-badge.medium {{ background: #ffc107; color: #333; }}
        .severity-badge.low {{ background: #28a745; }}
        .severity-badge.info {{ background: #17a2b8; }}
        
        .finding-meta {{
            display: grid;
            gap: 10px;
            margin-bottom: 15px;
            font-size: 0.95em;
        }}
        
        .meta-item {{
            display: flex;
            gap: 10px;
        }}
        
        .meta-label {{
            font-weight: bold;
            color: #667eea;
            min-width: 120px;
        }}
        
        .meta-value {{
            color: #666;
            flex: 1;
            word-break: break-word;
        }}
        
        .finding-evidence {{
            background: #f8f9fa;
            padding: 15px;
            border-radius: 6px;
            margin: 15px 0;
            font-family: 'Courier New', monospace;
            font-size: 0.9em;
            overflow-x: auto;
        }}
        
        .finding-remediation {{
            background: #e7f3ff;
            border-left: 4px solid #0066cc;
            padding: 15px;
            border-radius: 6px;
            margin-top: 15px;
        }}
        
        .remediation-title {{
            font-weight: bold;
            color: #0066cc;
            margin-bottom: 8px;
        }}
        
        .filters {{
            display: flex;
            gap: 15px;
            margin-bottom: 30px;
            flex-wrap: wrap;
        }}
        
        .filter-btn {{
            padding: 10px 20px;
            border: 2px solid #667eea;
            background: white;
            color: #667eea;
            border-radius: 25px;
            cursor: pointer;
            font-size: 0.95em;
            font-weight: bold;
            transition: all 0.3s;
        }}
        
        .filter-btn:hover {{
            background: #667eea;
            color: white;
        }}
        
        .filter-btn.active {{
            background: #667eea;
            color: white;
        }}
        
        .footer {{
            background: #2c3e50;
            color: white;
            text-align: center;
            padding: 30px;
            margin-top: 40px;
        }}
        
        .chart-container {{
            max-width: 600px;
            margin: 0 auto 40px;
        }}
        
        @media print {{
            body {{
                background: white;
                padding: 0;
            }}
            
            .filters {{
                display: none;
            }}
            
            .finding-card {{
                page-break-inside: avoid;
            }}
        }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🔒 Security Scan Report</h1>
            <p class="subtitle">Generated on {timestamp}</p>
        </div>
        
        <div class="summary">
            <div class="summary-card">
                <div class="number">{total_findings}</div>
                <div class="label">Total Findings</div>
            </div>
            <div class="summary-card">
                <div class="number critical">{critical}</div>
                <div class="label">Critical</div>
            </div>
            <div class="summary-card">
                <div class="number high">{high}</div>
                <div class="label">High</div>
            </div>
            <div class="summary-card">
                <div class="number medium">{medium}</div>
                <div class="label">Medium</div>
            </div>
            <div class="summary-card">
                <div class="number low">{low}</div>
                <div class="label">Low</div>
            </div>
        </div>
        
        <div class="content">
            <div class="section">
                <h2>Executive Summary</h2>
                <pre style="white-space: pre-wrap; font-family: inherit; line-height: 1.6;">{summary}</pre>
            </div>
            
            <div class="section">
                <h2>Findings</h2>
                
                <div class="filters">
                    <button class="filter-btn active" onclick="filterFindings('all')">All</button>
                    <button class="filter-btn" onclick="filterFindings('critical')">Critical</button>
                    <button class="filter-btn" onclick="filterFindings('high')">High</button>
                    <button class="filter-btn" onclick="filterFindings('medium')">Medium</button>
                    <button class="filter-btn" onclick="filterFindings('low')">Low</button>
                </div>
                
                <div class="findings-grid" id="findings-grid">
                    {findings_html}
                </div>
            </div>
        </div>
        
        <div class="footer">
            <p>Generated by Comprehensive Security Scanner</p>
            <p>Powered by AI-driven vulnerability detection</p>
        </div>
    </div>
    
    <script>
        function filterFindings(severity) {{
            const cards = document.querySelectorAll('.finding-card');
            const buttons = document.querySelectorAll('.filter-btn');
            
            // Update button states
            buttons.forEach(btn => btn.classList.remove('active'));
            event.target.classList.add('active');
            
            // Filter cards
            cards.forEach(card => {{
                if (severity === 'all' || card.classList.contains(severity.toLowerCase())) {{
                    card.style.display = 'block';
                }} else {{
                    card.style.display = 'none';
                }}
            }});
        }}
        
        // Add smooth scrolling
        document.querySelectorAll('a[href^="#"]').forEach(anchor => {{
            anchor.addEventListener('click', function (e) {{
                e.preventDefault();
                document.querySelector(this.getAttribute('href')).scrollIntoView({{
                    behavior: 'smooth'
                }});
            }});
        }});
    </script>
</body>
</html>
"""
    
    def generate_finding_html(self, finding):
        """Generate HTML for a single finding"""
        severity_lower = finding['severity'].lower()
        
        cwe_info = f"<div class='meta-item'><span class='meta-label'>CWE ID:</span><span class='meta-value'>{finding['cwe_id']}</span></div>" if finding.get('cwe_id') else ""
        
        cvss_info = f"<div class='meta-item'><span class='meta-label'>CVSS Score:</span><span class='meta-value'>{finding['cvss_score']}</span></div>" if finding.get('cvss_score') else ""
        
        return f"""
        <div class="finding-card {severity_lower}">
            <div class="finding-header">
                <div class="finding-title">{finding['title']}</div>
                <span class="severity-badge {severity_lower}">{finding['severity']}</span>
            </div>
            
            <div class="finding-meta">
                <div class="meta-item">
                    <span class="meta-label">Category:</span>
                    <span class="meta-value">{finding['category']}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">Component:</span>
                    <span class="meta-value">{finding['affected_component']}</span>
                </div>
                {cwe_info}
                {cvss_info}
            </div>
            
            <div class="meta-item">
                <span class="meta-label">Description:</span>
                <span class="meta-value">{finding['description']}</span>
            </div>
            
            <div class="finding-evidence">
                <strong>Evidence:</strong><br>
                {finding['evidence']}
            </div>
            
            <div class="finding-remediation">
                <div class="remediation-title">💡 Remediation:</div>
                {finding['remediation']}
            </div>
        </div>
        """
    
    def generate(self, report_data, output_path='security_report.html'):
        """Generate HTML report from scan results"""
        
        # Generate findings HTML
        findings_html = ""
        for finding in report_data['findings']:
            findings_html += self.generate_finding_html(finding)
        
        if not findings_html:
            findings_html = "<p style='text-align: center; padding: 40px; color: #28a745; font-size: 1.2em;'>✅ No security issues found!</p>"
        
        # Fill template
        html = self.template.format(
            timestamp=datetime.fromisoformat(report_data['scan_timestamp']).strftime('%B %d, %Y at %I:%M %p UTC'),
            total_findings=report_data['total_findings'],
            critical=report_data['severity_breakdown']['critical'],
            high=report_data['severity_breakdown']['high'],
            medium=report_data['severity_breakdown']['medium'],
            low=report_data['severity_breakdown']['low'],
            summary=report_data['summary'],
            findings_html=findings_html
        )
        
        # Write to file
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write(html)
        
        return output_path


def generate_html_report(json_report_path, output_path='security_report.html'):
    """Generate HTML report from JSON report file"""
    
    # Load JSON report
    with open(json_report_path, 'r') as f:
        report_data = json.load(f)
    
    # Generate HTML
    generator = HTMLReportGenerator()
    output = generator.generate(report_data, output_path)
    
    print(f"HTML report generated: {output}")
    return output


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) < 2:
        print("Usage: python3 html_report_generator.py <json_report_file> [output_html_file]")
        sys.exit(1)
    
    json_file = sys.argv[1]
    html_file = sys.argv[2] if len(sys.argv) > 2 else 'security_report.html'
    
    generate_html_report(json_file, html_file)
