"""A batch of skiers spread over several Node workers.

Each worker is a separate process, so stepping 4 workers of 16 skiers uses 4
CPU cores. Episodes reset automatically: when skier i finishes, `infos[i]`
holds its run summary and terminal observation and `obs[i]` is already the
first observation of its next run (the same convention as Stable-Baselines3).
"""
from __future__ import annotations

import os

import numpy as np
from gymnasium import spaces

from .bridge import Bridge, decode


def parse_courses(spec) -> list:
    """'sprint,sunridge*2,training*3' -> ['sprint', {'name': 'sunridge', 'weight': 2.0}, ...].

    Names: any course the bridge lists (sunridge, sprint, new levels), 'training'
    for a fresh procedural course every episode, or 'training:<seed>' for one
    fixed procedural course. '*<weight>' sets how often a course is picked.
    """
    if not isinstance(spec, str):
        return list(spec)
    out = []
    for part in filter(None, (p.strip() for p in spec.split(","))):
        name, _, weight = part.partition("*")
        out.append({"name": name, "weight": float(weight)} if weight else name)
    return out


class SkidleVecEnv:
    def __init__(
        self,
        num_envs: int = 16,
        courses="sprint",
        workers: int | None = None,
        frame_skip: int = 3,
        seed: int = 0,
        reward: dict | None = None,
        max_seconds: float | None = None,
        per_env: list[str] | None = None,
    ):
        """per_env pins skier i to course per_env[i] instead of sampling `courses`."""
        workers = max(1, min(num_envs, workers or max(1, (os.cpu_count() or 2) // 2)))
        sizes = [num_envs // workers + (1 if i < num_envs % workers else 0) for i in range(workers)]
        self.courses = parse_courses(courses)
        offsets = np.cumsum([0] + sizes)
        self.bridges = [
            Bridge(
                n,
                self.courses,
                frame_skip,
                seed * 1000 + i,
                reward,
                max_seconds,
                per_env[offsets[i] : offsets[i + 1]] if per_env else None,
            )
            for i, n in enumerate(sizes)
        ]
        self.sizes = sizes
        self.num_envs = num_envs
        info = self.bridges[0].info
        self.obs_size = info["obs_size"]
        self.obs_names = info["obs_names"]
        self.obs_version = info["obs_version"]
        self.action_names = info["action_names"]
        self.frame_skip = info["frame_skip"]
        self.reward_config = info["reward"]
        # The encoder clips every feature to [-2.5, 2.5].
        self.observation_space = spaces.Box(-2.5, 2.5, (self.obs_size,), np.float32)
        self.action_space = spaces.Discrete(info["n_actions"])

    def reset(self, seed: int | None = None) -> np.ndarray:
        for i, b in enumerate(self.bridges):
            b.send(cmd="reset", seed=None if seed is None else seed * 1000 + i)
        return np.concatenate([decode(b.receive()["obs"]) for b in self.bridges]).reshape(self.num_envs, self.obs_size)

    def step(self, actions):
        actions = np.asarray(actions, dtype=np.int64)
        start = 0
        for b, n in zip(self.bridges, self.sizes):
            b.send(cmd="step", actions=actions[start : start + n].tolist())
            start += n
        obs, rewards, terminated, truncated, infos = [], [], [], [], []
        for b in self.bridges:
            r = b.receive()
            obs.append(decode(r["obs"]))
            rewards.append(decode(r["reward"]))
            terminated += r["terminated"]
            truncated += r["truncated"]
            for i, info in enumerate(r["infos"]):
                if info is not None:
                    info["final_obs"] = decode(r["final_obs"][str(i)])
                infos.append(info)
        return (
            np.concatenate(obs).reshape(self.num_envs, self.obs_size),
            np.concatenate(rewards),
            np.array(terminated, dtype=bool),
            np.array(truncated, dtype=bool),
            infos,
        )

    def set_courses(self, courses) -> None:
        """Change the map pool mid-training (curriculum learning)."""
        self.courses = parse_courses(courses)
        for b in self.bridges:
            b.call(cmd="set_courses", courses=self.courses)

    def set_reward(self, **weights) -> None:
        """Change reward weights mid-training, e.g. set_reward(miss=3.0)."""
        for b in self.bridges:
            self.reward_config = b.call(cmd="set_reward", reward=weights)["reward"]

    def close(self) -> None:
        for b in self.bridges:
            b.close()

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
