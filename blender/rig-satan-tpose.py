import bpy, math, os, sys
import numpy as np
from mathutils import Vector

SRC = os.environ.get('RIG_SRC', r"C:\Users\Watari\AppData\Local\Temp\opencode\satan-tpose-120k.blend")
OUT_GLB = os.environ.get('RIG_OUT_GLB', r"C:\Users\Watari\AppData\Local\Temp\opencode\satan-tripo-rigged.glb")
OUT_BLEND = os.environ.get('RIG_OUT_BLEND', r"C:\Users\Watari\AppData\Local\Temp\opencode\satan-tripo-rigged.blend")

bpy.ops.wm.open_mainfile(filepath=SRC)

mesh_obj = [o for o in bpy.data.objects if o.type == 'MESH'][0]
mesh_obj.vertex_groups.clear()
for mod in list(mesh_obj.modifiers):
    mesh_obj.modifiers.remove(mod)
mesh_obj.parent = None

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
P0 = P.copy()
x, y, z = P[:, 0], P[:, 1], P[:, 2]
print('MESH bbox', P.min(axis=0).round(3), P.max(axis=0).round(3), 'verts', n)

hip_z = 0.47
knee_z = 0.27
ankle_z = 0.10
shoulder_z = 0.71
shoulder_x = 0.11
hip_x = 0.055

B = []
def add(name, head, tail, parent=None):
    B.append((name, np.array(head, dtype=float), np.array(tail, dtype=float), parent))

add('root', (0, 0, 0), (0, 0, 0.08), None)
add('pelvis', (0, 0, hip_z), (0, 0, hip_z + 0.05), 'root')
add('spine_01', (0, 0, hip_z + 0.05), (0, 0, hip_z + 0.12), 'pelvis')
add('spine_02', (0, 0, hip_z + 0.12), (0, 0, hip_z + 0.20), 'spine_01')
add('spine_03', (0, 0, hip_z + 0.20), (0, 0, shoulder_z), 'spine_02')
add('neck_01', (0, 0, shoulder_z), (0, 0, shoulder_z + 0.05), 'spine_03')
add('Head', (0, 0, shoulder_z + 0.05), (0, 0, shoulder_z + 0.17), 'neck_01')

add('clavicle_l', (0, 0, shoulder_z), (shoulder_x, 0, shoulder_z), 'spine_03')
add('upperarm_l', (shoulder_x, 0, shoulder_z), (0.26, -0.01, 0.70), 'clavicle_l')
add('lowerarm_l', (0.26, -0.01, 0.70), (0.375, -0.015, 0.695), 'upperarm_l')
add('hand_l', (0.375, -0.015, 0.695), (0.445, -0.02, 0.68), 'lowerarm_l')

add('clavicle_r', (0, 0, shoulder_z), (-shoulder_x, 0, shoulder_z), 'spine_03')
add('upperarm_r', (-shoulder_x, 0, shoulder_z), (-0.26, -0.01, 0.70), 'clavicle_r')
add('lowerarm_r', (-0.26, -0.01, 0.70), (-0.375, -0.015, 0.695), 'upperarm_r')
add('hand_r', (-0.375, -0.015, 0.695), (-0.445, -0.02, 0.68), 'lowerarm_r')

# The legs are wider apart than the old rig assumed: the thigh, calf and foot
# meshes sit at x ~0.07/0.08/0.09. Keep the hip joint near the pelvis, but
# follow the real leg axis down so a stride does not swing the mesh off-axis.
add('thigh_l', (hip_x, 0, hip_z), (0.068, -0.025, knee_z), 'pelvis')
add('calf_l', (0.068, -0.025, knee_z), (0.078, 0.005, ankle_z), 'thigh_l')
add('foot_l', (0.078, 0.005, ankle_z), (0.078, -0.095, 0.035), 'calf_l')
add('ball_l', (0.078, -0.095, 0.035), (0.078, -0.155, 0.03), 'foot_l')

