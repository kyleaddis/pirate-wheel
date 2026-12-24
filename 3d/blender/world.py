"""Islands, ships, weather and holiday things."""
from lib import *
from ship import chest, GOLD, wood


def palm(m, x, y, z, h, lean, seed=0):
    r = random.Random(seed)
    dx, dy = lean
    P = [(x, y, z - .3), (x + dx * .25, y + dy * .25, z + h * .35), (x + dx * .65, y + dy * .65, z + h * .7), (x + dx, y + dy, z + h)]
    m.tube(P, [h * .05, h * .036, h * .03, h * .026], lambda p: mix('#a9794a', '#6e4826', .5 + .5 * sin(p.z * 34 / h)), 'wood', 9, n=22)
    t = V(P[-1])
    n = 9
    for i in range(n):
        a = tau * i / n + r.uniform(-.2, .2)
        d = V((cos(a), sin(a), 0))
        L = h * r.uniform(.42, .55)
        up = r.uniform(.1, .2) * L
        pts = [t, t + d * L * .4 + V((0, 0, up)), t + d * L * .8 + V((0, 0, up * .2)), t + d * L * 1.05 + V((0, 0, -L * .42))]
        m.fin(pts, [L * .04, L * .14, L * .12, L * .01], L * .025, mix('#2f9a3a', '#7ccf3f', r.random() * .8), 'matte', 9, 6)
    for i in range(4):
        a = tau * i / 4 + .4
        m.ball(h * .045, t + V((cos(a) * h * .05, sin(a) * h * .05, -h * .04)), '#6b4220', 'wood', 8, 6)


def heightmap(m, R, f, col, n=44, seg=64, mat='matte', sm=False):
    """Island from a height function f(x, y)."""
    rows = []
    for i in range(n + 1):
        r = R * (i / n) ** .85 + .001
        rows.append([V((cos(tau * j / seg) * r, sin(tau * j / seg) * r, 0)) for j in range(seg)])
    for w in rows:
        for p in w:
            p.z = f(p.x, p.y)
    m.grid(rows, col, mat, sm, cap=False)


def n2(x, y, s=0):
    from mathutils import noise
    return noise.noise(V((x, y, s)))


def sand_isle(name, extra, R=9, hill=1.9):
    root = empty(name)

    def f(x, y):
        d = math.hypot(x, y * 1.15) / R + .1 * n2(x * .25, y * .25, 3)
        return -1.2 + (1.2 + hill) * smooth(1.0, .15, d) + .12 * n2(x, y, 7)

    def col(p):
        c = mix('#e8c67e', '#fbe7ae', smooth(-.2, .9, p.z + .3 * n2(p.x, p.y)))
        c = mix(c, '#79bf45', smooth(1.0, 1.35, p.z + .5 * n2(p.x * .6, p.y * .6, 5)))
        return mix('#c39d5c', c, smooth(-.5, .1, p.z))
    m = Mesh()
    heightmap(m, R, f, col, 30, 48, sm=True)
    for i, (x, y, r) in enumerate(((5.6, 3, 1.1), (-6, 2.5, .9), (-5.2, -3.4, .7), (6.2, -1.5, .6), (4.8, 4.3, .8))):
        m.rock(r, (x, y, f(x, y) + r * .2), '#97928a', i, 2, .3)
    extra(m, f, root)
    m.done(name + 'mesh', root, reach=2.2)
    return root


def island():
    def ex(m, f, root):
        palm(m, -2.6, 1.2, f(-2.6, 1.2), 6.4, (-1.4, .4), 1)
        palm(m, -1.4, 2.6, f(-1.4, 2.6), 7.6, (.9, .8), 2)
        palm(m, 3.2, 1.8, f(3.2, 1.8), 5.6, (1.5, .2), 3)
        # the chest faces the ship, on a red X. (+Y is towards the ship.)
        z = f(0, 3.4)
        m.at((.3, 3.0, f(.3, 3.0) - .05), (-.12, 0, pi - .25))
        chest(m, 1.75, True)
        m.reset()
        for a in (.78, -.78):
            m.box((2.6, .42, .1), (-3.3, 4.2, f(-3.3, 4.2) + .3), '#e2342b', 'matte', rot=(-.28, 0, a), bev=.05)
        m.cyl((3.2, 4.2, f(3.2, 4.2) - .2), (3.25, 4.2, f(3.2, 4.2) + 2.3), .07, None, '#8a5428', 'wood')
        m.box((1.5, .1, .8), (3.25, 4.28, f(3.2, 4.2) + 1.9), '#c98b4e', rot=(0, .1, 0))
        for i, (x, y) in enumerate(((-4.6, 1), (1.6, 2.2), (4.6, .6))):
            for k in range(5):
                a = tau * k / 5
                m.fin([(x, y, f(x, y)), (x + cos(a) * .4, y + sin(a) * .4, f(x, y) + .6), (x + cos(a) * .8, y + sin(a) * .8, f(x, y) + .5)], [.1, .16, .02], .03, '#4fa83a', 'matte', 6, 6)
    sand_isle('island', ex)


