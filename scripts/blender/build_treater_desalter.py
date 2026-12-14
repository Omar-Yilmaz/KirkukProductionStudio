"""Build Heater-Treater & Electrostatic Desalter skid assembly -> wwwroot/models/treater_desalter.glb."""

import math
import os
import sys
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from _common import (
    add_analog_gauge,
    add_box,
    add_cylinder,
    add_dished_head,
    add_flange_with_bolts,
    add_pipe_run,
    add_psv_valve,
    add_torus,
    ensure_collection,
    export_glb,
    make_standard_palette,
    merge_static_by_material,
    render_png_preview,
    reset_scene,
)


def _add_horizontal_vessel(prefix, length, radius, center, m, col, parent):
    cx, cy, cz = center
    add_cylinder(f"{prefix}_Shell", radius, length, segments=18, mat=m["slate"],
                 location=(cx, cy, cz), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=parent)
    for sign in (-1.0, 1.0):
        add_dished_head(f"{prefix}_Head_{sign}", radius, 0.36, segments=16, rings=4, mat=m["slate"],
                        location=(cx + sign * length * 0.5, cy, cz),
                        rotation=(0.0, sign * math.pi * 0.5, 0.0), collection=col, parent=parent)
        add_torus(f"{prefix}_Weld_{sign}", radius + 0.015, 0.02, major_seg=18, minor_seg=6, mat=m["stainless"],
                  location=(cx + sign * length * 0.5, cy, cz), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=parent)
    for sx in (-length * 0.30, length * 0.30):
        add_box(f"{prefix}_Saddle_{sx}", (0.22, radius * 1.32, cz - 0.24), mat=m["dark_steel"],
                location=(cx + sx, cy, 0.24 + (cz - 0.24) * 0.5), collection=col, parent=parent)


def build_treater_desalter():
    reset_scene()
    col = ensure_collection("TreaterDesalter")
    m = make_standard_palette()

    root = bpy.data.objects.new("TreaterDesalterRoot", None)
    col.objects.link(root)

    # 1. Structural Skid Base (world center = (7.4, 0, 0.2))
    add_box("TD_Skid", (3.90, 3.00, 0.24), mat=m["dark_steel"], location=(0.0, 0.0, 0.12), collection=col, parent=root)

    # 2. Heater-Treater Vessel (Three.js +Z = +0.75 -> Blender y = -0.75)
    ht_y, ht_z = -0.75, 1.08
    _add_horizontal_vessel("HeaterTreater", 2.75, 0.72, (0.0, ht_y, ht_z), m, col, root)

    # Fire-tube burner chamber & glowing sight port on -X head
    add_cylinder("Burner_Housing", 0.36, 0.62, segments=14, mat=m["dark_steel"],
                 location=(-1.62, ht_y, ht_z), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    add_cylinder("Burner_Flame_Sight", 0.24, 0.14, segments=12, mat=m["burner"],
                 location=(-1.92, ht_y, ht_z), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    add_flange_with_bolts("Burner_Fuel_Flange", 0.16, 0.05, bolt_count=4, mat_flange=m["brass"], mat_bolt=m["dark_steel"],
                          location=(-1.62, ht_y - 0.38, ht_z), rotation=(math.pi / 2, 0.0, 0.0), collection=col, parent=root)

    # Flue Exhaust Stack + Rain Cap + Heater_Stack_Tip empty for live steam/heat shimmer
    stack_x = 0.95
    add_cylinder("Heater_Stack_Base", 0.24, 0.70, segments=14, mat=m["dark_steel"],
                 location=(stack_x, ht_y, 1.85), radius2=0.19, collection=col, parent=root)
    add_cylinder("Heater_Stack_Pipe", 0.18, 2.15, segments=14, mat=m["stainless"],
                 location=(stack_x, ht_y, 3.22), radius2=0.17, collection=col, parent=root)
    add_cylinder("Heater_Stack_Cap", 0.28, 0.10, segments=14, mat=m["dark_steel"],
                 location=(stack_x, ht_y, 4.42), radius2=0.04, collection=col, parent=root)

    stack_tip = bpy.data.objects.new("Heater_Stack_Tip", None)
    stack_tip.location = (stack_x, ht_y, 4.34)
    col.objects.link(stack_tip)
    stack_tip.parent = root

    add_psv_valve("Heater_PSV", scale=0.85, mat_body=m["valve_red"], mat_cap=m["pipe_relief"],
                  location=(-0.35, ht_y, ht_z + 0.72), collection=col, parent=root)

    # Live Temperature / Pressure Gauge on front of Heater-Treater
    add_cylinder("Treater_Gauge_Neck", 0.032, 0.14, segments=8, mat=m["brass"],
                 location=(-0.75, ht_y - 0.70, ht_z + 0.20), rotation=(math.pi / 2, 0.0, 0.0), collection=col, parent=root)
    add_analog_gauge("Treater_Gauge", "Gauge_Needle_Treater", 0.17,
                     mat_bezel=m["brass"], mat_dial=m["ceramic"], mat_needle=m["needle"],
                     location=(-0.75, ht_y - 0.76, ht_z + 0.20), facing_minus_y=True, collection=col, parent=root)

    # 3. Electrostatic Desalter Vessel (Three.js -Z = -0.88 -> Blender y = +0.88)
    ds_y, ds_z = 0.88, 1.28
    _add_horizontal_vessel("Desalter", 2.70, 0.68, (0.0, ds_y, ds_z), m, col, root)

    # Twin HV Ceramic Insulator Bushings + Overhead Transformer Pack
    for bx in (-0.52, 0.52):
        add_cylinder(f"HV_Bushing_{bx}", 0.15, 0.68, segments=12, mat=m["ceramic"],
                     location=(bx, ds_y, ds_z + 0.92), radius2=0.11, collection=col, parent=root)
    add_box("HV_Transformer_Box", (1.48, 0.48, 0.36), mat=m["brass"],
            location=(0.0, ds_y, ds_z + 1.38), bevel=0.015, collection=col, parent=root)
    add_box("HV_Hazard_Plate", (0.42, 0.50, 0.20), mat=m["safety_yellow"],
            location=(0.0, ds_y, ds_z + 1.38), collection=col, parent=root)

    # 4. ISA-coded Interconnecting Piping (heated crude HT -> Desalter + wash water header)
    add_pipe_run("HT_To_Desalter_Oil", [(-0.15, ht_y, ht_z + 0.72), (-0.15, ht_y, 2.08), (-0.15, ds_y - 0.42, 2.08), (-0.15, ds_y - 0.42, ds_z + 0.45)],
                 0.09, segments=10, mat=m["pipe_oil"], collection=col, parent=root)
    add_pipe_run("WashWater_Header", [(-1.35, 0.25, 0.52), (-0.75, 0.25, 0.52), (-0.75, ds_y, 0.78)],
                 0.07, segments=10, mat=m["pipe_water"], collection=col, parent=root)

    merge_static_by_material(root, ["Gauge_Needle_Treater", "Heater_Stack_Tip"], collection=col)

    repo_root = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
    glb_out = os.path.join(repo_root, "src", "KirkukProductionStudio.App", "wwwroot", "models", "treater_desalter.glb")
    png_out = os.path.join(repo_root, "output", "blender_previews", "treater_desalter_preview.png")

    export_glb(root, glb_out, max_kb=250)
    render_png_preview(png_out, target_center=(0.0, 0.0, 1.5), cam_pos=(4.2, -5.6, 3.0), res_x=960, res_y=720)


if __name__ == "__main__":
    build_treater_desalter()
