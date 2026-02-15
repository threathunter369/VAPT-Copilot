# AGI_Agents/sentinel_agents/ai_analysis_engine.py

import json
import asyncio
import logging
import os
from typing import List, Dict, Any, Optional
from .sentinel_elite_agent import EliteSecurityAgent
from .sentinel_elite_memory_elitememory import EliteMemorySystem
from .sentinel_elite_planning_goal_decomposer import GoalDecomposer
from .sentinel_elite_orchestration_negotiation_bus import AgentNegotiationBus
from .sentinel_elite_learning_rl_tool_optimizer import RLToolOptimizer
from .sentinel_elite_learning_skill_system import SkillLearningSystem
from .sentinel_elite_autonomy_self_goal_engine import SelfGoalEngine

logger = logging.getLogger(__name__)

class AIAnalysisEngine:
    def __init__(self):
        # Initialize supporting systems
        self.memory = EliteMemorySystem()
        self.skills = SkillLearningSystem()
        self.decomposer = GoalDecomposer()
        self.negotiation_bus = AgentNegotiationBus()
        self.rl_optimizer = RLToolOptimizer()
        self.self_goal_engine = SelfGoalEngine(self.memory, self.skills)

        # Initialize Role 1: Recon Analyst Agent
        self.recon_analyst = EliteSecurityAgent(
            agent_id="Recon-Analyst",
            memory=self.memory,
            skill_system=self.skills,
            decomposer=self.decomposer,
            self_goal_engine=self.self_goal_engine,
            negotiation_bus=self.negotiation_bus,
            rl_optimizer=self.rl_optimizer
        )

        # Initialize Role 2: Exploit Strategist Agent
        self.exploit_strategist = EliteSecurityAgent(
            agent_id="Exploit-Strategist",
            memory=self.memory,
            skill_system=self.skills,
            decomposer=self.decomposer,
            self_goal_engine=self.self_goal_engine,
            negotiation_bus=self.negotiation_bus,
            rl_optimizer=self.rl_optimizer
        )

        # Initialize Role 3: Report Writer Agent
        self.report_writer = EliteSecurityAgent(
            agent_id="Report-Writer",
            memory=self.memory,
            skill_system=self.skills,
            decomposer=self.decomposer,
            self_goal_engine=self.self_goal_engine,
            negotiation_bus=self.negotiation_bus,
            rl_optimizer=self.rl_optimizer
        )

    async def analyze_outputs(self, tool_outputs: str) -> Dict[str, Any]:
        """
        Analyzes outputs from various pentesting tools using a multi-role agent system.
        """
        logger.info("Starting AI Analysis Engine orchestration")

        # 1. Recon Analyst Analysis
        recon_data = {}
        try:
            recon_prompt = f"""
            Role: Recon Analyst Agent
            Task: Analyze the following pentesting tool outputs.
            
            Tool Outputs:
            {tool_outputs}
            
            Analyze for:
            1. Host/Subdomain enumeration results
            2. Service/Version discovery
            3. Attack surface expansion (new targets identified)
            4. Enumeration of potential vulnerabilities
            
            Output Format (STRICT JSON):
            {{
                "attack_surface": "string summary",
                "hosts": [{{ "ip": "string", "hostname": "string", "services": [] }}],
                "vulnerabilities": [{{ "name": "string", "severity": "critical|high|medium|low", "description": "string", "impact": "string" }}],
                "expansion_points": ["string"]
            }}
            """
            
            recon_response = await self.recon_analyst.chat(recon_prompt)
            recon_data = self._extract_json(recon_response)
        except Exception as e:
            logger.error(f"Recon Analyst failed: {e}")
            recon_data = {"attack_surface": "Error during analysis", "vulnerabilities": []}

        # 2. Exploit Strategist Analysis
        exploit_data = {}
        try:
            exploit_prompt = f"""
            Role: Exploit Strategist Agent
            Task: Based on the Recon Analyst results, determine exploitation paths.
            
            Recon Data:
            {json.dumps(recon_data)}
            
            Requirements:
            1. Rank findings by exploitability.
            2. Suggest "next commands" to run (nmap, nuclei, sqlmap, etc.) to confirm vulnerabilities.
            3. Explain the likely attack path.
            4. NEVER suggest illegal activity.
            
            Output Format (STRICT JSON):
            {{
                "paths": [{{ "name": "string", "steps": ["string"], "risk": "string" }}],
                "next_commands": [{{ "command": "string", "reason": "string", "target": "string" }}],
                "exploitability_ranking": [{{ "vuln_name": "string", "score": 0.0-1.0 }}]
            }}
            """
            
            exploit_response = await self.exploit_strategist.chat(exploit_prompt)
            exploit_data = self._extract_json(exploit_response)
        except Exception as e:
            logger.error(f"Exploit Strategist failed: {e}")
            exploit_data = {"paths": [], "next_commands": []}

        # 3. Report Writer Analysis
        report_data = {}
        try:
            report_prompt = f"""
            Role: Report Writer Agent
            Task: Generate a professional VAPT report summary.
            
            Recon Data: {json.dumps(recon_data)}
            Exploit Strategy: {json.dumps(exploit_data)}
            
            Requirements:
            1. Map issues to OWASP Top 10 categories.
            2. Map issues to MITRE ATT&CK techniques.
            3. Provide professional remediation advice.
            4. Write an executive summary.
            
            Output Format (STRICT JSON):
            {{
                "executive_summary": "string",
                "mapping": [{{ "type": "OWASP|MITRE", "id": "string", "name": "string" }}],
                "remediation_plan": [{{ "issue": "string", "fix": "string" }}],
                "test_next_section": "string summary of next steps"
            }}
            """
            
            report_response = await self.report_writer.chat(report_prompt)
            report_data = self._extract_json(report_response)
        except Exception as e:
            logger.error(f"Report Writer failed: {e}")
            report_data = {"executive_summary": "Error generating report", "mapping": []}

        # Final structured result for Frontend
        return {
            "summary": {
                "attack_surface": recon_data.get("attack_surface", "Analyzed"),
                "total_vulnerabilities": len(recon_data.get("vulnerabilities", [])),
                "critical_findings": len([v for v in recon_data.get("vulnerabilities", []) if v.get("severity", "").lower() in ["critical", "high"]])
            },
            "findings_dashboard": recon_data.get("vulnerabilities", []),
            "exploit_paths": exploit_data.get("paths", []),
            "next_commands": exploit_data.get("next_commands", []),
            "owasp_mitre": report_data.get("mapping", []),
            "full_report": report_data,
            "roles_output": {
                "recon": recon_data,
                "exploit": exploit_data,
                "report": report_data
            }
        }

    def _extract_json(self, response: str) -> Dict[str, Any]:
        """Helper to extract JSON from LLM response strings"""
        try:
            # Look for JSON code blocks
            if "```json" in response:
                start = response.find("```json") + 7
                end = response.find("```", start)
                return json.loads(response[start:end].strip())
            # Or just find the first { and last }
            start = response.find("{")
            end = response.rfind("}") + 1
            if start != -1 and end != 0:
                return json.loads(response[start:end])
            return json.loads(response)
        except Exception as e:
            logger.error(f"Failed to parse JSON from agent response: {e}")
            raise e
