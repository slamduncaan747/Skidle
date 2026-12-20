"""Stable-Baselines3 adapter for the batched skiers.

    from skidle_gym.sb3 import make_sb3_env
    env = make_sb3_env(num_envs=32, courses="sprint")
    model = stable_baselines3.PPO("MlpPolicy", env)

SB3's own `make_vec_env(SkidleEnv)` also works, but starts one Node process
per skier; this adapter steps them in batches and is several times faster.
"""
from __future__ import annotations

import numpy as np
from stable_baselines3.common.vec_env import VecEnv, VecMonitor

from .vec_env import SkidleVecEnv


class SkidleSB3VecEnv(VecEnv):
    def __init__(self, **kwargs):
        self.skidle = SkidleVecEnv(**kwargs)
        super().__init__(self.skidle.num_envs, self.skidle.observation_space, self.skidle.action_space)
        self._actions = None

    def reset(self):
        obs = self.skidle.reset(seed=self._seeds[0])
        self._reset_seeds()
        return obs

    def step_async(self, actions):
        self._actions = actions

    def step_wait(self):
        obs, rewards, terminated, truncated, infos = self.skidle.step(self._actions)
        out = []
        for i, info in enumerate(infos):
            if info is None:
                out.append({})
                continue
            info = dict(info)
            info["terminal_observation"] = info.pop("final_obs")
            info["TimeLimit.truncated"] = bool(truncated[i] and not terminated[i])
            out.append(info)
        return obs, rewards, terminated | truncated, out

    def close(self):
        self.skidle.close()

    def get_attr(self, attr_name, indices=None):
        return [getattr(self.skidle, attr_name)] * len(self._get_indices(indices))

    def set_attr(self, attr_name, value, indices=None):
        setattr(self.skidle, attr_name, value)

    def env_method(self, method_name, *args, indices=None, **kwargs):
        return [getattr(self.skidle, method_name)(*args, **kwargs)]

    def env_is_wrapped(self, wrapper_class, indices=None):
        return [False] * len(self._get_indices(indices))


def make_sb3_env(**kwargs) -> VecMonitor:
    """Batched skiers with episode stats (`info["episode"]`) for SB3 logging."""
    return VecMonitor(SkidleSB3VecEnv(**kwargs), info_keywords=("total", "penalty", "course"))
