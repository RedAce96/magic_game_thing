"""Run with blender -b --factory-startup --python-exit-code 1 -P art/garden.py"""

import bpy, bmesh
from math import pi, sin, cos, sqrt, tau
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from pathlib import Path
from functools import lru_cache

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
gold, honey, ivory, ink = "ffbc4c", "ffdf79", "fff0c0", "28193f"
berry, coral, rose, plum = "9f2d54", "ff5964", "ff947d", "55264a"
lagoon, jade, mint = "106074", "16aa9c", "7af6ce"
indigo, iris, lilac = "423375", "7960bc", "bd92eb"

# Parts are designed in game coordinates (Y up, Z towards the viewer).
# Bake into Blender's Z-up space before computing ambient occlusion.
verts, faces, paints = [], [], []


def part(geometry, col, x, y, z, w=1, h=1, d=1, rz=0, ry=0, rx=0):
    points, polys = geometry
    start = len(verts)
    m = (
        Matrix.Rotation(ry, 3, "Y")
        @ Matrix.Rotation(rz, 3, "Z")
        @ Matrix.Rotation(rx, 3, "X")
    )
    for a, b, c in points:
        u, v, k = m @ Vector((w * a, h * b, d * c))
        verts.append((u + x, -k - z, v + y))
        paints.append(col)
    faces.extend([tuple(start + i for i in face) for face in polys])


