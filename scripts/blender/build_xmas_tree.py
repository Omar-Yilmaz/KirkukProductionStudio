"""Build API 6A Christmas Tree + Adjustable Needle Choke assembly -> wwwroot/models/xmas_tree.glb."""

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
    add_box,
    add_cylinder,
    add_flange_with_bolts,
    add_handwheel,
    ensure_collection,
    export_glb,
    make_standard_palette,
    merge_static_by_material,
    render_png_preview,
    reset_scene,
)


def build_xmas_tree():
    reset_scene()
    col = ensure_collection("XmasTree")
    m = make_standard_palette()

    root = bpy.data.objects.new("XmasTreeRoot", None)
    col.objects.link(root)

    # 1. Wellhead concrete/steel cellar plinth & casing head spool (Z is Blender Up -> Three.js +Y)
    add_box("Wellhead_Plinth", (2.10, 1.90, 0.14), mat=m["concrete"], location=(0.35, 0.0, 0.07), bevel=0.0, collection=col, parent=root)
    add_box("Wellhead_BaseSkid", (1.30, 1.30, 0.08), mat=m["dark_steel"], location=(0.0, 0.0, 0.18), bevel=0.0, collection=col, parent=root)

    add_cylinder("Casing_Head_Spool", 0.44, 0.56, segments=16, mat=m["slate"], location=(0.0, 0.0, 0.50), radius2=0.38, collection=col, parent=root)
    add_flange_with_bolts("Casing_Head_Flange", 0.52, 0.10, bolt_count=8, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                          location=(0.0, 0.0, 0.80), collection=col, parent=root)

    # Side casing annulus wing valve (-X & +X small outlets on spool)
    add_cylinder("Annulus_Valve_Left", 0.075, 0.34, segments=12, mat=m["pipe_gas"],
                 location=(-0.50, 0.0, 0.52), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    add_handwheel("Annulus_Wheel_Left", 0.14, 0.024, spoke_count=4, mat_rim=m["valve_red"], mat_hub=m["stainless"],
                  location=(-0.69, 0.0, 0.52), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # 2. Tubing Head & Lower/Upper Master API 6A Gate Valves
    add_cylinder("Tubing_Mast_Lower", 0.25, 0.46, segments=18, mat=m["slate"], location=(0.0, 0.0, 1.06), collection=col, parent=root)

    for idx, z_val in enumerate((1.30, 1.72)):
        add_flange_with_bolts(f"Master_Flange_{idx}_Bot", 0.38, 0.07, bolt_count=6, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                              location=(0.0, 0.0, z_val - 0.16), collection=col, parent=root)
        add_box(f"Master_Gate_Body_{idx}", (0.56, 0.44, 0.30), mat=m["valve_red"], location=(0.0, 0.0, z_val), bevel=0.0, collection=col, parent=root)
        add_box(f"Master_Bonnet_{idx}", (0.34, 0.30, 0.20), mat=m["slate"], location=(0.40, 0.0, z_val), bevel=0.0, collection=col, parent=root)
        add_cylinder(f"Master_Stem_{idx}", 0.045, 0.30, segments=10, mat=m["stainless"],
                     location=(0.64, 0.0, z_val), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
        add_handwheel(f"Master_Handwheel_{idx}", 0.24, 0.032, spoke_count=5, mat_rim=m["valve_red"], mat_hub=m["stainless"],
                      location=(0.80, 0.0, z_val), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # 3. API 6A Flow Cross at z = 2.10 (matches flowline y = 2.10 in scene3d.js!)
    add_box("Flow_Cross_Block", (0.54, 0.46, 0.46), mat=m["slate"], location=(0.0, 0.0, 2.10), bevel=0.0, collection=col, parent=root)
    # Kill wing (-X blind flange + bleed valve)
    add_cylinder("Kill_Wing_Neck", 0.13, 0.36, segments=12, mat=m["pipe_oil"],
                 location=(-0.44, 0.0, 2.10), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    add_flange_with_bolts("Kill_Blind_Flange", 0.24, 0.07, bolt_count=6, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                          location=(-0.64, 0.0, 2.10), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # Production wing (+X wing valve -> needle choke ending cleanly at x = 1.78, z = 2.10)
    add_cylinder("Prod_Wing_Pipe", 0.135, 0.62, segments=12, mat=m["pipe_oil"],
                 location=(0.52, 0.0, 2.10), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    add_box("Wing_Valve_Body", (0.30, 0.32, 0.30), mat=m["valve_red"], location=(0.64, 0.0, 2.10), bevel=0.0, collection=col, parent=root)
    add_handwheel("Wing_Valve_Wheel", 0.17, 0.025, spoke_count=4, mat_rim=m["safety_yellow"], mat_hub=m["stainless"],
                  location=(0.64, -0.32, 2.10), rotation=(math.pi / 2, 0.0, 0.0), collection=col, parent=root)
    add_flange_with_bolts("Choke_Inlet_Flange", 0.25, 0.07, bolt_count=6, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                          location=(1.02, 0.0, 2.10), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # 4. Adjustable Needle Choke Body + Live Choke_Stem + Choke_Handwheel (centered at x=1.42, z=2.10)
    add_box("Choke_Body", (0.50, 0.48, 0.48), mat=m["brass"], location=(1.38, 0.0, 2.10), bevel=0.02, collection=col, parent=root)
    add_cylinder("Choke_Outlet_Spool", 0.13, 0.26, segments=12, mat=m["pipe_oil"],
                 location=(1.67, 0.0, 2.10), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    add_flange_with_bolts("Choke_Outlet_Flange", 0.24, 0.07, bolt_count=6, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                          location=(1.78, 0.0, 2.10), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # Bolted choke bonnet facing -Y (Three.js +Z)
    add_cylinder("Choke_Bonnet", 0.20, 0.24, segments=14, mat=m["dark_steel"],
                 location=(1.38, -0.30, 2.10), rotation=(math.pi / 2, 0.0, 0.0), collection=col, parent=root)
    add_flange_with_bolts("Choke_Bonnet_Flange", 0.24, 0.06, bolt_count=6, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                          location=(1.38, -0.24, 2.10), rotation=(math.pi / 2, 0.0, 0.0), collection=col, parent=root)

    # Live animated Choke_Stem (built along Blender Y with 0 Euler so Three.js position.z & rotation.z are identity-aligned!)
    bm_stem = bmesh.new()
    bmesh.ops.create_cone(
        bm_stem, cap_ends=True, cap_tris=False, segments=14,
        radius1=0.065, radius2=0.065, depth=0.46,
        matrix=Matrix.Rotation(math.pi / 2, 4, "X")
    )
    stem = _finalize_bmesh(bm_stem, "Choke_Stem", mat=m["stainless"],
                           location=(1.38, -0.45, 2.10), rotation=(0.0, 0.0, 0.0), smooth=True, collection=col, parent=root)
    bm_col = bmesh.new()
    bmesh.ops.create_cone(
        bm_col, cap_ends=True, cap_tris=False, segments=14,
        radius1=0.105, radius2=0.105, depth=0.09,
        matrix=Matrix.Translation((0.0, -0.06, 0.0)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    )
    _finalize_bmesh(bm_col, "Choke_Stem_Collar", mat=m["brass"],
                    location=(0.0, 0.0, 0.0), rotation=(0.0, 0.0, 0.0), smooth=True, collection=col, parent=stem)

    # Live rotating Choke_Handwheel (baked in X-Z plane with 0 Euler so Three.js rotation.z spins cleanly!)
    add_handwheel("Choke_Handwheel", 0.36, 0.048, spoke_count=5, mat_rim=m["valve_red"], mat_hub=m["stainless"],
                  location=(1.38, -0.68, 2.10), major_seg=22, minor_seg=7, bake_front_xz=True, collection=col, parent=root)

    # 5. Swab Valve + Tree Cap + Wellhead Bourdon Pressure Gauge (Gauge_Needle_WHP)
    add_cylinder("Swab_Neck", 0.21, 0.42, segments=16, mat=m["slate"], location=(0.0, 0.0, 2.52), collection=col, parent=root)
    add_box("Swab_Valve_Body", (0.48, 0.38, 0.28), mat=m["valve_red"], location=(0.0, 0.0, 2.82), bevel=0.0, collection=col, parent=root)
    add_handwheel("Swab_Handwheel", 0.20, 0.028, spoke_count=4, mat_rim=m["valve_red"], mat_hub=m["stainless"],
                  location=(0.56, 0.0, 2.82), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    add_flange_with_bolts("Tree_Top_Flange", 0.32, 0.08, bolt_count=6, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                          location=(0.0, 0.0, 3.04), collection=col, parent=root)
    add_cylinder("Tree_Cap", 0.22, 0.36, segments=16, mat=m["brass"], location=(0.0, 0.0, 3.26), radius2=0.17, collection=col, parent=root)

    # Gauge standoff tube & WHP Analog Bourdon Gauge facing front camera (-Y in Blender -> +Z in Three.js)
    add_cylinder("Gauge_Standoff", 0.04, 0.24, segments=10, mat=m["brass"],
                 location=(0.0, -0.22, 3.46), rotation=(math.pi / 2, 0.0, 0.0), collection=col, parent=root)
    add_analog_gauge(
        "WHP_Gauge", "Gauge_Needle_WHP", 0.24,
        mat_bezel=m["brass"], mat_dial=m["ceramic"], mat_needle=m["needle"],
        location=(0.0, -0.34, 3.46), facing_minus_y=True, collection=col, parent=root
    )

    merge_static_by_material(root, ["Choke_Stem", "Choke_Handwheel", "Gauge_Needle_WHP"], collection=col)

    repo_root = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
    glb_out = os.path.join(repo_root, "src", "KirkukProductionStudio.App", "wwwroot", "models", "xmas_tree.glb")
    png_out = os.path.join(repo_root, "output", "blender_previews", "xmas_tree_preview.png")

    export_glb(root, glb_out, max_kb=250)
    render_png_preview(png_out, target_center=(0.55, 0.0, 1.85), cam_pos=(3.3, -5.4, 2.8), res_x=960, res_y=720)


if __name__ == "__main__":
    build_xmas_tree()
