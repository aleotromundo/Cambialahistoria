import bpy, math, os, sys
import numpy as np
from mathutils import Vector

SRC = os.environ.get('RIG_SRC', r"C:\Users\Watari\AppData\Local\Temp\opencode\satan-120k.blend")
OUT_GLB = os.environ.get('RIG_OUT_GLB', r"C:\Users\Watari\AppData\Local\Temp\opencode\satan-full-rigged.glb")
OUT_BLEND = os.environ.get('RIG_OUT_BLEND', r"C:\Users\Watari\AppData\Local\Temp\opencode\satan-full-rigged.blend")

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

hip_z = 0.46
knee_z = 0.25
ankle_z = 0.10
shoulder_z = 0.74
shoulder_x = 0.115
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
add('upperarm_l', (shoulder_x, 0, shoulder_z), (0.195, -0.01, 0.55), 'clavicle_l')
add('lowerarm_l', (0.195, -0.01, 0.55), (0.205, -0.03, 0.41), 'upperarm_l')
add('hand_l', (0.205, -0.03, 0.41), (0.19, -0.07, 0.35), 'lowerarm_l')

add('clavicle_r', (0, 0, shoulder_z), (-shoulder_x, 0, shoulder_z), 'spine_03')
add('upperarm_r', (-shoulder_x, 0, shoulder_z), (-0.195, -0.01, 0.55), 'clavicle_r')
add('lowerarm_r', (-0.195, -0.01, 0.55), (-0.205, -0.03, 0.41), 'upperarm_r')
add('hand_r', (-0.205, -0.03, 0.41), (-0.19, -0.07, 0.35), 'lowerarm_r')

add('thigh_l', (hip_x, 0, hip_z), (0.055, -0.005, knee_z), 'pelvis')
add('calf_l', (0.055, -0.005, knee_z), (0.055, -0.01, ankle_z), 'thigh_l')
add('foot_l', (0.055, -0.01, ankle_z), (0.055, -0.11, 0.04), 'calf_l')
add('ball_l', (0.055, -0.11, 0.04), (0.055, -0.17, 0.04), 'foot_l')

add('thigh_r', (-hip_x, 0, hip_z), (-0.055, -0.005, knee_z), 'pelvis')
add('calf_r', (-0.055, -0.005, knee_z), (-0.055, -0.01, ankle_z), 'thigh_r')
add('foot_r', (-0.055, -0.01, ankle_z), (-0.055, -0.11, 0.04), 'calf_r')
add('ball_r', (-0.055, -0.11, 0.04), (-0.055, -0.17, 0.04), 'foot_r')

# wings, rooted on the back shoulders
wing_z = shoulder_z - 0.02
add('wing_01_l', (0.045, 0.035, wing_z), (0.135, 0.02, 0.855), 'spine_03')
add('wing_02_l', (0.135, 0.02, 0.855), (0.20, 0.005, 0.77), 'wing_01_l')
add('wing_03_l', (0.20, 0.005, 0.77), (0.245, 0.0, 0.59), 'wing_02_l')

add('wing_01_r', (-0.045, 0.035, wing_z), (-0.135, 0.02, 0.855), 'spine_03')
add('wing_02_r', (-0.135, 0.02, 0.855), (-0.20, 0.005, 0.77), 'wing_01_r')
add('wing_03_r', (-0.20, 0.005, 0.77), (-0.245, 0.0, 0.59), 'wing_02_r')

# tail
add('tail_01', (0.0, 0.09, hip_z - 0.02), (-0.04, 0.12, 0.34), 'pelvis')
add('tail_02', (-0.04, 0.12, 0.34), (-0.13, 0.15, 0.24), 'tail_01')
add('tail_03', (-0.13, 0.15, 0.24), (-0.216, 0.163, 0.245), 'tail_02')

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

def seg_dist(P, a, b):
    ab = b - a
    ab2 = float(ab @ ab)
    if ab2 < 1e-12:
        return np.linalg.norm(P - a, axis=1)
    t = np.clip(((P - a) @ ab) / ab2, 0.0, 1.0)
    proj = a + t[:, None] * ab
    return np.linalg.norm(P - proj, axis=1)

WING_L = ['wing_01_l', 'wing_02_l', 'wing_03_l']
WING_R = ['wing_01_r', 'wing_02_r', 'wing_03_r']
TAIL = ['tail_01', 'tail_02', 'tail_03']
PROP = set(WING_L + WING_R + TAIL)
BODY = [nm for nm in BNAMES if nm != 'root' and nm not in PROP]

nb = len(BNAMES)
idx_of = {nm: i for i, nm in enumerate(BNAMES)}
W = np.zeros((n, nb), dtype=np.float64)

wing_l_mask = (x > 0.11) & (y > -0.03) & (z > 0.49) & (z < 0.92)
wing_r_mask = (x < -0.11) & (y > -0.03) & (z > 0.49) & (z < 0.92)
tail_mask = (y > 0.11) & (z < 0.50) & (x < 0.02)
# don't let tail steal wing-tip area
tail_mask = tail_mask & (x > -0.24)
special = wing_l_mask | wing_r_mask | tail_mask

def topk_weights(P, names, k=3, sharp=2.0, eps=0.006):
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

def assign(mask, names, sharp=2.0, eps=0.006, k=3, exclusive=True):
    m = int(mask.sum())
    print('assign', names[0].split('_')[0], 'mask verts', m)
    if m == 0:
        return
    sub = P[mask]
    Ws = topk_weights(sub, names, k=k, sharp=sharp, eps=eps)
    if exclusive:
        # clear existing weights on these verts
        W[mask, :] = 0.0
    for j, nm in enumerate(names):
        col_idx = idx_of[nm]
        vals = Ws[:, j]
        W[mask, col_idx] = vals
    # renormalize per vertex at the end

# body first on all verts not in special regions
body_mask = ~special
Wb = topk_weights(P[body_mask], BODY, k=3)
for j, nm in enumerate(BODY):
    col = np.zeros(n, dtype=np.float64)
    col[body_mask] = Wb[:, j]
    W[:, idx_of[nm]] = col

# but if special verts got body weights... they weren't; assign specials
assign(wing_l_mask, WING_L + ['spine_03'], sharp=2.5, k=3, exclusive=True) if False else None
# wings: weights only on wing bones (plus small blend at root)
assign(wing_l_mask, WING_L, sharp=2.5, k=3, exclusive=True)
assign(wing_r_mask, WING_R, sharp=2.5, k=3, exclusive=True)
assign(tail_mask, TAIL, sharp=2.5, k=3, exclusive=True)
# blend tail base: verts at pelvis back, z<0.50,y>0.08 x~0, not in tail_mask: keep body
# renormalize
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
