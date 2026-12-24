"""Small modelling toolkit used by the pirate game's Blender scripts.

Everything is built from code: a Mesh collects parts (balls, tubes, lofts, boxes...), each with its
own colour, then done() turns it into a Blender object with soft shadows (ambient occlusion) baked
into the vertex colours. That keeps the models tiny and quick to draw on an iPad.

Blender is Z-up; models face +Y, which becomes "forward" (-Z) in the game.
"""
import bpy, bmesh, math, random
from math import sin, cos, pi, tau
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

V = Vector
WHITE = '#ffffff'


def lin(h):
    if not isinstance(h, str):
        return tuple(h)
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def mix(a, b, k):
    a, b = lin(a), lin(b)
    k = max(0, min(1, k))
    return tuple(x + (y - x) * k for x, y in zip(a, b))


def smooth(a, b, x):
    k = max(0, min(1, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)


# surface types; the vertex colours multiply these. glow_* are lit from inside.
MATS = dict(matte=(.85, 0, None, 0), skin=(.38, 0, None, 0), wood=(.72, 0, None, 0), metal=(.28, .85, None, 0), glass=(.08, 0, None, 0),
            cloth=(.95, 0, None, 0), glow=(.6, 0, '#ffffff', 1), glow_lava=(.6, 0, '#ff5a14', 2.2), glow_lamp=(.5, 0, '#ffb545', 2.0),
            glow_red=(.4, 0, '#ff2010', 2.0), jelly=(.2, 0, None, 0), ice=(.18, 0, None, 0))


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    rough, metal, emit, k = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes
    p = n['Principled BSDF']
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    ca = n.new('ShaderNodeVertexColor')
    ca.layer_name = 'Col'
    m.node_tree.links.new(ca.outputs['Color'], p.inputs['Base Color'])
    if emit:
        p.inputs['Emission Color'].default_value = (*lin(emit), 1)
        p.inputs['Emission Strength'].default_value = k
    return m


def interp(pts, n):
    """Catmull-Rom through tuples, n samples."""
    pts = [tuple(p) for p in pts]
    out, m = [], len(pts) - 1
    for i in range(n):
        u = i / (n - 1) * m
        k = min(int(u), m - 1)
        f = u - k
        p0, p1, p2, p3 = pts[max(k - 1, 0)], pts[k], pts[k + 1], pts[min(k + 2, m)]
        out.append(tuple(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3)
                         for a, b, c, d in zip(p0, p1, p2, p3)))
    return out


