import math
import sys
from pathlib import Path
from typing import Callable

import bmesh
from bpy.types import Material, Object
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_struck_bodies import (
    NONE,
    Body,
    Color,
    Point,
    Pose,
    X,
    Y,
    Z,
    clip,
    export,
    material,
    move,
    ramp,
    reset,
    shudder,
    skeleton,
    smooth,
    still,
    turn,
)

BASALT: Color = (0.09, 0.105, 0.12)
BASALT_DEEP: Color = (0.04, 0.048, 0.058)
QUARTZ: Color = (0.64, 0.72, 0.79)
FROST_IRON: Color = (0.19, 0.22, 0.26)
OAK: Color = (0.11, 0.068, 0.042)
OAK_DARK: Color = (0.055, 0.032, 0.02)
FORGED_IRON: Color = (0.14, 0.135, 0.13)
BLADE_STEEL: Color = (0.34, 0.33, 0.31)
LINEN: Color = (0.62, 0.56, 0.45)
BRASS_DULL: Color = (0.44, 0.31, 0.12)

SHARD_ANGLES: tuple[float, float, float] = (0.0, 2.094395, 4.18879)
SHARD_HEIGHTS: tuple[float, float, float] = (1.18, 1.52, 0.96)
SHARD_RADII: tuple[float, float, float] = (0.76, 0.82, 0.72)

LEG_SPECS: tuple[tuple[str, str, float, float], ...] = (
    ("leg_fl", "shin_fl", -1.0, -1.0),
    ("leg_fr", "shin_fr", 1.0, -1.0),
    ("leg_bl", "shin_bl", -1.0, 1.0),
    ("leg_br", "shin_br", 1.0, 1.0),
)


def shard_mesh(body: Body, center: Point, radius: float, height: float, made: Material, bone: str, tilt: Matrix = NONE) -> None:
    mesh = bmesh.new()
    bmesh.ops.create_cone(mesh, cap_ends=True, cap_tris=True, segments=6, radius1=radius, radius2=radius * 0.18, depth=height * 0.65)
    bmesh.ops.translate(mesh, vec=Vector((0.0, 0.0, height * 0.325)), verts=mesh.verts)
    lower = bmesh.new()
    bmesh.ops.create_cone(lower, cap_ends=True, cap_tris=True, segments=6, radius1=radius * 0.14, radius2=radius, depth=height * 0.35)
    bmesh.ops.translate(lower, vec=Vector((0.0, 0.0, -height * 0.175)), verts=lower.verts)
    place: Matrix = Matrix.Translation(Vector(center)) @ tilt
    body.take(mesh, made, bone, place)
    body.take(lower, made, bone, place)


def ring_segments(body: Body, center_z: float, radius: float, thickness: float, made: Material, accent: Material, bone: str, count: int = 8) -> None:
    for index in range(count):
        a0: float = (2.0 * math.pi * index) / count
        a1: float = (2.0 * math.pi * (index + 1)) / count
        mid: float = 0.5 * (a0 + a1)
        span: float = 2.0 * radius * math.sin(math.pi / count) + thickness * 0.45
        cx: float = math.cos(mid) * radius
        cy: float = math.sin(mid) * radius
        rot: Matrix = Matrix.Rotation(mid + math.pi * 0.5, 4, "Z")
        bar_mat: Material = accent if index % 2 == 0 else made
        body.box((0.0, 0.0, 0.0), (span, thickness, thickness * 1.45), bar_mat, bone, Matrix.Translation(Vector((cx, cy, center_z))) @ rot, bevel=0.012)


def monolith_rig() -> Object:
    bones: list[tuple[str, str | None, Point, Point]] = [
        ("root", None, (0.0, 0.0, 0.0), (0.0, 0.0, 0.4)),
        ("core_low", "root", (0.0, 0.0, 0.42), (0.0, 0.0, 1.12)),
        ("crystal", "core_low", (0.0, 0.0, 1.12), (0.0, 0.0, 1.68)),
        ("core_high", "core_low", (0.0, 0.0, 1.44), (0.0, 0.0, 2.32)),
        ("ring", "core_low", (0.0, 0.0, 1.24), (0.0, 0.0, 1.56)),
    ]
    for label, angle, height, radius in zip(("shard_a", "shard_b", "shard_c"), SHARD_ANGLES, SHARD_HEIGHTS, SHARD_RADII):
        x: float = math.cos(angle) * radius
        y: float = math.sin(angle) * radius
        bones.append((label, "root", (x, y, height), (x, y, height + 0.45)))
    return skeleton("MonolithArmature", bones)


