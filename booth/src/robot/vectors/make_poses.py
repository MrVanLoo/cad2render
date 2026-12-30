"""Writes poses.json: a made-up robot, and where cad2ascope puts its parts. No team CAD.

Run it with cad2ascope's own Python, from a checkout of https://github.com/FRC1076/cad2ascope:
    uv run python <this file>
"""

import json
import math
from pathlib import Path

import numpy as np
from cad2ascope import __version__
from cad2ascope.render import component_poses, signal_ranges
from cad2ascope.sweep import _motions, export_values
from cad2ascope.transforms import (
    from_config,
    make_transform,
    sequence_to_matrix,
    zeroed_config,
)


def at(x, y, z, rx=0.0, ry=0.0, rz=0.0):
    steps = [{"axis": a, "degrees": d} for a, d in (("x", rx), ("y", ry), ("z", rz))]
    return make_transform(sequence_to_matrix(steps), (x, y, z))


def comp(signal, kind, t0, axis, limits, parent=None, ratio=1.0, direction=1, zero=0.0):
    return {
        "signal": signal, "type": kind, "T0": t0.tolist(), "axis": axis, "limits": limits,
        "parent_component": parent, "ratio": ratio, "direction": direction, "zero_offset": zero,
        "joint": f"j_{signal}",
    }


# Every case the math has: joints on joints, a tilted frame, a tilted and unscaled axis, a ratio, a flipped
# direction, a zero offset, two joints on one signal with different limits, no limits, and half a limit.
COMPONENTS = [
    comp("turret", "revolute", at(-0.1, 0.15, 0.3, rz=30), [0, 0, 2], [-3.0, 3.0]),
    comp("hood", "revolute", at(0.05, 0.1, 0.42, ry=-20, rz=30), [0.3, 1.0, 0.1], [0.0, 0.8], 0, 0.5, -1, 0.2),
    comp("lift", "prismatic", at(0.1, 0, 0.1, rx=5), [0, 0, 1], [0.0, 0.7], None, 0.5),
    comp("lift", "prismatic", at(0.12, 0, 0.2, rx=5), [0, 0, 1], [0.0, 0.5], 2, 0.5),
    comp("wrist", "revolute", at(0.3, 0, 0.35, rx=90, rz=-45), [0, 1, 0], [-1.5, 1.5], 3, 2.0, 1, math.radians(10)),
    comp("wheel", "continuous", at(0.4, 0.05, 0.35, rx=90), [0, 0, -1], None, 4, 3.0),
    comp("slide", "prismatic", at(0, -0.2, 0.1), [1, 1, 0], [0.0, None], None, 1.0, -1),
]
manifest = {
    "signals": ["turret", "hood", "lift", "wrist", "wheel", "slide"],
    "components": [dict(c, file=f"model_{i}.glb") for i, c in enumerate(COMPONENTS)],
}
zeroed = [zeroed_config(np.array(c["T0"])) for c in COMPONENTS]
config = {
    "name": "Made-up robot",
    "rotations": [{"axis": "z", "degrees": 10.0}, {"axis": "x", "degrees": 3.0}],
    "position": [0.01, 0.02, 0.03],
    "components": [{"zeroedRotations": r, "zeroedPosition": p} for r, p in zeroed],
}
start, motions = _motions(manifest, [])
poses = [start, [0.0] * 6, [1.0, 0.9, 0.6, -0.4, 2.0, 0.3], [-2.5, -0.7, 0.25, 0.7, -9.0, -0.2]]
out = {
    "about": f"A made-up robot, posed by cad2ascope {__version__} (make_poses.py). Matrices are rows.",
    "manifest": manifest,
    "config": config,
    "base": from_config(config["rotations"], config["position"]).tolist(),
    "zeroed": [from_config(r, p).tolist() for r, p in zeroed],
    "export_values": export_values(manifest),
    "ranges": {k: list(v) for k, v in signal_ranges(manifest).items()},
    "poses": [{"signals": v, "components": [p.tolist() for p in component_poses(manifest, v)]} for v in poses],
    "sweep": [{"u": u, "values": [f(u) for f in motions]} for u in (0, 0.1, 0.25, 0.4, 0.75, 0.9, 1)],
}
path = Path(__file__).with_name("poses.json")
path.write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8", newline="\n")
print(path, export_values(manifest), out["ranges"])
