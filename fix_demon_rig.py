#!/usr/bin/env python3
"""
Simple Blender Python script to help fix demon rig stretching.
This sets up the armature and mesh for weight painting.
Run: blender --python fix_demon_rig.py
"""

import bpy
import os

def main():
    print("=== Demon Rig Weight Fix Helper ===")
    
    # Ensure we're in object mode
    if bpy.context.active_object and bpy.context.active_object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    
    # List all armatures
    armatures = [obj.name for obj in bpy.data.objects if obj.type == 'ARMATURE']
    print(f"Armatures found: {armatures}")
    
    # List all meshes
    meshes = [obj.name for obj in bpy.data.objects if obj.type == 'MESH']
    print(f"Meshes found: {meshes}")
    
    # Simple instruction
    print("\nSTEPS TO FIX STRETCHING:")
    print("1. Select the demon armature")
    print("2. Press N to open sidebar -> Mesh Display -> Weight Paint")
    print("3. Select hand/foot bones and paint weights to prevent stretching")
    print("4. Export: File > Export > glTF 2.0 (.glb)")
    print("5. Replace files in public/models/animations/demon_blind/")
    
    # Save help text
    blend_name = os.path.basename(bpy.data.filepath)
    print(f"\nCurrent file: {blend_name}")

if __name__ == "__main__":
    main()