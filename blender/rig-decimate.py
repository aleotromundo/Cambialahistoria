import bpy, sys, os, json, math

args = sys.argv[sys.argv.index('--') + 1:]
src, out_blend, target_tris, label, out_dir = args[0], args[1], int(args[2]), args[3], args[4]
os.makedirs(out_dir, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

meshes = [o for o in bpy.data.objects if o.type == 'MESH']
print('imported meshes', [o.name for o in meshes])
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
mesh = bpy.context.view_layer.objects.active
print('joined verts', len(mesh.data.vertices), 'polys', len(mesh.data.polygons))

# Decimate to the requested triangle budget.
ratio = min(1.0, target_tris / max(1, len(mesh.data.polygons)))
if ratio < 0.999:
    mod = mesh.modifiers.new('shrink', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
print('decimated verts', len(mesh.data.vertices), 'polys', len(mesh.data.polygons))

# Keep normals smooth so the skin does not look faceted.
for poly in mesh.data.polygons:
    poly.use_smooth = True

bbox = [mesh.matrix_world @ __import__('mathutils').Vector(c) for c in mesh.bound_box]
lo = [min(v[i] for v in bbox) for i in range(3)]
hi = [max(v[i] for v in bbox) for i in range(3)]
print('bbox lo', [round(v, 4) for v in lo], 'hi', [round(v, 4) for v in hi])

# Slice the mesh by height to learn where the body parts sit.
me = mesh.data
mw = mesh.matrix_world
height = hi[2] - lo[2]
slices = 24
rows = []
for i in range(slices):
    z0 = lo[2] + height * i / slices
    z1 = lo[2] + height * (i + 1) / slices
    xs = []
    ys = []
    for v in me.vertices:
        co = mw @ v.co
        if z0 <= co.z < z1:
            xs.append(co.x)
            ys.append(co.y)
    if xs:
        rows.append({'z0': round(z0, 4), 'z1': round(z1, 4), 'n': len(xs), 'xmin': round(min(xs), 4), 'xmax': round(max(xs), 4), 'ymin': round(min(ys), 4), 'ymax': round(max(ys), 4)})
print('SLICES')
for r in rows:
    print(r)

# Save a working blend.
bpy.ops.wm.save_as_mainfile(filepath=out_blend)

# Render front, side and back silhouette-ish previews with Workbench.
scene = bpy.context.scene
scene.render.resolution_x = 720
scene.render.resolution_y = 720
scene.render.film_transparent = False
scene.world = bpy.data.worlds.new('W') if scene.world is None else scene.world
scene.world.color = (0.12, 0.12, 0.12)
try:
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'TEXTURE'
    scene.display.shading.show_shadows = True
except Exception as exc:
    print('workbench setup failed', exc)

cam_data = bpy.data.cameras.new('cam')
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
cam_data.type = 'ORTHO'
size = max(hi[0] - lo[0], hi[1] - lo[1], height) * 1.15
cam_data.ortho_scale = size
center = __import__('mathutils').Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2))
views = {
    'front': (center + __import__('mathutils').Vector((0, -3, 0)), (math.pi / 2, 0, 0)),
    'side': (center + __import__('mathutils').Vector((3, 0, 0)), (math.pi / 2, 0, math.pi / 2)),
    'back': (center + __import__('mathutils').Vector((0, 3, 0)), (math.pi / 2, 0, math.pi)),
}
for name, (loc, rot) in views.items():
    cam.location = loc
    cam.rotation_euler = rot
    scene.render.filepath = os.path.join(out_dir, f'{label}-{name}.png')
    bpy.ops.render.render(write_still=True)
    print('rendered', scene.render.filepath)

print('DONE', label)
