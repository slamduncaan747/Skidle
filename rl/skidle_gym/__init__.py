"""Skidle gym: train reinforcement-learning skiers on the real game physics."""
import gymnasium as gym

from .bridge import Bridge, list_courses
from .env import SkidleEnv
from .vec_env import SkidleVecEnv, parse_courses

if "Skidle-v0" not in gym.registry:
    gym.register(id="Skidle-v0", entry_point="skidle_gym.env:SkidleEnv")

__all__ = ["Bridge", "SkidleEnv", "SkidleVecEnv", "list_courses", "parse_courses"]