add('thigh_r', (-hip_x, 0, hip_z), (-0.068, -0.025, knee_z), 'pelvis')
add('calf_r', (-0.068, -0.025, knee_z), (-0.078, 0.005, ankle_z), 'thigh_r')
add('foot_r', (-0.078, 0.005, ankle_z), (-0.078, -0.095, 0.035), 'calf_r')
add('ball_r', (-0.078, -0.095, 0.035), (-0.078, -0.155, 0.03), 'foot_r')

# wings, rooted on the back shoulders
wing_z = shoulder_z - 0.01
add('wing_01_l', (0.045, 0.045, wing_z), (0.135, 0.05, 0.805), 'spine_03')
add('wing_02_l', (0.135, 0.05, 0.805), (0.21, 0.055, 0.83), 'wing_01_l')
add('wing_03_l', (0.21, 0.055, 0.83), (0.295, 0.05, 0.43), 'wing_02_l')

add('wing_01_r', (-0.045, 0.045, wing_z), (-0.135, 0.05, 0.805), 'spine_03')
add('wing_02_r', (-0.135, 0.05, 0.805), (-0.21, 0.055, 0.83), 'wing_01_r')
add('wing_03_r', (-0.21, 0.055, 0.83), (-0.295, 0.05, 0.43), 'wing_02_r')

# tail, from the base under the pelvis down the visible curve
add('tail_01', (0.0, 0.035, 0.47), (0.0, 0.095, 0.35), 'pelvis')
add('tail_02', (0.0, 0.095, 0.35), (-0.055, 0.155, 0.265), 'tail_01')
add('tail_03', (-0.055, 0.155, 0.265), (-0.20, 0.125, 0.245), 'tail_02')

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

# The wing chain bends down along the membrane, so Blender's default roll
# points each bone's local Z in a different direction. The procedural flap
# rotates around local Z; aligning all three wings' Z to the same world axis
# makes the whole wing beat up and down instead of folding over the back.
for name in ('wing_01_l', 'wing_02_l', 'wing_03_l', 'wing_01_r', 'wing_02_r', 'wing_03_r',
             'tail_01', 'tail_02', 'tail_03'):
    edit_bones[name].align_roll(Vector((0, 1, 0)))

bpy.ops.object.mode_set(mode='OBJECT')

def seg_dist(P, a, b):
    ab = b - a
    ab2 = float(ab @ ab)
    if ab2 < 1e-12:
        return np.linalg.norm(P - a, axis=1)
    t = np.clip(((P - a) @ ab) / ab2, 0.0, 1.0)
    proj = a + t[:, None] * ab
    return np.linalg.norm(P - proj, axis=1)