def bunny_parts(m):
    fur = lambda p: mix('#ffffff', '#efe6e0', .5 + .5 * n2(p.x * 4, p.z * 4))
    m.ball((.62, .55, .72), (0, 0, .72), fur, 'cloth', 22, 14)
    m.ball((.4, .15, .5), (0, .46, .72), '#ffe3ea', 'cloth', 16, 10)
    m.ball((.5, .47, .46), (0, .08, 1.68), fur, 'cloth', 22, 14)
    for s in (-1, 1):
        m.fin([(s * .17, 0, 2.0), (s * .26, -.02, 2.6), (s * .42, -.05, 3.15)], [.12, .19, .06], .08, '#ffffff', 'cloth', 12, 12, up=(0, 1, 0))
        m.fin([(s * .18, .06, 2.05), (s * .26, .05, 2.58), (s * .4, .02, 3.0)], [.06, .11, .03], .035, '#ffb0c6', 'cloth', 12, 10, up=(0, 1, 0))
        m.eye((s * .19, .46, 1.76), .105, (s * .15, 1, 0), pup=.72)
        m.ball((.1, .04, .07), (s * .31, .44, 1.56), '#ffb0c0', 'skin', 10, 6)
        m.ball((.21, .36, .14), (s * .28, .42, .13), '#ffffff', 'cloth', 14, 8)
        m.tube([(s * .5, .1, 1.05), (s * .62, .36, .85), (s * .34, .62, .82)], [.14, .12, .1], '#ffffff', 'cloth', 10, n=8)
        m.box((.1, .06, .16), (s * .045, .55, 1.4), '#ffffff', 'skin', bev=.02)
        m.ball((.13, .06, .1), (s * .11, .5, 1.53), '#ffffff', 'cloth', 12, 8)
        m.fin([(s * .02, .4, 1.22), (s * .22, .42, 1.3), (s * .36, .38, 1.24)], [.04, .13, .1], .05, '#3f8fe8', 'cloth', 8, 8, up=(0, 1, 0))
    m.ball((.06, .05, .045), (0, .57, 1.61), '#ff7f9f', 'skin', 10, 6)
    m.ball(.2, (0, -.55, .45), '#ffffff', 'cloth', 12, 8)


EGGS = [('#ffb3c8', '#e84f8a'), ('#b3e5ff', '#2a7fd4'), ('#fff3a3', '#e0a100'), ('#c8f7c5', '#2e9a46'), ('#e0c3ff', '#7e3fc4')]


def egg_at(m, loc, s, c, c2, tilt=0):
    m.at(loc, (tilt, tilt * .5, 0), s)

    def col(p):
        z = p.z
        if abs(z - .52) < .13:
            zig = abs((math.atan2(p.y, p.x) / tau * 7) % 1 * 2 - 1) * .16 - .08
            return c2 if abs(z - .52 - zig) < .045 else '#ffffff'
        if abs(z - .3) < .04 or abs(z - .76) < .04:
            return c2
        return c
    m.lathe([(.02, 0), (.2, .03), (.36, .2), (.4, .4), (.36, .65), (.24, .88), (.1, .99), (.01, 1.02)], col, 'skin', 42 if s > 1.5 else 16, n=44 if s > 1.5 else 16)
    m.reset()


def bunnyisle():
    def ex(m, f, root):
        palm(m, -3.6, .6, f(-3.6, .6), 6.2, (-1.4, .4), 1)
        palm(m, 3.6, 1.2, f(3.6, 1.2), 5.8, (1.5, .2), 3)
        r = random.Random(8)
        for i in range(15):
            a, d = r.uniform(-.2, pi + .2), r.uniform(2.6, 5.4)
            x, y = cos(a) * d * 1.05, sin(a) * d * .9 + .4
            egg_at(m, (x, y, f(x, y) - .12), r.uniform(.9, 1.35), *EGGS[i % 5], r.uniform(-.25, .25))
        for i in range(26):
            a, d = r.uniform(0, tau), r.uniform(.8, 5.6)
            x, y = cos(a) * d, sin(a) * d
            z = f(x, y)
            m.cyl((x, y, z), (x, y, z + .4), .03, None, '#3f9a3a', 'matte', 5)
            c = r.choice(['#ff7fb0', '#ffd54a', '#ffffff', '#b98cff'])
            for k in range(5):
                m.ball((.11, .11, .04), (x + cos(tau * k / 5) * .12, y + sin(tau * k / 5) * .12, z + .42), c, 'matte', 7, 5)
            m.ball(.07, (x, y, z + .45), '#ffb21f', 'matte', 7, 5)
        # basket
        m.at((2.1, 2.9, f(2.1, 2.9) - .1), (0, 0, 0), 1.5)
        m.lathe([(.35, 0), (.5, .1), (.6, .5), (.62, .52), (.55, .5), (.4, .15)], lambda p: mix('#c98b4e', '#8a5428', .5 + .5 * sin(p.z * 40) * sin(math.atan2(p.y, p.x) * 14)), 'wood', 28, n=16)
        m.tube([(-.58, 0, .5), (-.45, 0, 1.1), (0, 0, 1.35), (.45, 0, 1.1), (.58, 0, .5)], .045, '#a9683a', 'wood', 8, n=16)
        m.reset()
        for i in range(6):
            a = tau * i / 6
            egg_at(m, (2.1 + cos(a) * .45, 2.9 + sin(a) * .45, f(2.1, 2.9) + .5), .85, *EGGS[i % 5], .3)
        b = Mesh()
        bunny_parts(b)
        b.done('bunny', root, (-.3, 2.6, f(-.3, 2.6) - .05), reach=.5).scale = (1.7,) * 3
    sand_isle('bunnyisle', ex)


