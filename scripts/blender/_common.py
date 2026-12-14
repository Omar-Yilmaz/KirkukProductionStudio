"""Shared low/mid-poly CAD geometry, PBR material, PNG preview, and GLB export helpers for Blender 5.3."""

import math
import os
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


def reset_scene():
    """Clear all objects, meshes, materials, lights, and cameras for a clean build."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ensure_collection(name):
    """Return or create a top-level collection."""
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def make_pbr_material(name, rgba, metallic=0.5, roughness=0.4, emission_rgba=None, emission_strength=0.0):
    """Create a lightweight Principled BSDF material without embedded image textures."""
    existing = bpy.data.materials.get(name)
    if existing is not None:
        return existing
    mat = bpy.data.materials.new(name=name)
    if not getattr(mat, "use_nodes", True):
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission_rgba is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission_rgba
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_standard_palette():
    """Return shared industrial material dictionary aligned with scene3d.js mapping."""
    return {
        "slate": make_pbr_material("Mat_ApiSlate", (0.16, 0.28, 0.40, 1.0), metallic=0.45, roughness=0.35),
        "stainless": make_pbr_material("Mat_Stainless", (0.76, 0.81, 0.86, 1.0), metallic=0.88, roughness=0.28),
        "pipe_oil": make_pbr_material("Mat_PipeOil", (0.62, 0.34, 0.10, 1.0), metallic=0.55, roughness=0.34),
        "pipe_gas": make_pbr_material("Mat_PipeGas", (0.88, 0.70, 0.10, 1.0), metallic=0.42, roughness=0.34),
        "pipe_water": make_pbr_material("Mat_PipeWater", (0.06, 0.52, 0.46, 1.0), metallic=0.42, roughness=0.34),
        "pipe_relief": make_pbr_material("Mat_PipeRelief", (0.76, 0.16, 0.14, 1.0), metallic=0.40, roughness=0.34),
        "valve_red": make_pbr_material("Mat_ValveRed", (0.76, 0.12, 0.12, 1.0), metallic=0.35, roughness=0.32),
        "brass": make_pbr_material("Mat_Brass", (0.85, 0.54, 0.08, 1.0), metallic=0.86, roughness=0.24),
        "dark_steel": make_pbr_material("Mat_DarkSteel", (0.12, 0.16, 0.22, 1.0), metallic=0.72, roughness=0.44),
        "concrete": make_pbr_material("Mat_Concrete", (0.28, 0.33, 0.40, 1.0), metallic=0.05, roughness=0.86),
        "safety_yellow": make_pbr_material("Mat_SafetyYellow", (0.94, 0.66, 0.06, 1.0), metallic=0.18, roughness=0.38),
        "ceramic": make_pbr_material("Mat_GaugeDial", (0.92, 0.94, 0.96, 1.0), metallic=0.05, roughness=0.22),
        "needle": make_pbr_material("Mat_GaugeNeedle", (0.90, 0.16, 0.16, 1.0), metallic=0.10, roughness=0.28),
        "copper": make_pbr_material("Mat_Copper", (0.70, 0.33, 0.08, 1.0), metallic=0.84, roughness=0.28),
        "sep_back": make_pbr_material("Mat_SepBack", (0.11, 0.17, 0.24, 1.0), metallic=0.62, roughness=0.52),
        "demister": make_pbr_material("Mat_DemisterMesh", (0.72, 0.78, 0.85, 1.0), metallic=0.86, roughness=0.34),
        "burner": make_pbr_material(
            "Mat_Burner", (0.95, 0.45, 0.10, 1.0), metallic=0.2, roughness=0.3,
            emission_rgba=(0.95, 0.35, 0.05, 1.0), emission_strength=1.5
        ),
    }


def _link_obj(obj, collection=None, parent=None):
    target_col = collection if collection is not None else bpy.context.scene.collection
    target_col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def _add_box_uvs(bm, scale=0.5):
    """Assign seam-free continuous cylindrical/planar UVs so normal/roughness maps sample with zero vertex splitting."""
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            loop[uv_layer].uv = ((co.x + co.y) * scale, co.z * scale)


def _finalize_bmesh(bm, name, mat=None, location=(0, 0, 0), rotation=(0, 0, 0), smooth=True, collection=None, parent=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _add_box_uvs(bm)
    if smooth:
        sharp_edges = [
            e for e in bm.edges
            if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(38.0)
        ]
        if sharp_edges:
            bmesh.ops.split_edges(bm, edges=sharp_edges)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(location)
    obj.rotation_euler = Euler(rotation, "XYZ")
    if mat is not None:
        obj.data.materials.append(mat)
    return _link_obj(obj, collection=collection, parent=parent)


def add_cylinder(name, radius, height, segments=20, mat=None, location=(0, 0, 0), rotation=(0, 0, 0),
                 radius2=None, cap_ends=True, smooth=True, collection=None, parent=None):
    bm = bmesh.new()
    r2 = radius if radius2 is None else radius2
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=r2,
        depth=height,
    )
    return _finalize_bmesh(bm, name, mat, location, rotation, smooth, collection, parent)


def add_box(name, size, mat=None, location=(0, 0, 0), rotation=(0, 0, 0), bevel=0.0, collection=None, parent=None):
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect="EDGES")
    return _finalize_bmesh(bm, name, mat, location, rotation, smooth=False, collection=collection, parent=parent)


def add_torus(name, major_r, minor_r, major_seg=24, minor_seg=10, mat=None,
              location=(0, 0, 0), rotation=(0, 0, 0), collection=None, parent=None):
    bm = bmesh.new()
    verts_grid = []
    for i in range(major_seg):
        theta = (i / major_seg) * math.tau
        cx, cy = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(minor_seg):
            phi = (j / minor_seg) * math.tau
            r = major_r + minor_r * math.cos(phi)
            z = minor_r * math.sin(phi)
            ring.append(bm.verts.new((r * cx, r * cy, z)))
        verts_grid.append(ring)
    for i in range(major_seg):
        ni = (i + 1) % major_seg
        for j in range(minor_seg):
            nj = (j + 1) % minor_seg
            bm.faces.new((verts_grid[i][j], verts_grid[ni][j], verts_grid[ni][nj], verts_grid[i][nj]))
    return _finalize_bmesh(bm, name, mat, location, rotation, smooth=True, collection=collection, parent=parent)


def add_flange_with_bolts(name, radius, thickness, bolt_count=6, mat_flange=None, mat_bolt=None,
                          location=(0, 0, 0), rotation=(0, 0, 0), collection=None, parent=None):
    """Create a flanged collar plus single merged bolt-circle mesh to keep draw calls low."""
    fl = add_cylinder(
        name, radius, thickness, segments=14, mat=mat_flange,
        location=location, rotation=rotation, smooth=True, collection=collection, parent=parent
    )
    if bolt_count > 0 and mat_bolt is not None:
        bm = bmesh.new()
        bolt_r = radius * 0.78
        bolt_rad = max(0.018, radius * 0.085)
        bolt_h = thickness * 1.45
        for k in range(bolt_count):
            ang = (k / bolt_count) * math.tau
            x = bolt_r * math.cos(ang)
            y = bolt_r * math.sin(ang)
            mat_xf = Matrix.Translation((x, y, 0.0))
            bmesh.ops.create_cone(
                bm, cap_ends=True, cap_tris=False, segments=6,
                radius1=bolt_rad, radius2=bolt_rad, depth=bolt_h, matrix=mat_xf
            )
        _finalize_bmesh(
            bm, f"{name}_Bolts", mat=mat_bolt, location=location, rotation=rotation,
            smooth=False, collection=collection, parent=parent
        )
    return fl


def add_handwheel(name, wheel_r, tube_r, spoke_count=5, mat_rim=None, mat_hub=None,
                  location=(0, 0, 0), rotation=(0, 0, 0), major_seg=14, minor_seg=6,
                  bake_front_xz=False, collection=None, parent=None):
    """Create a spoked handwheel centered at local (0, 0, 0). When bake_front_xz=True, builds in X-Z plane with 0 Euler."""
    bm_rim = bmesh.new()
    grid = []
    for i in range(major_seg):
        th = (i / major_seg) * math.tau
        cx, cy = math.cos(th), math.sin(th)
        ring = []
        for j in range(minor_seg):
            ph = (j / minor_seg) * math.tau
            rr = wheel_r + tube_r * math.cos(ph)
            zz = tube_r * math.sin(ph)
            ring.append(bm_rim.verts.new((rr * cx, rr * cy, zz)))
        grid.append(ring)
    for i in range(major_seg):
        ni = (i + 1) % major_seg
        for j in range(minor_seg):
            nj = (j + 1) % minor_seg
            bm_rim.faces.new((grid[i][j], grid[ni][j], grid[ni][nj], grid[i][nj]))
    if bake_front_xz:
        bm_rim.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
    wheel = _finalize_bmesh(bm_rim, name, mat=mat_rim, location=location,
                            rotation=(0, 0, 0) if bake_front_xz else rotation,
                            smooth=True, collection=collection, parent=parent)

    # Spokes + hub as child mesh so spinning `wheel` spins everything cleanly
    bm_sp = bmesh.new()
    bmesh.ops.create_cone(bm_sp, cap_ends=True, cap_tris=False, segments=12,
                          radius1=tube_r * 1.9, radius2=tube_r * 1.7, depth=tube_r * 2.8)
    for k in range(spoke_count):
        ang = (k / spoke_count) * math.tau
        spoke_m = (
            Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Translation((0.0, wheel_r * 0.5, 0.0))
            @ Matrix.Rotation(math.pi / 2, 4, "X")
        )
        bmesh.ops.create_cone(
            bm_sp, cap_ends=False, cap_tris=False, segments=6,
            radius1=tube_r * 0.55, radius2=tube_r * 0.45, depth=wheel_r * 0.92,
            matrix=spoke_m
        )
    if bake_front_xz:
        bm_sp.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
    _finalize_bmesh(bm_sp, f"{name}_Spokes", mat=mat_hub or mat_rim,
                    location=(0, 0, 0), rotation=(0, 0, 0), smooth=True, collection=collection, parent=wheel)
    return wheel


def add_analog_gauge(name_prefix, needle_name, radius, mat_bezel, mat_dial, mat_needle,
                     location=(0, 0, 0), facing_minus_y=True, collection=None, parent=None):
    """Create a Bourdon-tube analog pressure gauge facing -Y (front camera in Three.js +Z) with centered [0..1] dial UVs."""
    rot = (math.pi / 2, 0.0, 0.0) if facing_minus_y else (0.0, 0.0, 0.0)
    bezel = add_cylinder(f"{name_prefix}_Bezel", radius, radius * 0.38, segments=20,
                         mat=mat_bezel, location=location, rotation=rot, collection=collection, parent=parent)

    # Dedicated flat circular dial disc with centered [0..1] UVs so high-contrast CanvasTexture dials align cleanly
    dial_r = radius * 0.86
    dial_off = (0.0, -radius * 0.20, 0.0) if facing_minus_y else (0.0, 0.0, radius * 0.20)
    bm_dial = bmesh.new()
    seg_d = 24
    center_v = bm_dial.verts.new((0.0, 0.0, 0.0))
    ring_v = []
    for i in range(seg_d):
        th = (i / seg_d) * math.tau
        if facing_minus_y:
            ring_v.append(bm_dial.verts.new((dial_r * math.cos(th), 0.0, dial_r * math.sin(th))))
        else:
            ring_v.append(bm_dial.verts.new((dial_r * math.cos(th), dial_r * math.sin(th), 0.0)))
    for i in range(seg_d):
        ni = (i + 1) % seg_d
        bm_dial.faces.new((center_v, ring_v[i], ring_v[ni]))
    uv_layer = bm_dial.loops.layers.uv.verify()
    for face in bm_dial.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = 0.5 + (co.x / (2.0 * dial_r))
            v = 0.5 + ((co.z if facing_minus_y else co.y) / (2.0 * dial_r))
            loop[uv_layer].uv = (u, v)
    dial_mesh = bpy.data.meshes.new(f"{name_prefix}_Dial")
    bm_dial.to_mesh(dial_mesh)
    bm_dial.free()
    dial_obj = bpy.data.objects.new(f"{name_prefix}_Dial", dial_mesh)
    dial_obj.location = Vector((location[0] + dial_off[0], location[1] + dial_off[1], location[2] + dial_off[2]))
    if mat_dial is not None:
        dial_obj.data.materials.append(mat_dial)
    _link_obj(dial_obj, collection=collection, parent=parent)

    # Needle pivoted strictly at dial center (pointing +Z up in Blender -> +Y up in Three.js, rotating around Z in Three.js)
    n_off = (0.0, -radius * 0.25, 0.0) if facing_minus_y else (0.0, 0.0, radius * 0.25)
    bm = bmesh.new()
    # Build tapered needle in X-Z plane with tail at -Z and tip at +Z so pivot is at (0,0,0)
    w_base = radius * 0.08
    t_half = radius * 0.03
    verts = [
        bm.verts.new((-w_base, -t_half, -radius * 0.14)),
        bm.verts.new((w_base, -t_half, -radius * 0.14)),
        bm.verts.new((w_base * 0.35, -t_half, radius * 0.68)),
        bm.verts.new((-w_base * 0.35, -t_half, radius * 0.68)),
        bm.verts.new((-w_base, t_half, -radius * 0.14)),
        bm.verts.new((w_base, t_half, -radius * 0.14)),
        bm.verts.new((w_base * 0.35, t_half, radius * 0.68)),
        bm.verts.new((-w_base * 0.35, t_half, radius * 0.68)),
    ]
    faces = [
        (0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1),
        (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0),
    ]
    for f in faces:
        bm.faces.new([verts[idx] for idx in f])
    # Center pin cap
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=10,
        radius1=radius * 0.11, radius2=radius * 0.11, depth=radius * 0.08,
        matrix=Matrix.Rotation(math.pi / 2, 4, "X")
    )
    needle = _finalize_bmesh(
        bm, needle_name, mat=mat_needle,
        location=(location[0] + n_off[0], location[1] + n_off[1], location[2] + n_off[2]),
        rotation=(0.0, 0.0, 0.0), smooth=False, collection=collection, parent=parent
    )
    return bezel, needle


def add_dished_head(name, radius, depth, segments=18, rings=4, mat=None,
                    location=(0, 0, 0), rotation=(0, 0, 0), collection=None, parent=None):
    """Create a half-ellipsoid torispherical pressure vessel dished head (+Z dome in local space)."""
    bm = bmesh.new()
    ring_verts = []
    for r_idx in range(rings):
        phi = (r_idx / rings) * (math.pi * 0.5)
        rr = radius * math.cos(phi)
        zz = depth * math.sin(phi)
        row = []
        for s in range(segments):
            th = (s / segments) * math.tau
            row.append(bm.verts.new((rr * math.cos(th), rr * math.sin(th), zz)))
        ring_verts.append(row)
    apex = bm.verts.new((0.0, 0.0, depth))
    for r_idx in range(rings - 1):
        for s in range(segments):
            ns = (s + 1) % segments
            bm.faces.new((ring_verts[r_idx][s], ring_verts[r_idx][ns], ring_verts[r_idx + 1][ns], ring_verts[r_idx + 1][s]))
    top_row = ring_verts[-1]
    for s in range(segments):
        ns = (s + 1) % segments
        bm.faces.new((top_row[s], top_row[ns], apex))
    # Flat back close cap
    bm.faces.new(list(reversed(ring_verts[0])))
    return _finalize_bmesh(bm, name, mat=mat, location=location, rotation=rotation, smooth=True, collection=collection, parent=parent)


def add_arc_shell(name, radius, length, start_alpha, end_alpha, segments=18, thickness=0.045,
                  horizontal_x=True, mat=None, location=(0, 0, 0), collection=None, parent=None):
    """Create a thick-walled open cylindrical shell arc so cutaways have solid depth and zero z-fighting."""
    bm = bmesh.new()
    r_in = radius
    r_out = radius + thickness
    arcs = []
    for i in range(segments + 1):
        a = start_alpha + (end_alpha - start_alpha) * (i / segments)
        if horizontal_x:
            # Blender Y-Z plane: a=0 is -Y (front), +pi/2 is +Z (top), pi is +Y (back), 1.5pi is -Z (bottom)
            y_i, z_i = -r_in * math.cos(a), r_in * math.sin(a)
            y_o, z_o = -r_out * math.cos(a), r_out * math.sin(a)
            p_in_0 = bm.verts.new((-length * 0.5, y_i, z_i))
            p_in_1 = bm.verts.new((length * 0.5, y_i, z_i))
            p_out_0 = bm.verts.new((-length * 0.5, y_o, z_o))
            p_out_1 = bm.verts.new((length * 0.5, y_o, z_o))
        else:
            # Vertical tank around Z (0..length): a=0 is -Y (front), +pi/2 is +X (right)
            x_i, y_i = r_in * math.sin(a), -r_in * math.cos(a)
            x_o, y_o = r_out * math.sin(a), -r_out * math.cos(a)
            p_in_0 = bm.verts.new((x_i, y_i, 0.0))
            p_in_1 = bm.verts.new((x_i, y_i, length))
            p_out_0 = bm.verts.new((x_o, y_o, 0.0))
            p_out_1 = bm.verts.new((x_o, y_o, length))
        arcs.append((p_in_0, p_in_1, p_out_0, p_out_1))

    for i in range(segments):
        a0, a1 = arcs[i], arcs[i + 1]
        bm.faces.new((a0[2], a0[3], a1[3], a1[2]))  # outer wall
        bm.faces.new((a1[0], a1[1], a0[1], a0[0]))  # inner wall
        bm.faces.new((a0[0], a0[2], a1[2], a1[0]))  # end 0 rim
        bm.faces.new((a1[1], a1[3], a0[3], a0[1]))  # end 1 rim
    # Close cut faces
    f0, f1 = arcs[0], arcs[-1]
    bm.faces.new((f0[0], f0[1], f0[3], f0[2]))
    bm.faces.new((f1[2], f1[3], f1[1], f1[0]))
    return _finalize_bmesh(bm, name, mat=mat, location=location, rotation=(0, 0, 0), smooth=True, collection=collection, parent=parent)


def add_caged_ladder(name, height, width=0.36, hoop_count=3, mat_rail=None, mat_cage=None,
                     location=(0, 0, 0), rotation=(0, 0, 0), collection=None, parent=None):
    """Create a compact industrial vertical ladder with safety cage hoops."""
    bm = bmesh.new()
    half_w = width * 0.5
    for sx in (-half_w, half_w):
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.022, radius2=0.022,
            depth=height, matrix=Matrix.Translation((sx, 0.0, height * 0.5))
        )
    rung_n = max(3, int(height / 0.34))
    for i in range(rung_n):
        rz = 0.22 + i * ((height - 0.32) / max(1, rung_n - 1))
        m_rung = Matrix.Translation((0.0, 0.0, rz)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.014, radius2=0.014,
            depth=width, matrix=m_rung
        )
    lad = _finalize_bmesh(bm, name, mat=mat_rail, location=location, rotation=rotation, smooth=False, collection=collection, parent=parent)

    if hoop_count > 0 and height > 1.2:
        bm_c = bmesh.new()
        cage_r = width * 0.85
        for h in range(hoop_count):
            hz = height * 0.45 + h * ((height * 0.50) / max(1, hoop_count - 1))
            pts = []
            for s in range(8):
                ang = -math.pi * 0.1 + (math.pi * 1.2) * (s / 7.0)
                pts.append(Vector((cage_r * math.cos(ang), -cage_r * math.sin(ang) - 0.12, hz)))
            for s in range(len(pts) - 1):
                p0, p1 = pts[s], pts[s + 1]
                mid = (p0 + p1) * 0.5
                seg_v = p1 - p0
                q = seg_v.to_track_quat("Z", "Y").to_matrix().to_4x4()
                bmesh.ops.create_cone(
                    bm_c, cap_ends=False, cap_tris=False, segments=5, radius1=0.012, radius2=0.012,
                    depth=seg_v.length, matrix=Matrix.Translation(mid) @ q
                )
        _finalize_bmesh(bm_c, f"{name}_Cage", mat=mat_cage or mat_rail, location=location, rotation=rotation,
                        smooth=False, collection=collection, parent=parent)
    return lad


def add_pipe_run(name, points, radius, segments=10, mat=None, collection=None, parent=None):
    """Create a multi-segment rigid process pipe run with elbow spheres as one compact mesh."""
    bm = bmesh.new()
    vecs = [Vector(p) for p in points]
    for i in range(len(vecs) - 1):
        p0, p1 = vecs[i], vecs[i + 1]
        dv = p1 - p0
        if dv.length < 1e-4:
            continue
        mid = (p0 + p1) * 0.5
        q = dv.to_track_quat("Z", "Y").to_matrix().to_4x4()
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=segments, radius1=radius, radius2=radius,
            depth=dv.length, matrix=Matrix.Translation(mid) @ q
        )
        if 0 < i < len(vecs) - 1:
            bmesh.ops.create_icosphere(
                bm, subdivisions=1, radius=radius * 1.04, matrix=Matrix.Translation(p0)
            )
    return _finalize_bmesh(bm, name, mat=mat, location=(0, 0, 0), rotation=(0, 0, 0), smooth=True, collection=collection, parent=parent)


def add_psv_valve(name, scale=1.0, mat_body=None, mat_cap=None, location=(0, 0, 0), collection=None, parent=None):
    """Create an angled API 520 pressure safety relief valve."""
    add_cylinder(f"{name}_Bonnet", 0.075 * scale, 0.36 * scale, segments=10, mat=mat_body,
                 location=(location[0], location[1], location[2] + 0.18 * scale), collection=collection, parent=parent)
    add_cylinder(f"{name}_Cap", 0.085 * scale, 0.11 * scale, segments=10, mat=mat_cap or mat_body,
                 location=(location[0], location[1], location[2] + 0.38 * scale), collection=collection, parent=parent)
    add_cylinder(f"{name}_Horn", 0.055 * scale, 0.22 * scale, segments=8, mat=mat_cap or mat_body,
                 location=(location[0] + 0.11 * scale, location[1], location[2] + 0.16 * scale),
                 rotation=(0.0, math.pi / 2, 0.0), collection=collection, parent=parent)


def merge_static_by_material(root_obj, keep_names, collection=None):
    """Combine static meshes sharing the same material under root_obj to slash GLB size and WebGL draw calls."""
    target_col = collection if collection is not None else bpy.context.scene.collection
    keep_set = set(keep_names)

    # Identify protected objects (any object in keep_set or whose ancestor is in keep_set)
    def is_protected(obj):
        cur = obj
        while cur is not None and cur != root_obj:
            if cur.name in keep_set:
                return True
            cur = cur.parent
        return False

    bpy.context.view_layer.update()
    root_inv = root_obj.matrix_world.inverted()
    buckets = {}
    to_remove = []

    for obj in list(root_obj.children_recursive):
        if obj.type != "MESH" or is_protected(obj):
            continue
        mat = obj.data.materials[0] if obj.data.materials else None
        key = mat.name if mat else "__NONE__"
        buckets.setdefault(key, (mat, []))[1].append(obj)
        to_remove.append(obj)

    for key, (mat, objs) in buckets.items():
        if len(objs) <= 1:
            to_remove = [o for o in to_remove if o not in objs]
            continue
        bm_all = bmesh.new()
        for o in objs:
            bm_tmp = bmesh.new()
            bm_tmp.from_mesh(o.data)
            rel_mat = root_inv @ o.matrix_world
            bm_tmp.transform(rel_mat)
            # Copy via temp mesh to preserve split edges & smooth flags
            tmp_mesh = bpy.data.meshes.new("_tmp_merge")
            bm_tmp.to_mesh(tmp_mesh)
            bm_tmp.free()
            bm_all.from_mesh(tmp_mesh)
            bpy.data.meshes.remove(tmp_mesh)

        merged_mesh = bpy.data.meshes.new(f"Static_{key}")
        bm_all.to_mesh(merged_mesh)
        bm_all.free()
        merged_obj = bpy.data.objects.new(f"Static_{key}", merged_mesh)
        if mat is not None:
            merged_obj.data.materials.append(mat)
        target_col.objects.link(merged_obj)
        merged_obj.parent = root_obj

    for o in to_remove:
        mesh_data = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if mesh_data and mesh_data.users == 0:
            bpy.data.meshes.remove(mesh_data)


def export_glb(root_obj, filepath, max_kb=250):
    """Select hierarchy under root_obj and export clean Y-up GLB without embedded textures."""
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")

    def select_tree(obj):
        obj.select_set(True)
        for ch in obj.children:
            select_tree(ch)

    select_tree(root_obj)
    bpy.context.view_layer.objects.active = root_obj

    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_image_format="NONE",
        export_texcoords=True,
        export_normals=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_draco_mesh_compression_enable=False,
    )
    size_bytes = os.path.getsize(filepath)
    size_kb = size_bytes / 1024.0
    print(f"[GLB] Exported {filepath} ({size_kb:.1f} KB)")
    if size_kb > max_kb:
        raise RuntimeError(f"GLB {filepath} exceeded {max_kb} KB budget ({size_kb:.1f} KB)")
    return size_bytes


def render_png_preview(png_path, target_center=(0.4, 0.0, 1.8), cam_pos=(3.2, -4.6, 2.8), res_x=960, res_y=720):
    """Render a quick PNG-only studio inspection shot via EEVEE."""
    os.makedirs(os.path.dirname(png_path), exist_ok=True)
    scene = bpy.context.scene
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 16
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = png_path

    if scene.world is None:
        scene.world = bpy.data.worlds.new("PreviewWorld")
    world = scene.world
    if not getattr(world, "use_nodes", True):
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.04, 0.06, 0.09, 1.0)
        bg.inputs["Strength"].default_value = 1.1

    # Key, rim, and fill lights
    for lname, ltype, energy, loc, rot in [
        ("PrevKey", "AREA", 240.0, (4.0, -5.0, 5.5), (0.85, 0.15, 0.65)),
        ("PrevRim", "AREA", 180.0, (-4.0, 4.5, 4.2), (1.05, 0.0, -2.45)),
        ("PrevFill", "SUN", 1.8, (0.0, 0.0, 8.0), (0.6, -0.4, 0.4)),
    ]:
        ldata = bpy.data.lights.new(name=lname, type=ltype)
        ldata.energy = energy
        if hasattr(ldata, "size"):
            ldata.size = 3.5
        lobj = bpy.data.objects.new(lname, ldata)
        lobj.location = Vector(loc)
        lobj.rotation_euler = Euler(rot, "XYZ")
        scene.collection.objects.link(lobj)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 42.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    cam_obj.location = Vector(cam_pos)
    direction = Vector(target_center) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    bpy.ops.render.render(write_still=True)
    print(f"[PNG] Rendered preview {png_path}")
