"""Train an RL skier with Proximal Policy Optimisation (PPO).

    python rl/train.py --courses sprint --steps 3000000 --name sprint
    python rl/train.py --courses "sprint,sunridge,training*2" --init rl/runs/sprint/checkpoint.pt --name allround

Everything PPO does is in this one file, in the order it happens:
  1. ROLLOUT  play N skiers for T decisions with the current policy, recording
              observations, actions, rewards and the critic's value guesses.
  2. ADVANTAGE  for each decision ask "was that better or worse than the critic
              expected?" using Generalised Advantage Estimation (GAE).
  3. UPDATE   nudge the policy toward better-than-expected actions, but clip the
              change so one batch cannot wreck what already works. Fit the critic
              to the returns that actually happened.
Repeat. Outputs go to rl/runs/<name>/: checkpoint.pt (resume / fine-tune),
policy.json (drop into the game), progress.csv and TensorBoard logs.

Structure follows CleanRL's ppo.py (https://github.com/vwxyzjn/cleanrl), a
good companion read.
"""
from __future__ import annotations

import argparse
import csv
import json
import shlex
import sys
import time
from collections import deque
from pathlib import Path

import numpy as np
import torch
from torch import nn, optim

from skidle_gym import SkidleVecEnv
from skidle_gym.bridge import decode
from skidle_gym.policy import Agent, export_policy, load_checkpoint
from skidle_gym.vec_env import parse_courses

RL_DIR = Path(__file__).resolve().parent