def volcano():
    root = empty('volcano')

    def f(x, y):
        d = math.hypot(x, y)
        a = math.atan2(y, x)
        rim = 4.2
        ridges = .9 * abs(sin(a * 5 + .5 * n2(x * .1, y * .1))) + 1.6 * n2(x * .22, y * .22, 1)
        cone = 25 * max(0, 1 - d / 21) ** 1.75
        if d < rim:
            return 14.2 - 2.4 * smooth(rim, rim * .45, d) + .3 * n2(x, y)
        base = 25 * max(0, 1 - rim / 21) ** 1.75
        z = 14.2 + (cone - base) * 14.2 / base
        z += ridges * smooth(0, 4, d - rim) * smooth(20, 12, d)
        return max(-1.5, z if d < 17 else min(z, 1.6 - (d - 17) * .55))

    def channel(p):
        a = math.atan2(p.y, p.x)
        d = math.hypot(p.x, p.y)
        for a0, w, end in ((1.45, .15, 15), (2.35, .1, 11.5), (.55, .11, 12.5), (-1.2, .13, 13)):
            if abs((a - a0 - .16 * sin(d * .55 + a0 * 3) + pi) % tau - pi) < w * (1.5 - d / 20) and 3.4 < d < end:
                return True
        return False

    def col(p):
        c = mix('#5b4a45', '#8a6f60', .5 + .8 * n2(p.x * .35, p.y * .35, p.z * .3))
        c = mix(c, '#4d8f3c', smooth(4.6, 2.4, p.z + 1.8 * n2(p.x * .3, p.y * .3, 9)))
        c = mix(c, '#ecd08c', smooth(1.1, .6, p.z))
        return mix(c, '#30242a', smooth(10.5, 13.6, p.z))
    m = Mesh()
    heightmap(m, 24, f, col, 50, 84)
    r = random.Random(2)
    for i in range(13):
        a = r.uniform(-.1, pi + .1) if i < 9 else r.uniform(pi, tau)
        d = r.uniform(15.6, 18)
        x, y = cos(a) * d, sin(a) * d
        palm(m, x, y, max(0, f(x, y)), r.uniform(3.6, 5.4), (cos(a) * 1.0, sin(a) * 1.0), i)
    for i in range(12):
        a = tau * i / 12 + .2
        m.rock(r.uniform(.6, 1.3), (cos(a) * 18.6, sin(a) * 18.6, -.1), '#6f625c', i, 2, .3)
    m.done('volcanorock', root, reach=3.5, floor=.5)
    m = Mesh()  # glowing lava: crater pool and rivers
    m.lathe([(.01, 12.6), (2, 12.6), (3.6, 12.75)], '#ffd23f', 'glow_lava', 24, n=8)
    n = 34
    for a0, w, end in ((1.45, .15, 15), (2.35, .1, 11.5), (.55, .11, 12.5), (-1.2, .13, 13)):
        rows = []
        for i in range(n):
            d = 3.2 + (end - 3.2) * i / (n - 1)
            ac = a0 + .16 * sin(d * .55 + a0 * 3)
            hw_ = w * (1.35 - d / 22) * (1 + .25 * sin(d * 1.7)) * (1 if i < n - 4 else (n - i) / 5)
            rows.append([V((cos(ac + hw_ * u) * d, sin(ac + hw_ * u) * d, f(cos(ac + hw_ * u) * d, sin(ac + hw_ * u) * d) + .14 + .3 * (1 - u * u))) for u in (-1, -.5, 0, .5, 1)])
        m.grid(rows, lambda p: mix('#ff4a10', '#ffdf50', smooth(4, 13, p.z)), 'glow_lava', wrap=False)
    m.done('volcanolava', root, ao=0)


def iceberg():
    r = empty('iceberg')
    m = Mesh()
    ice = lambda p: mix(mix('#4fb4dc', '#bfeaf8', smooth(-.5, 1.6, p.z)), '#ffffff', smooth(1.4, 4.5, p.z + .9 * n2(p.x, p.y)))
    m.rock(4.6, (-2.2, -1.6, 1.4), ice, 11, 3, .55, 'ice', squash=(.85, .8, 1.5))
    m.rock(3.4, (3, -2, .5), ice, 4, 3, .5, 'ice', squash=(1, .8, 1.35))
    m.rock(5.4, (0, .8, -1.3), ice, 6, 3, .25, 'ice', squash=(1.45, 1.05, .52))
    m.done('icebergmesh', r, reach=2.5, floor=.55)


def sail(m, w, h, bulge, loc, col, stripes=None, mat='cloth'):
    """Billowing square sail in the XZ plane, bulging towards +Y."""
    nx, nz = 16, 12
    for side in (0, .05):
        rows = []
        for i in range(nz + 1):
            v = i / nz
            row = []
            for j in range(nx + 1):
                u = j / nx * 2 - 1
                ww = w / 2 * (1 - .1 * (1 - v)) * (1 + .03 * cos(v * pi))
                b = bulge * (1 - u * u) ** .7 * sin(pi * (.12 + .8 * (1 - v)))
                row.append(V((u * ww, b + side, (v - 1) * h + .12 * h * (1 - v) * (u * u - 1) * -.6)) + V(loc))
            rows.append(row)
        m.grid(rows, (lambda p: stripes if stripes and int((p.x / w + .5) * 7.99) % 2 else col), mat, wrap=False)


