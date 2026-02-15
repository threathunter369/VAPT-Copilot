# sentinel_elite/learning/rl_tool_optimizer.py

import redis
import json
import random

class RLToolOptimizer:

    def __init__(self, redis_url="redis://localhost:6379"):
        self.redis = redis.from_url(redis_url, decode_responses=True)

    def get_q(self, state, action):
        key = f"q:{state}:{action}"
        val = self.redis.get(key)
        return float(val) if val else 0.0

    def update_q(self, state, action, reward, alpha=0.2):

        old_q = self.get_q(state, action)
        new_q = old_q + alpha * (reward - old_q)

        self.redis.set(f"q:{state}:{action}", new_q)

    def select_action(self, state, actions, epsilon=0.2):

        if random.random() < epsilon:
            return random.choice(actions)

        scores = [(a, self.get_q(state, a)) for a in actions]
        scores.sort(key=lambda x: x[1], reverse=True)

        return scores[0][0] if scores else random.choice(actions)

    def compute_reward(self, success, latency, impact=1.0):

        reward = 0

        if success:
            reward += 1.0

        reward += impact * 0.5
        reward -= latency * 0.1

        return reward