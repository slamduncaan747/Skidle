"""The neural network an RL skier drives with, and how it gets into the game.

Two small multilayer perceptrons share one input normaliser:
  actor:  observation -> 9 action logits (what to press)
  critic: observation -> 1 value (how well the run is going from here)
Only the actor and the normaliser are exported to JSON for the browser.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.distributions import Categorical

POLICY_FORMAT = "skidle-policy"


def layer(n_in, n_out, std=np.sqrt(2)):
    # Orthogonal init with a small final-layer gain is a well-tested PPO default.
    lin = nn.Linear(n_in, n_out)
    nn.init.orthogonal_(lin.weight, std)
    nn.init.constant_(lin.bias, 0.0)
    return lin


def mlp(n_in, hidden, n_out, out_std):
    parts, last = [], n_in
    for h in hidden:
        parts += [layer(last, h), nn.Tanh()]
        last = h
    parts.append(layer(last, n_out, out_std))
    return nn.Sequential(*parts)


class Agent(nn.Module):
    def __init__(self, obs_size: int, n_actions: int, hidden=(128, 128)):
        super().__init__()
        self.hidden = tuple(hidden)
        self.actor = mlp(obs_size, hidden, n_actions, 0.01)
        self.critic = mlp(obs_size, hidden, 1, 1.0)
        # Running mean/variance of observations, saved inside the state dict.
        self.register_buffer("obs_mean", torch.zeros(obs_size))
        self.register_buffer("obs_var", torch.ones(obs_size))
        self.register_buffer("obs_count", torch.tensor(1e-4))

    @torch.no_grad()
    def update_obs_stats(self, batch: torch.Tensor) -> None:
        """Merge a batch into the running stats (Chan et al. parallel algorithm)."""
        b_mean, b_var, b_count = batch.mean(0), batch.var(0, unbiased=False), batch.shape[0]
        delta = b_mean - self.obs_mean
        total = self.obs_count + b_count
        self.obs_mean += delta * b_count / total
        m2 = self.obs_var * self.obs_count + b_var * b_count + delta**2 * self.obs_count * b_count / total
        self.obs_var.copy_(m2 / total)
        self.obs_count.copy_(total)

    def normalize(self, obs: torch.Tensor) -> torch.Tensor:
        return ((obs - self.obs_mean) / torch.sqrt(self.obs_var + 1e-8)).clamp(-10, 10)

    def value(self, obs: torch.Tensor) -> torch.Tensor:
        return self.critic(self.normalize(obs)).squeeze(-1)

    def act(self, obs: torch.Tensor, action: torch.Tensor | None = None):
        """Sample (or score) actions. Returns action, log-prob, entropy, value."""
        x = self.normalize(obs)
        dist = Categorical(logits=self.actor(x))
        if action is None:
            action = dist.sample()
        return action, dist.log_prob(action), dist.entropy(), self.critic(x).squeeze(-1)

    @torch.no_grad()
    def greedy(self, obs: torch.Tensor) -> torch.Tensor:
        return self.actor(self.normalize(obs)).argmax(-1)


def export_policy(agent: Agent, path, frame_skip: int, obs_names, obs_version: int, meta: dict | None = None) -> dict:
    """Write the actor as JSON that src/opponents/PolicyDriver.mjs can run."""
    layers = []
    linears = [m for m in agent.actor if isinstance(m, nn.Linear)]
    for i, lin in enumerate(linears):
        layers.append(
            {
                "weight": lin.weight.detach().cpu().numpy().round(6).tolist(),
                "bias": lin.bias.detach().cpu().numpy().round(6).tolist(),
                "activation": "linear" if i == len(linears) - 1 else "tanh",
            }
        )
    doc = {
        "format": POLICY_FORMAT,
        "obs_version": obs_version,
        "obs_size": len(obs_names),
        "n_actions": int(linears[-1].out_features),
        "frame_skip": frame_skip,
        "obs_names": list(obs_names),
        "obs_mean": agent.obs_mean.cpu().numpy().round(6).tolist(),
        "obs_std": torch.sqrt(agent.obs_var + 1e-8).cpu().numpy().round(6).tolist(),
        "obs_clip": 10,
        "layers": layers,
        "meta": meta or {},
    }
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    plain = lambda v: v.item() if hasattr(v, "item") else list(v) if isinstance(v, tuple) else str(v)
    Path(path).write_text(json.dumps(doc, separators=(",", ":"), default=plain))
    return doc


def load_checkpoint(path, device="cpu"):
    """Returns (agent, checkpoint dict) from a train.py checkpoint."""
    ckpt = torch.load(path, map_location=device, weights_only=False)
    agent = Agent(ckpt["obs_size"], ckpt["n_actions"], ckpt["hidden"]).to(device)
    agent.load_state_dict(ckpt["agent"])
    return agent, ckpt


class JsonPolicy:
    """Run an exported policy.json in NumPy: the same maths as the browser."""

    def __init__(self, path):
        self.doc = json.loads(Path(path).read_text())
        self.frame_skip = self.doc["frame_skip"]
        self.layers = [(np.array(l["weight"]), np.array(l["bias"]), l["activation"]) for l in self.doc["layers"]]
        self.mean = np.array(self.doc["obs_mean"])
        self.std = np.array(self.doc["obs_std"])

    def logits(self, obs: np.ndarray) -> np.ndarray:
        x = np.clip((obs - self.mean) / self.std, -self.doc["obs_clip"], self.doc["obs_clip"])
        for w, b, act in self.layers:
            x = x @ w.T + b
            x = np.tanh(x) if act == "tanh" else np.maximum(x, 0) if act == "relu" else x
        return x

    def greedy(self, obs: np.ndarray) -> np.ndarray:
        return self.logits(obs).argmax(-1)
