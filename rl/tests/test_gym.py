"""Run with `python -m pytest rl/tests` (or `python -m unittest discover rl/tests`)."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

RL_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RL_DIR))

import gymnasium as gym  # noqa: E402

import skidle_gym  # noqa: E402
from skidle_gym import SkidleVecEnv, parse_courses  # noqa: E402

TUCK_STRAIGHT = 4  # actions are stance*3 + steer+1: tuck, no steer


class GymTests(unittest.TestCase):
    def test_env_passes_gymnasium_checks(self):
        from gymnasium.utils.env_checker import check_env

        env = gym.make("Skidle-v0", course="sprint")
        try:
            check_env(env.unwrapped, skip_render_check=True)
        finally:
            env.close()

    def test_physics_match_the_game(self):
        # GAME_PLAN.md: a scripted tuck down the middle finishes the sprint in
        # 14.50 s and misses all eight gates. The gym must agree exactly.
        env = gym.make("Skidle-v0", course="sprint", reward={"gate_shaping": 0, "steer_change": 0})
        env.reset(seed=0)
        total_reward, done = 0.0, False
        while not done:
            _, r, term, trunc, info = env.step(TUCK_STRAIGHT)
            total_reward += r
            done = term or trunc
        env.close()
        self.assertTrue(info["finished"])
        self.assertAlmostEqual(info["time"], 14.5, places=6)
        self.assertEqual(info["penalty"], 16)
        # Without shaping the return is "seconds faster than a 25 m/s skier".
        self.assertAlmostEqual(total_reward, 400 / 25 - info["total"], delta=0.06)

    def test_vec_env_autoresets_and_pins_courses(self):
        with SkidleVecEnv(3, "sprint", workers=2, per_env=["sprint", "sunridge", "training:5"]) as env:
            obs = env.reset(seed=1)
            self.assertEqual(obs.shape, (3, env.obs_size))
            self.assertEqual(len(env.obs_names), env.obs_size)
            seen = {}
            for _ in range(2000):
                obs, rew, term, trunc, infos = env.step(np.full(3, TUCK_STRAIGHT))
                self.assertTrue(np.isfinite(obs).all() and np.isfinite(rew).all())
                for i, info in enumerate(infos):
                    if info:
                        self.assertEqual(info["final_obs"].shape, (env.obs_size,))
                        seen.setdefault(i, info["course"])
                if len(seen) == 3:
                    break
        self.assertEqual(seen, {0: "Slalom sprint", 1: "Sunridge", 2: "Training 5"})

    def test_strict_mode_ends_a_run_on_a_miss(self):
        with SkidleVecEnv(1, "sprint", workers=1, reward={"miss_ends_run": True}) as env:
            env.reset()
            for _ in range(1000):
                _, rew, term, _, infos = env.step([TUCK_STRAIGHT])
                if term[0]:
                    break
        self.assertFalse(infos[0]["finished"])
        self.assertEqual(infos[0]["penalty"], 2)
        self.assertLess(rew[0], -10)  # the rest of the course is charged too

    def test_course_spec_parsing(self):
        self.assertEqual(
            parse_courses("sprint, sunridge*2,training:9"),
            ["sprint", {"name": "sunridge", "weight": 2.0}, "training:9"],
        )
        self.assertIn("sunridge", skidle_gym.list_courses())


class PolicyExportTests(unittest.TestCase):
    def test_torch_numpy_and_browser_agree(self):
        import torch

        from skidle_gym.policy import Agent, JsonPolicy, export_policy

        torch.manual_seed(0)
        with SkidleVecEnv(4, "sprint,sunridge", workers=1) as env:
            obs = env.reset(seed=3)
            for _ in range(40):
                obs, *_ = env.step(np.random.randint(0, 9, 4))
            agent = Agent(env.obs_size, 9, (32, 32))
            agent.update_obs_stats(torch.tensor(obs))
            with torch.no_grad():
                for m in agent.actor:
                    if isinstance(m, torch.nn.Linear):
                        m.weight.normal_(0, 0.5)
            path = Path(tempfile.mkdtemp()) / "policy.json"
            export_policy(agent, path, env.frame_skip, env.obs_names, env.obs_version)
        with torch.no_grad():
            torch_logits = agent.actor(agent.normalize(torch.tensor(obs))).numpy()
        np.testing.assert_allclose(JsonPolicy(path).logits(obs), torch_logits, atol=1e-3)
        script = (
            "import {policyLogits} from './src/opponents/PolicyDriver.mjs';"
            "import {readFileSync} from 'node:fs';"
            f"const p=JSON.parse(readFileSync({json.dumps(str(path))},'utf8'));"
            f"const obs={json.dumps(obs.tolist())};"
            "console.log(JSON.stringify(obs.map(o=>policyLogits(p,o))))"
        )
        out = subprocess.run(
            ["node", "--input-type=module", "-e", script], cwd=RL_DIR.parent, capture_output=True, text=True, check=True
        )
        np.testing.assert_allclose(np.array(json.loads(out.stdout)), torch_logits, atol=1e-3)


class TrainingSmokeTests(unittest.TestCase):
    def test_train_and_evaluate_end_to_end(self):
        import train
        import evaluate

        name = "test_smoke"
        args = train.parse_args(
            ["--name", name, "--steps", "2048", "--envs", "8", "--rollout", "128", "--workers", "1",
             "--demos", "2", "--bc-epochs", "1", "--quiet"]
        )
        out = train.train(args)
        for f in ("checkpoint.pt", "policy.json", "progress.csv"):
            self.assertTrue((out / f).exists(), f)
        results = evaluate.main([str(out / "policy.json"), "--courses", "sprint", "--json"])
        self.assertEqual(len(results), 1)
        import shutil

        shutil.rmtree(out)


if __name__ == "__main__":
    unittest.main()
