"""Build modular API 12J 3-Phase Separator cutaway assembly -> wwwroot/models/separator_stage.glb."""

import math
import os
import sys
import bmesh
import bpy
from mathutils import Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from _common import (
    _finalize_bmesh,
    add_analog_gauge,
    add_arc_shell,
    add_box,
    add_caged_ladder,
    add_cylinder,
    add_dished_head,
    add_flange_with_bolts,
    add_psv_valve,
    add_torus,
    ensure_collection,
    export_glb,
    make_standard_palette,
    merge_static_by_material,
    render_png_preview,
    reset_scene,
)


def _add_conformed_weir(name, x_pos, r_in, z_crest, thickness, mat, col, parent):
    """Build a solid vertical oil weir conformed flush to the cylindrical shell bottom and cutaway front rim."""
    bm = bmesh.new()
    segs = 18
    # Arc from cutaway front lip (a = -0.43pi) through bottom (-0.5pi) up back wall to z_crest
    a_front = -math.pi * 0.43
    # Back wall intersection at z = z_crest: sin(a_back) = z_crest / r_in on back side (cos(a) > 0 => a in [-pi, -pi/2])
    z_clamped = max(-r_in * 0.90, min(r_in * 0.55, z_crest))
    a_back = -math.pi - math.asin(z_clamped / r_in)

    pts_2d = []
    for i in range(segs + 1):
        a = a_front + (a_back - a_front) * (i / segs)
        y = -r_in * math.cos(a)
        z = min(z_clamped, r_in * math.sin(a))
        pts_2d.append((y, z))
    # Close top chord straight across from back crest to front cutaway lip at z_clamped
    pts_2d.append((-r_in * math.cos(a_front), z_clamped))

    hx = thickness * 0.5
    front_v = [bm.verts.new((-hx, y, z)) for (y, z) in pts_2d]
    back_v = [bm.verts.new((hx, y, z)) for (y, z) in pts_2d]

    bm.faces.new(front_v)
    bm.faces.new(list(reversed(back_v)))
    n = len(pts_2d)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((front_v[i], back_v[i], back_v[ni], front_v[ni]))

    return _finalize_bmesh(bm, name, mat=mat, location=(x_pos, 0.0, 0.0), smooth=False, collection=col, parent=parent)


def _add_inlet_diverter(x_inlet, z_inlet, mat_plate, mat_brace, col, parent):
    """Build a curved half-pipe momentum-breaker inlet diverter directly facing Nozzle_Inlet_End."""
    # Short internal inlet stub entering left head
    add_cylinder("Inlet_Internal_Stub", 0.12, 0.24, segments=12, mat=mat_plate,
                 location=(x_inlet - 0.06, 0.0, z_inlet), rotation=(0.0, math.pi / 2, 0.0),
                 collection=col, parent=parent)

    # Vertical curved half-cylinder deflector hood (radius 0.24, height 0.72) facing -X incoming jet
    bm = bmesh.new()
    rad = 0.24
    thick = 0.032
    h_half = 0.36
    segs = 10
    arcs = []
    for i in range(segs + 1):
        th = -math.pi * 0.42 + (math.pi * 0.84) * (i / segs)
        # Concave side faces -X, convex shell bulges +X
        px_i = rad * (1.0 - math.cos(th)) * 0.75
        py_i = rad * math.sin(th)
        px_o = px_i + thick * math.cos(th)
        py_o = py_i + thick * math.sin(th)
        arcs.append((
            bm.verts.new((px_i, py_i, -h_half)),
            bm.verts.new((px_i, py_i, h_half)),
            bm.verts.new((px_o, py_o, -h_half)),
            bm.verts.new((px_o, py_o, h_half)),
        ))
    for i in range(segs):
        a0, a1 = arcs[i], arcs[i + 1]
        bm.faces.new((a0[2], a0[3], a1[3], a1[2]))
        bm.faces.new((a1[0], a1[1], a0[1], a0[0]))
        bm.faces.new((a0[0], a0[2], a1[2], a1[0]))
        bm.faces.new((a1[1], a1[3], a0[3], a0[1]))
    f0, f1 = arcs[0], arcs[-1]
    bm.faces.new((f0[0], f0[1], f0[3], f0[2]))
    bm.faces.new((f1[2], f1[3], f1[1], f1[0]))

    _finalize_bmesh(bm, "Inlet_Diverter_Baffle", mat=mat_plate,
                    location=(x_inlet + 0.16, 0.0, z_inlet), smooth=True, collection=col, parent=parent)

    # Top & bottom diverter support brackets to left dished head
    for bz in (-0.28, 0.28):
        add_box(f"Diverter_Brace_{bz:.2f}", (0.26, 0.05, 0.04), mat=mat_brace,
                location=(x_inlet + 0.06, 0.14, z_inlet + bz), collection=col, parent=parent)


