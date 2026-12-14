"""Build Produced Water Skim Vessel & Dual De-Oiling Hydrocyclones -> wwwroot/models/water_hydrocyclone.glb."""

import math
import os
import sys
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from _common import (
    add_box,
    add_cylinder,
    add_dished_head,
    add_flange_with_bolts,
    add_handwheel,
    add_pipe_run,
    add_psv_valve,
    ensure_collection,
    export_glb,
    make_standard_palette,
    merge_static_by_material,
    render_png_preview,
    reset_scene,
)


def build_water_hydrocyclone():
    reset_scene()
    col = ensure_collection("WaterHydrocyclone")
    m = make_standard_palette()

    root = bpy.data.objects.new("WaterHydrocycloneRoot", None)
    col.objects.link(root)

    # 1. Skid Base (world center = (7.4, 0, 4.7))
    add_box("Water_Skid", (3.60, 2.40, 0.24), mat=m["dark_steel"], location=(0.0, 0.0, 0.12), collection=col, parent=root)

    # 2. Produced Water Skim Surge Vessel (x_local = -0.90)
    sx = -0.90
    add_cylinder("Skim_Skirt", 0.62, 0.36, segments=16, mat=m["dark_steel"], location=(sx, 0.0, 0.42), collection=col, parent=root)
    add_cylinder("Skim_Vessel", 0.66, 1.85, segments=18, mat=m["pipe_water"], location=(sx, 0.0, 1.50), collection=col, parent=root)
    add_dished_head("Skim_Head", 0.66, 0.30, segments=16, rings=4, mat=m["pipe_water"], location=(sx, 0.0, 2.42), collection=col, parent=root)
    add_psv_valve("Skim_PSV", scale=0.80, mat_body=m["valve_red"], mat_cap=m["pipe_relief"],
                  location=(sx, 0.0, 2.68), collection=col, parent=root)

    # Front sight glass & inlet nozzle at x=-1.52, z=0.68
    add_cylinder("Skim_Inlet", 0.095, 0.24, segments=10, mat=m["pipe_water"],
                 location=(sx - 0.64, 0.0, 0.68), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    add_flange_with_bolts("Skim_Inlet_Fl", 0.18, 0.05, bolt_count=6, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                          location=(sx - 0.75, 0.0, 0.68), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # 3. Dual Conical De-Oiling Hydrocyclones (x_local = +0.72, y_bl = ±0.45)
    for hy in (-0.45, 0.45):
        # Cradle support stanchions
        for bx in (0.10, 1.15):
            add_box(f"Hydro_Leg_{hy}_{bx}", (0.12, 0.18, 1.02), mat=m["dark_steel"],
                    location=(bx, hy, 0.72), collection=col, parent=root)
        # Tangential inlet swirl head
        add_cylinder(f"Hydro_SwirlHead_{hy}", 0.31, 0.38, segments=16, mat=m["stainless"],
                     location=(0.08, hy, 1.32), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
        # Tapered hydrocyclone barrel narrowing toward +X clean water outlet
        add_cylinder(f"Hydro_Cone_{hy}", 0.29, 1.48, segments=16, radius2=0.10, mat=m["stainless"],
                     location=(0.98, hy, 1.32), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
        add_flange_with_bolts(f"Hydro_Underflow_{hy}", 0.16, 0.05, bolt_count=4, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                              location=(1.70, hy, 1.32), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
        # Reverse-flow oil core reject line returning left (-X) to Skim oil pocket
        add_handwheel(f"Reject_Valve_{hy}", 0.12, 0.02, spoke_count=4, mat_rim=m["valve_red"], mat_hub=m["brass"],
                      location=(-0.18, hy, 1.62), rotation=(math.pi / 2, 0.0, 0.0), collection=col, parent=root)

    # 4. ISA Piping (Skim -> Hydrocyclone inlets + Skim-Oil Reject + Clean Water Underflow)
    add_pipe_run("Skim_To_Hydro", [(sx + 0.62, 0.0, 0.85), (-0.15, 0.0, 0.85), (-0.15, -0.45, 1.32), (0.05, -0.45, 1.32)],
                 0.08, segments=10, mat=m["pipe_water"], collection=col, parent=root)
    add_pipe_run("Skim_To_Hydro_B", [(-0.15, 0.0, 0.85), (-0.15, 0.45, 1.32), (0.05, 0.45, 1.32)],
                 0.08, segments=10, mat=m["pipe_water"], collection=col, parent=root)
    add_pipe_run("Oil_Reject_Return", [(0.02, -0.45, 1.48), (-0.25, -0.45, 1.72), (-0.25, 0.45, 1.72), (sx + 0.55, 0.0, 1.92)],
                 0.055, segments=8, mat=m["pipe_oil"], collection=col, parent=root)
    add_pipe_run("Clean_Water_Out", [(1.70, -0.45, 1.32), (1.70, 0.45, 1.32), (1.70, 0.0, 0.65)],
                 0.08, segments=10, mat=m["pipe_water"], collection=col, parent=root)

    merge_static_by_material(root, [], collection=col)

    repo_root = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
    glb_out = os.path.join(repo_root, "src", "KirkukProductionStudio.App", "wwwroot", "models", "water_hydrocyclone.glb")
    png_out = os.path.join(repo_root, "output", "blender_previews", "water_hydrocyclone_preview.png")

    export_glb(root, glb_out, max_kb=250)
    render_png_preview(png_out, target_center=(0.0, 0.0, 1.2), cam_pos=(3.4, -4.8, 2.5), res_x=960, res_y=720)


if __name__ == "__main__":
    build_water_hydrocyclone()
