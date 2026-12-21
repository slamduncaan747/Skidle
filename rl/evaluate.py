"""Measure a trained skier: greedy runs on named courses and on unseen maps.

    python rl/evaluate.py rl/runs/sprint/checkpoint.pt --courses sprint
    python rl/evaluate.py rl/runs/allround/policy.json --unseen 50

Accepts a checkpoint (.pt) or an exported policy (.json). Training reports the
*stochastic* policy, which still explores; this reports the greedy one the
game races with. By default it runs every daily track both ways plus Comet,
Sunridge and the Sprint. `--unseen N` runs N procedural tracks the policy
cannot have seen (seeds from 4,000,000,000 up; training draws seeds below
1,000,000,001) to measure generalisation; `--unseen-kind training` uses the
older slalom-style procedural maps instead.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from skidle_gym import SkidleVecEnv, list_courses


def fixed_courses():
    """Every fixed course the game has: each daily track both ways, Comet, Sunridge and Sprint."""
    return [c for c in list_courses() if "<" not in c and c not in ("daily", "trail", "training")]


def load_greedy(path):
    path = Path(path)
    if path.suffix == ".json":
        from skidle_gym.policy import JsonPolicy

        pol = JsonPolicy(path)
        return pol.greedy, pol.frame_skip
    import torch

    from skidle_gym.policy import load_checkpoint

    agent, ckpt = load_checkpoint(path)
    return (lambda obs: agent.greedy(torch.tensor(obs)).numpy()), ckpt["frame_skip"]


def run_courses(act, frame_skip, names, workers=None):
    """One greedy run per course name, all stepped together in a batch."""
    results = [None] * len(names)
    with SkidleVecEnv(len(names), "sprint", workers=workers, frame_skip=frame_skip, per_env=names) as envs:
        obs = envs.reset(seed=0)
        while any(r is None for r in results):
            obs, _, _, _, infos = envs.step(act(obs))
            for i, info in enumerate(infos):
                if info is not None and results[i] is None:
                    info.pop("final_obs")
                    results[i] = info
    return results


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("policy", help="checkpoint.pt or policy.json")
    p.add_argument("--courses", help="comma-separated course names (default: every fixed course)")
    p.add_argument("--unseen", type=int, default=0, help="also test on N procedural maps")
    p.add_argument("--unseen-kind", default="trail", choices=["trail", "training"], help="trail: daily-style tracks")
    p.add_argument("--json", action="store_true")
    args = p.parse_args(argv)
    act, frame_skip = load_greedy(args.policy)
    names = [c for c in args.courses.split(",") if c] if args.courses else fixed_courses()
    named_count = len(names)
    names += [f"{args.unseen_kind}:{4_000_000_000 + i}" for i in range(args.unseen)]
    results = run_courses(act, frame_skip, names)
    if args.json:
        print(json.dumps(results))
        return results
    named = results[:named_count]
    for r in named:
        flag = "" if r["finished"] else "  DNF"
        print(f"{r['course']:<26} total {r['total']:7.2f}s  time {r['time']:7.2f}s  misses {r['penalty'] // 2:>2}/{r['gates']}  pumps {r['pumps']}{flag}")
    unseen = results[named_count:]
    if unseen:
        miss_rate = np.mean([u["penalty"] / 2 / max(1, u["gates"]) for u in unseen])
        pace = np.mean([u["length"] / u["time"] * 2.236936 for u in unseen if u["finished"]])
        print(
            f"{len(unseen)} unseen maps: finished {np.mean([u['finished'] for u in unseen]):.0%}, "
            f"gates missed {miss_rate:.1%}, average pace {pace:.1f} mph"
        )
    return results


if __name__ == "__main__":
    main()
