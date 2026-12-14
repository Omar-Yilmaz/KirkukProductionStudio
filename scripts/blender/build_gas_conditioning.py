"""Build Gas Scrubber, Multi-Throw Reciprocating Compressor + Fin-Fan Cooler & TEG Contactor -> wwwroot/models/gas_conditioning.glb."""

import math
import os
import sys
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from _common import (
    add_analog_gauge,
    add_arc_shell,
    add_box,
    add_caged_ladder,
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


def _add_fan_rotor(name, center, radius, mat_hub, mat_blade, col, parent):
    """Build 4-blade axial fan rotor centered at zero Euler so Three.js rotation.y spins cleanly."""
    hub = add_cylinder(name, radius * 0.20, 0.14, segments=12, mat=mat_hub,
                       location=center, rotation=(0.0, 0.0, 0.0), collection=col, parent=parent)
    for b in range(4):
        ang = b * (math.pi * 0.5)
        bx = math.cos(ang) * radius * 0.50
        by = math.sin(ang) * radius * 0.50
        add_box(f"{name}_B{b}", (radius * 0.72, 0.13, 0.028), mat=mat_blade,
                location=(bx, by, 0.0), rotation=(0.24, 0.0, ang), collection=col, parent=hub)
    return hub


def build_gas_conditioning():
    reset_scene()
    col = ensure_collection("GasConditioning")
    m = make_standard_palette()

    root = bpy.data.objects.new("GasConditioningRoot", None)
    col.objects.link(root)

    # 1. Skid Base (world center = (0.2, 0, -4.9))
    add_box("Gas_Skid", (8.40, 3.40, 0.24), mat=m["dark_steel"], location=(0.0, 0.0, 0.12), collection=col, parent=root)

    # 2. Inlet Gas Scrubber Drum (x_local = -2.6 -> world x = -2.4)
    sx = -2.60
    add_cylinder("Scrubber_Skirt", 0.56, 0.50, segments=16, mat=m["dark_steel"], location=(sx, 0.0, 0.49), collection=col, parent=root)
    add_cylinder("Scrubber_Shell", 0.58, 2.35, segments=18, mat=m["slate"], location=(sx, 0.0, 1.90), collection=col, parent=root)
    add_dished_head("Scrubber_TopHead", 0.58, 0.30, segments=16, rings=4, mat=m["slate"], location=(sx, 0.0, 3.07), collection=col, parent=root)
    add_psv_valve("Scrubber_PSV", scale=0.85, mat_body=m["valve_red"], mat_cap=m["pipe_relief"],
                  location=(sx - 0.18, 0.0, 3.30), collection=col, parent=root)
    add_analog_gauge("Scrubber_Gauge", "Gauge_Needle_Gas", 0.17,
                     mat_bezel=m["brass"], mat_dial=m["ceramic"], mat_needle=m["needle"],
                     location=(sx, -0.64, 2.05), facing_minus_y=True, collection=col, parent=root)

    # 3. Multi-Throw Reciprocating Compressor + Fin-Fan Cooler Louver Deck (x_local = -0.1)
    cx = -0.10
    add_box("Comp_Crankcase", (1.65, 1.05, 0.72), mat=m["slate"], location=(cx, 0.0, 0.60), bevel=0.02, collection=col, parent=root)
    add_cylinder("Comp_DriveMotor", 0.34, 0.85, segments=14, mat=m["dark_steel"],
                 location=(cx - 1.15, 0.0, 0.62), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # 3 Compression Cylinder Throws protruding along -Y & +Y with finned barrels + pulsation bottles
    for idx, tx in enumerate((-0.52, 0.0, 0.52)):
        side = -1.0 if idx % 2 == 0 else 1.0
        add_box(f"Crosshead_Guide_{idx}", (0.28, 0.32, 0.28), mat=m["dark_steel"],
                location=(cx + tx, side * 0.68, 0.68), collection=col, parent=root)
        add_cylinder(f"Comp_Cyl_{idx}", 0.21, 0.52, segments=14, mat=m["brass"],
                     location=(cx + tx, side * 1.08, 0.68), rotation=(math.pi / 2, 0.0, 0.0), collection=col, parent=root)
        add_flange_with_bolts(f"Comp_Cyl_Head_{idx}", 0.25, 0.06, bolt_count=6, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                              location=(cx + tx, side * 1.35, 0.68), rotation=(math.pi / 2, 0.0, 0.0), collection=col, parent=root)

    # Overhead Gas Suction & Discharge Pulsation Dampener Bottles (ISA Yellow Gas)
    for by in (-0.82, 0.82):
        add_cylinder(f"Pulsation_Bottle_{by}", 0.18, 1.70, segments=12, mat=m["pipe_gas"],
                     location=(cx, by, 1.24), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # Compressor Discharge Bourdon Pressure Gauge (Gauge_Needle_Comp) facing -Y
    add_cylinder("Comp_Gauge_Stand", 0.028, 0.24, segments=8, mat=m["brass"],
                 location=(cx + 0.56, -0.92, 1.38), rotation=(math.pi / 2, 0.0, 0.0), collection=col, parent=root)
    add_analog_gauge("Comp_Gauge", "Gauge_Needle_Comp", 0.17,
                     mat_bezel=m["brass"], mat_dial=m["ceramic"], mat_needle=m["needle"],
                     location=(cx + 0.56, -1.04, 1.38), facing_minus_y=True, collection=col, parent=root)

    # Aerial Fin-Fan Cooler Structural Frame + Louvered Bank + Dual Shrouded Fan Rotors
    for px in (-1.05, 1.05):
        for py in (-0.95, 0.95):
            add_box(f"Cooler_Leg_{px}_{py}", (0.10, 0.10, 1.55), mat=m["dark_steel"],
                    location=(cx + px, py, 1.02), collection=col, parent=root)
    add_box("FinFan_Deck_Frame", (2.35, 2.05, 0.28), mat=m["brass"], location=(cx, 0.0, 1.72), collection=col, parent=root)
    for lv in range(-3, 4):
        add_box(f"Cooler_Louver_{lv}", (2.15, 0.04, 0.14), mat=m["stainless"],
                location=(cx, lv * 0.26, 1.74), rotation=(0.35, 0.0, 0.0), collection=col, parent=root)

    for idx, fx in enumerate((-0.55, 0.55)):
        add_torus(f"Fan_Shroud_{idx}", 0.48, 0.045, major_seg=20, minor_seg=6, mat=m["dark_steel"],
                  location=(cx + fx, 0.0, 1.92), collection=col, parent=root)
        _add_fan_rotor(f"Fan_Rotor_{idx + 1}", (cx + fx, 0.0, 1.93), 0.44, m["dark_steel"], m["stainless"], col, root)

    # 4. Trayed TEG Dehydration Contactor Column (x_local = +2.7 -> world x = 2.9)
    tx_col = 2.70
    add_cylinder("TEG_Skirt", 0.58, 0.45, segments=16, mat=m["dark_steel"], location=(tx_col, 0.0, 0.46), collection=col, parent=root)
    add_cylinder("TEG_Lower_Shell", 0.56, 1.95, segments=16, mat=m["stainless"], location=(tx_col, 0.0, 1.65), collection=col, parent=root)

    # Cutaway upper tray bay (z_bl = 2.62..4.95, open -Y facing Three.js +Z)
    add_arc_shell("TEG_Cutaway_Bay", radius=0.54, length=2.32, start_alpha=math.pi * 0.35, end_alpha=math.pi * 1.65,
                  segments=16, thickness=0.04, horizontal_x=False, mat=m["sep_back"],
                  location=(tx_col, 0.0, 2.62), collection=col, parent=root)
    for t_idx in range(5):
        tz = 2.86 + t_idx * 0.46
        add_cylinder(f"TEG_Tray_{t_idx}", 0.49, 0.045, segments=16, mat=m["brass"],
                     location=(tx_col, 0.0, tz), collection=col, parent=root)
        # Bubble-cap risers on tray
        for bc in (-0.22, 0.0, 0.22):
            add_cylinder(f"TEG_Cap_{t_idx}_{bc}", 0.045, 0.08, segments=8, mat=m["copper"],
                         location=(tx_col + bc, -0.10, tz + 0.05), collection=col, parent=root)

    add_dished_head("TEG_TopHead", 0.58, 0.30, segments=16, rings=4, mat=m["stainless"],
                    location=(tx_col, 0.0, 4.94), collection=col, parent=root)
    add_caged_ladder("TEG_Ladder", height=4.65, width=0.34, hoop_count=4,
                     mat_rail=m["safety_yellow"], mat_cage=m["safety_yellow"],
                     location=(tx_col + 0.72, 0.0, 0.24), rotation=(0.0, 0.0, math.pi * 0.5),
                     collection=col, parent=root)

    # 5. ISA Yellow Gas & Teal Glycol Process Piping
    add_pipe_run("Scrubber_To_Comp", [(sx + 0.25, 0.0, 3.05), (-1.45, 0.0, 3.05), (-1.45, -0.82, 1.38), (cx - 0.80, -0.82, 1.38)],
                 0.095, segments=10, mat=m["pipe_gas"], collection=col, parent=root)
    add_pipe_run("Comp_To_TEG", [(cx + 0.85, 0.82, 1.30), (1.75, 0.82, 1.30), (1.75, 0.0, 1.65), (tx_col - 0.52, 0.0, 1.65)],
                 0.095, segments=10, mat=m["pipe_gas"], collection=col, parent=root)
    add_pipe_run("TEG_Lean_Glycol", [(tx_col - 0.65, 0.25, 0.85), (tx_col - 0.65, 0.25, 4.55), (tx_col - 0.42, 0.25, 4.55)],
                 0.055, segments=8, mat=m["pipe_water"], collection=col, parent=root)

    merge_static_by_material(root, ["Fan_Rotor_1", "Fan_Rotor_2", "Gauge_Needle_Gas", "Gauge_Needle_Comp"], collection=col)

    repo_root = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
    glb_out = os.path.join(repo_root, "src", "KirkukProductionStudio.App", "wwwroot", "models", "gas_conditioning.glb")
    png_out = os.path.join(repo_root, "output", "blender_previews", "gas_conditioning_preview.png")

    export_glb(root, glb_out, max_kb=250)
    render_png_preview(png_out, target_center=(0.2, 0.0, 2.2), cam_pos=(5.2, -8.5, 4.4), res_x=960, res_y=720)


if __name__ == "__main__":
    build_gas_conditioning()