def monolith_body(armature: Object) -> Object:
    basalt: Material = material("basalt", BASALT, 0.84)
    deep: Material = material("basalt_deep", BASALT_DEEP, 0.9)
    quartz: Material = material("quartz", QUARTZ, 0.34)
    iron: Material = material("frost_iron", FROST_IRON, 0.52)
    body = Body([basalt, deep, quartz, iron])
    body.disc((0.0, 0.0, 0.56), 0.1, 0.36, 0.54, Z, deep, "core_low", segments=8)
    body.disc((0.0, 0.0, 1.02), 0.36, 0.3, 0.42, Z, basalt, "core_low", segments=8)
    for angle in (0.0, math.pi * 0.5, math.pi, math.pi * 1.5):
        fx: float = math.cos(angle) * 0.34
        fy: float = math.sin(angle) * 0.34
        rot: Matrix = Matrix.Rotation(angle, 4, "Z")
        body.box((0.0, 0.0, 0.0), (0.11, 0.18, 0.46), iron, "core_low", Matrix.Translation(Vector((fx, fy, 0.96))) @ rot, bevel=0.01)
    shard_mesh(body, (0.0, 0.0, 1.34), 0.24, 0.86, quartz, "crystal")
    body.disc((0.0, 0.0, 1.78), 0.32, 0.22, 0.52, Z, basalt, "core_high", segments=8)
    body.disc((0.0, 0.0, 2.28), 0.22, 0.04, 0.54, Z, deep, "core_high", segments=8)
    for side in (-1.0, 1.0):
        wing_rot: Matrix = Matrix.Rotation(math.radians(side * 18.0), 4, "Y")
        shard_mesh(body, (side * 0.34, 0.0, 1.98), 0.11, 0.72, iron, "core_high", wing_rot)
    shard_mesh(body, (0.0, -0.26, 1.78), 0.09, 0.44, quartz, "core_high")
    ring_segments(body, 1.24, 0.66, 0.068, iron, quartz, "ring", count=8)
    for label, angle, height, radius, size in zip(("shard_a", "shard_b", "shard_c"), SHARD_ANGLES, SHARD_HEIGHTS, SHARD_RADII, (0.16, 0.14, 0.15)):
        x: float = math.cos(angle) * radius
        y: float = math.sin(angle) * radius
        tilt: Matrix = Matrix.Rotation(angle, 4, "Z") @ Matrix.Rotation(math.radians(16.0), 4, "Y")
        shard_mesh(body, (x, y, height), size, 0.58, basalt, label, tilt)
        shard_mesh(body, (x, y, height + 0.06), size * 0.62, 0.34, quartz, label, tilt)
    return body.build("still_monolith", armature)


def monolith_idle(armature: Object) -> Callable[[float], Pose]:
    period: float = 2.4

    def pose(time: float) -> Pose:
        phase: float = 2.0 * math.pi * (time / period)
        bob: float = 0.06 * math.sin(phase)
        pose_map: Pose = {
            "root": still(),
            "core_low": (move(armature, "core_low", Z * bob), turn(armature, "core_low", Z, 6.0 * math.sin(phase))),
            "crystal": (Vector(), turn(armature, "crystal", Z, -360.0 * (time / period))),
            "core_high": (move(armature, "core_high", Z * (0.03 * math.sin(phase + 0.7))), turn(armature, "core_high", Z, -8.0 * math.sin(phase))),
            "ring": (Vector(), turn(armature, "ring", X, 18.0) @ turn(armature, "ring", Z, 360.0 * (time / period))),
        }
        for index, label in enumerate(("shard_a", "shard_b", "shard_c")):
            sbob: float = 0.09 * math.sin(phase + index * 2.094)
            pose_map[label] = (move(armature, label, Z * sbob), turn(armature, label, Z, 360.0 * (time / period)))
        return pose_map

    return pose