def _add_demister_pad(center, size_xyz, mat_frame, mat_mesh, col, parent):
    """Build an open-window knitted wire-mesh mist extractor (demister pad) directly beneath the gas outlet nozzle."""
    cx, cy, cz = center
    sx, sy, sz = size_xyz
    bar = 0.026
    rim_h = 0.024

    # Slim top & bottom perimeter rim rails (open front side so the knitted wire mesh is directly visible)
    for z_rim in (cz - sz * 0.5, cz + sz * 0.5):
        add_box(f"Demister_RimF_{z_rim:.2f}", (sx, bar, rim_h), mat=mat_frame, location=(cx, cy - sy * 0.5, z_rim), collection=col, parent=parent)
        add_box(f"Demister_RimB_{z_rim:.2f}", (sx, bar, rim_h), mat=mat_frame, location=(cx, cy + sy * 0.5, z_rim), collection=col, parent=parent)
        add_box(f"Demister_RimL_{z_rim:.2f}", (bar, sy, rim_h), mat=mat_frame, location=(cx - sx * 0.5, cy, z_rim), collection=col, parent=parent)
        add_box(f"Demister_RimR_{z_rim:.2f}", (bar, sy, rim_h), mat=mat_frame, location=(cx + sx * 0.5, cy, z_rim), collection=col, parent=parent)
    for x_post in (cx - sx * 0.5, cx + sx * 0.5):
        for y_post in (cy - sy * 0.5, cy + sy * 0.5):
            add_box(f"Demister_Post_{x_post:.2f}_{y_post:.2f}", (bar, bar, sz), mat=mat_frame, location=(x_post, y_post, cz), collection=col, parent=parent)

    # Visible open-weave diagonal knitted wire-mesh grid
    bm = bmesh.new()
    wire = 0.011
    for ix in range(8):
        ux = -sx * 0.44 + (sx * 0.88) * (ix / 7.0)
        for z_off in (-sz * 0.30, 0.0, sz * 0.30):
            m_bar = Matrix.Translation((ux, 0.0, z_off)) @ Matrix.Diagonal((wire, sy * 0.96, wire, 1.0))
            bmesh.ops.create_cube(bm, size=1.0, matrix=m_bar)
    for iy in range(6):
        uy = -sy * 0.42 + (sy * 0.84) * (iy / 5.0)
        for z_off in (-sz * 0.20, sz * 0.20):
            m_bar = Matrix.Translation((0.0, uy, z_off)) @ Matrix.Diagonal((sx * 0.96, wire, wire, 1.0))
            bmesh.ops.create_cube(bm, size=1.0, matrix=m_bar)
    for d in range(-4, 5):
        ox = d * (sx * 0.095)
        for rot_s in (-0.65, 0.65):
            m_diag = Matrix.Translation((ox, 0.0, 0.0)) @ Matrix.Rotation(rot_s, 4, "Y") @ Matrix.Diagonal((wire * 0.9, sy * 0.92, sz * 0.92, 1.0))
            bmesh.ops.create_cube(bm, size=1.0, matrix=m_diag)

    _finalize_bmesh(bm, "Demister_Wire_Mesh", mat=mat_mesh, location=(cx, cy, cz), smooth=False, collection=col, parent=parent)


