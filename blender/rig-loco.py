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
P0 = P.copy()
x, y, z = P[:, 0], P[:, 1], P[:, 2]
print('MESH bbox', P.min(axis=0).round(3), P.max(axis=0).round(3), 'verts', n)

HEIGHT = float(P[:, 2].max())
hip_z = 0.49
shoulder_z = 0.78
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

add('root', (0, 0, 0), (0, 0, 0.08), None)
add('pelvis', (0, 0, hip_z), (0, 0, hip_z + 0.05), 'root')
add('spine_01', (0, 0, hip_z + 0.05), (0, 0, hip_z + 0.13), 'pelvis')
add('spine_02', (0, 0, hip_z + 0.13), (0, 0, hip_z + 0.22), 'spine_01')
add('spine_03', (0, 0, hip_z + 0.22), (0, 0, shoulder_z), 'spine_02')
add('neck_01', (0, 0, shoulder_z), (0, 0, shoulder_z + 0.055), 'spine_03')
add('Head', (0, 0, shoulder_z + 0.055), (0, 0, shoulder_z + 0.175), 'neck_01')

# left clavicle/arm (x>0). Loco's left arm hangs toward his rose.
add('clavicle_l', (0, 0, shoulder_z), (shoulder_x, 0, shoulder_z), 'spine_03')
add('upperarm_l', (shoulder_x, 0, shoulder_z), (0.175, -0.01, 0.62), 'clavicle_l')
add('lowerarm_l', (0.175, -0.01, 0.62), (0.155, -0.10, 0.55), 'upperarm_l')
add('hand_l', (0.155, -0.10, 0.55), (0.155, -0.12, 0.52), 'lowerarm_l')

# right clavicle/arm (x<0). Loco's raised right arm holds his staff across his chest.
add('clavicle_r', (0, 0, shoulder_z), (-shoulder_x, 0, shoulder_z), 'spine_03')
add('upperarm_r', (-shoulder_x, 0, shoulder_z), (-0.185, -0.02, 0.63), 'clavicle_r')
add('lowerarm_r', (-0.185, -0.02, 0.63), (-0.165, -0.11, 0.73), 'upperarm_r')
add('hand_r', (-0.165, -0.11, 0.73), (-0.155, -0.14, 0.75), 'lowerarm_r')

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
add('feather_01', (-0.115, -0.012, 0.965), (-0.170, 0.004, 0.930), 'Head')
add('feather_02', (-0.170, 0.004, 0.930), (-0.234, 0.029, 0.907), 'feather_01')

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

PROP_BONES = {'feather_01', 'feather_02'}
FEATHER = ['feather_01', 'feather_02', 'Head']
BODY = [nm for nm in BNAMES if nm != 'root' and nm not in PROP_BONES]

nb = len(BNAMES)
idx_of = {nm: i for i, nm in enumerate(BNAMES)}
W = np.zeros((n, nb), dtype=np.float64)

feather_mask = (x < -0.118) & (z > 0.86)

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