def monolith_move(armature: Object) -> Callable[[float], Pose]:
    period: float = 1.2

    def pose(time: float) -> Pose:
        phase: float = 2.0 * math.pi * (time / period)
        bob: float = 0.05 * math.sin(phase)
        pose_map: Pose = {
            "root": still(),
            "core_low": (move(armature, "core_low", Z * bob), turn(armature, "core_low", X, -13.0)),
            "crystal": (Vector(), turn(armature, "crystal", Z, -360.0 * (time / period))),
            "core_high": (move(armature, "core_high", Z * 0.04), turn(armature, "core_high", X, -4.0)),
            "ring": (Vector(), turn(armature, "ring", X, 26.0) @ turn(armature, "ring", Z, 360.0 * (time / period))),
        }
        for index, (label, angle) in enumerate(zip(("shard_a", "shard_b", "shard_c"), SHARD_ANGLES)):
            drift: Vector = Vector((0.0, 0.18, 0.07 * math.sin(phase + index * 2.1)))
            pose_map[label] = (move(armature, label, drift), turn(armature, label, X, -18.0) @ turn(armature, label, Z, 360.0 * (time / period) + math.degrees(angle) * 0.1))
        return pose_map

    return pose


def monolith_pulse(armature: Object) -> Callable[[float], Pose]:
    def pose(time: float) -> Pose:
        gather: float = smooth(ramp(time, 0.0, 0.42)) * (1.0 - smooth(ramp(time, 0.44, 0.56)))
        burst: float = smooth(ramp(time, 0.44, 0.54)) * (1.0 - smooth(ramp(time, 0.58, 1.1)))
        lift: float = 0.16 * gather + 0.05 * burst
        split: float = 0.26 * burst - 0.04 * gather
        pose_map: Pose = {
            "root": still(),
            "core_low": (move(armature, "core_low", Z * lift), turn(armature, "core_low", X, 8.0 * gather - 12.0 * burst)),
            "crystal": (Vector(), turn(armature, "crystal", Z, 360.0 * ramp(time, 0.0, 1.1))),
            "core_high": (move(armature, "core_high", Z * split), turn(armature, "core_high", Z, 45.0 * burst)),
            "ring": (Vector(), turn(armature, "ring", X, 18.0 - 18.0 * burst) @ turn(armature, "ring", Z, 540.0 * ramp(time, 0.0, 1.1))),
        }
        for label, angle in zip(("shard_a", "shard_b", "shard_c"), SHARD_ANGLES):
            radial: Vector = Vector((math.cos(angle), math.sin(angle), 0.0))
            offset: Vector = radial * (-0.24 * gather + 0.42 * burst) + Z * (0.14 * gather)
            pose_map[label] = (move(armature, label, offset), turn(armature, label, Z, 360.0 * burst))
        return pose_map

    return pose


def monolith_hit(armature: Object) -> Callable[[float], Pose]:
    def pose(time: float) -> Pose:
        kick: float = shudder(time, 14.0, 7.0, 9.0)
        pose_map: Pose = {
            "root": still(),
            "core_low": (move(armature, "core_low", Y * shudder(time, 0.08, 6.0, 10.0)), turn(armature, "core_low", X, kick)),
            "crystal": still(),
            "core_high": (Vector(), turn(armature, "core_high", Y, shudder(time, 12.0, 9.0, 10.0))),
            "ring": (Vector(), turn(armature, "ring", X, 18.0 + kick)),
        }
        for index, label in enumerate(("shard_a", "shard_b", "shard_c")):
            pose_map[label] = (move(armature, label, Z * shudder(time, 0.09, 8.0, 9.0, index * 1.1)), still()[1])
        return pose_map

    return pose


def monolith_death(armature: Object) -> Callable[[float], Pose]:
    def pose(time: float) -> Pose:
        drop: float = smooth(ramp(time, 0.08, 0.85))
        tumble: float = smooth(ramp(time, 0.15, 0.95))
        settle: float = smooth(ramp(time, 0.7, 1.35))
        pose_map: Pose = {
            "root": still(),
            "core_low": (move(armature, "core_low", Vector((0.0, 0.25 * tumble, -0.32 * drop))), turn(armature, "core_low", X, 86.0 * tumble)),
            "crystal": (move(armature, "crystal", Z * (-0.18 * drop)), turn(armature, "crystal", Y, 45.0 * tumble)),
            "core_high": (move(armature, "core_high", Vector((0.16 * settle, -0.32 * tumble, -0.22 * drop))), turn(armature, "core_high", Y, 35.0 * tumble)),
            "ring": (move(armature, "ring", Vector((0.0, 0.0, -0.82 * drop))), turn(armature, "ring", X, -84.0 * tumble)),
        }
        for label, angle, height in zip(("shard_a", "shard_b", "shard_c"), SHARD_ANGLES, SHARD_HEIGHTS):
            out: Vector = Vector((math.cos(angle) * 0.55 * drop, math.sin(angle) * 0.55 * drop, -(height - 0.16) * drop * drop))
            pose_map[label] = (move(armature, label, out), turn(armature, label, Y, 78.0 * drop))
        return pose_map

    return pose


