"""Preview render: blender -b -P shot.py -- <what> <out.png>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import importlib


def light():
    s = bpy.context.scene
    s.render.engine = 'BLENDER_EEVEE'
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .6, .9, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .7
    l = bpy.data.lights.new('sun', 'SUN')
    l.energy, l.angle = 3.5, .1
    o = bpy.data.objects.new('sun', l)
    o.rotation_euler = (.75, .35, .3)
    s.collection.objects.link(o)
    s.view_settings.view_transform = 'Standard'


def cam(loc, look, fov=60, persp=True, ortho=6):
    c = bpy.data.cameras.new('c')
    c.sensor_fit = 'VERTICAL'
    c.angle_y = math.radians(fov)
    if not persp:
        c.type, c.ortho_scale = 'ORTHO', ortho
    o = bpy.data.objects.new('c', c)
    o.location = loc
    o.rotation_euler = (V(look) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o


def tree(o):
    r = [o]
    for c in o.children:
        r += tree(c)
    return r


def render(out, w=1200, h=900):
    r = bpy.context.scene.render
    r.resolution_x, r.resolution_y, r.filepath = w, h, out
    bpy.ops.render.render(write_still=True)


def sheet(out, names, cols=4, turn=.7):
    """Lay the named models out in a grid, each scaled to the same size."""
    bpy.context.view_layer.update()
    tops = [o for o in bpy.context.scene.objects if o.parent is None and o.type != 'LIGHT']
    for o in tops:
        nm = o.name.replace('_rig', '')
        if nm not in names:
            for c in tree(o):
                c.hide_render = True
            continue
        i = names.index(nm)
        pts = [c.matrix_world @ V(b) for c in tree(o) if c.type == 'MESH' for b in c.bound_box]
        lo, hi = V([min(p[k] for p in pts) for k in range(3)]), V([max(p[k] for p in pts) for k in range(3)])
        k = 2 / max(hi - lo)
        M = Matrix.Translation((i % cols * 2.5, 0, -(i // cols) * 2.4)) @ Matrix.Rotation(turn + pi, 4, 'Z') @ Matrix.Scale(k, 4) @ Matrix.Translation(-(lo + hi) / 2)
        o.matrix_world = M @ o.matrix_world
    rows = (len(names) - 1) // cols + 1
    cx, cz = (cols - 1) * 1.25, -(rows - 1) * 1.2
    cam((cx, -30, cz + 9), (cx, 0, cz), persp=False, ortho=rows * 2.5)
    render(out, int(cols * 2.5 * 160), int(rows * 2.5 * 160))


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    fresh()
    light()
    if a[0] == 'helm':
        import ship
        ship.all()
        p = bpy.data.objects['parrot']
        p.location, p.rotation_euler = (1.95, 3.1, 2.09), (0, 0, 2.6)
        for o in bpy.context.scene.objects:
            if o.name.startswith('hat_') and o.name != 'hat_pirate':
                o.hide_render = True
        h = bpy.data.objects['hat_pirate']
        h.parent, h.location = bpy.data.objects['parrothead'], (0, 0, .22)
        cam((0, -1.1, 2.75), (0, 6, 2.35), 60)
        render(a[1])
    else:
        mod = importlib.import_module(a[0])
        mod.all()
        sheet(a[1], a[2].split(','), int(a[3]) if len(a) > 3 else 4)
