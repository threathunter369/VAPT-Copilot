# sentinel_elite/memory/elitememory.py

import redis
import json
import time
import numpy as np
from typing import List, Dict
from openai import OpenAI

client = OpenAI()

class EliteMemorySystem:

    def __init__(self, redis_url="redis://localhost:6379"):
        self.redis = redis.from_url(redis_url, decode_responses=True)

    async def embed(self, text: str):
        emb = client.embeddings.create(
            model="text-embedding-3-large",
            input=text
        )
        return np.array(emb.data[0].embedding)

    async def store_memory(self, text, importance=0.5):
        embedding = await self.embed(text)

        memory = {
            "text": text,
            "importance": importance,
            "timestamp": time.time(),
            "embedding": embedding.tolist()
        }

        self.redis.lpush("elite_memory", json.dumps(memory))

    async def retrieve(self, query, k=5):

        query_emb = await self.embed(query)

        memories = self.redis.lrange("elite_memory", 0, 200)

        scored = []

        for mem in memories:
            m = json.loads(mem)
            emb = np.array(m["embedding"])

            sim = np.dot(query_emb, emb) / (
                np.linalg.norm(query_emb) * np.linalg.norm(emb)
            )

            recency = 1 / (1 + (time.time() - m["timestamp"]))
            importance = m["importance"]

            score = sim * 0.6 + recency * 0.2 + importance * 0.2
            scored.append((score, m))

        scored.sort(key=lambda x: x[0], reverse=True)
        return [x[1] for x in scored[:k]]