class Mesh:
    def __init__(s):
        s.v, s.f, s.c, s.tag = [], [], [], []  # verts, (idx, mat, smooth), colours, chain tag
        s.cur = None
        s.M = Matrix.Identity(4)

    def at(s, loc=(0, 0, 0), rot=(0, 0, 0), scale=1):
        """Place the next parts with this transform."""
        sc = (scale,) * 3 if isinstance(scale, (int, float)) else scale
        e = Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
        s.M = Matrix.Translation(loc) @ e @ Matrix.Diagonal((*sc, 1))
        return s

    def reset(s):
        s.M = Matrix.Identity(4)
        return s

    def add(s, verts, faces, col, mat='matte', sm=True):
        o = len(s.v)
        flip = s.M.determinant() < 0
        for p in verts:
            p = V(p)
            s.c.append(lin(col(p)) if callable(col) else lin(col))
            s.v.append(s.M @ p)
            s.tag.append(s.cur)
        for f in faces:
            f = tuple(o + i for i in f)
            s.f.append((f[::-1] if flip else f, mat, sm))
        return s

    def grid(s, rows, col, mat='matte', sm=True, wrap=True, cap=True):
        """Skin a list of rings (each the same length)."""
        n = len(rows[0])
        verts = [p for r in rows for p in r]
        faces = []
        for i in range(len(rows) - 1):
            for j in range(n if wrap else n - 1):
                k = (j + 1) % n
                faces.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
        if cap and wrap:
            for ring, rev in ((0, True), (len(rows) - 1, False)):
                c = sum((V(p) for p in rows[ring]), V()) / n
                verts.append(c)
                ci = len(verts) - 1
                for j in range(n):
                    a, b = ring * n + j, ring * n + (j + 1) % n
                    faces.append((ci, b, a) if rev else (ci, a, b))
        return s.add(verts, faces, col, mat, sm)

    def ball(s, r, loc=(0, 0, 0), col=WHITE, mat='matte', seg=16, rings=10, rot=(0, 0, 0)):
        r = (r,) * 3 if isinstance(r, (int, float)) else r
        q = Matrix.Rotation(rot[2], 3, 'Z') @ Matrix.Rotation(rot[1], 3, 'Y') @ Matrix.Rotation(rot[0], 3, 'X')
        rows = []
        for i in range(1, rings):
            a = -pi / 2 + pi * i / rings
            rows.append([q @ V((r[0] * cos(a) * cos(tau * j / seg), r[1] * cos(a) * sin(tau * j / seg), r[2] * sin(a))) + V(loc) for j in range(seg)])
        verts = [p for w in rows for p in w] + [q @ V((0, 0, -r[2])) + V(loc), q @ V((0, 0, r[2])) + V(loc)]
        n, faces = seg, []
        for i in range(len(rows) - 1):
            for j in range(n):
                k = (j + 1) % n
                faces.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
        b, t, L = len(verts) - 2, len(verts) - 1, (len(rows) - 1) * n
        for j in range(n):
            faces += [(b, (j + 1) % n, j), (t, L + j, L + (j + 1) % n)]
        return s.add(verts, faces, col, mat, True)

    def tube(s, pts, r, col=WHITE, mat='matte', seg=8, n=None, flat=1, up=(0, 0, 1), sm=True):
        """Sweep a circle (or squashed one: flat<1) along points. r is a number or one per point."""
        rs = [r] * len(pts) if isinstance(r, (int, float)) else list(r)
        if n:
            q = interp([(*p, k) for p, k in zip(pts, rs)], n)
            pts, rs = [p[:3] for p in q], [max(1e-3, p[3]) for p in q]
        pts = [V(p) for p in pts]
        rows, side = [], None
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if side is None:
                side = d.cross(V(up))
                if side.length < .05:
                    side = d.cross(V((1, 0, 0)))
            side = (side - d * side.dot(d)).normalized()
            u = side.cross(d).normalized()
            rows.append([p + side * cos(tau * j / seg) * rs[i] + u * sin(tau * j / seg) * rs[i] * flat for j in range(seg)])
        return s.grid(rows, col, mat, sm) if True else s

    def cyl(s, a, b, r0, r1=None, col=WHITE, mat='matte', seg=12, sm=True):
        return s.tube([a, b], [r0, r0 if r1 is None else r1], col, mat, seg, sm=sm)

    def lathe(s, prof, col=WHITE, mat='matte', seg=20, loc=(0, 0, 0), axis='Z', n=None, sm=True):
        """Spin a (radius, height) profile."""
        if n:
            prof = interp(prof, n)
        rows = []
        for r, h in prof:
            r = max(r, 1e-4)
            row = []
            for j in range(seg):
                a = tau * j / seg
                p = (r * cos(a), r * sin(a), h)
                p = {'Z': p, 'Y': (p[0], h, -p[1]), 'X': (h, p[0], p[1])}[axis]
                row.append(V(p) + V(loc))
            rows.append(row)
        return s.grid(rows, col, mat, sm)

    def loft(s, ctrl, col=WHITE, mat='skin', n=26, seg=18, sq=1.0):
        """Creature body along Y: control rings of (y, z, half width, half height)."""
        rows = []
        for y, z, w, h in interp(ctrl, n):
            w, h = max(w, .004), max(h, .004)
            ring = []
            for j in range(seg):
                a = -tau * j / seg
                ca, sa = cos(a), sin(a)
                e = lambda x: math.copysign(abs(x) ** sq, x)
                ring.append(V((w * e(ca), y, z + h * e(sa))))
            rows.append(ring)
        # make rings run so that faces point outwards whichever way Y goes
        if ctrl[0][0] < ctrl[-1][0]:
            pass
        else:
            rows = [r[::-1] for r in rows]
        return s.grid(rows, col, mat)

    def box(s, size, loc=(0, 0, 0), col=WHITE, mat='wood', rot=(0, 0, 0), bev=.02, seg=1, cuts=0):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if cuts:
            ax = max(range(3), key=lambda i: size[i])
            for i in range(1, cuts + 1):
                co, no = V(), V()
                co[ax], no[ax] = -size[ax] / 2 + size[ax] * i / (cuts + 1), 1
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
        if bev:
            ed = [e for e in bm.edges if e.calc_face_angle(0) > .5]
            bmesh.ops.bevel(bm, geom=ed, offset=min(bev, min(size) * .45), segments=seg, affect='EDGES', profile=.5)
        q = Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
        bm.verts.index_update()
        s.add([q @ v.co for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], col, mat, False)
        bm.free()
        return s

    def fin(s, pts, widths, thick, col=WHITE, mat='skin', n=8, seg=10, up=(0, 0, 1)):
        """A flat, tapered fin along points. up is the direction the fin is thin in."""
        q = interp([(*p, w) for p, w in zip(pts, widths)], n)
        P = [V(p[:3]) for p in q]
        rows = []
        for i, p in enumerate(P):
            d = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized()
            side = d.cross(V(up)).normalized()
            u = side.cross(d).normalized()
            w = max(q[i][3], .004)
            th = thick * min(1, w / max(widths)) + .003
            rows.append([p + side * cos(tau * j / seg) * w + u * sin(tau * j / seg) * th for j in range(seg)])
        return s.grid(rows, col, mat)

    def eye(s, loc, r, look, col='#1a1420', white='#ffffff', pup=.62):
        look = V(look).normalized()
        L = V(loc)
        s.ball(r, L, white, 'skin', 14, 9)
        s.ball(r * pup, L + look * r * .52, col, 'glass', 12, 8)
        s.ball(r * .2, L + look * r * 1.02 + V((r * .16, 0, r * .3)), '#ffffff', 'glow', 8, 6)
        return s

    def rock(s, r, loc, col, seed=0, det=3, rough=.25, mat='matte', sm=False, squash=(1, 1, 1)):
        """Lumpy stone."""
        from mathutils import noise
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=det, radius=1)
        vs = []
        for v in bm.verts:
            k = 1 + rough * noise.noise(v.co * 1.3 + V((seed * 7.1, seed * 3.3, seed))) + rough * .5 * noise.noise(v.co * 3 + V((seed, 5, 1)))
            vs.append(V((v.co.x * squash[0], v.co.y * squash[1], v.co.z * squash[2])) * k * r + V(loc))
        bm.verts.index_update()
        s.add(vs, [tuple(v.index for v in f.verts) for f in bm.faces], col, mat, sm)
        bm.free()
        return s

    def done(s, name, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), ao=1.0, reach=None, floor=.38):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in s.v], [], [f[0] for f in s.f])
        names = []
        for _, m, _ in s.f:
            if m not in names:
                names.append(m)
        for m in names:
            me.materials.append(material(m))
        for p, (_, m, sm) in zip(me.polygons, s.f):
            p.material_index, p.use_smooth = names.index(m), sm
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        cols = [V(c) for c in s.c]
        if ao and len(s.v) == len(me.vertices):
            tree = BVHTree.FromPolygons([tuple(v) for v in s.v], [f[0] for f in s.f])
            size = max((max(v[i] for v in s.v) - min(v[i] for v in s.v)) for i in range(3))
            R = reach or size * .22
            rnd = random.Random(4)
            dirs = []
            while len(dirs) < 28:
                d = V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
                if .1 < d.length < 1:
                    dirs.append(d.normalized())
            eps = max(size * .0025, 1e-4)
            glowing = set(i for f, m, _ in s.f if m.startswith('glow') for i in f)
            for i, v in enumerate(me.vertices):
                if i in glowing:
                    continue
                nrm, hit, tot = v.normal, 0, 0
                for d in dirs:
                    d = d if d.dot(nrm) > 0 else -d
                    w = d.dot(nrm)
                    tot += w
                    h = tree.ray_cast(v.co + nrm * eps + d * eps, d, R)
                    if h[0] is not None:
                        hit += w * (1 - h[3] / R)
                k = 1 - ao * (1 - floor) * min(1, hit / max(tot, 1e-6) * 1.35)
                # shaded areas go slightly warm-dark rather than grey
                cols[i] = V((cols[i].x * k, cols[i].y * k ** 1.08, cols[i].z * k ** 1.12))
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(cols):
            a.data[i].color = (*c, 1)
        me.color_attributes.active_color = a
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location, ob.rotation_euler = loc, rot
        if parent:
            ob.parent = parent
        ob['tags'] = 0
        s.ob = ob
        return ob

    def rig(s, chains, outward=None):
        """Turn the finished object into a bendable one. chains: tag -> list of joint positions."""
        ob = s.ob
        arm = bpy.data.armatures.new(ob.name + '_rig')
        ao = bpy.data.objects.new(ob.name + '_rig', arm)
        bpy.context.scene.collection.objects.link(ao)
        ao.parent = ob.parent
        ao.location, ao.rotation_euler = ob.location, ob.rotation_euler
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active = ao
        bpy.ops.object.mode_set(mode='EDIT')
        root = arm.edit_bones.new(ob.name + '_root')
        root.head, root.tail = (0, 0, 0), (0, .3, 0)
        for tag, pts in chains.items():
            prev = root
            for i in range(len(pts) - 1):
                b = arm.edit_bones.new(f'{ob.name}_{tag}_{i}')
                b.head, b.tail, b.parent = pts[i], pts[i + 1], prev
                up = V((0, 0, 1)) if outward is None else V(outward(tag))
                b.align_roll(up)
                prev = b
        bpy.ops.object.mode_set(mode='OBJECT')
        groups = {b.name: ob.vertex_groups.new(name=b.name) for b in arm.bones}
        for i, v in enumerate(ob.data.vertices):
            tag = s.tag[i]
            pts = chains.get(tag)
            if not pts:
                groups[ob.name + '_root'].add([i], 1, 'REPLACE')
                continue
            P = [V(p) for p in pts]
            best = (1e9, 0)
            for k in range(len(P) - 1):
                d = P[k + 1] - P[k]
                u = (v.co - P[k]).dot(d) / d.length_squared
                uc = max(0, min(1, u))
                dist = (P[k] + d * uc - v.co).length
                if dist < best[0]:
                    best = (dist, k + uc)
            pos = best[1] - .5  # blend between bone centres
            k = math.floor(pos)
            f = pos - k
            f = f * f * (3 - 2 * f)
            last = len(P) - 2
            for bi, w in ((k, 1 - f), (k + 1, f)):
                nm = ob.name + '_root' if bi < 0 else f'{ob.name}_{tag}_{min(bi, last)}'
                if w > .001:
                    groups[nm].add([i], w, 'ADD')
        ob.parent, ob.location, ob.rotation_euler = ao, (0, 0, 0), (0, 0, 0)
        md = ob.modifiers.new('rig', 'ARMATURE')
        md.object = ao
        return ao


def empty(name, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler = loc, rot
    if parent:
        o.parent = parent
    return o


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