def pirateship():
    root = empty('pirateship')
    m = Mesh()
    L = 7.5

    def half(y):
        k = y / L
        return 2.2 * (1 - max(0, k) ** 2.6) * (1 if k > -.7 else 1 - (-.7 - k) * .7) + .05

    def top(y):
        k = y / L
        return 2.3 + 1.5 * max(0, k - .35) ** 1.2 * 1.4 + (1.7 if k < -.52 else .0)
    ys = [-L, -L * .9, -L * .75, -L * .6, -L * .525, -L * .515, -L * .35, -L * .15, L * .05, L * .25, L * .42, L * .58, L * .72, L * .84, L * .93, L]
    rows = []
    for y in ys:
        h, t = half(y), top(y)
        k = max(0, y / L)
        sec = [(1.0, t), (1.02, t * .72), (1.06, t * .45), (.98, .3), (.7, -.9), (.0, -1.5 + k * .8)]
        rows.append([V((h * a, y, z)) for a, z in sec] + [V((-h * a, y, z)) for a, z in reversed(sec[:-1])])

    def hull(p):
        b = p.z - top(p.y)
        if b > -.35:
            return '#2a1a14'
        c = mix('#6b3a20', '#57301b', .5 + .5 * math.copysign(1, sin(p.z * 9)))
        return mix('#a82a22', c, smooth(.0, .5, p.z))
    fine = []
    for a, b in zip(rows, rows[1:]):
        for t in (0, .5):
            fine.append([p.lerp(q, t) for p, q in zip(a, b)])
    fine.append(rows[-1])
    dense = []
    for r_ in fine:
        d = []
        for i in range(len(r_) - 1):
            d += [r_[i].lerp(r_[i + 1], t) for t in (0, .33, .66)]
        d.append(r_[-1])
        dense.append(d)
    m.grid(dense, hull, 'wood', wrap=False)
    for rows_, zf in ((dense, None),):
        deck = [[V((r_[0].x * .97, r_[0].y, r_[0].z - .45)), V((0, r_[0].y, r_[0].z - .4)), V((-r_[0].x * .97, r_[0].y, r_[0].z - .45))] for r_ in rows_]
        m.grid(deck, '#c08a52', 'wood', wrap=False)
        m.add([V(p) for p in dense[0]], [tuple(range(len(dense[0])))], '#5b3018', 'wood', False)
    for s in (-1, 1):
        m.tube([(s * abs(r_[0].x), r_[0].y, r_[0].z) for r_ in dense], .1, GOLD, 'wood', 6)
        m.tube([(s * half(y) * 1.05, y, top(y) * .5) for y in ys if y > -L * .5 and y < L * .95], .08, GOLD, 'wood', 6)
        for i in range(4):
            y = -2.4 + i * 1.75
            x = half(y) * 1.03
            m.box((.12, .82, .82), (s * x, y, 1.62), '#2a1a14', bev=.03)
            m.cyl((s * (x - .2), y, 1.6), (s * (x + .7), y, 1.62), .2, .17, '#3c4048', 'metal', 14)
        for i in range(2):
            m.box((.1, .6, .6), (s * half(-5.4) * 1.03, -6.1 + i * 1.1, 3.1), '#ffd98a', 'glow_lamp', bev=.05)
    m.tube([(0, L * .9, 2.9), (0, L + 3.4, 4.7)], [.2, .08], '#7d4420', 'wood', 10)
    for x in (-1, 0, 1):
        m.box((.5, .08, .55), (x * .95, -L - .02, 2.7), '#ffd98a', 'glow_lamp', bev=.04)
    # masts and sails
    cream, red = '#f6ead0', '#c9302a'
    for y, H, w in ((2.7, 11.0, 6.2), (-2.6, 12.6, 7.0)):
        m.tube([(0, y, 1.5), (0, y, H + .6)], [.24, .12], '#7d4420', 'wood', 10)
        for z, k, hh in ((H - .5, .62, 3.0), (H - 3.7, 1.0, 4.4)):
            m.tube([(-w * k / 2 - .3, y + .1, z), (w * k / 2 + .3, y + .1, z)], .12, '#5b341a', 'wood', 8)
            sail(m, w * k, hh, 1.35 * k, (0, y + .25, z), cream, red)
        m.lathe([(.12, H - 4.0), (.62, H - 3.9), (.7, H - 3.3), (.62, H - 3.3), (.5, H - 3.8)], '#7d4420', 'wood', 14, (0, y - .1, 0))
        for s in (-1, 1):
            m.tube([(s * 2.1, y - 1, 2.4), (0, y, H - 3.4)], .035, '#3b2a1c', 'cloth', 5)
            m.tube([(s * 2.1, y + .6, 2.4), (0, y, H - 3.4)], .035, '#3b2a1c', 'cloth', 5)
    # emblem on the big sail: a grinning skull with an eye patch
    Y = 2.7 + 1.62
    z = 5.3
    m.ball((.9, .16, .8), (0, Y, z), '#ffffff', 'cloth', 20, 12)
    m.box((.9, .2, .5), (0, Y - .02, z - .8), '#ffffff', 'cloth', bev=.1)
    for s in (-1, 1):
        m.ball((.23, .1, .26), (s * .34, Y + .13, z), '#1c1820', 'cloth', 14, 8)
        m.tube([(s * 1.35, Y - .22, z - 1.6), (-s * 1.35, Y - .22, z + .3 - .9)], .13, '#ffffff', 'cloth', 8)
    m.tube([(-.85, Y + .1, z + .45), (0, Y + .2, z + .3), (.62, Y + .13, z - .1)], .05, '#1c1820', 'cloth', 6, n=8)
    m.tube([(-.3, Y + .1, z - .62), (0, Y + .12, z - .72), (.3, Y + .1, z - .62)], .035, '#1c1820', 'cloth', 6, n=6)
    # crew: little round pirates peeping over the side
    for i, (x, y, c) in enumerate(((.9, 0, '#e8b08a'), (-.8, .8, '#a9683f'), (0, 4.6, '#f3c19a'), (.3, -5.8, '#c98a5c'))):
        zz = top(y) - .1
        m.ball((.4, .36, .5), (x, y, zz - .1), ('#3f7fd0', '#e0a92e', '#4aa35a', '#b5362a')[i], 'cloth', 14, 9)
        m.ball(.36, (x, y, zz + .62), c, 'skin', 16, 10)
        m.ball((.38, .38, .22), (x, y, zz + .82), ('#c9302a', '#23212b', '#c9302a', '#23212b')[i], 'cloth', 16, 8)
        for q in range(4):
            a = q * pi / 2 + .78
            m.ball(.05, (x + cos(a) * .33, y + sin(a) * .33, zz + .64), '#15121a', 'skin', 7, 5)
    m.done('pirateshipmesh', root, reach=1.8, floor=.45)
    # flag on its own so it can wave
    m = Mesh()
    rows = [[V((0, -.1 - i * .3, z_)) + V((.12 * sin(i * .9), 0, 0)) for z_ in (0, .55, 1.1, 1.6)] for i in range(9)]
    m.grid(rows, '#1c1820', 'cloth', wrap=False)
    m.ball((.06, .28, .26), (.1, -1.25, .92), '#ffffff', 'cloth', 10, 6)
    m.done('pirateflag', root, (0, -2.6, 13.0), ao=0)