def build_separator_stage():
    reset_scene()
    col = ensure_collection("SeparatorStage")
    m = make_standard_palette()

    root = bpy.data.objects.new("SeparatorStageRoot", None)
    col.objects.link(root)

    L = 2.60
    R = 0.94
    weir_x = L * 0.19  # +0.494 m
    weir_crest_z = -0.22  # ~38% of vessel diameter; water stays strictly below crest, oil overflows into right bucket

    # 1. Thick-walled cutaway back cradle (open front window -0.43pi .. +0.43pi toward Three.js +Z)
    add_arc_shell(
        "Sep_Cutaway_Shell", radius=R + 0.015, length=L,
        start_alpha=math.pi * 0.43, end_alpha=math.pi * 1.57,
        segments=20, thickness=0.045, horizontal_x=True,
        mat=m["sep_back"], location=(0, 0, 0), collection=col, parent=root
    )

    # Stainless cutaway frame trim rails top & bottom
    for a in (math.pi * 0.43, -math.pi * 0.43):
        ry = -(R + 0.035) * math.cos(a)
        rz = (R + 0.035) * math.sin(a)
        add_box("Cutaway_Trim", (L * 0.99, 0.06, 0.045), mat=m["stainless"],
                location=(0.0, ry, rz), collection=col, parent=root)

    # 2. Torispherical Dished Heads + Weld Rings (left -X & right +X)
    for sign in (-1.0, 1.0):
        add_dished_head(
            f"Head_{'L' if sign < 0 else 'R'}", radius=R + 0.05, depth=0.46,
            segments=20, rings=4, mat=m["slate"],
            location=(sign * (L * 0.5), 0.0, 0.0),
            rotation=(0.0, sign * math.pi * 0.5, 0.0),
            collection=col, parent=root
        )
        add_torus(
            f"Head_Weld_{'L' if sign < 0 else 'R'}", major_r=R + 0.055, minor_r=0.025,
            major_seg=20, minor_seg=6, mat=m["stainless"],
            location=(sign * (L * 0.5), 0.0, 0.0),
            rotation=(0.0, math.pi * 0.5, 0.0),
            collection=col, parent=root
        )

    # 3. Structural Steel Saddles & Anchor Plates (strictly clear of bottom Water/Oil outlet nozzles)
    for sx in (-L * 0.30, L * 0.24):
        add_box(f"Saddle_Web_{sx:.2f}", (0.18, R * 1.38, 0.41), mat=m["dark_steel"],
                location=(sx, 0.0, -1.16), collection=col, parent=root)
        add_box(f"Saddle_Foot_{sx:.2f}", (0.28, R * 1.54, 0.08), mat=m["dark_steel"],
                location=(sx, 0.0, -1.36), collection=col, parent=root)

    # 4. Top Gas Outlet Nozzle (above demister), Aux Nozzle, Inlet Nozzle, and Bottom Water/Oil Outlet Nozzles
    for nname, nx, nr, mat_n in [
        ("Nozzle_GasOut", L * 0.26, 0.13, m["pipe_gas"]),
        ("Nozzle_Aux", -L * 0.28, 0.10, m["stainless"]),
    ]:
        add_cylinder(nname, nr, 0.42, segments=12, mat=mat_n,
                     location=(nx, 0.0, R + 0.18), collection=col, parent=root)
        add_flange_with_bolts(f"{nname}_Fl", nr * 1.65, 0.06, bolt_count=6,
                              mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                              location=(nx, 0.0, R + 0.39), collection=col, parent=root)

    # Inlet nozzle entering left dished head
    add_cylinder("Nozzle_Inlet_End", 0.125, 0.34, segments=12, mat=m["pipe_oil"],
                 location=(-L * 0.5 - 0.44, 0.0, 0.12), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    add_flange_with_bolts("Nozzle_Inlet_Fl", 0.22, 0.06, bolt_count=6, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                          location=(-L * 0.5 - 0.58, 0.0, 0.12), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # Correct Bottom Nozzles: Water outlet BEFORE weir (x = +0.04), Oil outlet AFTER weir in oil bucket (x = +1.06)
    for bname, bx, bmat in [
        ("Nozzle_WaterOut", 0.04, m["pipe_water"]),
        ("Nozzle_OilOut", 1.06, m["pipe_oil"]),
    ]:
        add_cylinder(bname, 0.10, 0.36, segments=12, mat=bmat,
                     location=(bx, 0.0, -R - 0.21), collection=col, parent=root)
        add_flange_with_bolts(f"{bname}_Fl", 0.17, 0.055, bolt_count=6,
                              mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                              location=(bx, 0.0, -R - 0.38), collection=col, parent=root)

    add_psv_valve("Sep_PSV", scale=1.0, mat_body=m["valve_red"], mat_cap=m["pipe_relief"],
                  location=(-0.10, 0.16, R + 0.02), collection=col, parent=root)

    # 5. External Reflex Sight-Glass Level Bridle (mounted outside right dished head so cutaway stays 100% open)
    bx, by = L * 0.5 + 0.32, -0.42
    add_cylinder("Sight_Bridle", 0.036, R * 1.05, segments=10, mat=m["stainless"],
                 location=(bx, by, -0.10), collection=col, parent=root)
    for bz in (-0.48, 0.30):
        add_cylinder("Sight_Arm", 0.024, 0.26, segments=8, mat=m["brass"],
                     location=(bx - 0.12, by, bz), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # 6. Caged Side Access Ladder (rear shoulder)
    add_caged_ladder("Sep_Ladder", height=2.55, width=0.34, hoop_count=3,
                     mat_rail=m["safety_yellow"], mat_cage=m["safety_yellow"],
                     location=(L * 0.12, R + 0.22, -1.36), rotation=(0.0, 0.0, math.pi),
                     collection=col, parent=root)

    # 7. Petroleum-Engineering Accurate Internal Separation Hardware:
    #    (a) Curved Momentum-Breaker Inlet Diverter directly facing Nozzle_Inlet_End
    _add_inlet_diverter(-L * 0.5 + 0.04, 0.12, m["stainless"], m["dark_steel"], col, root)

    #    (b) Perforated-style vertical stilling slats anchored to back wall (calms inlet turbulence, zero mid-air squares)
    for sl_z in (-0.58, -0.38, -0.18):
        add_box(f"Calm_Slat_{sl_z:.2f}", (0.028, R * 0.78, 0.08), mat=m["dark_steel"],
                location=(-L * 0.34, 0.34, sl_z), collection=col, parent=root)

    #    (c) Conformed Solid Oil Weir at x = +0.494 blocking bottom water completely up to z_crest = -0.22
    _add_conformed_weir("Internal_Weir", weir_x, R * 0.99, weir_crest_z, 0.048, m["brass"], col, root)
    add_box("Weir_Crest_Lip", (0.062, R * 0.94, 0.028), mat=m["stainless"],
            location=(weir_x, 0.35, weir_crest_z), collection=col, parent=root)

    #    (d) Visible Open-Frame Wire-Mesh Mist Extractor (Demister Pad) directly under Nozzle_GasOut
    _add_demister_pad((L * 0.26, 0.12, R * 0.64), (0.64, R * 0.92, 0.14), m["stainless"], m["demister"], col, root)

    # 8. Front-mounted Live Bourdon Pressure Gauge (Gauge_Needle_Sep)
    add_cylinder("Gauge_Stand", 0.035, 0.42, segments=8, mat=m["brass"],
                 location=(-0.56, -0.52, R + 0.06), collection=col, parent=root)
    add_analog_gauge(
        "Sep_Gauge", "Gauge_Needle_Sep", 0.18,
        mat_bezel=m["brass"], mat_dial=m["ceramic"], mat_needle=m["needle"],
        location=(-0.56, -0.56, R + 0.30), facing_minus_y=True, collection=col, parent=root
    )

    merge_static_by_material(root, ["Gauge_Needle_Sep"], collection=col)

    repo_root = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
    glb_out = os.path.join(repo_root, "src", "KirkukProductionStudio.App", "wwwroot", "models", "separator_stage.glb")
    png_out = os.path.join(repo_root, "output", "blender_previews", "separator_stage_preview.png")

    export_glb(root, glb_out, max_kb=250)
    render_png_preview(png_out, target_center=(0.15, 0.0, -0.05), cam_pos=(1.6, -4.4, 0.95), res_x=960, res_y=720)


if __name__ == "__main__":
    build_separator_stage()
