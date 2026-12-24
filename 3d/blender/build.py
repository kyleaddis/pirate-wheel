"""Build every model and export the game's asset file.

    blender -b -P 3d/blender/build.py
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import *
import ship, creatures, world

fresh()
for mod in (ship, creatures, world):
    mod.all()
out = os.path.join(HERE, '..', 'assets', 'raw.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=False, export_skins=True, export_animations=False,
                          export_vertex_color='ACTIVE', export_texcoords=False, export_materials='EXPORT', export_extras=False, export_cameras=False, export_lights=False)
tot = 0
for o in sorted(bpy.context.scene.objects, key=lambda o: -len(o.data.polygons) if o.type == 'MESH' else 0):
    if o.type == 'MESH':
        n = sum(len(p.vertices) - 2 for p in o.data.polygons)
        tot += n
        if n > 4000:
            print('TRI', o.name, n)
print('TOTAL', tot, 'triangles;', os.path.getsize(out) // 1024, 'KB')
