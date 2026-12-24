"""Our own ship: deck, rails, rigging, wheel, cannon, lantern, and the parrot with its hats."""
from lib import *

rnd = random.Random(7)
OAK, OAKD, DARK, GOLD, TEAL, RED = '#c98b4e', '#9a6231', '#5b341a', '#ffcf4a', '#1f6f78', '#b5362a'


def hw(y):  # half width of the deck
    return 3.05 * (1 - max(0, (y - 3.5) / 8.7) ** 2.3) + .02 if y < 12.1 else .05


def sheer(y):
    return .75 * smooth(4, 12.5, y)


def wood(base, k=.16):
    j = rnd.uniform(-k, k)
    b = mix(base, '#ffe0a8' if j > 0 else '#4a2410', abs(j))
    ph = rnd.random() * 9
    return lambda p: mix(b, '#5a3014', .10 + .10 * sin(p.x * 31 + ph + sin(p.y * 2.3 + ph)))


def ship():
    root = empty('ship')
    m = Mesh()
    # planks
    w = .38
    ys = [-3 + 15.05 * i / 40 for i in range(41)]
    m.add([V((-3.1, -3, -.08)), V((3.1, -3, -.08)), V((3.1, 6, -.05)), V((-3.1, 6, -.05))], [(0, 1, 2, 3)], '#3a1f0e', 'wood')
    for i in range(-9, 9):
        x0, x1 = i * w, (i + 1) * w
        c = wood(OAK)
        rows = []
        for y in ys:
            h, z = hw(y), sheer(y)
            a, b = max(-h, min(h, x0 + .012)), max(-h, min(h, x1 - .012))
            rows.append([V((a, y, z - .05)), V((min(a + .02, b), y, z)), V((max(b - .02, a), y, z)), V((b, y, z - .05))])
        m.grid(rows, c, 'wood', False, wrap=False)
        for k in range(5):  # nails and plank ends
            y = -2 + k * 3 + (i % 3) * .9
            if abs(x1) < hw(y) - .1 and abs(x0) < hw(y) - .1:
                m.box((w - .03, .018, .012), ((x0 + x1) / 2, y, sheer(y) + .001), '#4a2812', bev=0)
                for sx in (.09, w - .09):
                    for sy in (-.07, .07):
                        m.ball((.018, .018, .008), (x0 + sx, y + sy, sheer(y)), '#3b2a20', 'metal', 6, 4)
    m.done('deck', root, reach=.9, floor=.42)

    m = Mesh()
    yy = [-3 + 15.0 * (i / 34) for i in range(35)]
    for sx in (-1, 1):
        P = [V((sx * (hw(y) + .04), y, sheer(y))) for y in yy]
        # painted boards
        for k in range(3):
            z0, z1 = .02 + k * .2, .2 + k * .2
            c = mix(TEAL, '#0d3a44', rnd.uniform(0, .35))
            rows = [[p + V((0, 0, z0)), p + V((-sx * .035, 0, z0 + .02)), p + V((-sx * .035, 0, z1 - .02)), p + V((0, 0, z1)), p + V((sx * .1, 0, z1)), p + V((sx * .1, 0, z0))] for p in P]
            m.grid(rows, c, 'wood', False)
        m.tube([p + V((-sx * .03, 0, .63)) for p in P], .055, GOLD, 'metal', 6)
        m.tube([p + V((-sx * .02, 0, .03)) for p in P], .06, OAKD, 'wood', 6)
        # turned posts
        s, nxt = 0, .2
        for a, b in zip(P, P[1:]):
            L = (b - a).length
            while nxt < s + L:
                q = a + (b - a) * ((nxt - s) / L)
                if q.y < 11.6:
                    m.lathe([(.035, .62), (.045, .66), (.03, .71), (.062, .8), (.062, .86), (.032, .95), (.045, 1.0), (.045, 1.06)], wood('#d9a066', .1), 'wood', 9, q)
                nxt += .46
            s += L
        # hand rail
        rows = []
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            o = t.cross(V((0, 0, 1))).normalized()
            rows.append([p + o * a + V((0, 0, 1.06 + b)) for a, b in ((-.13, 0), (-.15, .05), (-.11, .1), (.11, .1), (.15, .05), (.13, 0))])
        m.grid(rows, wood('#7d4420', .05), 'wood')
    # stem post, bowsprit and its bands
    m.tube([(0, 11.7, .2), (0, 12.1, 1.2), (0, 12.05, 2.0)], [.2, .19, .14], DARK, 'wood', 10, n=8)
    m.ball((.2, .2, .2), (0, 12.05, 2.1), GOLD, 'metal', 14, 10)
    m.tube([(0, 9.6, 1.05), (0, 13, 2.0), (0, 17.6, 3.35)], [.21, .17, .08], wood('#b0713a'), 'wood', 12, n=14)
    for y, z, r in ((11.2, 1.5, .225), (13.2, 2.06, .19), (15.4, 2.7, .14)):
        m.cyl((0, y - .07, z - .02), (0, y + .07, z + .02), r, None, GOLD, 'metal', 14)
    m.ball(.13, (0, 17.65, 3.37), GOLD, 'metal', 12, 8)
    for sx in (-1, 1):
        m.tube([(sx * hw(8.5), 8.5, sheer(8.5) + 1.1), (sx * .55, 13, 1.95), (0, 17.2, 3.2)], .028, '#d8c08a', 'cloth', 6, n=12)
        m.tube([(sx * hw(10), 10, sheer(10) + .7), (0, 15.4, 2.62)], .024, '#d8c08a', 'cloth', 6)
    m.done('rails', root, reach=.7, floor=.4)

    # rope ladders
    m = Mesh()
    for sx in (-1, 1):
        base = [V((sx * 3.12, 2.9 + i * .62, 1.12)) for i in range(4)]
        top = [V((sx * 2.0, 3.2 + i * .1, 8.2)) for i in range(4)]
        for a, b in zip(base, top):
            m.tube([a, b], .038, '#5b4530', 'cloth', 6)
            m.ball(.1, a + V((0, 0, -.02)), DARK, 'wood', 10, 7)
            m.ball(.085, a + V((-sx * .03, 0, .24)), DARK, 'wood', 10, 7)
        for k in range(1, 17):
            f = k / 17
            f = f * .92
            q = [a.lerp(b, f) for a, b in zip(base, top)]
            pts = []
            for a, b in zip(q, q[1:]):
                pts += [a, (a + b) / 2 - V((0, 0, .03))]
            pts.append(q[-1])
            m.tube(pts, .024, '#c9ab74', 'cloth', 5)
    m.done('rigging', root, ao=.5, reach=.4)

    # things lying about on deck
    m = Mesh()

    def barrel(x, y, r, h, lying=False):
        m.at((x, y, sheer(y)))
        m.lathe([(r * .82, 0), (r * .95, h * .2), (r, h * .5), (r * .95, h * .8), (r * .82, h)], lambda p: mix('#a9683a', '#70401d', .5 + .5 * math.copysign(1, sin(math.atan2(p.y, p.x) * 12))), 'wood', 24, n=10)
        for f, k in ((.1, .9), (.27, .985), (.73, .985), (.9, .9)):
            m.lathe([(r * k, h * f - .035), (r * k + .02, h * f - .03), (r * k + .02, h * f + .03), (r * k, h * f + .035)], '#565d66', 'metal', 24)
        m.cyl((0, 0, h - .03), (0, 0, h + .0), r * .78, None, '#c08a52', 'wood', 20)
        m.reset()
    barrel(-2.35, 5.2, .42, 1.0)
    barrel(-1.62, 5.75, .38, .9)
    barrel(-2.25, 6.15, .4, .96)
    # crate with a coil of rope
    def crate(x, y, s, rz):
        m.at((x, y, sheer(y) + s / 2), (0, 0, rz))
        m.box((s * .94,) * 3, (0, 0, 0), '#b77a3f', bev=.01)
        for a in (-1, 1):
            for b in (-1, 1):
                m.box((s, .09, .09), (0, a * (s / 2 - .04), b * (s / 2 - .04)), '#8a5428')
                m.box((.09, s, .09), (a * (s / 2 - .04), 0, b * (s / 2 - .04)), '#8a5428')
                m.box((.09, .09, s), (a * (s / 2 - .04), b * (s / 2 - .04), 0), '#8a5428')
        for a in (-1, 1):
            m.box((s * 1.2, .05, .1), (0, a * s * .485, 0), '#8a5428', rot=(0, .78, 0))
        m.reset()
    crate(2.2, 5.6, .95, .25)
    crate(1.45, 6.5, .7, -.3)
    pts = []
    for i in range(90):
        a = i / 90 * tau * 5
        pts.append((2.2 + cos(a) * (.33 - .012 * (i // 18)), 5.6 + sin(a) * (.33 - .012 * (i // 18)), sheer(5.6) + .99 + .065 * i / 18))
    m.tube(pts, .04, '#dcc48e', 'cloth', 6)
    # cannon balls in a little pyramid
    for lx, n in ((0, 3), (1, 2), (2, 1)):
        for i in range(n):
            for j in range(n):
                m.ball(.13, (1.0 + (i - (n - 1) / 2) * .26, 8.2 + (j - (n - 1) / 2) * .26, sheer(8.2) + .13 + lx * .19), '#33363d', 'metal', 12, 8)
    m.done('props', root, reach=.6, floor=.35)

    # open chest: gold shows inside
    m = Mesh()
    chest(m, .62, True)
    m.done('deckchest', root, (-1.55, 3.9, 0), (0, 0, .5), reach=.5)

    # post for the wheel
    m = Mesh()
    m.lathe([(.36, 0), (.36, .1), (.24, .18), (.17, .4), (.2, .8), (.16, 1.05), (.2, 1.2), (.2, 1.32), (.12, 1.42), (.02, 1.5)], wood('#8c4f25', .05), 'wood', 24, n=30)
    m.cyl((0, -.3, 1.25), (0, .28, 1.25), .1, None, GOLD, 'metal', 16)
    m.lathe([(.215, .3), (.235, .33), (.215, .36)], GOLD, 'metal', 24)
    m.done('wheelpost', root, (0, 1.55, -.17), reach=.5)

    wheel(root)
    cannon(root)
    lantern(root)
    # parrot's perch
    m = Mesh()
    m.lathe([(.3, 0), (.3, .06), (.12, .12), (.055, .3), (.05, 1.95), (.08, 2.0), (.08, 2.08), (.03, 2.14)], wood('#8c4f25', .05), 'wood', 16)
    m.tube([(-.42, 0, 2.05), (.42, 0, 2.05)], .045, '#c98b4e', 'wood', 10)
    for x in (-.44, .44):
        m.ball(.07, (x, 0, 2.05), GOLD, 'metal', 12, 8)
    m.lathe([(.02, .0), (.12, .02), (.15, .1), (.14, .1), (.1, .04)], GOLD, 'metal', 16, (.42, 0, 1.72))
    m.tube([(.42, 0, 2.02), (.42, 0, 1.82)], .012, GOLD, 'metal', 5)
    m.done('perch', root, (2.3, 3.35, -.12), reach=.4)


def chest(m, s, open_):
    W, D, H = 1.5 * s, .95 * s, .7 * s
    m.box((W, D, H), (0, 0, H / 2), '#8a4b22', bev=.03 * s)
    for x in (-.42, 0, .42):
        m.box((.13 * s, D + .05 * s, H + .02 * s), (x * W, 0, H / 2), GOLD, 'metal', bev=.015 * s)
    m.box((W + .04 * s, D + .06 * s, .1 * s), (0, 0, H - .03 * s), GOLD, 'metal', bev=.02 * s)
    m.box((.26 * s, .08 * s, .3 * s), (0, -D / 2 - .03 * s, H * .78), '#ffe08a', 'metal', bev=.02 * s)
    m.ball(.05 * s, (0, -D / 2 - .08 * s, H * .78), '#3a2410', 'matte', 8, 6)
    # curved lid
    a0 = 1.9 if open_ else 0
    old = m.M.copy()
    m.M = old @ Matrix.Translation((0, D / 2, H)) @ Matrix.Rotation(-a0, 4, 'X') @ Matrix.Translation((0, -D / 2, 0))
    rows = []
    for x in (-W / 2, -W / 4, 0, W / 4, W / 2):
        rows.append([V((x, cos(pi * i / 10) * D / 2, sin(pi * i / 10) * D * .42)) for i in range(11)])
    m.grid(rows, '#9a5728', 'wood')
    for x in (-.42, 0, .42):
        rows = [[V((x * W + dx, cos(pi * i / 10) * D * .52, sin(pi * i / 10) * D * .45)) for i in range(11)] for dx in (-.065 * s, .065 * s)]
        m.grid(rows, GOLD, 'metal')
    m.M = old
    if open_:
        r = random.Random(3)
        m.ball((W * .43, D * .4, .22 * s), (0, 0, H), '#f2b521', 'metal', 14, 8)
        for i in range(46):
            a, d = r.random() * tau, r.random() ** .5
            x, y = cos(a) * d * W * .4, sin(a) * d * D * .36
            z = H + .2 * s * (1 - d * d) + .02 * s
            q = V((x, y, z))
            t = V((r.uniform(-.5, .5), r.uniform(-.5, .5), 1)).normalized() * .018 * s
            m.cyl(q - t, q + t, .085 * s, None, r.choice(['#ffd54a', '#ffc21a', '#ffe58a']), 'metal', 10)
        for c, x, y in (('#ff3355', -.3, .1), ('#22cc88', .25, -.12), ('#4488ff', .05, .2)):
            m.ball((.09 * s, .09 * s, .07 * s), (x * W, y * D, H + .23 * s), c, 'glass', 6, 4)


def wheel(root):
    m = Mesh()
    N = 48
    for r, prof, c in ((.78, ((-.085, -.05), (-.06, -.085), (.06, -.085), (.085, -.05), (.085, .05), (.06, .085), (-.06, .085), (-.085, .05)), '#b06a30'),
                       (.40, ((-.04, -.04), (.04, -.04), (.05, 0), (.04, .04), (-.04, .04), (-.05, 0)), '#c98646')):
        rows = []
        for i in range(N + 1):
            a = tau * i / N
            rows.append([V((cos(a) * (r + p), q, sin(a) * (r + p))) for p, q in prof])
        m.grid(rows, (lambda c: lambda p: mix(c, '#6b3a16', .25 + .25 * sin(math.atan2(p.z, p.x) * 8 + .8 * sin(math.atan2(p.z, p.x) * 23))))(c), 'wood', cap=False)
    for r in (.70, .86):
        m.grid([[V((cos(a) * r + cos(a) * .012 * cos(b), -.082 + .012 * sin(b), sin(a) * r + sin(a) * .012 * cos(b))) for b in (0, 1.57, 3.14, 4.71)] for a in (tau * i / N for i in range(N + 1))], GOLD, 'metal', cap=False)
    for i in range(8):
        a = i * pi / 4
        king = i == 2
        m.M = Matrix.Rotation(-a + pi / 2, 4, 'Y')
        m.lathe([(.055, .1), (.05, .2), (.032, .28), (.055, .36), (.04, .46), (.034, .58), (.05, .68)], '#d39452', 'wood', 12, n=22)
        c = '#d8382b' if king else '#c07a3a'
        m.lathe([(.05, .86), (.062, .89), (.036, .94), (.05, 1.0), (.074, 1.1), (.066, 1.2), (.04, 1.255), (.004, 1.27)], c, 'wood', 14, n=22)
        m.lathe([(.05, .862), (.066, .87), (.066, .885), (.05, .893)], GOLD, 'metal', 14)
        m.M = Matrix.Identity(4)
        b = a + pi / 8
        m.ball((.032, .02, .032), (cos(b) * .78, -.09, sin(b) * .78), GOLD, 'metal', 10, 6)
    m.lathe([(.002, -.17), (.07, -.165), (.1, -.13), (.13, -.11), (.17, -.1), (.17, .07), (.12, .09)], GOLD, 'metal', 28, axis='Y')
    m.lathe([(.002, -.19), (.03, -.185), (.045, -.16)], '#fff0b0', 'metal', 14, axis='Y')
    m.done('wheel', root, (0, 1.2, 1.08), reach=.3, floor=.45)


def cannon(root):
    c = empty('cannon', root, (0, 7.7, sheer(7.7)))
    m = Mesh()
    for sx in (-1, 1):
        m.box((.1, 1.3, .26), (sx * .3, 0, .42), '#8c3b25', bev=.03)
        m.box((.1, .8, .22), (sx * .3, -.22, .62), '#8c3b25', bev=.03)
        for y in (-.42, .42):
            m.cyl((sx * .37, y, .2), (sx * .49, y, .2), .2, None, '#5b341a', 'wood', 18)
            m.cyl((sx * .36, y, .2), (sx * .505, y, .2), .07, None, GOLD, 'metal', 12)
    m.box((.6, .12, .12), (0, -.42, .3), '#5b341a')
    m.box((.6, .12, .12), (0, .42, .3), '#5b341a')
    m.done('carriage', c, reach=.4)
    m = Mesh()
    m.lathe([(.002, -.98), (.07, -.95), (.085, -.88), (.045, -.8), (.12, -.77), (.245, -.7), (.255, -.55), (.235, -.5), (.235, -.2), (.255, -.17), (.255, -.1), (.215, -.06), (.19, .6),
             (.215, .63), (.25, .75), (.24, .84), (.17, .86), (.13, .85), (.125, .5)], '#4a4f59', 'metal', 26, axis='Y')
    for y, r in ((-.52, .262), (-.135, .262), (.62, .222)):
        m.lathe([(r - .02, y - .035), (r, y - .03), (r, y + .03), (r - .02, y + .035)], GOLD, 'metal', 26, axis='Y')
    m.cyl((-.36, 0, 0), (.36, 0, 0), .06, None, '#4a4f59', 'metal', 12)
    m.cyl((0, -.6, .2), (0, -.62, .36), .014, None, '#e8d9b0', 'cloth', 6)
    m.done('barrel', c, (0, .05, .82), (.1, 0, 0), reach=.3)


def lantern(root):
    l = empty('lantern', root, (-1.75, 3.6, 5.2))
    m = Mesh()
    m.tube([(0, 0, 0), (0, 0, -.45)], .018, '#5b4530', 'cloth', 6)
    m.at((0, 0, -1.2))
    m.lathe([(.02, .74), (.03, .7), (.1, .66), (.24, .55), (.25, .52), (.2, .51)], GOLD, 'metal', 8, sm=False)
    m.lathe([(.2, .02), (.25, 0), (.22, -.06), (.1, -.1), (.02, -.12)], GOLD, 'metal', 8, sm=False)
    for i in range(8):
        a = tau * i / 8
        m.cyl((cos(a) * .2, sin(a) * .2, 0), (cos(a) * .2, sin(a) * .2, .53), .017, None, GOLD, 'metal', 6)
    m.ball((.075, .075, .15), (0, 0, .2), '#ffd98a', 'glow_lamp', 12, 8)
    m.lathe([(.06, .0), (.06, .08)], '#f5ecd0', 'matte', 12)
    m.done('lanternbody', l, reach=.3)
    m = Mesh()
    m.lathe([(.185, .02), (.185, .52)], '#ffe2a0', 'glass', 8, (0, 0, -1.2), sm=False)
    m.done('lanternglass', l, ao=0)


def feathered(a, b, k=7):
    return lambda p: mix(a, b, .5 + .5 * sin(p.z * k * 9 + p.x * 20))


def parrot():
    root = empty('parrot')
    red, blue, yel, grn = '#e8372b', '#1f6fe0', '#ffc928', '#27a84f'
    m = Mesh()  # body (feet at the origin)
    m.loft([(-.17, .2, .03, .05), (-.14, .22, .1, .12), (-.04, .3, .165, .19), (.06, .42, .165, .19), (.1, .53, .12, .1), (.1, .6, .05, .03)],
           lambda p: mix(red, '#ffb02a', smooth(.02, .2, p.y) * .75), 'skin', 22, 18)
    for sx in (-1, 1):
        for a in (-.35, 0, .35):
            m.tube([(sx * .07, .02, .04), (sx * .07 + sin(a) * .06, .07, .035), (sx * .07 + sin(a) * .09, .1, -.01)], [.022, .02, .01], '#5e5a60', 'skin', 6)
        m.tube([(sx * .07, 0, .16), (sx * .07, .02, .03)], [.045, .025], '#e8372b', 'skin', 8)
    m.done('parrotbody', root, reach=.12)
    m = Mesh()
    for i, (c, L) in enumerate(((red, .62), (blue, .56), (red, .54), (blue, .46), (yel, .4))):
        x = (i - 2) * .035
        m.fin([(x * .4, 0, 0), (x, -.1, -L * .5), (x * 1.8, -.15, -L)], [.03, .042, .012], .012, c, 'skin', 8, 8, up=(0, 1, .2))
    m.done('parrottail', root, (0, -.12, .2), reach=.1)
    for sx, nm in ((-1, 'parrotwingL'), (1, 'parrotwingR')):
        m = Mesh()
        # folded down along the body; the game swings it up to flap
        for i, (c, L, w) in enumerate(((blue, .5, .06), (blue, .46, .06), (grn, .4, .065), (yel, .32, .07), (red, .22, .085))):
            m.fin([(sx * .012 * i, .03 - i * .008, 0), (sx * (.03 + .008 * i), -.03, -L * .5), (sx * .012 * i, -.09 + i * .01, -L)], [w * .7, w, w * .25], .016, c, 'skin', 9, 8, up=(1, 0, 0))
        m.done(nm, root, (sx * .15, .04, .46), reach=.1)
    m = Mesh()  # head, origin at the neck
    m.ball((.145, .15, .145), (0, .02, .1), red, 'skin', 20, 14)
    for sx in (-1, 1):
        m.ball((.05, .085, .085), (sx * .1, .07, .1), '#fff3e4', 'skin', 14, 9)
        m.eye((sx * .125, .1, .125), .04, (sx * .75, .65, .1), pup=.68)
    m.loft([(.1, .1, .055, .06), (.17, .11, .055, .062), (.24, .075, .036, .045), (.265, .0, .012, .02)], lambda p: mix('#ffe9b8', '#3a3038', smooth(.19, .27, p.y - p.z * .3)), 'skin', 14, 12)
    m.loft([(.1, .035, .04, .035), (.16, .02, .035, .028), (.2, .015, .012, .01)], '#3a3038', 'skin', 8, 10)
    for i in range(3):
        m.fin([(0, -.05 - i * .03, .2 - i * .02), (0, -.09 - i * .04, .27 - i * .03), (0, -.16 - i * .04, .28 - i * .04)], [.02, .028, .006], .012, (red, yel, blue)[i], 'skin', 7, 8, up=(1, 0, 0))
    m.done('parrothead', root, (0, .1, .56), reach=.12)


def hats():
    # origins sit on top of a head about .3 wide
    m = Mesh()  # pirate
    rows = []
    for i in range(33):
        a = tau * i / 32
        up = .1 + .06 * cos(2 * a)
        rows.append([V((cos(a) * r, sin(a) * r * .85, z)) for r, z in ((.1, .02), (.2, .0), (.23, up), (.215, up + .01), (.18, .03), (.1, .04))])
    m.grid(rows, '#23212b', 'cloth', cap=False)
    m.ball((.13, .12, .13), (0, 0, .03), '#2b2934', 'cloth', 16, 10)
    m.tube([(cos(a) * .222, sin(a) * .19, .105 + .06 * cos(2 * a)) for a in (tau * i / 32 for i in range(33))], .012, GOLD, 'metal', 6)
    for y in (.205,):
        m.ball((.05, .02, .045), (0, y, .1), '#ffffff', 'matte', 12, 8)
        m.box((.05, .02, .03), (0, y, .06), '#ffffff', 'matte')
        for x in (-.018, .018):
            m.ball(.012, (x, y + .016, .1), '#111111', 'matte', 8, 6)
    m.done('hat_pirate', reach=.1)
    m = Mesh()  # santa
    m.tube([(0, 0, 0), (0, -.02, .12), (.03, -.06, .24), (.14, -.1, .27), (.22, -.12, .18)], [.15, .13, .085, .05, .025], '#d8281e', 'cloth', 16, n=16)
    m.lathe([(.12, -.03), (.165, -.03), (.18, .01), (.165, .05), (.12, .05)], '#ffffff', 'cloth', 20)
    m.ball(.05, (.225, -.12, .16), '#ffffff', 'cloth', 12, 9)
    m.done('hat_santa', reach=.1)
    m = Mesh()  # witch
    m.lathe([(.12, .0), (.3, -.01), (.31, .005), (.13, .03)], '#3b2160', 'cloth', 24)
    m.tube([(0, 0, 0), (0, 0, .15), (.02, -.03, .28), (.09, -.08, .38)], [.14, .1, .055, .012], '#3b2160', 'cloth', 16, n=12)
    m.lathe([(.143, .02), (.147, .03), (.135, .07), (.13, .07)], '#ff8a1a', 'cloth', 20)
    m.box((.06, .02, .05), (0, .14, .045), GOLD, 'metal')
    m.done('hat_witch', reach=.1)
    m = Mesh()  # bunny ears
    for sx in (-1, 1):
        m.fin([(sx * .05, 0, -.02), (sx * .08, 0, .14), (sx * .12, -.01, .32)], [.035, .055, .02], .022, '#ffffff', 'cloth', 10, 12, up=(0, 1, 0))
        m.fin([(sx * .053, .02, .02), (sx * .08, .02, .14), (sx * .114, .01, .28)], [.018, .032, .01], .008, '#ffb3c8', 'cloth', 10, 10, up=(0, 1, 0))
    m.done('hat_bunny', reach=.1)


def all():
    ship()
    parrot()
    hats()
