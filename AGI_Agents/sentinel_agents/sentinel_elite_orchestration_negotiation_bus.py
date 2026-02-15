# sentinel_elite/orchestration/negotiation_bus.py

import redis
import json
import uuid
import time

class AgentNegotiationBus:

    def __init__(self, redis_url="redis://localhost:6379"):
        self.redis = redis.from_url(redis_url, decode_responses=True)

    def announce_task(self, task, required_caps):

        task_id = str(uuid.uuid4())

        payload = {
            "task_id": task_id,
            "task": task,
            "required_caps": required_caps,
            "created": time.time()
        }

        self.redis.publish("agent_tasks", json.dumps(payload))
        return task_id

    def submit_bid(self, agent_id, task_id, confidence, cost):

        bid = {
            "agent_id": agent_id,
            "task_id": task_id,
            "confidence": confidence,
            "cost": cost,
            "timestamp": time.time()
        }

        self.redis.lpush(f"bids:{task_id}", json.dumps(bid))

    def select_winner(self, task_id):

        bids = self.redis.lrange(f"bids:{task_id}", 0, 20)

        best = None
        best_score = 0

        for b in bids:
            bid = json.loads(b)
            score = bid["confidence"] * 0.7 + (1 / (1 + bid["cost"])) * 0.3

            if score > best_score:
                best = bid
                best_score = score

        return best