def loom_rig() -> Object:
    bones: list[tuple[str, str | None, Point, Point]] = [
        ("root", None, (0.0, 0.0, 0.0), (0.0, 0.0, 0.35)),
        ("chassis", "root", (0.0, 0.0, 0.92), (0.0, 0.0, 1.98)),
        ("spindle", "chassis", (0.0, 0.0, 1.36), (0.35, 0.0, 1.36)),
        ("arm_l", "chassis", (-0.42, -0.06, 1.62), (-0.48, -0.96, 1.38)),
        ("arm_r", "chassis", (0.42, -0.06, 1.62), (0.48, -0.96, 1.38)),
    ]
    for upper, lower, sx, sy in LEG_SPECS:
        hip: Point = (sx * 0.34, sy * 0.22, 0.96)
        knee: Point = (sx * 0.68, sy * 0.44, 0.72)
        foot: Point = (sx * 0.86, sy * 0.56, 0.0)
        bones.append((upper, "chassis", hip, knee))
        bones.append((lower, upper, knee, foot))
    return skeleton("LoomArmature", bones)


def limb_strut(body: Body, start: Vector, end: Vector, width: float, tip: float, made: Material, bone: str, segments: int = 6) -> None:
    span: Vector = end - start
    length: float = span.length
    mid: Vector = 0.5 * (start + end)
    body.disc((mid.x, mid.y, mid.z), width, tip, length, span.normalized(), made, bone, segments=segments)


def loom_body(armature: Object) -> Object:
    oak: Material = material("oak", OAK, 0.76)
    oak_dark: Material = material("oak_dark", OAK_DARK, 0.84)
    iron: Material = material("forged_iron", FORGED_IRON, 0.48)
    steel: Material = material("blade_steel", BLADE_STEEL, 0.32)
    linen: Material = material("linen", LINEN, 0.82)
    brass: Material = material("brass_dull", BRASS_DULL, 0.4)
    body = Body([oak, oak_dark, iron, steel, linen, brass])
    for side in (-1.0, 1.0):
        body.box((side * 0.38, 0.0, 1.46), (0.11, 0.13, 1.12), oak, "chassis", bevel=0.012)
        body.box((side * 0.38, 0.0, 0.96), (0.15, 0.17, 0.14), iron, "chassis", bevel=0.01)
        body.box((side * 0.38, 0.0, 1.96), (0.15, 0.17, 0.14), iron, "chassis", bevel=0.01)
        body.box((side * 0.34, 0.14, 1.44), (0.06, 0.16, 0.84), oak_dark, "chassis")
    body.box((0.0, 0.0, 0.96), (0.86, 0.18, 0.12), oak_dark, "chassis", bevel=0.012)
    body.box((0.0, 0.0, 1.98), (0.94, 0.18, 0.13), oak, "chassis", bevel=0.012)
    body.box((0.0, -0.02, 2.1), (0.52, 0.14, 0.12), iron, "chassis", bevel=0.012)
    for side in (-1.0, 1.0):
        limb_strut(body, Vector((side * 0.22, -0.02, 2.12)), Vector((side * 0.3, -0.08, 2.42)), 0.036, 0.008, steel, "chassis", segments=4)
    limb_strut(body, Vector((0.0, -0.03, 2.12)), Vector((0.0, -0.1, 2.48)), 0.042, 0.008, brass, "chassis", segments=4)
    for idx in range(-3, 4):
        tx: float = idx * 0.095
        body.box((tx, 0.01, 1.48), (0.018, 0.018, 0.94), linen, "chassis")
    body.disc((0.0, 0.0, 1.36), 0.13, 0.13, 0.64, X, linen, "spindle", segments=10)
    body.disc((0.0, 0.0, 1.36), 0.055, 0.055, 0.88, X, iron, "spindle", segments=8)
    for side in (-1.0, 1.0):
        body.disc((side * 0.34, 0.0, 1.36), 0.18, 0.18, 0.045, X, brass, "spindle", segments=8)
    for side, bone in ((-1.0, "arm_l"), (1.0, "arm_r")):
        shoulder: Vector = Vector((side * 0.42, -0.06, 1.62))
        elbow: Vector = Vector((side * 0.54, -0.44, 1.54))
        tip: Vector = Vector((side * 0.32, -1.16, 1.2))
        inner_tip: Vector = Vector((side * 0.22, -0.98, 1.38))
        limb_strut(body, shoulder, elbow, 0.058, 0.046, oak, bone, segments=6)
        limb_strut(body, elbow, tip, 0.058, 0.008, steel, bone, segments=4)
        limb_strut(body, elbow, inner_tip, 0.036, 0.006, iron, bone, segments=4)
        body.ball((elbow.x, elbow.y, elbow.z), 0.075, brass, bone)
    for upper, lower, sx, sy in LEG_SPECS:
        hip: Vector = Vector((sx * 0.34, sy * 0.22, 0.96))
        knee: Vector = Vector((sx * 0.68, sy * 0.44, 0.72))
        foot: Vector = Vector((sx * 0.86, sy * 0.56, 0.0))
        limb_strut(body, hip, knee, 0.068, 0.052, oak_dark, upper, segments=6)
        body.ball((knee.x, knee.y, knee.z), 0.078, iron, upper)
        limb_strut(body, knee, foot, 0.055, 0.016, iron, lower, segments=6)
    return body.build("loom_frame", armature)


