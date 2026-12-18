# Tripo characters: from the web viewer to a rigged game model

How to pull a character out of Tripo (or any web viewer) and rig it for this game, fast. Learned on the priestess, 2026-12-18.

## 1. Get the asset out of the browser

Tripo generates on its servers. The viewer streams the model in LODs, so Chrome's cache often holds only a partial file. The full file only lands on disk when something requests it whole.

### Find what the browser already has

Chrome's disk cache is `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Cache\Cache_Data`. Each `f_XXXXXXXX` file is one response stream. Scan recent entries for the format magic at byte 0:

| Format | Magic at offset 0 |
| --- | --- |
| GLB | `glTF` |
| FBX (binary) | `Kaydara FBX Binary` |
| USDZ / ZIP | `PK` |
| OBJ / STL (text) | `v `, `o `, `solid` |

A GLB header is 12 bytes: magic, version, declared length. If the file length equals the declared length, the entry is complete. If it is shorter, the cache holds a partial response: the viewer aborted after enough LODs to draw what was on screen. Reloading or zooming does not re-request it.

The file starts at offset 0 with the raw body, so a complete entry can be copied out as-is. Do not copy a partial one: a GLB whose buffer is truncated will not import ("Bad GLB: file size doesn't match", then "length of BIN chunk doesn't match" if you patch the header).

### Force a full download and capture it (free, no credits)

1. Open the model page in Chrome.
2. `F12` opens DevTools.
3. Go to the Network tab and tick **Disable cache**.
4. Reload (`F5`) and wait for the model to appear.
5. Type `glb` (or the file extension) in the Network filter box.
6. Find the big request (`tripo_pbr_model_...`), right-click it.
7. `Copy` > `Copy as PowerShell` (or `Copy as cURL`).
8. The clipboard now holds the full request, signed URL included. Append `-OutFile <path>` and run it:

```powershell
$cmd = (Get-Clipboard -Raw) + " -OutFile 'C:\Users\Watari\AppData\Local\Temp\opencode\character_hd_full.glb'"
Invoke-Expression $cmd
```

The signed CDN URL (`tripo-data...tripo3d.com/...meshopt.glb?Key-Pair-Id=...&Policy=...&Signature=...`) works without cookies while it is valid, so the download can also be repeated later from the clipboard.

The official alternative is the site's Export button, which costs credits.

### Driving the UI without a hand

When the user asks you to click through the app yourself, use PowerShell P/Invoke: `SetForegroundWindow` on the Chrome main window handle, then `mouse_event` clicks by screen coordinate (`0x0002` down, `0x0004` up, `0x0008`/`0x0010` right click, `0x0800` wheel) or `System.Windows.Forms.SendKeys`. Take a screenshot after every step and read it before the next click: coordinates move with the layout and a wrong click opens dialogs (a click meant for the asset "i" icon opened the upload file picker once).

Screenshots: `[System.Windows.Forms.Screen]::PrimaryScreen.Bounds` + `Graphics.CopyFromScreen` into a PNG.

## 2. Inspect the model in Blender (headless)

Blender 5.3 lives at `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`. Run scripts with `blender.exe -b --python script.py`; renders use the Workbench engine and finish in seconds.

The GLB the viewer exports is meshopt-compressed; Blender's glTF importer reads it natively. Check, in one script:

- objects and their types (mesh, armature, stray helpers),
- bone list with `head_local`/`tail_local` (rest pose, armature space),
- per-bone vertex counts and total weights for the bones that matter,
- mesh bounds and vertex count.

### Weight map render

To see which bone owns which part, write a color attribute per vertex (dominant group) and render with the Workbench engine:

```python
attr = mesh.data.color_attributes.new(name="diag", type='FLOAT_COLOR', domain='POINT')
attr.data[v.index].color = COLORS[key_for(dominant_group_name)]
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'VERTEX'
```

Then one render per view (front orthographic camera at z of the region, `to_track_quat('-Z', 'Y')`).

## 3. What Tripo auto-rigs get wrong

The T-pose hides every deform error: the mesh looks perfect until bones move. Always pose-test (rotate `upperarm_l/r` about 70 degrees down) and render before judging a rig.

Problems found on the priestess:

- **Head props on the clavicle**: crown and headdress weighted to `clavicle_l/r`. Fix: vertices above the neck (`z > 1.45` in armature space) that are dominated by a clavicle go to `Head` at weight 1.
- **Hands on the thumb**: hand and finger geometry dominated by `thumb_03_l/r` while `hand_l` and the finger bones had zero vertices. Fix: for vertices past the wrist (or dominated by a finger bone), pick the two nearest bone segments among `hand_*` and every finger chain of that side, weight by inverse distance, normalize.
- **The mantle is not muscle**: the wide shoulder collar sits 0.2-0.3 m from the arm axis. Blending it into `upperarm` folds the cloth with the arm. Instead narrow the geometry (pull x inward by up to ~3 cm with a fade), or leave it on the spine.
- **`parent_set(type='ARMATURE_AUTO')` can fail silently**: it creates one empty group per deform bone and assigns nothing. Always print per-bone weight totals after running it. Blender's bone heat needs clean manifold geometry; a Tripo mesh usually is not.
- **Distance-based weights you compute yourself are predictable**: for each vertex take the 2-3 nearest bone segments, weight `1/(d+eps)^4`, normalize, write with `vertex_groups[name].add([index], w, 'REPLACE')`.

After any edit, re-render the posed views and compare against the original before exporting.

## 4. Rules for anything that ships

- Never overwrite the source GLB: export to a temp path, look at it, and only then copy over the repo file.
- The game fits clips to bodies by joint name (`src/render/clip-fit.ts`), so keep the skeleton's joint names intact when re-binding.
- Held gear and clothes are data (`data/attachments.json`, `data/wearables.json`), never baked into the character file.
- Every model under `public/models` needs a row in `ASSETS.md` with source and licence.
- Export once, at the end, from a rest pose: clear the pose (`bpy.ops.pose.transforms_clear()`) before `export_scene.gltf`, or the test pose gets baked into the file.