def ghost():
    m = Mesh()
    rows = []
    for i in range(18):
        v = i / 17
        r = .75 * min(1, (1 - v) * 3.2) ** .5 if v > .6 else .75 + .12 * (.6 - v)
        z = v * 2.1
        wob = max(0, .28 - v) * 1.1
        rows.append([V((cos(tau * j / 28) * r * (1 + wob * .3 * cos(tau * j / 28 * 7)), sin(tau * j / 28) * r * (1 + wob * .3 * cos(tau * j / 28 * 7)), z + wob * .8 * sin(tau * j / 28 * 7))) for j in range(28)])
    m.grid(rows, '#ffffff', 'skin')
    for s in (-1, 1):
        m.ball((.12, .06, .17), (s * .25, .68, 1.45), '#1b1a30', 'glass', 14, 8)
        m.ball((.1, .04, .06), (s * .42, .62, 1.18), '#ffb0cc', 'skin', 10, 6)
        m.ball((.16, .14, .2), (s * .78, .28, .95), '#ffffff', 'skin', 10, 8)
    m.ball((.12, .06, .13), (0, .72, 1.12), '#7a2a4a', 'skin', 12, 8)
    m.done('ghost', reach=.4, floor=.7)


def bottle():
    m = Mesh()
    m.at((0, 0, .1), (0, .95, .3))
    m.lathe([(.3, -.9), (.42, -.88), (.46, -.75), (.46, .25), (.4, .5), (.2, .75), (.17, 1.1), (.22, 1.12), (.22, 1.22), (.17, 1.22)], '#7fe0b0', 'jelly', 26, n=36)
    m.cyl((0, 0, 1.08), (0, 0, 1.4), .15, .17, '#c98b4e', 'wood', 14)
    m.tube([(0, 0, -.62), (0, 0, .28)], .24, '#fbeec4', 'matte', 18)
    m.lathe([(.245, -.24), (.255, -.2), (.255, -.1), (.245, -.06)], '#e2342b', 'matte', 18)
    m.done('bottle', ao=.3)


def present():
    m = Mesh()
    m.box((1.3, 1.3, 1.1), (0, 0, .45), '#ffffff', 'matte', bev=.05, seg=2)
    m.box((1.42, 1.42, .3), (0, 0, 1.0), '#ffffff', 'matte', bev=.05, seg=2)
    m.done('present', reach=.5)
    p = m.ob
    m = Mesh()
    for a in (0, pi / 2):
        m.at((0, 0, 0), (0, 0, a))
        m.box((.28, 1.33, 1.12), (0, 0, .45), GOLD, 'skin', bev=.02)
        m.box((.28, 1.45, .32), (0, 0, 1.0), GOLD, 'skin', bev=.02)
    m.reset()
    for s in (-1, 1):
        m.tube([(0, 0, 1.18), (s * .3, 0, 1.55), (s * .62, 0, 1.5), (s * .5, 0, 1.22), (0, 0, 1.18)], .13, '#ffe07a', 'skin', 8, n=18, flat=.6, up=(0, 1, 0))
    m.ball(.14, (0, 0, 1.22), GOLD, 'skin', 12, 8)
    m.done('presentbow', p, reach=.3)