def loom_idle(armature: Object) -> Callable[[float], Pose]:
    period: float = 2.0

    def pose(time: float) -> Pose:
        phase: float = 2.0 * math.pi * (time / period)
        bob: float = 0.04 * math.sin(phase)
        pose_map: Pose = {
            "root": still(),
            "chassis": (move(armature, "chassis", Z * bob), turn(armature, "chassis", X, 3.0 * math.sin(phase))),
            "spindle": (Vector(), turn(armature, "spindle", X, 360.0 * (time / period))),
            "arm_l": (Vector(), turn(armature, "arm_l", Z, 6.0 * math.sin(phase))),
            "arm_r": (Vector(), turn(armature, "arm_r", Z, -6.0 * math.sin(phase))),
        }
        for upper, lower, sx, sy in LEG_SPECS:
            pose_map[upper] = (Vector(), turn(armature, upper, Y, sx * 3.0 * math.sin(phase)))
            pose_map[lower] = (Vector(), turn(armature, lower, Y, -sx * 3.0 * math.sin(phase)))
        return pose_map

    return pose


def loom_walk(armature: Object) -> Callable[[float], Pose]:
    period: float = 0.9

    def pose(time: float) -> Pose:
        phase: float = 2.0 * math.pi * (time / period)
        pose_map: Pose = {
            "root": still(),
            "chassis": (move(armature, "chassis", Z * (0.05 * abs(math.sin(phase)))), turn(armature, "chassis", X, -6.0 + 3.0 * math.sin(phase * 2.0)) @ turn(armature, "chassis", Z, 4.0 * math.sin(phase))),
            "spindle": (Vector(), turn(armature, "spindle", X, 720.0 * (time / period))),
            "arm_l": (Vector(), turn(armature, "arm_l", Z, 8.0 * math.sin(phase))),
            "arm_r": (Vector(), turn(armature, "arm_r", Z, 8.0 * math.sin(phase))),
        }
        for upper, lower, sx, sy in LEG_SPECS:
            offset: float = 0.0 if (sx * sy > 0.0) else math.pi
            swing: float = math.sin(phase + offset)
            lift: float = max(0.0, math.cos(phase + offset))
            pose_map[upper] = (Vector(), turn(armature, upper, Z, 18.0 * swing) @ turn(armature, upper, Y, sx * -14.0 * lift))
            pose_map[lower] = (Vector(), turn(armature, lower, Y, sx * 16.0 * lift))
        return pose_map

    return pose


