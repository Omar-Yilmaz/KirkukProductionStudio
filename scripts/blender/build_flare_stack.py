"""Build Elevated Derrick-Mast Flare Stack + KO Drum + Guy-Wires -> wwwroot/models/flare_stack.glb."""

import math
import os
import sys
import bmesh
import bpy
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from _common import (
    _finalize_bmesh,
    add_box,
    add_cylinder,
    add_dished_head,
    add_flange_with_bolts,
    add_pipe_run,
    ensure_collection,
    export_glb,
    make_standard_palette,
    merge_static_by_material,
    render_png_preview,
    reset_scene,
)


def build_flare_stack():
    reset_scene()
    col = ensure_collection("FlareStack")
    m = make_standard_palette()

    root = bpy.data.objects.new("FlareStackRoot", None)
    col.objects.link(root)

    # 1. Flare Knockout (KO) Drum on concrete saddles (x_local = -2.2)
    kx = -2.20
    add_box("KO_Plinth", (2.40, 1.60, 0.20), mat=m["concrete"], location=(kx, 0.0, 0.10), collection=col, parent=root)
    add_cylinder("KO_Drum", 0.56, 1.95, segments=16, mat=m["slate"],
                 location=(kx, 0.0, 1.00), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    for sign in (-1.0, 1.0):
        add_dished_head(f"KO_Head_{sign}", 0.56, 0.28, segments=14, rings=3, mat=m["slate"],
                        location=(kx + sign * 0.975, 0.0, 1.00),
                        rotation=(0.0, sign * math.pi * 0.5, 0.0), collection=col, parent=root)
    for sx in (-0.60, 0.60):
        add_box(f"KO_Saddle_{sx}", (0.20, 0.90, 0.65), mat=m["dark_steel"],
                location=(kx + sx, 0.0, 0.52), collection=col, parent=root)

    # Relief Inlet Flange from Gas Scrubber/VRU
    add_flange_with_bolts("KO_Inlet_Flange", 0.20, 0.05, bolt_count=6, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                          location=(kx - 1.28, 0.0, 1.00), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # 2. Flare Stack Base Plinth & Tapered Stack Barrel + Molecular Seal Drum
    add_box("Flare_Base_Plinth", (1.60, 1.60, 0.26), mat=m["concrete"], location=(0.0, 0.0, 0.13), collection=col, parent=root)
    add_cylinder("Flare_Base_Barrel", 0.28, 5.20, segments=14, radius2=0.22, mat=m["dark_steel"],
                 location=(0.0, 0.0, 2.86), collection=col, parent=root)
    add_cylinder("Flare_Molecular_Seal", 0.38, 0.85, segments=14, mat=m["stainless"],
                 location=(0.0, 0.0, 5.65), collection=col, parent=root)
    add_cylinder("Flare_Upper_Barrel", 0.20, 4.75, segments=14, radius2=0.16, mat=m["dark_steel"],
                 location=(0.0, 0.0, 8.40), collection=col, parent=root)
    add_cylinder("Flare_Burner_Shroud", 0.26, 0.65, segments=14, radius2=0.28, mat=m["pipe_relief"],
                 location=(0.0, 0.0, 10.95), collection=col, parent=root)

    # Named Flare_Tip empty at burner mouth (z_bl = 11.28 -> Three.js Y = 11.28)
    flare_tip = bpy.data.objects.new("Flare_Tip", None)
    flare_tip.location = (0.0, 0.0, 11.28)
    col.objects.link(flare_tip)
    flare_tip.parent = root

    # 3. 3-Leg Structural Lattice Derrick Frame (z = 0.26 .. 8.2) & 3 Guy-Wires + Concrete Deadmen
    bm_mast = bmesh.new()
    leg_r_bot, leg_r_top, mast_h = 0.68, 0.34, 8.00
    legs_pts = []
    for k in range(3):
        ang = math.radians(30 + k * 120)
        p_bot = Vector((leg_r_bot * math.cos(ang), leg_r_bot * math.sin(ang), 0.26))
        p_top = Vector((leg_r_top * math.cos(ang), leg_r_top * math.sin(ang), mast_h))
        legs_pts.append((p_bot, p_top))
        dv = p_top - p_bot
        q = dv.to_track_quat("Z", "Y").to_matrix().to_4x4()
        bmesh.ops.create_cone(
            bm_mast, cap_ends=True, cap_tris=False, segments=6, radius1=0.045, radius2=0.038,
            depth=dv.length, matrix=Matrix.Translation((p_bot + p_top) * 0.5) @ q
        )
    # Cross-braces every 1.55m
    levels = 5
    for lv in range(levels):
        f0 = lv / levels
        f1 = (lv + 1) / levels
        for k in range(3):
            nk = (k + 1) % 3
            a0 = legs_pts[k][0].lerp(legs_pts[k][1], f0)
            b0 = legs_pts[nk][0].lerp(legs_pts[nk][1], f0)
            b1 = legs_pts[nk][0].lerp(legs_pts[nk][1], f1)
            for p_s, p_e in ((a0, b0), (a0, b1)):
                dv = p_e - p_s
                q = dv.to_track_quat("Z", "Y").to_matrix().to_4x4()
                bmesh.ops.create_cone(
                    bm_mast, cap_ends=False, cap_tris=False, segments=5, radius1=0.022, radius2=0.022,
                    depth=dv.length, matrix=Matrix.Translation((p_s + p_e) * 0.5) @ q
                )
    _finalize_bmesh(bm_mast, "Flare_Derrick_Mast", mat=m["safety_yellow"], smooth=False, collection=col, parent=root)

    # 3 Guy-wires & concrete anchor deadmen
    bm_wire = bmesh.new()
    anchors = [(-2.25, -2.05), (2.25, -2.05), (0.0, 2.35)]
    for ax, ay in anchors:
        add_box(f"Anchor_{ax}_{ay}", (0.48, 0.48, 0.28), mat=m["concrete"], location=(ax, ay, 0.14), collection=col, parent=root)
        p_a = Vector((ax, ay, 0.26))
        for tier_z, tier_r in ((5.8, 0.28), (9.2, 0.19)):
            ang = math.atan2(ay, ax)
            p_t = Vector((tier_r * math.cos(ang), tier_r * math.sin(ang), tier_z))
            dv = p_t - p_a
            q = dv.to_track_quat("Z", "Y").to_matrix().to_4x4()
            bmesh.ops.create_cone(
                bm_wire, cap_ends=False, cap_tris=False, segments=5, radius1=0.015, radius2=0.015,
                depth=dv.length, matrix=Matrix.Translation((p_a + p_t) * 0.5) @ q
            )
    _finalize_bmesh(bm_wire, "Flare_Guy_Wires", mat=m["stainless"], smooth=False, collection=col, parent=root)

    # KO Drum Overhead Gas Pipe into Flare Stack
    add_pipe_run("KO_To_Stack", [(kx + 0.25, 0.0, 1.54), (kx + 0.25, 0.0, 2.15), (-0.25, 0.0, 2.15)],
                 0.12, segments=10, mat=m["pipe_relief"], collection=col, parent=root)

    merge_static_by_material(root, ["Flare_Tip"], collection=col)

    repo_root = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
    glb_out = os.path.join(repo_root, "src", "KirkukProductionStudio.App", "wwwroot", "models", "flare_stack.glb")
    png_out = os.path.join(repo_root, "output", "blender_previews", "flare_stack_preview.png")

    export_glb(root, glb_out, max_kb=250)
    render_png_preview(png_out, target_center=(-0.6, 0.0, 5.2), cam_pos=(6.5, -13.0, 5.8), res_x=960, res_y=720)


if __name__ == "__main__":
    build_flare_stack()
