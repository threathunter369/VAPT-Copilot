# sentinel_engine/ai_analyzer_advanced.py
import re
import json
from typing import Dict, List, Tuple, Optional
from collections import defaultdict
from pydantic import BaseModel, Field
import itertools


# --- Pydantic Models ---
class Finding(BaseModel):
    id: str
    category: str
    description: str
    cvss_score: float = 5.0
    evidence: Optional[str] = ""
    asset_criticality: Optional[str] = "internal"  # internal, production, external


class RemediationPriority(BaseModel):
    finding_id: str
    priority_score: float
    estimated_effort: str
    time_to_fix: str


class CriticalChain(BaseModel):
    name: str
    components: List[str]
    combined_cvss: float
    description: str


class AIThreatRiskMatrix(BaseModel):
    critical_chains: List[CriticalChain] = Field(default_factory=list)
    attack_paths: List[Dict] = Field(default_factory=list)
    business_impact: Dict[str, Dict] = Field(default_factory=dict)
    remediation_priority: List[RemediationPriority] = Field(default_factory=list)


# --- AI Threat Analyzer ---
class AIThreatAnalyzer:
    """
    Advanced AI Threat Analyzer with pattern recognition, behavioral baseline, and
    multi-step attack correlation
    """

    THREAT_PATTERNS = {
        'data_exfiltration': {
            'indicators': ['bulk download', 'unusual egress', 'large response'],
            'risk_score': 8.5
        },
        'privilege_escalation': {
            'indicators': ['role modification', 'permission bypass', 'admin access'],
            'risk_score': 9.2
        },
        'persistence_mechanism': {
            'indicators': ['backdoor', 'web shell', 'cron job', 'scheduled task'],
            'risk_score': 9.8
        }
    }

    def __init__(self):
        self.behavioral_baseline = {}

    # --- PUBLIC METHODS ---
    def analyze_findings(self, findings: List[Finding], context: Dict) -> AIThreatRiskMatrix:
        """
        Correlate findings, detect critical chains, compute risk scores, and prioritize remediation
        """
        matrix = AIThreatRiskMatrix()

        # Detect multi-step critical chains
        matrix.critical_chains = self._detect_critical_chains(findings)

        # Detect AI-specific risk
        ai_findings = [f for f in findings if 'AI' in f.category]
        if ai_findings:
            matrix.business_impact['ai_integrity'] = {
                'score': 9.5,
                'description': 'AI model manipulation could affect automated decisions',
                'affected_findings': [f.id for f in ai_findings]
            }

        # Prioritize findings
        for f in findings:
            priority_score = self._calculate_priority(f, context)
            matrix.remediation_priority.append(
                RemediationPriority(
                    finding_id=f.id,
                    priority_score=priority_score,
                    estimated_effort=self._estimate_effort(f),
                    time_to_fix=self._estimate_fix_time(f)
                )
            )

        matrix.remediation_priority.sort(key=lambda x: x.priority_score, reverse=True)

        # Optional: generate attack paths
        matrix.attack_paths = self._generate_attack_paths(findings)

        return matrix

    # --- INTERNAL METHODS ---
    def _detect_critical_chains(self, findings: List[Finding]) -> List[CriticalChain]:
        """Detect multi-step attacks by chaining vulnerabilities"""
        chains = []

        # Example: authentication bypass via injection
        categories = [f.category for f in findings]
        if 'A01:2021-Injection' in categories and 'A07:2021-Identification_Authentication_Failures' in categories:
            chains.append(
                CriticalChain(
                    name='Authentication Bypass via Injection',
                    components=['SQL Injection', 'Weak Auth'],
                    combined_cvss=10.0,
                    description='SQLi allows credential theft leading to full account takeover'
                )
            )
        return chains

    def _calculate_priority(self, finding: Finding, context: Dict) -> float:
        """Compute context-aware risk score"""
        score = finding.cvss_score

        # Asset criticality weighting
        if finding.asset_criticality == 'production':
            score *= 1.5
        elif finding.asset_criticality == 'internal':
            score *= 0.8

        # Sensitive data factor
        if 'password' in (finding.evidence or '').lower():
            score += 1.5

        # Exploitability factor
        if finding.category in ['A01:2021-Injection', 'A03:2025-Injection_Evolution']:
            score *= 1.2

        return min(score, 10.0)

    def _estimate_effort(self, finding: Finding) -> str:
        """Estimate remediation effort"""
        mapping = {
            'SEC_MISCONFIG': "Low (configuration change)",
            'INJECTION': "High (code refactoring required)",
            'CRYPTO_FAIL': "Critical (architecture review needed)"
        }
        return mapping.get(finding.category, "Medium")

    def _estimate_fix_time(self, finding: Finding) -> str:
        """Estimate remediation time based on effort"""
        effort = self._estimate_effort(finding)
        time_mapping = {
            "Low (configuration change)": "1-3 days",
            "Medium": "1-2 weeks",
            "High (code refactoring required)": "2-4 weeks",
            "Critical (architecture review needed)": "1-3 months"
        }
        return time_mapping.get(effort, "Unknown")

    def _generate_attack_paths(self, findings: List[Finding]) -> List[Dict]:
        """Create hypothetical attack paths based on vulnerability chaining"""
        paths = []
        # Simplified: pairwise combinations
        for f1, f2 in itertools.combinations(findings, 2):
            paths.append({
                'path': [f1.id, f2.id],
                'estimated_success_probability': round((f1.cvss_score + f2.cvss_score) / 20, 2)
            })
        return paths