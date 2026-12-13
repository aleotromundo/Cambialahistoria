import bpy, math, os, sys
import numpy as np
from mathutils import Vector

SRC = os.environ.get('RIG_SRC', r"C:\Users\Watari\AppData\Local\Temp\opencode\loco-120k.blend")
OUT_GLB = os.environ.get('RIG_OUT_GLB', r"C:\Users\Watari\AppData\Local\Temp\opencode\loco-rigged.glb")
OUT_BLEND = os.environ.get('RIG_OUT_BLEND', r"C:\Users\Watari\AppData\Local\Temp\opencode\loco-rigged.blend")

bpy.ops.wm.open_mainfile(filepath=SRC)

mesh_obj = [o for o in bpy.data.objects if o.type == 'MESH'][0]
mesh_obj.vertex_groups.clear()
for mod in list(mesh_obj.modifiers):
    mesh_obj.modifiers.remove(mod)
mesh_obj.parent = None

# Tripo front is +X; rotate -90 deg about Z so front becomes -Y; floor at z=0.
mesh_obj.rotation_mode = 'XYZ'
mesh_obj.rotation_euler[2] = -math.pi / 2
bpy.context.view_layer.objects.active = mesh_obj
mesh_obj.select_set(True)
bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

n = len(mesh_obj.data.vertices)
co = np.empty(n * 3, dtype=np.float32)
mesh_obj.data.vertices.foreach_get('co', co)
co = co.reshape(n, 3).astype(np.float64)
zmin = co[:, 2].min()
mesh_obj.location.z = -zmin
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

me = mesh_obj.data
n = len(me.vertices)
co = np.empty(n * 3, dtype=np.float32)
me.vertices.foreach_get('co', co)
P = co.reshape(n, 3).astype(np.float64)
# Put the right arm slightly forward and outward in the bind pose.  The game
# clips are applied relative to this pose, so this prevents the hand from
# swinging behind the torso while running.  Rotate the arm and its bones by
# the same amount below, keeping the rest pose visually unchanged.
right_shoulder = np.array([-0.105, 0.0, 0.76], dtype=np.float64)
right_yaw = math.radians(24.0)
right_reach = 1.05
left_shoulder = np.array([0.105, 0.0, 0.76], dtype=np.float64)
left_reach = 1.04
arm_mask = (P[:, 0] < -0.11) & (P[:, 2] > 0.52) & (P[:, 2] < 0.90)
q = (P[arm_mask] - right_shoulder) * right_reach
c, s = math.cos(right_yaw), math.sin(right_yaw)
P[arm_mask, 0] = right_shoulder[0] + q[:, 0] * c - q[:, 1] * s
P[arm_mask, 1] = right_shoulder[1] + q[:, 0] * s + q[:, 1] * c
left_mask = (P[:, 0] > 0.11) & (P[:, 2] > 0.52) & (P[:, 2] < 0.90)
P[left_mask] = left_shoulder + (P[left_mask] - left_shoulder) * left_reach
mesh_obj.data.vertices.foreach_set('co', P.astype(np.float32).ravel())
P0 = P.copy()
x, y, z = P[:, 0], P[:, 1], P[:, 2]
print('MESH bbox', P.min(axis=0).round(3), P.max(axis=0).round(3), 'verts', n)

HEIGHT = float(P[:, 2].max())
hip_z = 0.49
shoulder_z = 0.76
shoulder_x = 0.105
hip_x = 0.055
ankle_z = 0.07
knee_z = 0.27

def v(*a):
    return Vector(a)

# name, head, tail, parent
B = []
def add(name, head, tail, parent=None):
    B.append((name, np.array(head, dtype=float), np.array(tail, dtype=float), parent))

def right_pose(point):
    q = (np.array(point, dtype=np.float64) - right_shoulder) * right_reach
    return (
        right_shoulder[0] + q[0] * c - q[1] * s,
        right_shoulder[1] + q[0] * s + q[1] * c,
        point[2],
    )

def left_pose(point):
    q = (np.array(point, dtype=np.float64) - left_shoulder) * left_reach
    return (left_shoulder[0] + q[0], left_shoulder[1] + q[1], point[2])

add('root', (0, 0, 0), (0, 0, 0.08), None)
add('pelvis', (0, 0, hip_z), (0, 0, hip_z + 0.05), 'root')
add('spine_01', (0, 0, hip_z + 0.05), (0, 0, hip_z + 0.13), 'pelvis')
add('spine_02', (0, 0, hip_z + 0.13), (0, 0, hip_z + 0.22), 'spine_01')
add('spine_03', (0, 0, hip_z + 0.22), (0, 0, shoulder_z), 'spine_02')
add('neck_01', (0, 0, shoulder_z), (0, 0, shoulder_z + 0.055), 'spine_03')
add('Head', (0, 0, shoulder_z + 0.055), (0, 0, shoulder_z + 0.175), 'neck_01')

