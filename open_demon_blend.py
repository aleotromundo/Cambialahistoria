#!/usr/bin/env python3
"""Open demon blend and prepare for weight paint fix - cross-platform."""
import bpy
import os
import sys

def find_demon_blend():
    """Find the demon anim2.blend file cross-platform."""
    # Common relative paths from blend file location
    possible_relative = [
        "demon/anim2.blend",
        "../demon/anim2.blend",
        "demain/anim2.blend",  # typo tolerance
    ]
    
    # Check relative to current .blend file
    if bpy.data.filepath:
        blend_dir = os.path.dirname(bpy.data.filepath)
        for rel in possible_relative:
            p = os.path.join(blend_dir, rel)
            if os.path.exists(p):
                return os.path.abspath(p)
    
    # Check in cwd
    for rel in possible_relative:
        p = os.path.join(os.getcwd(), rel)
        if os.path.exists(p):
            return os.path.abspath(p)
    
    # Check environment variable
    env_path = os.environ.get("DEMON_BLEND_PATH")
    if env_path and os.path.exists(env_path):
        return os.path.abspath(env_path)
    
    # Last resort: search upward directories
    current = os.getcwd()
    for _ in range(10):
        for rel in possible_relative:
            p = os.path.join(current, rel)
            if os.path.exists(p):
                return os.path.abspath(p)
        current = os.path.dirname(current)
        if not current or current == "/":
            break
    
    return None

def main():
    print("=== Demon Rig Weight Fix Helper ===")
    
    blend_path = find_demon_blend()
    
    if blend_path:
        print(f"✓ Found blend file: {blend_path}")
        # Try to append the armature data from the found blend
        # We can't easily swap .blend files from a script,
        # so just report and give instructions
    else:
        print("✗ Could not find demon/anim2.blend")
        print()
        print("Looking in these locations:")
        # Show what IS in the current file
        armatures = [obj.name for obj in bpy.data.objects if obj.type == 'ARMATURE']
        meshes = [obj.name for obj in bpy.data.objects if obj.type == 'MESH']
        print(f"  Current armatures: {armatures if armatures else 'None'}")
        print(f"  Current meshes: {meshes if meshes else 'None'}")
        print()
        print("Please ensure demon/anim2.blend exists relative to your project.")
    
    # Now provide step 1 - platform independent instructions
    print("\n" + "="*60)
    print("PASO 1: ABRIR EL ARCHIVO Y CAMBIAR A WEIGHT PAINT")
    print("="*60)
    print()
    print("Si el archivo se abrió correctamente, hacé lo siguiente:")
    print()
    print("1. Presioná Ctrl + Tab")
    print("   y elegí 'Weight Paint' (Pintura de pesos)")
    print()
    print("2. En el panel lateral (N), asegurá que esté activa la pestaña")
    print("   'Brush' y mirá el 'Strength' (aprox. 1.0)")
    print()
    print("3. Mirá en el Outliner (sidebar >) al esqueleto del demonio")
    print("   Deberías ver huesos como: Hand.R, Hand.L, Foot.R, Foot.L")
    print()
    print("4. El objetivo es que cuando muevas el hueso Hand.R,")
    print("   las vertices de la muñeca no se estiren (peso 1.0 en Hand.R,")
    print("   peso 0 en otros huesos).")
    print()
    print("="*60)
    print("Presioná 'Close' cuando hayas visto los pasos, o continuá en Blender.")
    print("="*60)

if __name__ == "__main__":
    main()