def eggs():
    for i, (c, c2) in enumerate(EGGS):
        m = Mesh()
        egg_at(m, (0, 0, -.25), 1.7, c, c2)
        m.done(f'egg{i}', ao=0)
    m = Mesh()  # chick
    m.ball((.42, .46, .4), (0, 0, .42), '#ffd93b', 'cloth', 18, 11)
    m.ball(.32, (0, .14, .92), '#ffe04f', 'cloth', 18, 11)
    m.cyl((0, .42, .9), (0, .58, .87), .07, .01, '#ff8a1f', 'skin', 8)
    for s in (-1, 1):
        m.eye((s * .13, .4, 1.0), .055, (s * .2, 1, 0), pup=.75)
        m.ball((.1, .24, .18), (s * .4, -.04, .46), '#ffc922', 'cloth', 10, 7)
        m.ball((.09, .14, .03), (s * .14, .14, .03), '#ff8a1f', 'skin', 8, 5)
    for i in range(3):
        m.tube([(0, .1, 1.2), ((i - 1) * .07, .06, 1.36)], [.03, .008], '#ffc922', 'cloth', 6)
    m.done('chick', reach=.2)


def pumpkin():
    m = Mesh()

    def wob(m):
        for i, v in enumerate(m.v):
            pass
    rows = []
    for i in range(1, 16):
        a = -pi / 2 + pi * i / 16
        rows.append([V((cos(a) * cos(tau * j / 60) * (1 - .1 * abs(sin(tau * j / 60 * 5))) * .95, cos(a) * sin(tau * j / 60) * (1 - .1 * abs(sin(tau * j / 60 * 5))) * .95, sin(a) * .74 - .12 * math.exp(-(cos(a) * 3.2) ** 2) * math.copysign(1, a) + .55)) for j in range(60)])
    m.grid(rows, lambda p: mix('#ff8a1e', '#d95a08', smooth(.88, .98, 1 - abs(sin(math.atan2(p.y, p.x) * 5))) * .9), 'skin')
    m.tube([(0, 0, 1.1), (.03, 0, 1.36), (.16, 0, 1.52)], [.13, .09, .08], '#4c7a2a', 'matte', 8, n=7)
    m.fin([(.1, .05, 1.2), (.4, .2, 1.26), (.62, .3, 1.12)], [.05, .17, .02], .02, '#5da036', 'matte', 7, 8)
    m.done('pumpkin', reach=.4)
    p = m.ob
    m = Mesh()

    def tri(cx, cz, w, h):
        pts = [(-w, -h), (w, -h), (0, h)]
        vs = []
        for x, z in pts:
            x, z = x + cx, z + cz
            vs.append(V((x, .06 + math.sqrt(max(0, .86 - x * x - ((z - .55) * 1.25) ** 2)), z)))
        c = sum(vs, V()) / 3
        c.y += .09
        m.add(vs + [c], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], '#ffe27a', 'glow_lamp', False)
    tri(-.32, .74, .16, .13)
    tri(.32, .74, .16, .13)
    tri(0, .56, .07, .06)
    top, bot = [], []
    for i in range(13):
        x = (i / 12 - .5) * 1.1
        zt = .42 - .14 * (1 - (x / .55) ** 2) + (.09 if i in (3, 9) else 0)
        zb = .42 - .3 * (1 - (x / .55) ** 2) + (.08 if i == 6 else 0)
        for arr, z in ((top, zt), (bot, zb)):
            arr.append(V((x, .1 + math.sqrt(max(0, .86 - x * x - ((z - .55) * 1.25) ** 2)), z)))
    m.grid([bot, top], '#ffe27a', 'glow_lamp', False, wrap=False)
    m.done('pumpkinface', p, ao=0)