@lru_cache(None)
def primitive(kind, n):
    bm = bmesh.new()
    if kind == "box":
        bmesh.ops.create_cube(bm, size=1)
        if n:
            bmesh.ops.bevel(
                bm, geom=list(bm.edges), offset=n, segments=1, affect="EDGES"
            )
    elif kind == "sphere":
        bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(5, n // 2), radius=1)
    else:
        bmesh.ops.create_icosphere(bm, subdivisions=n, radius=1)
    bm.verts.index_update()
    data = (
        [tuple(v.co) for v in bm.verts],
        [tuple(v.index for v in f.verts) for f in bm.faces],
    )
    bm.free()
    return data


def oval(c, x, y, z, w, h, d, rz=0, ry=0, rx=0, n=10):
    part(primitive("sphere", n), c, x, y, z, w, h, d, rz, ry, rx)


def box(c, x, y, z, w, h, d, rz=0, ry=0, b=0.075):
    part(primitive("box", b), c, x, y, z, w, h, d, rz, ry)


def jewel(c, x, y, z, w, h, d, rz=0, ry=0):
    part(primitive("ico", 1), c, x, y, z, w, h, d, rz, ry)


def lathe(c, x, y, z, profile, n=16, rx=0, ry=0):
    vs = [
        (r * sin(i * tau / n), v, r * cos(i * tau / n))
        for r, v in profile
        for i in range(n)
    ]
    fs = []
    for j in range(len(profile) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            fs.append((a, b, b + n, a + n))
    fs.extend([tuple(reversed(range(n))), tuple(range(len(vs) - n, len(vs)))])
    part((vs, fs), c, x, y, z, rx=rx, ry=ry)


def band(c, x, y, z, r, h, n=16, rx=0):
    lathe(
        c,
        x,
        y,
        z,
        [(r * 0.94, -h / 2), (r, -h * 0.32), (r, h * 0.32), (r * 0.94, h / 2)],
        n,
        rx,
    )


def hoop(c, x, y, z, r, t, rx=0, ry=0, n=24):
    lathe(
        c,
        x,
        y,
        z,
        [(r + t * cos(i * tau / 6), t * sin(i * tau / 6)) for i in range(7)],
        n,
        rx,
        ry,
    )
    faces.pop()
    faces.pop()


# Short, deterministic hemisphere rays shade seams, recesses and overlaps.
def finish(name, radius):
    # Match the original local physics envelopes independently of ornamentation.
    bounds = {"Casket": (0.5, 0.5075, 0.51), "Lotus": (0.29, 0.4, 0.29)}
    if name in bounds:
        for axis, half in enumerate(bounds[name]):
            low = min(v[axis] for v in verts)
            high = max(v[axis] for v in verts)
            for i, v in enumerate(verts):
                point = list(v)
                point[axis] = half * (2 * (point[axis] - low) / (high - low) - 1)
                verts[i] = tuple(point)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = True
    tree = BVHTree.FromPolygons(verts, faces)
    rays = []
    for i in range(48):
        z = (i + 0.5) / 24 - 1
        r = sqrt(1 - z * z)
        rays.append(Vector((r * cos(i * 2.39996), r * sin(i * 2.39996), z)))
    attr = mesh.color_attributes.new(name="Tint", type="BYTE_COLOR", domain="POINT")
    for v, color in zip(mesh.vertices, paints):
        n = v.normal
        o = v.co + n * radius * 0.006
        shade = 0
        for ray in rays:
            weight = n.dot(ray)
            if weight <= 0:
                continue
            dist = tree.ray_cast(o, ray, radius)[3]
            if dist is not None:
                shade += weight * (1 - dist / radius)
        value = (0.88 + 0.11 * n.z - 0.07 * n.x - 0.04 * n.y) * max(
            0.53, 1 - shade * 0.043
        )
        if color.startswith("!"):
            value = 1
        rgb = bytes.fromhex(color.lstrip("!"))
        attr.data[v.index].color = (*(min(1, ch / 255 * value) for ch in rgb), 1)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    print(name, len(verts), "vertices")
    verts.clear()
    faces.clear()
    paints.clear()


# Indigo shrine guardian with a layered feather mask and a brass bullseye.
lathe(
    plum,
    0,
    0,
    0,
    [
        (0.115, -0.85),
        (0.117, -0.78),
        (0.075, -0.74),
        (0.065, -0.27),
        (0.13, -0.18),
        (0.13, -0.1),
    ],
)
for y, r in [(-0.76, 0.097), (-0.32, 0.08), (-0.26, 0.106)]:
    band(gold, 0, y, 0, r, 0.027)
oval(indigo, 0, 0.12, 0, 0.262, 0.334, 0.218, n=18)
oval(iris, 0, 0.545, 0, 0.307, 0.272, 0.232, n=20)
for k in [-1, 1]:
    oval(indigo, k * 0.21, 0.736, 0, 0.081, 0.158, 0.1, -k * 0.48, n=12)
    oval(lilac, k * 0.207, 0.744, 0.052, 0.053, 0.112, 0.065, -k * 0.48)
    oval(indigo, k * 0.232, 0.123, 0.005, 0.105, 0.236, 0.152, k * 0.31, n=12)
    for i in range(3):
        oval(
            [iris, "9475d5", lilac][i],
            k * (0.25 - i * 0.011),
            0.046 + i * 0.066,
            0.092,
            0.073,
            0.113,
            0.06,
            k * 0.4,
            n=8,
        )
    oval("!fff2cd", k * 0.123, 0.554, 0.174, 0.147, 0.161, 0.067, -k * 0.29, n=16)
    oval("!ef9943", k * 0.123, 0.56, 0.228, 0.095, 0.108, 0.026, n=14)
    oval("!251938", k * 0.123, 0.569, 0.24, 0.082, 0.092, 0.028, n=16)
    oval("!fffce4", k * 0.123 - 0.024, 0.6, 0.268, 0.025, 0.026, 0.008)
    oval("!ffda94", k * 0.123 + 0.027, 0.54, 0.267, 0.011, 0.011, 0.006, n=6)
    oval(rose, k * 0.189, 0.471, 0.227, 0.039, 0.019, 0.011, n=8)
    oval(indigo, k * 0.137, 0.692, 0.156, 0.153, 0.034, 0.049, k * 0.32, n=12)
    for i in range(3):
        jewel(
            honey,
            k * (0.045 + 0.043 * i),
            0.72 + i * 0.016,
            0.199 - i * 0.01,
            0.013,
            0.026,
            0.011,
            -k * 0.36,
        )
jewel(gold, 0, 0.508, 0.246, 0.05, 0.065, 0.043)
jewel(honey, 0, 0.731, 0.173, 0.04, 0.061, 0.037)
hoop(berry, 0, 0.313, 0, 0.215, 0.055)
hoop(coral, 0, 0.349, 0, 0.226, 0.045)
hoop(gold, 0, 0.325, 0, 0.264, 0.009)
oval(coral, -0.225, 0.254, 0.136, 0.062, 0.148, 0.025, -0.54)
for r, z, c in [(0.169, 0.203, gold), (0.143, 0.22, berry), (0.113, 0.228, coral)]:
    band(c, 0, 0.099, z, r, 0.031, 24, pi / 2)
box("!fff4a8", 0, 0.099, 0.255, 0.099, 0.099, 0.023, pi / 4)
for i in range(8):
    a = i * tau / 8
    jewel(honey, 0.128 * sin(a), 0.099 + 0.128 * cos(a), 0.239, 0.012, 0.012, 0.008)
finish("Guardian", 0.125)

# Tea casket. Raised feet and edging sit within its original unit box.
box("98354e", 0, -0.062, 0, 0.946, 0.837, 0.946, b=0.06)
box("c74d4f", 0, 0.354, 0, 0.979, 0.254, 0.979, b=0.053)
for i in range(4):
    a = i * pi / 2

    def front(col, x, y, z, w, h, d, angle=0):
        box(
            col,
            x * cos(a) + z * sin(a),
            y,
            z * cos(a) - x * sin(a),
            w,
            h,
            d,
            angle,
            a,
            b=0,
        )

    for y in [-0.395, 0.224, 0.437]:
        front(plum, 0, y, 0.478, 0.99, 0.084, 0.032)
        front(gold, 0, y, 0.494, 0.99, 0.026, 0.012)
    for s in [-1, 1]:
        front(plum, s * 0.359, -0.06, 0.468, 0.102, 0.823, 0.046)
        front(gold, s * 0.36, -0.061, 0.493, 0.046, 0.814, 0.014)
        for y in [-0.314, 0.14, 0.332]:
            front(honey, s * 0.36, y, 0.498, 0.044, 0.044, 0.007, pi / 4)
    for j in range(4):
        b = j * pi / 2
        front(
            gold, 0.107 * sin(b), -0.075 + 0.107 * cos(b), 0.476, 0.081, 0.15, 0.032, -b
        )
    front(ink, 0, -0.075, 0.482, 0.144, 0.144, 0.025, pi / 4)
    front("!67ffe3", 0, -0.075, 0.495, 0.084, 0.084, 0.01, pi / 4)
    front(gold, 0, 0.225, 0.49, 0.132, 0.15, 0.022)
    front(plum, 0, 0.23, 0.501, 0.041, 0.08, 0.01)
for a in [0, pi / 2]:
    box(gold, 0, 0.49, 0, 0.96, 0.022, 0.054, ry=a)
box(plum, 0, 0.492, 0, 0.34, 0.014, 0.34, ry=pi / 4)
box(gold, 0, 0.5, 0, 0.26, 0.012, 0.26, ry=pi / 4)
finish("Casket", 0.13)

# Lotus porcelain with petal relief and a fluted lid.
lathe(
    lagoon,
    0,
    0,
    0,
    [
        (0.187, -0.4),
        (0.216, -0.36),
        (0.267, -0.259),
        (0.29, -0.12),
        (0.29, 0.065),
        (0.266, 0.176),
        (0.172, 0.281),
        (0.181, 0.31),
    ],
    24,
)
band(jade, 0, -0.058, 0, 0.292, 0.238, 24)
for i in range(12):
    a = i * tau / 12
    oval(
        mint if i % 2 else ivory,
        0.278 * sin(a),
        -0.202,
        0.278 * cos(a),
        0.05,
        0.106,
        0.017,
        ry=a,
        rx=0.18,
        n=8,
    )
    jewel(honey, 0.291 * sin(a), 0.015, 0.291 * cos(a), 0.033, 0.058, 0.012, ry=a)
    oval(
        jade,
        0.241 * sin(a),
        0.184,
        0.241 * cos(a),
        0.045,
        0.084,
        0.022,
        ry=a,
        rx=-0.62,
        n=8,
    )
for y, r in [(-0.37, 0.223), (-0.091, 0.297), (0.095, 0.292), (0.276, 0.191)]:
    band(gold, 0, y, 0, r, 0.026, 24)
lathe(
    berry, 0, 0, 0, [(0.195, 0.293), (0.2, 0.318), (0.124, 0.357), (0.049, 0.365)], 20
)
band(honey, 0, 0.322, 0, 0.195, 0.021, 20)
oval(gold, 0, 0.374, 0, 0.058, 0.032, 0.058)
finish("Lotus", 0.084)


# Swept eaves taper upward at each end. The route plaque fits below the ridge.
def eave(color, y, width, depth, height, bend):
    vs = []
    fs = []
    for j in range(25):
        a = j / 12 - 1
        for z, v in [(-1, 0), (-1, 0.28), (0, 1), (1, 0.28), (1, 0)]:
            vs.append((width * a, y + bend * a**4 + height * v, depth * z))
        if j:
            for k in range(5):
                a = (j - 1) * 5 + k
                b = (j - 1) * 5 + (k + 1) % 5
                fs.append((a, b, b + 5, a + 5))
    fs.extend([(4, 3, 2, 1, 0), (120, 121, 122, 123, 124)])
    part((vs, fs), color, 0, 0, 0)


plum, berry, lagoon, coral, rose, jade = (
    "513626",
    "85512d",
    "466355",
    "b45e38",
    "cc8b54",
    "749261",
)
box(plum, 0, 3.21, 0, 5.32, 0.28, 0.33)
box(berry, 0, 3.21, 0.169, 5.25, 0.146, 0.036)
box(honey, 0, 3.06, 0.09, 5.34, 0.037, 0.24)
eave(gold, 3.45, 2.98, 0.58, 0.17, 0.45)
eave(lagoon, 3.51, 3, 0.56, 0.48, 0.46)
eave(jade, 3.65, 2.96, 0.4, 0.36, 0.46)
eave(gold, 3.96, 2.92, 0.1, 0.116, 0.45)
for s in [-1, 1]:
    x = s * 2.06
    lathe(berry, x, 0, 0, [(0.184, -0.36), (0.17, 1.23), (0.155, 3.65)], 12)
    lathe(
        plum,
        x,
        0,
        0,
        [(0.3, -0.27), (0.3, 0.16), (0.242, 0.22), (0.211, 0.83), (0.23, 0.92)],
        12,
    )
    for h, r in [
        (0.2, 0.27),
        (0.76, 0.224),
        (0.88, 0.24),
        (2.73, 0.197),
        (2.96, 0.258),
        (3.43, 0.252),
    ]:
        band(gold, x, h, 0, r, 0.063, 12)
    for j in range(4):
        box(coral, x, 2.83 + j * 0.15, 0, 0.48 + 0.13 * j, 0.14, 0.5)
    box(plum, s * 1.798, 2.73, -0.1, 0.19, 0.95, 0.21, -s * 0.72)
    jewel(honey, x, 0.51, 0.215, 0.094, 0.167, 0.045)
    for j in range(9):
        part(
            primitive("box", 0),
            lagoon,
            s * (0.27 + j * 0.29),
            3.804 + 0.46 * ((0.27 + j * 0.29) / 3) ** 4,
            0.284,
            0.046,
            0.044,
            0.65,
            rx=0.55,
        )
    # Coral silk knots and bells under each corner.
    for j in range(2):
        u = s * (2.54 + j * 0.31)
        y = 2.32 + j * 0.67
        box(gold, u, (y + 3.85) / 2, 0, 0.024, 3.85 - y, 0.024, b=0.02)
        lathe(
            gold,
            u,
            y,
            0,
            [(0.154, -0.08), (0.107, 0.023), (0.086, 0.15), (0.037, 0.18)],
            10,
        )
        oval(honey, u, y - 0.106, 0, 0.048, 0.054, 0.048, n=6)
        jewel(coral, u, y - 0.28, 0, 0.052, 0.176, 0.044)
    for i in range(4):
        jewel(honey, s * (1.31 + i * 0.18), 3.231, 0.21, 0.051, 0.069, 0.026)
    for j in range(3):
        jewel(
            [gold, rose, honey][j],
            s * (2.81 + j * 0.16),
            4.33 + j * 0.116,
            0,
            0.072,
            0.35 - j * 0.041,
            0.081,
            -s * (0.19 + j * 0.45),
        )
    # Lotus crest of the gate.
    for i in range(3):
        oval(
            [iris, coral, honey][i],
            s * (0.11 + 0.16 * i),
            4.18 - i * 0.067,
            0,
            0.106,
            0.33,
            0.095,
            -s * (0.37 + 0.46 * i),
        )
jewel("!94fff1", 0, 4.31, 0.04, 0.125, 0.29, 0.135)
finish("Threshold", 0.38)

# Limewashed cottages with split oak framing, clay roof courses and a round door.
oak, plaster, roof = "70402a", "ffe5ad", "964431"
box(plaster, 0, 0.77, 0, 2.58, 1.8, 1.97)
box("948069", 0, -0.16, 0, 2.67, 0.82, 2.06)
for side in (-1, 1):
    for x in (-1.22, 1.22):
        box(oak, x, 0.84, 0.977 * side, 0.14, 1.68, 0.14)
    box(oak, 0, 1.55, 0.997 * side, 2.63, 0.132, 0.16)
    for j in range(8):
        box(plaster, 0, 1.66 + 0.093 * j, 0.901 * side, 2.6 - 0.31 * j, 0.12, 0.16)
    box(oak, 0, 1.95, 1.01 * side, 0.106, 0.76, 0.12)
    box(oak, 0.42 * side, 1.795, 1.02, 0.076, 0.695, 0.083, -0.75 * side)
    # Curved eaves with overlapping, staggered shingles.
    for j in range(6):
        u = (j + 0.5) / 6
        x = 1.58 * u * side
        y = 1.56 + 0.93 * (1 - u) ** 1.5
        tilt = -side * 0.88 * sqrt(1 - u)
        box(oak, x, y, 0, 0.405, 0.154, 2.55, tilt)
        for k in range(11):
            tile = [roof, "c3603b", "e27e4d", "b95435", "d46a42"][
                (j * 11 + k * 7 + k * j) % 5
            ]
            box(tile, x, y + 0.107, (k - 5) * 0.232, 0.397, 0.108, 0.229, tilt)
    x = side * 0.899
    oval("!ffce72", x, 0.93, 1.014, 0.24, 0.28, 0.055)
    hoop(oak, x, 0.93, 1.04, 0.239, 0.044, pi / 2)
    box(oak, x, 0.93, 1.071, 0.037, 0.465, 0.036)
    box(oak, x, 0.93, 1.071, 0.465, 0.037, 0.036)
    box("a6613b", x, 0.62, 1.08, 0.65, 0.068, 0.24)
    for j in range(9):
        xx = x + 0.28 * sin(j * 2.4)
        jewel("728534", xx, 0.68, 1.175, 0.09, 0.09, 0.09)
        jewel(
            ["ff8755", ivory, gold][j % 3],
            xx,
            0.74 + 0.043 * cos(j),
            1.191,
            0.046,
            0.05,
            0.046,
        )
oval(roof, 0, 2.565, 0, 0.147, 0.14, 1.52)
box("bd825d", -0.73, 2.31, -0.23, 0.36, 1.22, 0.4)
box(oak, -0.73, 2.89, -0.23, 0.48, 0.15, 0.53)
for j in range(6):
    box(
        "eab281",
        -0.73 + 0.086 * cos(j * 3),
        2.21 + j * 0.11,
        -0.023,
        0.168,
        0.085,
        0.018,
    )
oval("225450", 0, 0.754, 1.02, 0.59, 0.59, 0.055, n=24)
for j in range(-4, 5):
    box(
        ["347975", "42857a", "408076"][j % 3],
        j * 0.121,
        0.754,
        1.075,
        0.115,
        2 * sqrt(0.565**2 - (j * 0.121) ** 2),
        0.044,
    )
hoop(oak, 0, 0.754, 1.093, 0.599, 0.082, pi / 2)
hoop("d9a654", 0, 0.754, 1.143, 0.554, 0.016, pi / 2)
oval(gold, 0.32, 0.74, 1.155, 0.062, 0.062, 0.056)
oval("!ffd781", 0, 1.018, 1.116, 0.126, 0.126, 0.023)
hoop(oak, 0, 1.018, 1.14, 0.121, 0.023, pi / 2)
box("b29977", 0, 0.09, 1.26, 1.25, 0.176, 0.49)
finish("Cottage", 0.26)

# A crouching mountain hare. The muzzle tips up towards the sky.
fur, cream, tawny = "ebc58f", "fff1d2", "cc985d"
oval(fur, 0, 0.316, -0.073, 0.198, 0.305, 0.288, rx=0.43, n=20)
oval(cream, 0, 0.394, 0.081, 0.153, 0.224, 0.163, rx=0.35, n=16)
oval(fur, 0, 0.58, 0.129, 0.151, 0.196, 0.143, rx=0.56, n=16)
oval(fur, 0, 0.719, 0.204, 0.168, 0.173, 0.202, rx=-0.2, n=20)
oval(cream, 0, 0.69, 0.35, 0.115, 0.092, 0.114, rx=-0.2, n=14)
oval("794736", 0, 0.735, 0.459, 0.032, 0.021, 0.015)
oval(cream, 0, 0.239, -0.361, 0.108, 0.122, 0.105, n=14)
for s in (-1, 1):
    oval(tawny, s * 0.141, 0.23, -0.13, 0.12, 0.211, 0.217, rx=-0.37, n=16)
    oval(fur, s * 0.17, 0.068, 0.036, 0.084, 0.068, 0.203, n=14)
    oval(cream, s * 0.093, 0.207, 0.148, 0.05, 0.187, 0.06, rx=-0.15)
    oval(cream, s * 0.094, 0.048, 0.218, 0.058, 0.046, 0.099)
    oval(tawny, s * 0.137, 0.763, 0.271, 0.029, 0.064, 0.058)
    oval("35251e", s * 0.148, 0.757, 0.283, 0.027, 0.042, 0.036, n=14)
    oval("!fff8e2", s * 0.171, 0.777, 0.297, 0.008, 0.009, 0.009)
    angle = -0.87 + 0.23 * s
    oval(fur, s * 0.095, 0.966, 0.014, 0.061, 0.32, 0.081, -s * 0.19, rx=angle, n=18)
    oval(
        "e19575",
        s * 0.101,
        0.994,
        0.056,
        0.042,
        0.265,
        0.048,
        -s * 0.19,
        rx=angle,
        n=16,
    )
    for j in range(4):
        oval(
            cream,
            s * (0.084 + 0.016 * j),
            0.633 - 0.025 * j,
            0.237 - 0.025 * j,
            0.03,
            0.075,
            0.045,
            rx=0.66,
        )
finish("Hare", 0.072)

bpy.ops.export_scene.gltf(
    filepath=str(ROOT / "assets/garden.glb"),
    export_format="GLB",
    export_materials="NONE",
    export_vertex_color="ACTIVE",
    export_all_vertex_colors=True,
    export_texcoords=False,
    export_normals=True,
    export_yup=True,
)
