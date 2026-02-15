# sentinel_elite/autonomy/self_goal_engine.py

import json
import time
from openai import OpenAI

client = OpenAI()

class SelfGoalEngine:

    def __init__(self, memory_system, skill_system):
        self.memory = memory_system
        self.skills = skill_system

    async def generate_goals(self):

        memories = await self.memory.retrieve(
            "security gaps anomalies failures threat trends",
            k=15
        )

        prompt = f"""
        You are an autonomous cyber defense strategist.

        Generate NEW proactive goals.

        Consider:
        - Repeated failures
        - Missing skills
        - Emerging threats
        - Optimization opportunities

        Memories:
        {json.dumps(memories)}

        Output JSON list of goals.
        """

        resp = client.responses.create(
            model="gpt-4.1",
            input=prompt,
            response_format={"type": "json_object"}
        )

        goals = json.loads(resp.output[0].content[0].text)

        return [
            {
                "goal": g,
                "priority": 0.7,
                "created_at": time.time(),
                "source": "self_generated"
            }
            for g in goals.get("goals", [])
        ]