def parse_args(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--name", default="sprint", help="run folder under rl/runs/")
    p.add_argument("--courses", default="sprint", help="e.g. 'sprint', 'sunridge', 'training', 'sprint,sunridge*2,training*3'")
    p.add_argument("--steps", type=float, default=3e6, help="total decisions across all skiers")
    p.add_argument("--envs", type=int, default=32, help="skiers stepped in parallel")
    p.add_argument("--workers", type=int, default=None, help="Node processes (default: half your CPU cores)")
    p.add_argument("--rollout", type=int, default=256, help="decisions per skier between updates")
    p.add_argument("--frame-skip", type=int, default=3, help="60 Hz ticks per decision (3 = 20 decisions/s)")
    p.add_argument("--lr", type=float, default=3e-4)
    p.add_argument("--gamma", type=float, default=0.99, help="discount; 0.99 at 20 Hz looks ~5 s ahead")
    p.add_argument("--gae-lambda", type=float, default=0.95)
    p.add_argument("--minibatches", type=int, default=8)
    p.add_argument("--epochs", type=int, default=4)
    p.add_argument("--clip", type=float, default=0.2)
    p.add_argument("--ent-coef", type=float, default=0.01, help="entropy bonus: keeps exploring")
    p.add_argument("--vf-coef", type=float, default=0.5)
    p.add_argument("--max-grad-norm", type=float, default=0.5)
    p.add_argument("--target-kl", type=float, default=0.03, help="stop an update early past this KL")
    p.add_argument("--hidden", default="128,128")
    p.add_argument("--reward", default="{}", help='JSON overrides, e.g. \'{"steer_change": 0.01}\'')
    p.add_argument("--strict", type=float, default=0.25,
                   help="curriculum: for this fraction of training a missed gate ends the run (0 = off)")
    p.add_argument("--demos", type=int, default=0,
                   help="behaviour cloning: pre-train on this many expert bot runs before PPO (try 200)")
    p.add_argument("--bc-epochs", type=int, default=8)
    p.add_argument("--miss-start", type=float, default=2.0,
                   help="experimental reward curriculum: missed-gate penalty at the start, eased to the game's 2 s")
    p.add_argument("--anneal", type=float, default=0.5, help="fraction of training spent easing --miss-start down")
    p.add_argument("--init", default=None, help="checkpoint to start from (fine-tuning / curriculum)")
    p.add_argument("--seed", type=int, default=1)
    p.add_argument("--device", default="cpu", help="cpu is fastest for this small net; mps/cuda also work")
    p.add_argument("--threads", type=int, default=None, help="torch CPU threads")
    p.add_argument("--save-every", type=int, default=10, help="updates between checkpoints")
    p.add_argument("--quiet", action="store_true")
    return p.parse_args(argv)


def behaviour_clone(agent, env, args, device):
    """Supervised warm start: copy what strong scripted bots press.

    Pure RL can lock into a shortcut early (tuck straight down one edge and take
    every other gate). Starting from a policy that already rides a clean line
    lets PPO spend its time getting faster instead.
    """
    reply = env.bridges[0].call(
        cmd="demos", episodes=args.demos, courses=parse_courses(args.courses), frame_skip=env.frame_skip, seed=args.seed
    )
    obs = torch.tensor(decode(reply["obs"]).reshape(-1, env.obs_size), device=device)
    acts = torch.tensor(reply["actions"], device=device)
    agent.update_obs_stats(obs)
    opt = optim.Adam(agent.actor.parameters(), lr=1e-3)
    for epoch in range(args.bc_epochs):
        order = torch.randperm(len(acts), device=device)
        for start in range(0, len(acts), 512):
            idx = order[start : start + 512]
            loss = nn.functional.cross_entropy(agent.actor(agent.normalize(obs[idx])), acts[idx])
            opt.zero_grad()
            loss.backward()
            opt.step()
        with torch.no_grad():
            accuracy = (agent.actor(agent.normalize(obs)).argmax(-1) == acts).float().mean().item()
        if not args.quiet:
            print(f"behaviour cloning epoch {epoch + 1}/{args.bc_epochs}: loss {loss.item():.3f}, matches bot {accuracy:.0%}", flush=True)


def train(args):
    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    if args.threads:
        torch.set_num_threads(args.threads)
    device = torch.device(args.device)
    out = RL_DIR / "runs" / args.name
    out.mkdir(parents=True, exist_ok=True)

    env = SkidleVecEnv(
        args.envs, args.courses, args.workers, args.frame_skip, args.seed, json.loads(args.reward)
    )
    game_miss = env.reward_config["miss"]  # the game's real penalty (2 s unless overridden)
    hidden = tuple(int(h) for h in args.hidden.split(","))
    n_actions = int(env.action_space.n)
    agent = Agent(env.obs_size, n_actions, hidden).to(device)
    if args.init:
        start, _ = load_checkpoint(args.init, device)
        if start.hidden != hidden:
            raise SystemExit(f"--init has hidden sizes {start.hidden}; pass --hidden {','.join(map(str, start.hidden))}")
        agent.load_state_dict(start.state_dict())
    if args.demos:
        behaviour_clone(agent, env, args, device)
    # After cloning, let the critic learn values before the policy starts moving.
    critic_warmup = 5 if (args.demos or args.init) else 0
    optimizer = optim.Adam(agent.parameters(), lr=args.lr, eps=1e-5)

    N, T = args.envs, args.rollout
    batch = N * T
    updates = max(1, int(args.steps // batch))
    obs_buf = torch.zeros((T, N, env.obs_size), device=device)
    act_buf = torch.zeros((T, N), dtype=torch.long, device=device)
    logp_buf = torch.zeros((T, N), device=device)
    rew_buf = torch.zeros((T, N), device=device)
    done_buf = torch.zeros((T, N), device=device)
    val_buf = torch.zeros((T, N), device=device)

    writer = None
    try:
        from torch.utils.tensorboard import SummaryWriter

        writer = SummaryWriter(str(out / "tb"))
    except ImportError:
        pass
    log_file = open(out / "progress.csv", "w", newline="")
    log = csv.writer(log_file)
    log.writerow(["update", "steps", "sps", "episodes", "mean_total", "mean_misses", "finish_rate", "mean_return", "entropy", "approx_kl", "value_loss", "lr"])

    recent = deque(maxlen=100)  # last 100 finished runs
    ep_return = np.zeros(N)
    best_score = -np.inf
    meta = {
        "name": args.name,
        "command": "python rl/train.py " + shlex.join(sys.argv[1:]),
        "courses": args.courses,
        "reward": dict(env.reward_config, miss=game_miss, miss_ends_run=False),
        "hidden": hidden,
        "demos": args.demos,
        "strict": args.strict,
        "trained_steps": 0,
    }

    def save(tag="checkpoint"):
        torch.save(
            {
                "agent": agent.state_dict(),
                "obs_size": env.obs_size,
                "n_actions": n_actions,
                "hidden": hidden,
                "frame_skip": env.frame_skip,
                "obs_names": env.obs_names,
                "obs_version": env.obs_version,
                "args": vars(args),
                "meta": meta,
            },
            out / f"{tag}.pt",
        )
        export_policy(agent, out / ("policy.json" if tag == "checkpoint" else f"{tag}.json"), env.frame_skip, env.obs_names, env.obs_version, meta)

    obs = torch.tensor(env.reset(seed=args.seed), device=device)
    agent.update_obs_stats(obs)
    t0 = time.time()
    steps = 0
    for update in range(1, updates + 1):
        # Anneal the learning rate linearly to zero: big steps early, fine tuning late.
        lr = args.lr * (1 - (update - 1) / updates)
        optimizer.param_groups[0]["lr"] = lr
        # Reward curriculum: missed gates hurt more early on, so the policy learns
        # to make every gate before it learns how much speed a skipped gate buys.
        progress = min(1.0, (update - 1) / max(1, updates * args.anneal))
        miss = args.miss_start + (game_miss - args.miss_start) * progress
        if miss != env.reward_config["miss"]:
            env.set_reward(miss=miss)
        # Strict curriculum: early on a missed gate ends the run, so skipping half
        # the gates down one edge is never a cheap shortcut.
        strict = update <= args.strict * updates
        if strict != env.reward_config["miss_ends_run"]:
            env.set_reward(miss_ends_run=strict)
            if not args.quiet:
                print("strict mode " + ("on: a missed gate ends the run" if strict else "off: game rules"), flush=True)

        # ---- 1. ROLLOUT -------------------------------------------------------
        for t in range(T):
            obs_buf[t] = obs
            with torch.no_grad():
                action, logp, _, value = agent.act(obs)
            act_buf[t], logp_buf[t], val_buf[t] = action, logp, value
            next_obs, reward, term, trunc, infos = env.step(action.cpu().numpy())
            reward = torch.tensor(reward, device=device)
            ep_return += reward.cpu().numpy()
            for i, info in enumerate(infos):
                if info is None:
                    continue
                if trunc[i] and not term[i]:
                    # Out of time, not finished: the run would have continued, so
                    # credit the critic's estimate of what was left (bootstrapping).
                    with torch.no_grad():
                        final = torch.tensor(info["final_obs"], device=device)[None]
                        reward[i] += args.gamma * agent.value(final)[0]
                recent.append({**info, "return": ep_return[i]})
                ep_return[i] = 0
            rew_buf[t] = reward
            done_buf[t] = torch.tensor(term | trunc, device=device, dtype=torch.float32)
            obs = torch.tensor(next_obs, device=device)
            agent.update_obs_stats(obs)
        steps += batch

        # ---- 2. ADVANTAGES (GAE) ------------------------------------------------
        # delta_t = r_t + gamma * V(s_t+1) - V(s_t): one-step surprise.
        # A_t = delta_t + gamma*lambda*delta_t+1 + ...: surprises blended over time.
        with torch.no_grad():
            next_value = agent.value(obs)
            adv = torch.zeros_like(rew_buf)
            last = torch.zeros(N, device=device)
            for t in reversed(range(T)):
                nv = next_value if t == T - 1 else val_buf[t + 1]
                alive = 1.0 - done_buf[t]
                delta = rew_buf[t] + args.gamma * nv * alive - val_buf[t]
                last = delta + args.gamma * args.gae_lambda * alive * last
                adv[t] = last
            returns = adv + val_buf

        # ---- 3. UPDATE ----------------------------------------------------------
        b_obs = obs_buf.reshape(batch, -1)
        b_act, b_logp = act_buf.reshape(-1), logp_buf.reshape(-1)
        b_adv, b_ret = adv.reshape(-1), returns.reshape(-1)
        mb = batch // args.minibatches
        kls, entropies, vlosses = [], [], []
        for _epoch in range(args.epochs):
            order = torch.randperm(batch, device=device)
            for start in range(0, batch, mb):
                idx = order[start : start + mb]
                _, new_logp, entropy, new_value = agent.act(b_obs[idx], b_act[idx])
                ratio = (new_logp - b_logp[idx]).exp()  # pi_new(a|s) / pi_old(a|s)
                a = b_adv[idx]
                a = (a - a.mean()) / (a.std() + 1e-8)
                # Clipped surrogate: take the pessimistic of the raw and clipped gain.
                policy_loss = torch.max(-a * ratio, -a * ratio.clamp(1 - args.clip, 1 + args.clip)).mean()
                value_loss = 0.5 * ((new_value - b_ret[idx]) ** 2).mean()
                loss = policy_loss + args.vf_coef * value_loss - args.ent_coef * entropy.mean()
                if update <= critic_warmup:
                    loss = args.vf_coef * value_loss
                optimizer.zero_grad()
                loss.backward()
                nn.utils.clip_grad_norm_(agent.parameters(), args.max_grad_norm)
                optimizer.step()
                with torch.no_grad():
                    kls.append(((ratio - 1) - (new_logp - b_logp[idx])).mean().item())
                entropies.append(entropy.mean().item())
                vlosses.append(value_loss.item())
            if args.target_kl and np.mean(kls[-args.minibatches :]) > args.target_kl:
                break  # the policy moved far enough for one batch of data

        # ---- logging --------------------------------------------------------------
        meta["trained_steps"] = meta.get("trained_steps", 0) + batch
        sps = int(steps / (time.time() - t0))
        if recent:
            totals = [r["total"] for r in recent if r["finished"]]
            mean_total = float(np.mean(totals)) if totals else float("nan")
            misses = float(np.mean([r["penalty"] / 2 for r in recent]))
            finish = float(np.mean([r["finished"] for r in recent]))
            mean_ret = float(np.mean([r["return"] for r in recent]))
        else:
            mean_total = misses = finish = mean_ret = float("nan")
        row = [update, steps, sps, len(recent), mean_total, misses, finish, mean_ret, np.mean(entropies), np.mean(kls), np.mean(vlosses), lr]
        log.writerow(row)
        log_file.flush()
        if writer:
            for key, value in zip(["sps", "episodes", "mean_total", "mean_misses", "finish_rate", "mean_return", "entropy", "approx_kl", "value_loss", "lr"], row[2:]):
                writer.add_scalar("skidle/" + key, value, steps)
        if not args.quiet and (update % 5 == 0 or update == 1 or update == updates):
            print(
                f"update {update:4d}/{updates}  steps {steps/1e6:6.2f}M  {sps:6d}/s  "
                f"run {mean_total:6.2f}s  misses {misses:4.2f}  finished {finish:4.0%}  "
                f"return {mean_ret:7.2f}  entropy {np.mean(entropies):.2f}",
                flush=True,
            )
        if len(recent) >= 20 and mean_ret > best_score:
            best_score = mean_ret
            save("best")
        if update % args.save_every == 0 or update == updates:
            save()
    env.close()
    log_file.close()
    if writer:
        writer.close()
    print(f"Saved {out / 'checkpoint.pt'} and {out / 'policy.json'}" + (f" (best so far: {out / 'best.json'})" if best_score > -np.inf else ""))
    return out


if __name__ == "__main__":
    train(parse_args())