# left clavicle/arm (x>0). Ellocot T-pose: arm stretched sideways holding the rose.
add('clavicle_l', (0, 0, shoulder_z), (shoulder_x, 0, shoulder_z), 'spine_03')
add('upperarm_l', left_pose((shoulder_x, 0, shoulder_z)), left_pose((0.275, -0.01, 0.735)), 'clavicle_l')
add('lowerarm_l', left_pose((0.275, -0.01, 0.735)), left_pose((0.405, -0.02, 0.725)), 'upperarm_l')
add('hand_l', left_pose((0.405, -0.02, 0.725)), left_pose((0.475, -0.03, 0.75)), 'lowerarm_l')

# right clavicle/arm (x<0). Ellocot T-pose: arm stretched sideways holding the bag stick.
add('clavicle_r', (0, 0, shoulder_z), (-shoulder_x, 0, shoulder_z), 'spine_03')
add('upperarm_r', right_pose((-shoulder_x, 0, shoulder_z)), right_pose((-0.28, -0.01, 0.715)), 'clavicle_r')
add('lowerarm_r', right_pose((-0.28, -0.01, 0.715)), right_pose((-0.41, -0.02, 0.70)), 'upperarm_r')
add('hand_r', right_pose((-0.41, -0.02, 0.70)), right_pose((-0.475, -0.02, 0.705)), 'lowerarm_r')

# legs
add('thigh_l', (hip_x, 0, hip_z), (0.055, -0.005, knee_z), 'pelvis')
add('calf_l', (0.055, -0.005, knee_z), (0.055, 0.02, ankle_z), 'thigh_l')
add('foot_l', (0.055, 0.02, ankle_z), (0.055, -0.09, 0.03), 'calf_l')
add('ball_l', (0.055, -0.09, 0.03), (0.055, -0.16, 0.03), 'foot_l')

add('thigh_r', (-hip_x, 0, hip_z), (-0.055, -0.005, knee_z), 'pelvis')
add('calf_r', (-0.055, -0.005, knee_z), (-0.055, -0.03, ankle_z), 'thigh_r')
add('foot_r', (-0.055, -0.03, ankle_z), (-0.055, -0.12, 0.03), 'calf_r')
add('ball_r', (-0.055, -0.12, 0.03), (-0.055, -0.19, 0.03), 'foot_r')

# hat feather on top of the head, slightly toward the right side, angling outward.
add('feather_01', (-0.055, -0.005, 0.935), (-0.085, 0.005, 0.965), 'Head')
add('feather_02', (-0.085, 0.005, 0.965), (-0.110, 0.020, 0.950), 'feather_01')

BNAMES = [b[0] for b in B]
BHEAD = {b[0]: b[1] for b in B}
BTAIL = {b[0]: b[2] for b in B}

arm_data = bpy.data.armatures.new('Armature')
arm_obj = bpy.data.objects.new('Armature', arm_data)
bpy.context.scene.collection.objects.link(arm_obj)
bpy.context.view_layer.objects.active = arm_obj
arm_obj.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')

edit_bones = {}
for name, head, tail, parent in B:
    eb = arm_data.edit_bones.new(name)
    eb.head = Vector(head)
    eb.tail = Vector(tail)
    eb.use_connect = False
    if parent is not None:
        eb.parent = edit_bones[parent]
    edit_bones[name] = eb

bpy.ops.object.mode_set(mode='OBJECT')

# ---------------- weighting ----------------
def seg_dist(P, a, b):
    ab = b - a
    ab2 = float(ab @ ab)
    if ab2 < 1e-12:
        d = np.linalg.norm(P - a, axis=1)
        return d
    t = ((P - a) @ ab) / ab2
    t = np.clip(t, 0.0, 1.0)
    proj = a + t[:, None] * ab
    d = np.linalg.norm(P - proj, axis=1)
    return d