def santa():
    r = empty('sleigh')
    m = Mesh()
    red, white = '#cf2a20', '#ffffff'
    # sleigh body: side profile swept across
    prof = [(1.9, 1.5), (1.65, .75), (1.0, .5), (-.6, .5), (-1.5, .75), (-1.95, 1.75)]
    prof = interp(prof, 20)
    rows = [[V((x, y, z)) for x in (-.95, -.93, 0, .93, .95)] for y, z in prof]
    m.grid(rows, red, 'skin', wrap=False)
    for s in (-1, 1):
        rows = [[V((s * .95, y, z)), V((s * 1.0, y, (z + topz) / 2)), V((s * .95, y, topz))] for (y, z), topz in ((p, 1.55 + .35 * smooth(.3, -1.9, p[0])) for p in prof)]
        m.grid(rows, red, 'skin', wrap=False)
        m.tube([(s * .98, y, max(z, 1.56 + .35 * smooth(.3, -1.9, y))) for y, z in prof], .07, GOLD, 'skin', 7)
        m.tube([(s * .8, -1.9, .0), (s * .8, 1.4, .0), (s * .8, 2.3, .3), (s * .8, 2.5, .95), (s * .8, 2.2, 1.15)], .065, GOLD, 'skin', 8, n=24)
        for y in (-1.0, .9):
            m.tube([(s * .8, y, 0), (s * .8, y, .55)], .05, GOLD, 'skin', 7)
        m.tube([(s * 1.02, .7, 1.0), (s * 1.04, .2, 1.25), (s * 1.04, -.4, .95), (s * 1.04, -1.0, 1.3)], .045, GOLD, 'skin', 6, n=16)
    # sack and presents
    m.ball((.75, .6, .85), (0, -1.15, 1.75), '#9a5a2c', 'cloth', 18, 12)
    m.tube([(0, -1.15, 2.4), (.08, -1.1, 2.85)], [.3, .42], '#9a5a2c', 'cloth', 12)
    for c, x, y, z in (('#2e9a46', -.55, -.85, 2.35), ('#2a7fd4', .5, -.9, 2.3), ('#ffc21a', .05, -1.35, 2.75)):
        m.box((.5, .5, .45), (x, y, z), c, 'matte', rot=(.2, .2, x), bev=.03)
        m.box((.12, .52, .47), (x, y, z), white, 'matte', rot=(.2, .2, x), bev=.01)
    # santa
    m.ball((.62, .56, .68), (0, .1, 1.55), red, 'cloth', 20, 12)
    m.lathe([(.6, 1.35), (.645, 1.36), (.645, 1.5), (.6, 1.52)], '#23212b', 'skin', 24, (0, .1, 0))
    m.box((.24, .1, .2), (0, .7, 1.44), GOLD, 'metal')
    m.ball((.36, .35, .37), (0, .15, 2.4), '#f3c19a', 'skin', 20, 12)
    m.ball((.4, .3, .42), (0, .3, 2.14), white, 'cloth', 18, 11)
    m.ball((.24, .2, .22), (0, .42, 1.88), white, 'cloth', 12, 9)
    for s in (-1, 1):
        m.ball((.17, .09, .08), (s * .13, .55, 2.32), white, 'cloth', 12, 7, rot=(0, s * .35, 0))
        m.eye((s * .14, .45, 2.52), .055, (0, 1, 0), pup=.75)
        m.ball((.09, .05, .07), (s * .23, .44, 2.38), '#ff9a90', 'skin', 8, 6)
        m.tube([(s * .5, .15, 1.95), (s * .72, .5, 1.65), (s * .45, .85, 1.75)], [.19, .17, .14], red, 'cloth', 10, n=9)
        m.ball(.15, (s * .43, .92, 1.77), '#23212b', 'cloth', 10, 7)
    m.ball(.075, (0, .56, 2.42), '#ff8a7a', 'skin', 10, 7)
    m.lathe([(.3, 2.6), (.39, 2.6), (.42, 2.67), (.39, 2.75), (.3, 2.75)], white, 'cloth', 20, (0, .13, 0))
    m.tube([(0, .12, 2.7), (0, .02, 2.98), (.1, -.2, 3.2), (.28, -.42, 3.1)], [.36, .27, .15, .06], red, 'cloth', 14, n=14)
    m.ball(.12, (.32, -.47, 3.05), white, 'cloth', 10, 8)
    m.done('sleighmesh', r, reach=.8)
    # reindeer
    r = empty('reindeer')
    m = Mesh()
    b, lt = '#a5693a', '#e6c79c'
    m.loft([(-1.0, 1.5, .1, .12), (-.8, 1.45, .36, .38), (0, 1.4, .4, .42), (.7, 1.5, .37, .42), (1.0, 1.7, .22, .3)], belly2(b, lt), n=16, seg=16, mat='cloth')
    m.tube([(0, .8, 1.6), (0, 1.15, 2.05), (0, 1.25, 2.4)], [.27, .2, .19], b, 'cloth', 12, n=10)
    m.ball((.27, .36, .27), (0, 1.38, 2.5), b, 'cloth', 16, 10)
    m.ball((.18, .24, .17), (0, 1.68, 2.4), lt, 'cloth', 14, 9)
    for s in (-1, 1):
        m.eye((s * .2, 1.55, 2.6), .075, (s * .5, 1, 0), pup=.75)
        m.fin([(s * .2, 1.25, 2.65), (s * .42, 1.2, 2.72), (s * .56, 1.2, 2.66)], [.06, .1, .02], .04, b, 'cloth', 7, 8)
        m.tube([(s * .1, 1.25, 2.72), (s * .28, 1.1, 3.05), (s * .5, 1.05, 3.3), (s * .5, 1.1, 3.6)], [.045, .04, .035, .015], '#7d5a36', 'wood', 7, n=12)
        m.tube([(s * .3, 1.09, 3.08), (s * .28, 1.3, 3.32)], [.035, .012], '#7d5a36', 'wood', 6)
        m.tube([(s * .47, 1.05, 3.26), (s * .72, 1.1, 3.45)], [.03, .012], '#7d5a36', 'wood', 6)
    m.lathe([(.23, -.05), (.26, -.04), (.26, .04), (.23, .05)], '#cf2a20', 'cloth', 16, (0, 1.12, 1.98))
    m.ball(.07, (0, 1.4, 1.92), GOLD, 'metal', 10, 7)
    m.ball((.1, .1, .14), (0, -1.05, 1.65), '#ffffff', 'cloth', 10, 7)
    m.done('reindeerbody', r, reach=.5)
    for i, (x, y) in enumerate(((-.2, .65), (.2, .65), (-.2, -.7), (.2, -.7))):
        m = Mesh()
        m.tube([(0, 0, .1), (0, .06, -.5), (0, 0, -1.05)], [.14, .085, .07], b, 'cloth', 9, n=9)
        m.cyl((0, 0, -1.05), (0, .02, -1.22), .09, .1, '#3a2a22', 'skin', 9)
        m.done(f'deerleg{i}', r, (x, y, 1.25), ao=0)
    m = Mesh()
    m.ball(.1, (0, 0, 0), '#ff4a3a', 'glow_red', 12, 9)
    m.done('rednose', ao=0)