def loom_shear(armature: Object) -> Callable[[float], Pose]:
    def pose(time: float) -> Pose:
        wind: float = smooth(ramp(time, 0.0, 0.36)) * (1.0 - smooth(ramp(time, 0.38, 0.5)))
        snap: float = smooth(ramp(time, 0.36, 0.48)) * (1.0 - smooth(ramp(time, 0.56, 0.95)))
        open_deg: float = 34.0 * wind - 26.0 * snap
        pitch: float = 12.0 * wind - 18.0 * snap
        lunge: float = 0.14 * wind - 0.28 * snap
        pose_map: Pose = {
            "root": still(),
            "chassis": (move(armature, "chassis", Vector((0.0, lunge, 0.08 * wind - 0.05 * snap))), turn(armature, "chassis", X, pitch)),
            "spindle": (Vector(), turn(armature, "spindle", X, 540.0 * ramp(time, 0.0, 0.95))),
            "arm_l": (Vector(), turn(armature, "arm_l", Z, -open_deg) @ turn(armature, "arm_l", X, 12.0 * wind - 14.0 * snap)),
            "arm_r": (Vector(), turn(armature, "arm_r", Z, open_deg) @ turn(armature, "arm_r", X, 12.0 * wind - 14.0 * snap)),
        }
        for upper, lower, sx, sy in LEG_SPECS:
            brace: float = -12.0 * wind if sy < 0.0 else 8.0 * snap
            pose_map[upper] = (Vector(), turn(armature, upper, X, brace))
            pose_map[lower] = still()
        return pose_map

    return pose


def loom_hit(armature: Object) -> Callable[[float], Pose]:
    def pose(time: float) -> Pose:
        rock: float = shudder(time, 12.0, 8.0, 10.0)
        pose_map: Pose = {
            "root": still(),
            "chassis": (move(armature, "chassis", Y * shudder(time, 0.09, 7.0, 10.0)), turn(armature, "chassis", X, rock)),
            "spindle": (Vector(), turn(armature, "spindle", X, shudder(time, 35.0, 10.0, 8.0))),
            "arm_l": (Vector(), turn(armature, "arm_l", Z, -rock)),
            "arm_r": (Vector(), turn(armature, "arm_r", Z, rock)),
        }
        for upper, lower, _, _ in LEG_SPECS:
            pose_map[upper] = still()
            pose_map[lower] = still()
        return pose_map

    return pose


def loom_death(armature: Object) -> Callable[[float], Pose]:
    def pose(time: float) -> Pose:
        drop: float = smooth(ramp(time, 0.08, 0.9))
        fall: float = smooth(ramp(time, 0.2, 1.1))
        pose_map: Pose = {
            "root": still(),
            "chassis": (move(armature, "chassis", Vector((0.0, -0.22 * fall, -0.74 * drop))), turn(armature, "chassis", X, -78.0 * fall)),
            "spindle": (Vector(), turn(armature, "spindle", X, 180.0 * drop)),
            "arm_l": (Vector(), turn(armature, "arm_l", Z, -42.0 * fall)),
            "arm_r": (Vector(), turn(armature, "arm_r", Z, 42.0 * fall)),
        }
        for upper, lower, sx, _ in LEG_SPECS:
            pose_map[upper] = (Vector(), turn(armature, upper, Y, sx * -58.0 * drop))
            pose_map[lower] = (Vector(), turn(armature, lower, Y, sx * 42.0 * drop))
        return pose_map

    return pose


def build(directory: str) -> None:
    out = Path(directory)
    out.mkdir(parents=True, exist_ok=True)
    reset()
    monolith: Object = monolith_rig()
    monolith_body(monolith)
    clip(monolith, "Monolith_Idle", 2.4, monolith_idle(monolith))
    clip(monolith, "Monolith_Move", 1.2, monolith_move(monolith))
    clip(monolith, "Monolith_Pulse", 1.1, monolith_pulse(monolith))
    clip(monolith, "Monolith_Hit", 0.4, monolith_hit(monolith))
    clip(monolith, "Monolith_Death", 1.4, monolith_death(monolith))
    export(monolith, str(out / "still_monolith.glb"))
    reset()
    loom: Object = loom_rig()
    loom_body(loom)
    clip(loom, "Loom_Idle", 2.0, loom_idle(loom))
    clip(loom, "Loom_Walk", 0.9, loom_walk(loom))
    clip(loom, "Loom_Shear", 0.95, loom_shear(loom))
    clip(loom, "Loom_Hit", 0.4, loom_hit(loom))
    clip(loom, "Loom_Death", 1.4, loom_death(loom))
    export(loom, str(out / "loom_frame.glb"))


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