def smoothstep(edge0: float, edge1: float, value: np.ndarray) -> np.ndarray:
    t = np.clip((value - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)

PROP_BONES = {'feather_01', 'feather_02'}
FEATHER = ['feather_01', 'feather_02', 'Head']
BODY = [nm for nm in BNAMES if nm != 'root' and nm not in PROP_BONES]

nb = len(BNAMES)
idx_of = {nm: i for i, nm in enumerate(BNAMES)}
W = np.zeros((n, nb), dtype=np.float64)

feather_mask = (x < -0.06) & (z > 0.93)

# Connected shells, for proximity edges during diffusion below.
edges_n = len(me.edges)
ev = np.empty(edges_n * 2, dtype=np.int32)
me.edges.foreach_get('vertices', ev)
ev = ev.reshape(edges_n, 2)
parent = np.arange(n, dtype=np.int64)
def find(a):
    r = a
    while parent[r] != r:
        r = parent[r]
    while parent[a] != r:
        parent[a], a = r, parent[a]
    return r
for a, b in ev:
    ra, rb = find(int(a)), find(int(b))
    if ra != rb:
        parent[rb] = ra
roots = np.fromiter((find(i) for i in range(n)), dtype=np.int64, count=n)
uniq, inv, counts = np.unique(roots, return_inverse=True, return_counts=True)
print('loco shells', len(uniq))

def topk_weights(P, names, k=3, sharp=2.0, eps=0.006):
    m = len(P)
    out = np.zeros((m, len(names)), dtype=np.float64)
    if m == 0:
        return out
    d = np.stack([seg_dist(P, BHEAD[nm], BTAIL[nm]) for nm in names], axis=1)
    # sharpen: closer bones win; blend the k nearest
    score = 1.0 / ((d + eps) ** sharp)
    kk = min(k, len(names))
    top = np.argpartition(-score, kk - 1, axis=1)[:, :kk]
    rows = np.arange(m)[:, None]
    vals = score[rows, top]
    vals_sum = vals.sum(axis=1, keepdims=True)
    vals_sum[vals_sum < 1e-12] = 1.0
    vals = vals / vals_sum
    for j in range(kk):
        out[rows[:, 0], top[:, j]] = vals[:, j]
    return out

# body
P_body = P[~feather_mask]
W_body = topk_weights(P_body, BODY, k=3)
for j, nm in enumerate(BODY):
    col = np.zeros(n, dtype=np.float64)
    col[~feather_mask] = W_body[:, j]
    W[:, idx_of[nm]] = col

# feather
P_f = P[feather_mask]
W_f = topk_weights(P_f, FEATHER, k=3, sharp=3.0, eps=0.004)
for j, nm in enumerate(FEATHER):
    col = W[:, idx_of[nm]].copy()
    col[feather_mask] = W_f[:, j]
    # clear any body weights on feather verts for this col order; final renormalize fixes
    W[:, idx_of[nm]] = col
for nm in BODY:
    W[feather_mask, idx_of[nm]] = 0.0

# Whole-body diffusion: capsule weights alone tear where the coat panel
# between the legs splits between both thighs, and where held props (staff,
# bag) pick up mixed weights along their length. Seed the vertices whose
# nearest body segment is unambiguous -- plus the coat panel front/back,
# seeded to pelvis -- then diffuse harmonically over mesh edges plus
# proximity edges between neighbouring shells, so props and coat inherit
# the weights of what they touch. Feather verts stay frozen here and are
# welded among themselves below.
d_body = np.stack([seg_dist(P, BHEAD[nm], BTAIL[nm]) for nm in BODY], axis=1)
sd = np.sort(d_body, axis=1)
seed_mask = (sd[:, 0] < 0.055) & (sd[:, 1] > 1.35 * sd[:, 0]) & (~feather_mask)
panel_zone = ((~feather_mask) & (np.abs(P[:, 0]) < 0.06) & (P[:, 2] > 0.28) & (P[:, 2] < 0.50)
              & ((P[:, 1] < -0.08) | (P[:, 1] > 0.05)))
seed_mask |= panel_zone
body_cols = [idx_of[nm] for nm in BODY]
Wf = W[:, body_cols].astype(np.float32)
seed_f = Wf.copy()
seed_f[panel_zone] = 0.0
seed_f[panel_zone, BODY.index('pelvis')] = 1.0

from mathutils import kdtree
tree = kdtree.KDTree(n)
for i in range(n):
    tree.insert(Vector(P[i]), int(i))
tree.balance()
prox = set()
for i in range(n):
    for _co, jx, dx in tree.find_n(Vector(P[i]), 6):
        j = int(jx)
        if j != i and dx <= 0.014 and inv[j] != inv[i]:
            prox.add((i, j) if i < j else (j, i))
edges_all = np.vstack([ev, np.array(sorted(prox), dtype=np.int64)]) if prox else ev
print('loco diffusion: edges', len(edges_all), 'seeds', int(seed_mask.sum()), 'panel seeds', int(panel_zone.sum()))

cnt = np.bincount(edges_all.ravel(), minlength=n).astype(np.float32) + 1.0
ea0 = edges_all[:, 0]
ea1 = edges_all[:, 1]
upd = ~feather_mask
for _ in range(80):
    acc = Wf.copy()
    np.add.at(acc, ea0, Wf[ea1])
    np.add.at(acc, ea1, Wf[ea0])
    blended = 0.5 * Wf + 0.5 * (acc / cnt[:, None])
    Wf[upd] = blended[upd]
    Wf[seed_mask] = seed_f[seed_mask]
W[:, body_cols] = Wf

# Weld the plume among itself so its sharp capsule falloff does not shear.
ev_f = ev[feather_mask[ev[:, 0]] & feather_mask[ev[:, 1]]]
if len(ev_f):
    cnt_f = np.ones(n, dtype=np.float64)
    np.add.at(cnt_f, ev_f[:, 0], 1.0)
    np.add.at(cnt_f, ev_f[:, 1], 1.0)
    for _ in range(6):
        acc = W.copy()
        np.add.at(acc, ev_f[:, 0], W[ev_f[:, 1]])
        np.add.at(acc, ev_f[:, 1], W[ev_f[:, 0]])
        blended = 0.5 * W + 0.5 * (acc / cnt_f[:, None])
        W[feather_mask] = blended[feather_mask]

# Final light weld over mesh edges.
for _ in range(4):
    acc = W.copy()
    cnt_w = np.ones(n, dtype=np.float64)
    np.add.at(acc, ev[:, 0], W[ev[:, 1]])
    np.add.at(acc, ev[:, 1], W[ev[:, 0]])
    np.add.at(cnt_w, ev[:, 0], 1.0)
    np.add.at(cnt_w, ev[:, 1], 1.0)
    W = 0.5 * W + 0.5 * (acc / cnt_w[:, None])

for side, sign in [('l', 1.0), ('r', -1.0)]:
    arm_names = [f'clavicle_{side}', f'upperarm_{side}', f'lowerarm_{side}', f'hand_{side}']
    arm_distance = np.min(np.stack([seg_dist(P, BHEAD[nm], BTAIL[nm]) for nm in arm_names[1:]], axis=1), axis=1)
    arm_mask = (x * sign > 0.085) & (z > 0.34) & (z < 0.83) & (arm_distance < 0.075)
    if arm_mask.any():
        arm_weights = topk_weights(P[arm_mask], arm_names, k=2, sharp=3.0, eps=0.006)
        blend = smoothstep(0.09, 0.14, np.abs(x[arm_mask])) * (1.0 - smoothstep(0.045, 0.075, arm_distance[arm_mask]))
        W[arm_mask, :] = W[arm_mask, :] * (1.0 - blend[:, None])
        for j, nm in enumerate(arm_names):
            W[arm_mask, idx_of[nm]] += arm_weights[:, j] * blend

# renormalize
sums = W.sum(axis=1)
zero = sums < 1e-12
print('verts with no weights:', int(zero.sum()))
if zero.any():
    W[zero, idx_of['spine_01']] = 1.0
    sums = W.sum(axis=1)
W = W / sums[:, None]

# report
print('--- dominant bone counts ---')
dom = W.argmax(axis=1)
for i, nm in enumerate(BNAMES):
    print(f'{nm:12s} dominant {int((dom == i).sum()):6d}  weightSum {W[:, i].sum():8.1f}')

# ---------------- assign vertex groups ----------------
mesh_obj.select_set(True)
bpy.context.view_layer.objects.active = mesh_obj
for i, nm in enumerate(BNAMES):
    vg = mesh_obj.vertex_groups.new(name=nm)
    ids = np.nonzero(W[:, i] > 1e-4)[0].tolist()
    if ids:
        # per-vertex scalar adds
        for vid in ids:
            vg.add([vid], float(W[vid, i]), 'REPLACE')

# armature modifier + parent
arm_mod = mesh_obj.modifiers.new('Armature', 'ARMATURE')
arm_mod.object = arm_obj
mesh_obj.parent = arm_obj
mesh_obj.parent_type = 'ARMATURE'

bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

# export GLB
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format='GLB',
    export_animations=False,
    export_morph=False,
    export_skins=True,
    export_apply=False,
    export_yup=True,
    export_image_format='AUTO',
    export_materials='EXPORT',
)
print('EXPORTED', OUT_GLB, os.path.getsize(OUT_GLB))
print('DONE')
