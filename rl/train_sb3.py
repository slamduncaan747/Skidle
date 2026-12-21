"""Train with Stable-Baselines3 instead of the hand-written PPO in train.py.

    python rl/train_sb3.py --algo ppo --courses sprint --steps 2000000
    python rl/train_sb3.py --algo dqn --courses sprint --steps 1000000

Use this to compare algorithms with a well-tested library. The result is
exported to the same policy.json format the game races with (MLP policies
with tanh, SB3's default for PPO/A2C; DQN's ReLU Q-network also exports, and
its Q-values work as logits for the greedy driver).
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from stable_baselines3 import A2C, DQN, PPO

from skidle_gym.policy import POLICY_FORMAT
from skidle_gym.sb3 import make_sb3_env

RL_DIR = Path(__file__).resolve().parent
ALGOS = {"ppo": PPO, "a2c": A2C, "dqn": DQN}


def export_sb3(model, env, path, meta):
    """SB3 policy -> policy.json. VecNormalize stats become obs_mean/obs_std."""
    pol = model.policy
    if isinstance(model, DQN):
        modules = list(pol.q_net.q_net)
    else:
        modules = list(pol.mlp_extractor.policy_net) + [pol.action_net]
    linears = [m for m in modules if isinstance(m, torch.nn.Linear)]
    acts = [m for m in modules if not isinstance(m, torch.nn.Linear)]
    act_name = "tanh" if any(isinstance(a, torch.nn.Tanh) for a in acts) else "relu"
    skidle = env.venv.skidle if hasattr(env, "venv") else env.skidle
    layers = [
        {
            "weight": l.weight.detach().cpu().numpy().round(6).tolist(),
            "bias": l.bias.detach().cpu().numpy().round(6).tolist(),
            "activation": "linear" if i == len(linears) - 1 else act_name,
        }
        for i, l in enumerate(linears)
    ]
    doc = {
        "format": POLICY_FORMAT,
        "obs_version": skidle.obs_version,
        "obs_size": skidle.obs_size,
        "n_actions": int(skidle.action_space.n),
        "frame_skip": skidle.frame_skip,
        "obs_names": skidle.obs_names,
        "obs_mean": [0.0] * skidle.obs_size,
        "obs_std": [1.0] * skidle.obs_size,
        "obs_clip": 1e9,
        "layers": layers,
        "meta": meta,
    }
    Path(path).write_text(json.dumps(doc, separators=(",", ":")))


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--algo", choices=ALGOS, default="ppo")
    p.add_argument("--courses", default="sprint")
    p.add_argument("--steps", type=float, default=2e6)
    p.add_argument("--envs", type=int, default=32)
    p.add_argument("--workers", type=int, default=None)
    p.add_argument("--name", default=None)
    p.add_argument("--seed", type=int, default=1)
    p.add_argument("--device", default="cpu")
    args = p.parse_args(argv)
    name = args.name or f"sb3_{args.algo}_{args.courses.replace(',', '+').replace('*', 'x')}"
    out = RL_DIR / "runs" / name
    out.mkdir(parents=True, exist_ok=True)

    env = make_sb3_env(num_envs=args.envs, courses=args.courses, workers=args.workers, seed=args.seed)
    common = dict(verbose=1, seed=args.seed, device=args.device, tensorboard_log=str(out / "tb"))
    if args.algo == "ppo":
        model = PPO("MlpPolicy", env, n_steps=256, batch_size=1024, n_epochs=4, gamma=0.99, ent_coef=0.01,
                    policy_kwargs=dict(net_arch=dict(pi=[128, 128], vf=[128, 128])), **common)
    elif args.algo == "a2c":
        model = A2C("MlpPolicy", env, n_steps=16, gamma=0.99, ent_coef=0.01, **common)
    else:
        model = DQN("MlpPolicy", env, learning_starts=20_000, buffer_size=300_000, batch_size=256,
                    train_freq=4, target_update_interval=2_000, exploration_fraction=0.2, gamma=0.99,
                    policy_kwargs=dict(net_arch=[128, 128]), **common)
    model.learn(total_timesteps=int(args.steps), progress_bar=False)
    model.save(out / "model")
    export_sb3(model, env, out / "policy.json", {"algo": args.algo, "courses": args.courses, "steps": int(args.steps)})
    env.close()
    print(f"Saved {out / 'model.zip'} and {out / 'policy.json'}")


if __name__ == "__main__":
    main()