def belly2(a, b):
    return lambda p: mix(b, a, smooth(1.12, 1.4, p.z))


def bits():
    m = Mesh()  # coin
    m.lathe([(.01, -.05), (.36, -.05), (.4, -.07), (.45, -.07), (.47, -.04), (.47, .04), (.45, .07), (.4, .07), (.36, .05), (.01, .05)], GOLD, 'metal', 24)
    m.fin([(0, .19, .06), (0, 0, .06), (0, -.19, .06)], [.02, .11, .02], .02, '#ffe58a', 'metal', 7, 8)
    m.done('coin', ao=0)
    m = Mesh()  # flame, three nested tongues; the game wobbles them
    for i, (k, c) in enumerate(((1, '#ff4a10'), (.74, '#ff9a1a'), (.48, '#ffe04a'))):
        m.at((0, .1 * i, 0), (0, 0, i), k)
        m.lathe([(.05, -.05), (.42, .1), (.5, .38), (.36, .75), (.16, 1.15), (.01, 1.5)], c, 'glow', 14, n=16)
        for j in range(4):
            a = tau * j / 4 + i
            m.at((cos(a) * .3 * k, sin(a) * .3 * k + .1 * i, 0), (sin(a) * -.18, cos(a) * .18, 0), k * .66)
            m.lathe([(.05, 0), (.34, .1), (.36, .36), (.2, .75), (.01, 1.2)], c, 'glow', 10, n=11)
    m.reset()
    m.done('flame', ao=0)
    for i, (n, sd) in enumerate(((7, 1), (9, 5), (6, 9))):  # fluffy clouds
        r = random.Random(sd)
        m = Mesh()
        for j in range(n):
            x = (j - (n - 1) / 2) * 1.05
            k = 1 - abs(x) / (n * .62)
            m.rock(1.0 + 1.1 * k * r.uniform(.8, 1.15), (x * 1.15, r.uniform(-.7, .7), .75 * k * r.uniform(.6, 1.2)), '#ffffff', r.random() * 50, 3, .16, 'cloth', True, (1.1, 1, .85))
        for v in m.v:
            v.z = max(v.z, -.55 + .12 * sin(v.x * 2.2))
        m.done(f'cloud{i}', reach=2.4, floor=.72)
    m = Mesh()  # far-off hills
    r = random.Random(3)
    for x, h, w in ((-9, 3.4, 7), (-2, 6.5, 9), (6, 4.6, 8), (12, 2.4, 6)):
        m.rock(1, (x, r.uniform(-1, 1), -.4), '#ffffff', x, 3, .35, 'matte', False, (w, w * .5, h))
    m.done('farland', reach=5, floor=.6)
    m = Mesh()
    m.rock(1, (0, 0, 0), '#4a2a22', 2, 2, .4)
    for i in range(7):
        a, h = i * 2.4, sin(i * 1.7) * .8
        m.ball(.3, (cos(a) * cos(h) * .8, sin(a) * cos(h) * .8, sin(h) * .8), '#ffb030', 'glow_lava', 8, 6)
    m.done('lavarock', ao=0)
    m = Mesh()  # Christmas bulb, tinted by the game
    m.lathe([(.02, -.13), (.06, -.08), (.065, -.02), (.035, .04)], '#ffffff', 'glow', 10, n=9)
    m.done('bulb', ao=0)
    m = Mesh()
    for k in range(6):
        a = tau * k / 6
        m.ball((.075, .075, .03), (cos(a) * .09, sin(a) * .09, 0), '#ffffff', 'matte', 9, 6)
    m.done('flower', ao=.4)
    o = m.ob
    m = Mesh()
    m.ball(.06, (0, 0, .02), '#ffc21a', 'matte', 9, 6)
    m.done('flowereye', o, ao=0)
    m = Mesh()  # a heap of snow
    m.rock(1, (0, 0, 0), '#ffffff', 4, 3, .22, 'cloth', True, (1, 1, .55))
    m.done('snowpile', ao=0)
    m = Mesh()
    m.ball(1, (0, 0, 0), '#33363d', 'metal', 18, 12)
    m.done('cannonball', ao=0)
    m = Mesh()
    m.fin([(0, -.5, 0), (0, 0, .12), (0, .5, 0)], [.02, .26, .03], .02, '#ffffff', 'matte', 7, 6)
    m.done('leaf', ao=0)


def all():
    for f in (island, bunnyisle, volcano, iceberg, pirateship, ghost, bottle, present, eggs, pumpkin, santa, bits):
        f()
