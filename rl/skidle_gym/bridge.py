"""Talk to rl/bridge.mjs: the game's JavaScript physics running in Node.

The skiing physics live in JavaScript (src/player/SkiController.mjs) and the
other half of the team keeps changing them. Rather than port them to Python
and watch the copies drift apart, Python sends actions to a Node process that
imports the real game code and sends back observations and rewards.
"""
from __future__ import annotations

import base64
import json
import os
import shutil
import subprocess
from pathlib import Path

import numpy as np

RL_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = RL_DIR.parent
BRIDGE_JS = RL_DIR / "bridge.mjs"


def decode(text: str) -> np.ndarray:
    """base64 float32 -> numpy array (a copy, so it is writable)."""
    return np.frombuffer(base64.b64decode(text), dtype=np.float32).copy()


def find_node() -> str:
    node = os.environ.get("SKIDLE_NODE") or shutil.which("node")
    if not node:
        raise RuntimeError(
            "Node.js 18+ is required: the gym runs the game's own JavaScript physics. "
            "Install it (macOS: `brew install node`) or set SKIDLE_NODE to its path."
        )
    return node


class Bridge:
    """One Node process stepping a batch of `num_envs` skiers."""

    def __init__(self, num_envs=1, courses=("sprint",), frame_skip=3, seed=0, reward=None, max_seconds=None, per_env=None):
        self.proc = subprocess.Popen(
            [find_node(), str(BRIDGE_JS)],
            cwd=REPO_DIR,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
            bufsize=1,
        )
        self.num_envs = num_envs
        self.info = self.call(
            cmd="init",
            num_envs=num_envs,
            courses=list(courses),
            frame_skip=frame_skip,
            seed=seed,
            reward=reward or {},
            max_seconds=max_seconds,
            per_env=per_env,
        )

    # Split send/receive so several bridges can work in parallel.
    def send(self, **msg) -> None:
        self.proc.stdin.write(json.dumps(msg) + "\n")
        self.proc.stdin.flush()

    def receive(self) -> dict:
        line = self.proc.stdout.readline()
        if not line:
            raise RuntimeError(f"Node bridge exited (code {self.proc.poll()}). See its error output above.")
        reply = json.loads(line)
        if "error" in reply:
            raise RuntimeError("Node bridge error: " + reply["error"])
        return reply

    def call(self, **msg) -> dict:
        self.send(**msg)
        return self.receive()

    def close(self) -> None:
        if self.proc.poll() is None:
            try:
                self.send(cmd="close")
                self.proc.wait(timeout=2)
            except (BrokenPipeError, OSError, subprocess.TimeoutExpired):
                self.proc.kill()


def list_courses() -> list[str]:
    bridge = Bridge(num_envs=1)
    try:
        return bridge.call(cmd="courses")["courses"]
    finally:
        bridge.close()
