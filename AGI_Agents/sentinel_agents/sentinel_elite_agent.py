# sentinel_elite/elite_agent.py

import google.generativeai as genai
import json
import time
import logging
import asyncio
import os
from typing import Dict, Any, Optional, List
from dotenv import load_dotenv

logger = logging.getLogger(__name__)

# Gemini model IDs are now typically referenced as "models/<name>"
def _normalize_gemini_model_id(model: str) -> str:
    model = (model or "").strip()
    if not model:
        return "models/gemini-1.5-flash-8b"
    return model if model.startswith("models/") else f"models/{model}"

# Load environment variables
env_paths = [
    os.path.join(os.path.dirname(__file__), '..', '..', '.env.local'),
    os.path.join(os.path.dirname(__file__), '..', '.env.local'),
    '.env.local'
]
for path in env_paths:
    if os.path.exists(path):
        load_dotenv(dotenv_path=path)
        break

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)


class EliteSecurityAgent:
    """
    Elite Autonomous Security Agent

    Capabilities:
    - Goal execution via LLM planning
    - Tool orchestration (Responses API tool calling)
    - Skill learning feedback
    - Memory reinforcement
    - Self-goal autonomous cycle
    - Multi-agent negotiation
    - RL-based tool optimization
    - Natural language chat interface
    """

    def __init__(
        self,
        agent_id: str = "Sentinel-Elite-AI",
        memory=None,
        skill_system=None,
        decomposer=None,
        tools: Optional[Dict[str, Dict[str, Any]]] = None,
        self_goal_engine=None,
        negotiation_bus=None,
        rl_optimizer=None,
        api_key: Optional[str] = None,
        model: str = "gemini-1.5-flash-8b",
    ):
        self.agent_id = agent_id
        self.memory = memory
        self.skill_system = skill_system
        self.decomposer = decomposer
        self.tools = tools or {}

        # Advanced autonomy modules
        self.self_goal_engine = self_goal_engine
        self.negotiation_bus = negotiation_bus
        self.rl_optimizer = rl_optimizer
        
        # Gemini configuration
        api_key = api_key or GEMINI_API_KEY or os.getenv("AI_STUDIO_API_KEY") or os.getenv("AI_Studio_API_KEY")
        if not api_key:
            raise ValueError("GEMINI_API_KEY must be provided or set in environment variables")
        genai.configure(api_key=api_key)

        # Allow overriding model via env, normalize for current API
        model = os.getenv("GEMINI_MODEL", model)
        self.model_id = _normalize_gemini_model_id(model)
        self.model = genai.GenerativeModel(self.model_id)
        self.conversation_history = []  # Simple in-memory conversation history

    # -------------------------------------------------
    # MAIN EXECUTION (Goal Driven)
    # -------------------------------------------------

    async def execute(self, goal: str):

        logger.info(f"[{self.agent_id}] Executing goal: {goal}")

        memories = []
        if self.memory:
            try:
                memories = await self.memory.retrieve(goal)
            except Exception as e:
                logger.warning(f"Memory retrieval failed: {e}")

        plan = {}
        if self.decomposer:
            try:
                plan = await self.decomposer.decompose(
                    goal,
                    list(self.tools.keys())
                )
            except Exception as e:
                logger.warning(f"Plan decomposition failed: {e}")
                # Fallback plan
                plan = {"goal": goal, "subgoals": []}

        # Use Gemini for plan execution
        prompt = f"""
        Execute plan intelligently.

        Plan:
        {json.dumps(plan)}

        Relevant Memories:
        {json.dumps(memories)}
        """
        
        loop = asyncio.get_event_loop()
        resp = await loop.run_in_executor(
            None,
            lambda: self.model.generate_content(prompt)
        )
        response_text = resp.text

        tool_sequence = []
        start = time.time()

        try:
            # Parse response and extract tool calls if any
            # For now, simplified execution - tools can be called based on plan
            # In future, can enhance with function calling
            if self.tools:
                # Execute tools based on plan
                for subgoal in plan.get("subgoals", []):
                    for task in subgoal.get("tasks", []):
                        tool_name = task.get("tool")
                        if tool_name and tool_name in self.tools:
                            try:
                                params = task.get("params", {})
                                result = await self.tools[tool_name]["func"](params)
                                tool_sequence.append(tool_name)
                            except Exception as e:
                                logger.warning(f"Tool {tool_name} execution failed: {e}")

        except Exception as e:
            logger.exception("Tool execution failure")
            raise e

        latency = time.time() - start

        # Skill Learning Feedback (if skill_system available)
        if self.skill_system:
            self.skill_system.record_execution(
                task_type="security_goal",
                tool_sequence=tool_sequence,
                success=True,
                latency=latency,
            )

        # Memory Reinforcement (if memory available)
        if self.memory:
            await self.memory.store_memory(
                f"Executed goal {goal} with tools {tool_sequence}",
                importance=0.9,
            )

        return {
            "status": "completed",
            "tools_used": tool_sequence,
            "latency": latency,
            "response": response_text,
        }

    # -------------------------------------------------
    # AUTONOMOUS SELF-GOAL LOOP
    # -------------------------------------------------

    async def autonomous_cycle(self):

        if not all([
            self.self_goal_engine,
            self.negotiation_bus,
            self.rl_optimizer
        ]):
            raise RuntimeError("Autonomy modules not fully configured")

        logger.info(f"[{self.agent_id}] Starting autonomous cycle")

        # 1️⃣ Generate Self Goals
        new_goals = await self.self_goal_engine.generate_goals()

        for goal in new_goals:

            goal_text = goal["goal"]

            logger.info(f"[{self.agent_id}] New self-goal → {goal_text}")

            # 2️⃣ Announce Task
            task_id = self.negotiation_bus.announce_task(
                goal_text,
                ["security", "analysis"]
            )

            # 3️⃣ Submit Bid
            self.negotiation_bus.submit_bid(
                agent_id=self.agent_id,
                task_id=task_id,
                confidence=0.8,
                cost=0.3,
            )

            winner = self.negotiation_bus.select_winner(task_id)

            if winner and winner["agent_id"] == self.agent_id:

                logger.info(f"[{self.agent_id}] Won negotiation → {task_id}")

                state = "security_goal"
                actions = list(self.tools.keys())

                chosen_tool = self.rl_optimizer.select_action(
                    state,
                    actions
                )

                start = time.time()

                try:
                    result = await self.tools[chosen_tool]["func"]({})

                    success = True

                except Exception:
                    logger.exception("Autonomous tool execution failed")
                    success = False

                latency = time.time() - start

                reward = self.rl_optimizer.compute_reward(
                    success=success,
                    latency=latency,
                )

                self.rl_optimizer.update_q(
                    state,
                    chosen_tool,
                    reward
                )

                logger.info(
                    f"[{self.agent_id}] RL Updated → {chosen_tool} reward={reward:.3f}"
                )

    # -------------------------------------------------
    # CHAT INTERFACE (Natural Language)
    # -------------------------------------------------

    async def chat(self, message: str, context: Dict = None, history: List[Dict] = None) -> str:
        """
        Natural language chat interface for Elite Security Agent
        
        Args:
            message: User's message/query
            context: Additional context (e.g., vulnerability details, tech stack)
            history: Conversation history in format [{"role": "user|assistant", "content": "..."}]
        
        Returns:
            Agent's response as string
        """
        logger.info(f"[{self.agent_id}] Chat request: {message[:100]}...")
        
        # Build conversation history
        conversation_parts = []
        if history:
            for msg in history:
                role = msg.get('role', 'user')
                content = msg.get('content', '')
                if content:
                    conversation_parts.append(f"{'User' if role == 'user' else 'Assistant'}: {content}")
        
        # Build context-aware prompt
        context_str = ""
        if context:
            if context.get('finding_details'):
                finding = context['finding_details']
                context_str = f"""
SECURITY FINDING CONTEXT:
- Vulnerability: {finding.get('name', 'Unknown')}
- Severity: {finding.get('severity', 'Unknown')}
- Category: {finding.get('category', 'Unknown')}
- CVSS Score: {finding.get('cvss_score', 'N/A')}
- Location: {finding.get('location', 'Unknown')}
- Description: {finding.get('description', 'No description')}
- Remediation: {finding.get('remediation', 'No remediation provided')}
"""
            if context.get('tech_stack'):
                tech = context['tech_stack']
                context_str += f"""
TECH STACK:
- Framework: {tech.get('framework', 'Unknown')}
- Server: {tech.get('server', 'Unknown')}
- Database: {tech.get('database', 'Unknown')}
"""
        
        # Build full prompt
        history_text = "\n".join(conversation_parts) if conversation_parts else ""
        
        system_prompt = f"""You are Sentinel Elite AI, an advanced autonomous Cybersecurity Agent for a SaaS Security Operations platform.

Your capabilities:
- Expert security analysis and vulnerability assessment
- Clear explanations of security issues and their impact
- Step-by-step remediation guidance
- Threat intelligence and risk assessment
- Compliance and best practices recommendations

{context_str}

Respond naturally, professionally, and helpfully. Be concise but thorough. Focus on actionable security insights."""

        full_prompt = f"""{system_prompt}

{history_text}

User: {message}

Assistant:"""

        try:
            # Generate response using Gemini
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: self.model.generate_content(full_prompt)
            )
            
            response_text = response.text
            
            # Store in conversation history
            self.conversation_history.append({"role": "user", "content": message})
            self.conversation_history.append({"role": "assistant", "content": response_text})
            
            # Keep history manageable (last 20 messages)
            if len(self.conversation_history) > 20:
                self.conversation_history = self.conversation_history[-20:]
            
            # Store in memory if available
            if self.memory:
                try:
                    await self.memory.store_memory(
                        f"User asked: {message}. Agent responded: {response_text[:200]}",
                        importance=0.7,
                    )
                except Exception as e:
                    logger.warning(f"Failed to store memory: {e}")
            
            logger.info(f"[{self.agent_id}] Response generated: {len(response_text)} chars")
            return response_text
            
        except Exception as e:
            logger.error(f"Chat error: {e}", exc_info=True)
            return f"I apologize, but I encountered an error processing your request: {str(e)}. Please try rephrasing your question."