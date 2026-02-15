# sentinel_elite/planning/goal_decomposer.py

from openai import OpenAI
import json

client = OpenAI()

class GoalDecomposer:

    async def decompose(self, goal, tools):

        schema = {
            "type": "object",
            "properties": {
                "goal": {"type": "string"},
                "subgoals": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "name": {"type": "string"},
                            "tasks": {
                                "type": "array",
                                "items": {
                                    "type": "object",
                                    "properties": {
                                        "action": {"type": "string"},
                                        "tool": {"type": "string"},
                                        "params": {"type": "object"}
                                    },
                                    "required": ["action"]
                                }
                            }
                        }
                    }
                }
            },
            "required": ["goal", "subgoals"]
        }

        resp = client.responses.create(
            model="gpt-4.1",
            input=f"""
            Decompose goal into hierarchical plan.

            Tools:
            {tools}

            Goal:
            {goal}
            """,
            response_format={
                "type": "json_schema",
                "json_schema": schema
            }
        )

        return json.loads(resp.output[0].content[0].text)