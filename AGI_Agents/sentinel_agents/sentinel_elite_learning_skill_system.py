# sentinel_elite/learning/skill_system.py

import redis
import json
import time

class SkillLearningSystem:

    def __init__(self, redis_url="redis://localhost:6379"):
        self.redis = redis.from_url(redis_url, decode_responses=True)

    def record_execution(self, task_type, tool_sequence, success, latency):

        key = f"skill:{task_type}:{'-'.join(tool_sequence)}"

        existing = self.redis.get(key)

        if existing:
            data = json.loads(existing)
            data["runs"] += 1
            data["success"] += int(success)
            data["avg_latency"] = (data["avg_latency"] + latency) / 2
        else:
            data = {
                "task_type": task_type,
                "tool_sequence": tool_sequence,
                "runs": 1,
                "success": int(success),
                "avg_latency": latency
            }

        self.redis.set(key, json.dumps(data))

    def get_best_sequence(self, task_type):

        pattern = f"skill:{task_type}:*"
        best = None
        best_score = 0

        for key in self.redis.scan_iter(pattern):
            data = json.loads(self.redis.get(key))
            success_rate = data["success"] / data["runs"]

            score = success_rate * 0.8 + (1 / (1 + data["avg_latency"])) * 0.2

            if score > best_score:
                best = data
                best_score = score

        return best