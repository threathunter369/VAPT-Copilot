# sentinel_ml/multi_agent_orchestrator.py
import asyncio
import logging
from datetime import datetime
from typing import Dict, List, Any

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")

class MultiAgentOrchestrator:
    """
    Orchestrates multiple security ML agents:
    - Threat Prioritization
    - Continuous Learning
    - Exploit Prediction
    - Threat Intelligence Enrichment
    """
    
    def __init__(self):
        self.agents: Dict[str, Any] = {}  # Registered agents
        self.audit_logs: List[Dict] = []
        logging.info("MultiAgentOrchestrator initialized.")
    
    # ------------------------
    # Agent Management
    # ------------------------
    def register_agent(self, name: str, agent_obj: Any):
        """Register a new agent dynamically"""
        if name in self.agents:
            logging.warning(f"Agent {name} already registered. Overwriting.")
        self.agents[name] = agent_obj
        logging.info(f"Registered agent: {name}")
    
    def unregister_agent(self, name: str):
        """Remove an agent"""
        if name in self.agents:
            del self.agents[name]
            logging.info(f"Unregistered agent: {name}")
    
    def list_agents(self):
        return list(self.agents.keys())
    
    # ------------------------
    # Task Orchestration
    # ------------------------
    async def run_agent_task(self, agent_name: str, task_name: str, *args, **kwargs):
        """
        Run a task on a specific agent asynchronously
        """
        agent = self.agents.get(agent_name)
        if not agent:
            logging.error(f"Agent {agent_name} not found.")
            return None
        task = getattr(agent, task_name, None)
        if not task:
            logging.error(f"Task {task_name} not found in agent {agent_name}.")
            return None
        logging.info(f"Running {task_name} on agent {agent_name}...")
        if asyncio.iscoroutinefunction(task):
            result = await task(*args, **kwargs)
        else:
            # Run synchronous tasks in executor
            loop = asyncio.get_running_loop()
            result = await loop.run_in_executor(None, lambda: task(*args, **kwargs))
        # Log execution
        self.audit_logs.append({
            "timestamp": datetime.now(),
            "agent": agent_name,
            "task": task_name,
            "result_summary": str(result)[:100]
        })
        return result
    
    async def broadcast_task(self, task_name: str, *args, agent_names: List[str] = None, **kwargs):
        """
        Run a task across multiple agents and collect results
        """
        targets = agent_names or self.list_agents()
        tasks = [self.run_agent_task(agent, task_name, *args, **kwargs) for agent in targets]
        results = await asyncio.gather(*tasks)
        return dict(zip(targets, results))
    
    # ------------------------
    # Audit & Monitoring
    # ------------------------
    def get_audit_logs(self, last_n: int = 10):
        """Return the last N audit logs"""
        return self.audit_logs[-last_n:]
    
    # ------------------------
    # Example Multi-Agent Prediction
    # ------------------------
    async def prioritize_vulnerabilities(self, vulnerabilities: list, context_obj):
        """
        Run threat prioritization across multiple vulnerabilities
        """
        results = []
        for vuln in vulnerabilities:
            # Broadcast to all prioritization agents only
            result = await self.broadcast_task('calculate_priority_score', vuln, context_obj)
            results.append(result)
        return results

# ------------------------
# Example Usage (Async)
# ------------------------
if __name__ == "__main__":
    import asyncio
    from sentinel_ml.prioritization_engine_v3 import ThreatPrioritizationML, Vulnerability, Context
    from sentinel_ml.ContinuousLearning import ContinuousLearningPipeline

    async def main_demo():
        # Initialize pipeline
        learning_pipeline = ContinuousLearningPipeline(retrain_threshold=3)
        threat_engine = ThreatPrioritizationML(learning_pipeline=learning_pipeline)
        
        orchestrator = MultiAgentOrchestrator()
        orchestrator.register_agent("ThreatEngine", threat_engine)
        
        # Simulate vulnerabilities
        vuln_list = [Vulnerability(id=f"VULN-{i+1}", description="Remote code execution") for i in range(5)]
        context = Context(asset_id="SERVER-01", asset_name="Finance-DB", asset_criticality=9)
        
        # Run prioritization
        results = await orchestrator.prioritize_vulnerabilities(vuln_list, context)
        for r in results:
            print(r)
        
        # Show audit logs
        logs = orchestrator.get_audit_logs()
        print("\nAudit Logs:")
        for log in logs:
            print(log)
    
    asyncio.run(main_demo())