def smoothstep(edge0, edge1, v):
    t = np.clip((v - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)

WING_L = ['wing_01_l', 'wing_02_l', 'wing_03_l']
WING_R = ['wing_01_r', 'wing_02_r', 'wing_03_r']
TAIL = ['tail_01', 'tail_02', 'tail_03']
PROP = set(WING_L + WING_R + TAIL)
BODY = [nm for nm in BNAMES if nm != 'root' and nm not in PROP]

nb = len(BNAMES)
idx_of = {nm: i for i, nm in enumerate(BNAMES)}
W = np.zeros((n, nb), dtype=np.float64)

def topk_weights(P, names, k=4, sharp=1.7, eps=0.008):
    m = len(P)
    out = np.zeros((m, len(names)), dtype=np.float64)
    if m == 0:
        return out
    d = np.stack([seg_dist(P, BHEAD[nm], BTAIL[nm]) for nm in names], axis=1)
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

def chain_param(P, names):
    pts = [BHEAD[names[0]], BTAIL[names[0]], BTAIL[names[1]], BTAIL[names[2]]]
    best_d = np.full(len(P), np.inf)
    best_s = np.zeros(len(P))
    for i in range(3):
        a = np.array(pts[i], dtype=float)
        b = np.array(pts[i + 1], dtype=float)
        ab = b - a
        ab2 = float(ab @ ab)
        t = np.clip(((P - a) @ ab) / ab2, 0.0, 1.0)
        proj = a + t[:, None] * ab
        d = np.linalg.norm(P - proj, axis=1)
        better = d < best_d
        best_d[better] = d[better]
        best_s[better] = (i + t[better]) / 3.0
    return best_s

def chain_weights(P, names, band=0.14):
    s = chain_param(P, names)
    w0 = 1.0 - smoothstep(1.0 / 3.0 - band, 1.0 / 3.0 + band, s)
    w2 = smoothstep(2.0 / 3.0 - band, 2.0 / 3.0 + band, s)
    w1 = np.clip(1.0 - w0 - w2, 0.0, 1.0)
    out = np.stack([w0, w1, w2], axis=1)
    return out / np.maximum(out.sum(axis=1, keepdims=True), 1e-9)

# Body weights on every vertex: smooth capsule falloff, then welded across seams.
Wb = topk_weights(P, BODY, k=4, sharp=1.7, eps=0.008)
for j, nm in enumerate(BODY):
    W[:, idx_of[nm]] = Wb[:, j]

# Connected shells of the decimated mesh. Fur tufts and props are many small
# islands, so whole-island weights keep them from shearing into fins.
edges_n = len(me.edges)
ev = np.empty(edges_n * 2, dtype=np.int32)
me.edges.foreach_get('vertices', ev)
ev = ev.reshape(edges_n, 2)
parent = np.arange(n, dtype=np.int64)
def find(a):
    root = a
    while parent[root] != root:
        root = parent[root]
    while parent[a] != root:
        parent[a], a = root, parent[a]
    return root
for a, b in ev:
    ra, rb = find(int(a)), find(int(b))
    if ra != rb:
        parent[rb] = ra
roots = np.fromiter((find(i) for i in range(n)), dtype=np.int64, count=n)
uniq, inv, counts = np.unique(roots, return_inverse=True, return_counts=True)
S = len(uniq)
shell_c = np.zeros((S, 3))
shell_lo = np.full((S, 3), np.inf)
shell_hi = np.full((S, 3), -np.inf)
np.add.at(shell_c, inv, P)
np.minimum.at(shell_lo, inv, P)
np.maximum.at(shell_hi, inv, P)
shell_c /= counts[:, None]
print('shells', S)

d_body_shell = np.min(np.stack([seg_dist(shell_c, BHEAD[nm], BTAIL[nm]) for nm in BODY], axis=1), axis=1)
d_wing_l = np.min(np.stack([seg_dist(shell_c, BHEAD[nm], BTAIL[nm]) for nm in WING_L], axis=1), axis=1)
d_wing_r = np.min(np.stack([seg_dist(shell_c, BHEAD[nm], BTAIL[nm]) for nm in WING_R], axis=1), axis=1)
d_tail_shell = np.min(np.stack([seg_dist(shell_c, BHEAD[nm], BTAIL[nm]) for nm in TAIL], axis=1), axis=1)

# Whole-body weights, from scratch: Satán's mesh is thousands of fur islands
# over a core, so per-vertex capsule weights tear at every island boundary.
# Instead, seed the vertices whose nearest body segment is unambiguous
# (plus the loincloth panel, seeded to pelvis), then diffuse those seeds
# harmonically over mesh edges plus proximity edges between neighbouring
# shells, so every island inherits the weights of the skin it sits on.
# Wings and tail keep their explicit chain weights further below.
wing_l_pre = np.isin(inv, np.nonzero((shell_c[:, 0] > 0.08) & (shell_c[:, 1] > 0.03) & (shell_c[:, 2] > 0.36) & (shell_c[:, 2] < 0.88) & (d_wing_l + 0.025 < d_body_shell))[0])
wing_r_pre = np.isin(inv, np.nonzero((shell_c[:, 0] < -0.08) & (shell_c[:, 1] > 0.03) & (shell_c[:, 2] > 0.36) & (shell_c[:, 2] < 0.88) & (d_wing_r + 0.025 < d_body_shell))[0])
upper_tail_pre = (shell_c[:, 1] > 0.03) & (shell_c[:, 2] >= 0.30) & (shell_c[:, 2] < 0.47) & (np.abs(shell_c[:, 0]) < 0.10) & (d_tail_shell + 0.015 < d_body_shell)
lower_tail_pre = (shell_c[:, 1] > 0.03) & (shell_c[:, 2] >= 0.14) & (shell_c[:, 2] < 0.31) & (np.abs(shell_c[:, 0]) < 0.22) & (d_tail_shell + 0.015 < d_body_shell)
tail_pre = np.isin(inv, np.nonzero(upper_tail_pre | lower_tail_pre)[0])
props_pre = wing_l_pre | wing_r_pre | tail_pre

d_body = np.stack([seg_dist(P, BHEAD[nm], BTAIL[nm]) for nm in BODY], axis=1)
sd = np.sort(d_body, axis=1)
seed_mask = (sd[:, 0] < 0.055) & (sd[:, 1] > 1.35 * sd[:, 0]) & (~props_pre)
panel_zone = ((~props_pre) & (np.abs(P[:, 0]) < 0.065) & (P[:, 2] > 0.27) & (P[:, 2] < 0.50)
              & ((P[:, 1] < -0.085) | (P[:, 1] > 0.055)))
seed_mask |= panel_zone
seed_W = Wb.copy()
seed_W[panel_zone] = 0.0
seed_W[panel_zone, BODY.index('pelvis')] = 1.0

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
print('diffusion: edges', len(edges_all), 'seeds', int(seed_mask.sum()), 'panel seeds', int(panel_zone.sum()))

body_cols = [idx_of[nm] for nm in BODY]
Wf = W[:, body_cols].astype(np.float32)
seed_f = seed_W.astype(np.float32)
cnt = np.bincount(edges_all.ravel(), minlength=n).astype(np.float32) + 1.0
ea0 = edges_all[:, 0]
ea1 = edges_all[:, 1]
upd = ~props_pre
for _ in range(80):
    acc = Wf.copy()
    np.add.at(acc, ea0, Wf[ea1])
    np.add.at(acc, ea1, Wf[ea0])
    blended = 0.5 * Wf + 0.5 * (acc / cnt[:, None])
    Wf[upd] = blended[upd]
    Wf[seed_mask] = seed_f[seed_mask]
W[:, body_cols] = Wf

# Wings are whole islands whose centre sits well outside the back and low
# enough to reach the membrane tip at z~0.40. That lower tip used to stay on
# the body and stretched into a long spike when the wing moved. The root
# membrane between shoulder and wing also counts (back of the centre plane
# only, so arm shells at the sides are never swallowed); its weights are
# mostly spine_03 by the root blend below, which is what clamped it shut.
d_wing = np.minimum(d_wing_l, d_wing_r)
d_arm = np.min(np.stack([seg_dist(shell_c, BHEAD[nm], BTAIL[nm]) for nm in ['clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r']], axis=1), axis=1)
wing_shell_l = ((shell_c[:, 0] > 0.08) & (shell_c[:, 1] > 0.03) & (shell_c[:, 2] > 0.36) & (shell_c[:, 2] < 0.88)
                & (d_wing_l + 0.025 < d_body_shell))
wing_shell_r = ((shell_c[:, 0] < -0.08) & (shell_c[:, 1] > 0.03) & (shell_c[:, 2] > 0.36) & (shell_c[:, 2] < 0.88)
                & (d_wing_r + 0.025 < d_body_shell))
wing_extra = (d_wing + 0.025 < d_body_shell) & (d_wing < d_arm) & (d_wing < 0.055) & (shell_c[:, 2] > 0.50) & (shell_c[:, 2] < 0.88) & (np.abs(shell_c[:, 0]) > 0.07) & (shell_c[:, 1] > 0.0)
wing_shell_l |= wing_extra & (shell_c[:, 0] > 0)
wing_shell_r |= wing_extra & (shell_c[:, 0] < 0)
wing_l = np.isin(inv, np.nonzero(wing_shell_l)[0])
wing_r = np.isin(inv, np.nonzero(wing_shell_r)[0])
print('wing shells L/R', int(wing_shell_l.sum()), int(wing_shell_r.sum()), 'verts', int(wing_l.sum()), int(wing_r.sum()))

spine_idx = idx_of['spine_03']
for mask, names in [(wing_l, WING_L), (wing_r, WING_R)]:
    if not mask.any():
        continue
    s = np.linalg.norm(P[mask, 0])
    root = smoothstep(0.095, 0.16, s)
    wchain = chain_weights(P[mask], names)
    W[mask, :] = 0.0
    W[mask, spine_idx] = 1.0 - root
    for j, nm in enumerate(names):
        W[mask, idx_of[nm]] = root * wchain[:, j]

# Tail islands: the visible tail starts under the pelvis between the legs, so
# its upper tufts used to be caught by the thighs. Select the whole curve and
# keep the very top blended to the pelvis so the base does not tear.
upper_tail = (shell_c[:, 1] > 0.03) & (shell_c[:, 2] >= 0.30) & (shell_c[:, 2] < 0.47) & (np.abs(shell_c[:, 0]) < 0.10) & (d_tail_shell + 0.015 < d_body_shell)
lower_tail = (shell_c[:, 1] > 0.03) & (shell_c[:, 2] >= 0.14) & (shell_c[:, 2] < 0.31) & (np.abs(shell_c[:, 0]) < 0.22) & (d_tail_shell + 0.015 < d_body_shell)
tail_shell = upper_tail | lower_tail
tail = np.isin(inv, np.nonzero(tail_shell)[0])
print('tail shells', int(tail_shell.sum()), 'verts', int(tail.sum()))
if tail.any():
    wchain = chain_weights(P[tail], TAIL)
    root = smoothstep(0.34, 0.43, P[tail, 2])
    W[tail, :] = 0.0
    W[tail, idx_of['pelvis']] = root
    for j, nm in enumerate(TAIL):
        W[tail, idx_of[nm]] = (1.0 - root) * wchain[:, j]

# Front-thigh fur cards still shear under diffusion: their seeds span the hip
# crease. Give those shells one rigid pelvis->thigh blend by centroid height
# (pure thigh low, pure pelvis at the waistband), so each card moves as a
# unit and the gradient is spread between neighbouring cards, not inside them.
props_now = wing_l | wing_r | tail
front_thigh_snapped = 0
for k in range(S):
    if counts[k] > 400:
        continue
    c = shell_c[k]
    if c[1] >= -0.02 or not (0.16 < c[2] < 0.48) or abs(c[0]) < 0.05 or abs(c[0]) > 0.16:
        continue
    sel = np.nonzero(inv == k)[0]
    sel = sel[~props_now[sel]]
    if len(sel) == 0:
        continue
    side = 'l' if c[0] > 0 else 'r'
    W[sel, :] = 0.0
    if c[2] > 0.34:
        f = float(smoothstep(0.48, 0.38, c[2]))
        W[sel, idx_of['pelvis']] = 1.0 - f
        W[sel, idx_of[f'thigh_{side}']] = f
    else:
        d_thigh = float(seg_dist(c[None, :], BHEAD[f'thigh_{side}'], BTAIL[f'thigh_{side}'])[0])
        d_calf = float(seg_dist(c[None, :], BHEAD[f'calf_{side}'], BTAIL[f'calf_{side}'])[0])
        W[sel, idx_of[f'thigh_{side}' if d_thigh <= d_calf else f'calf_{side}']] = 1.0
    front_thigh_snapped += 1
print('front thigh shells blended', front_thigh_snapped)

# Final light weld so wing/tail seams blend into the diffused body weights.
for _ in range(4):
    acc = W.copy()
    cnt = np.ones(n, dtype=np.float64)
    np.add.at(acc, ev[:, 0], W[ev[:, 1]])
    np.add.at(acc, ev[:, 1], W[ev[:, 0]])
    np.add.at(cnt, ev[:, 0], 1.0)
    np.add.at(cnt, ev[:, 1], 1.0)
    W = 0.5 * W + 0.5 * (acc / cnt[:, None])

for side, sign in [('l', 1.0), ('r', -1.0)]:
    arm_names = [f'clavicle_{side}', f'upperarm_{side}', f'lowerarm_{side}', f'hand_{side}']
    wing_names = WING_L if side == 'l' else WING_R
    arm_distance = np.min(np.stack([seg_dist(P, BHEAD[nm], BTAIL[nm]) for nm in arm_names[1:]], axis=1), axis=1)
    wing_distance = np.min(np.stack([seg_dist(P, BHEAD[nm], BTAIL[nm]) for nm in wing_names], axis=1), axis=1)
    arm_mask = ((P[:, 0] * sign > 0.09) & (P[:, 1] < 0.045) & (P[:, 2] > 0.55) & (P[:, 2] < 0.79) & (~props_now)
                & (arm_distance < 0.075) & (arm_distance < wing_distance))
    if arm_mask.any():
        arm_weights = topk_weights(P[arm_mask], arm_names, k=2, sharp=3.0, eps=0.006)
        blend = smoothstep(0.09, 0.14, np.abs(P[arm_mask, 0])) * (1.0 - smoothstep(0.045, 0.075, arm_distance[arm_mask]))
        W[arm_mask, :] = W[arm_mask, :] * (1.0 - blend[:, None])
        for j, nm in enumerate(arm_names):
            W[arm_mask, idx_of[nm]] += arm_weights[:, j] * blend

d_body_min = d_body.min(axis=1)
for names, side_sign in ((WING_L, 1.0), (WING_R, -1.0)):
    wing_dist = np.min(np.stack([seg_dist(P, BHEAD[nm], BTAIL[nm]) for nm in names], axis=1), axis=1)
    pure_wing = (P[:, 0] * side_sign > 0) & (wing_dist < d_body_min)
    if pure_wing.any():
        W[pure_wing, :] = 0.0
        wing_chain = chain_weights(P[pure_wing], names)
        for j, nm in enumerate(names):
            W[pure_wing, idx_of[nm]] = wing_chain[:, j]
    print('pure wing verts', int(pure_wing.sum()))

for side, sign in [('l', 1.0), ('r', -1.0)]:
    arm_names = [f'upperarm_{side}', f'lowerarm_{side}', f'hand_{side}']
    arm_distance = np.min(np.stack([seg_dist(P, BHEAD[nm], BTAIL[nm]) for nm in arm_names], axis=1), axis=1)
    arm_zone = (P[:, 0] * sign > 0.05) & (P[:, 1] < 0.035) & (arm_distance < 0.05)
    for nm in (WING_L if side == 'l' else WING_R):
        W[arm_zone, idx_of[nm]] = 0.0
    print('arm verts cleared of wing weight', side, int(arm_zone.sum()))

damaged = W.sum(axis=1) < 0.5
for side, sign in [('l', 1.0), ('r', -1.0)]:
    arm_names = [f'clavicle_{side}', f'upperarm_{side}', f'lowerarm_{side}', f'hand_{side}']
    sel = damaged & (P[:, 0] * sign > 0)
    if sel.any():
        repaired = topk_weights(P[sel], arm_names, k=2, sharp=2.0, eps=0.006)
        W[sel, :] = 0.0
        for j, nm in enumerate(arm_names):
            W[sel, idx_of[nm]] = repaired[:, j]
    print('damaged repaired', side, int(sel.sum()))

sums = W.sum(axis=1)
zero = sums < 1e-12
print('verts with no weights:', int(zero.sum()))
if zero.any():
    W[zero, idx_of['spine_01']] = 1.0
    sums = W.sum(axis=1)
W = W / sums[:, None]

print('--- dominant bone counts ---')
dom = W.argmax(axis=1)
for i, nm in enumerate(BNAMES):
    print(f'{nm:12s} dominant {int((dom == i).sum()):6d}  weightSum {W[:, i].sum():8.1f}')

mesh_obj.select_set(True)
bpy.context.view_layer.objects.active = mesh_obj
for i, nm in enumerate(BNAMES):
    vg = mesh_obj.vertex_groups.new(name=nm)
    ids = np.nonzero(W[:, i] > 1e-4)[0].tolist()
    for vid in ids:
        vg.add([vid], float(W[vid, i]), 'REPLACE')

arm_mod = mesh_obj.modifiers.new('Armature', 'ARMATURE')
arm_mod.object = arm_obj
mesh_obj.parent = arm_obj
mesh_obj.parent_type = 'ARMATURE'

for mat in mesh_obj.data.materials:
    if mat is not None:
        mat.use_backface_culling = False

bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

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
