"""The single-skier Gymnasium environment: `gymnasium.make("Skidle-v0")`.

Use this one to poke at the game from a notebook, to run `check_env`, or with
any RL library that expects a plain `gymnasium.Env`. For training, the batched
`SkidleVecEnv` is far faster because one Node process steps many skiers.
"""
from __future__ import annotations

import gymnasium as gym
import numpy as np

from .vec_env import SkidleVecEnv


class SkidleEnv(gym.Env):
    """Observation: 71 floats (see OBS_NAMES / rl/README.md).
    Action: Discrete(9) = steer {left, straight, right} x {glide, tuck, brake}.
    Reward: seconds gained on a 25 m/s reference skier, minus 2 per missed gate,
    plus small shaping terms (see DEFAULT_REWARD in rl/bridge.mjs).
    """

    metadata = {"render_modes": []}

    def __init__(self, course="sprint", frame_skip=3, reward=None, max_seconds=None):
        super().__init__()
        self._vec = SkidleVecEnv(1, course, workers=1, frame_skip=frame_skip, reward=reward, max_seconds=max_seconds)
        self.observation_space = self._vec.observation_space
        self.action_space = self._vec.action_space
        self.obs_names = self._vec.obs_names
        self.action_names = self._vec.action_names

    def reset(self, *, seed=None, options=None):
        super().reset(seed=seed)
        obs = self._vec.reset(seed=seed)
        return obs[0], {}

    def step(self, action):
        obs, reward, terminated, truncated, infos = self._vec.step([int(action)])
        info = infos[0] or {}
        if info:
            # The bridge already started the next run; hand back the final frame.
            obs = info.pop("final_obs")[None]
        return obs[0], float(reward[0]), bool(terminated[0]), bool(truncated[0]), info

    def close(self):
        self._vec.close()
