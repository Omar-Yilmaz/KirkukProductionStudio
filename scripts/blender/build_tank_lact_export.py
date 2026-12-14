"""Build API 650 Storage Tank + Coriolis LACT Prover Loop + Centrifugal Volute Pump -> wwwroot/models/tank_lact_export.glb."""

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
    add_cylinder,
    add_flange_with_bolts,
    add_handwheel,
    add_pipe_run,
    add_torus,
    ensure_collection,
    export_glb,
    make_standard_palette,
    merge_static_by_material,
    render_png_preview,
    reset_scene,
)


def build_tank_lact_export():
    reset_scene()
    col = ensure_collection("TankLactExport")
    m = make_standard_palette()

    root = bpy.data.objects.new("TankLactExportRoot", None)
    col.objects.link(root)

    # Origin at tank center (world (13.0, 0.0, 0.0)); LACT skid sits at x_local = +4.0, y_bl = -0.2
    tank_r = 2.00
    tank_h = 4.30

    # 1. Concrete Containment Dike Berm around Tank
    for bx, by, sx, sy in [
        (0.0, -2.65, 5.45, 0.24),
        (0.0, 2.65, 5.45, 0.24),
        (-2.65, 0.0, 0.24, 5.54),
        (2.65, 0.0, 0.24, 5.54),
    ]:
        add_box(f"Berm_{bx}_{by}", (sx, sy, 0.44), mat=m["concrete"], location=(bx, by, 0.22), collection=col, parent=root)

    # 2. Cutaway API 650 Tank Shell (open front-right window -0.10pi .. +0.25pi for Three.js sightGlass & tankOilMesh)
    add_arc_shell(
        "Tank_Shell", radius=tank_r, length=tank_h,
        start_alpha=math.pi * 0.25, end_alpha=math.pi * 1.90,
        segments=22, thickness=0.05, horizontal_x=False,
        mat=m["stainless"], location=(0.0, 0.0, 0.0), collection=col, parent=root
    )
    add_cylinder("Tank_Floor_Ring", tank_r + 0.12, 0.12, segments=22, mat=m["dark_steel"],
                 location=(0.0, 0.0, 0.06), collection=col, parent=root)

    # Conical Roof + P/V Breather Vent + Anchored Roof Rim Guardrail
    add_cylinder("Tank_Cone_Roof", tank_r + 0.12, 0.72, segments=22, radius2=0.06, mat=m["slate"],
                 location=(0.0, 0.0, tank_h + 0.36), collection=col, parent=root)
    add_cylinder("Tank_PV_Vent", 0.14, 0.45, segments=10, mat=m["stainless"],
                 location=(0.0, 0.0, tank_h + 0.72), collection=col, parent=root)
    add_torus("Tank_Roof_Rail", tank_r + 0.04, 0.025, major_seg=22, minor_seg=6, mat=m["safety_yellow"],
              location=(0.0, 0.0, tank_h + 0.36), collection=col, parent=root)
    for rp in range(12):
        r_ang = (rp / 12.0) * math.tau
        px = (tank_r + 0.04) * math.cos(r_ang)
        py = (tank_r + 0.04) * math.sin(r_ang)
        add_cylinder(f"Roof_Post_{rp}", 0.018, 0.36, segments=6, mat=m["safety_yellow"],
                     location=(px, py, tank_h + 0.18), collection=col, parent=root)

    # 3. External Spiral Staircase + Continuous Safety Handrail
    stair_rail_pts = []
    for st in range(16):
        frac = st / 15.0
        ang = -math.pi * 0.35 - frac * math.pi * 0.85
        r_st = tank_r + 0.26
        sx = math.cos(ang) * r_st
        sy = -math.sin(ang) * r_st
        sz = 0.28 + frac * (tank_h - 0.35)
        add_box(f"Stair_{st}", (0.44, 0.24, 0.05), mat=m["dark_steel"],
                location=(sx, sy, sz), rotation=(0.0, 0.0, -ang), collection=col, parent=root)
        rx_out = math.cos(ang) * (r_st + 0.18)
        ry_out = -math.sin(ang) * (r_st + 0.18)
        stair_rail_pts.append((rx_out, ry_out, sz + 0.58))
        if st % 3 == 0:
            add_cylinder(f"Stair_Post_{st}", 0.018, 0.60, segments=6, mat=m["safety_yellow"],
                         location=(rx_out, ry_out, sz + 0.29), collection=col, parent=root)
    add_pipe_run("Stair_Handrail", stair_rail_pts, 0.02, segments=6, mat=m["safety_yellow"], collection=col, parent=root)

    # 4. LACT Custody Transfer Skid + Dual Strainers + Coriolis Prover Loop + Centrifugal Volute Pump
    lx, ly = 4.18, -0.20  # clear of berm wall (x=2.77..5.63) -> world (17.18, 0, +0.2)
    add_box("LACT_Skid", (2.86, 2.20, 0.24), mat=m["dark_steel"], location=(lx, ly, 0.12), collection=col, parent=root)

    # Dual Basket Strainers
    for sy in (-0.36, 0.36):
        add_cylinder(f"Strainer_{sy}", 0.18, 0.76, segments=12, mat=m["stainless"],
                     location=(lx - 0.95, ly + sy, 0.62), collection=col, parent=root)
        add_flange_with_bolts(f"Strainer_Top_{sy}", 0.22, 0.05, bolt_count=6, mat_flange=m["brass"], mat_bolt=m["dark_steel"],
                              location=(lx - 0.95, ly + sy, 1.01), collection=col, parent=root)

    # Coriolis Mass-Flow Meter Body + Transmitter Head + LACT Analog Pressure Gauge
    add_box("Coriolis_Housing", (0.62, 0.56, 0.52), mat=m["brass"], location=(lx - 0.25, ly, 0.64), collection=col, parent=root)
    add_cylinder("Coriolis_Transmitter", 0.14, 0.24, segments=12, mat=m["slate"],
                 location=(lx - 0.25, ly, 1.06), collection=col, parent=root)
    add_analog_gauge("LACT_Gauge", "Gauge_Needle_Lact", 0.15,
                     mat_bezel=m["brass"], mat_dial=m["ceramic"], mat_needle=m["needle"],
                     location=(lx - 0.25, ly - 0.36, 1.06), facing_minus_y=True, collection=col, parent=root)

    # Bidirectional U-Loop Ball Prover Pipe (front side of LACT skid)
    add_pipe_run(
        "LACT_Prover_ULoop",
        [
            (lx - 0.35, ly, 0.64),
            (lx - 0.35, ly - 0.72, 0.64),
            (lx + 0.55, ly - 0.72, 0.64),
            (lx + 0.55, ly - 0.72, 1.08),
            (lx - 0.45, ly - 0.72, 1.08),
            (lx - 0.45, ly, 0.64),
        ],
        0.075, segments=10, mat=m["pipe_oil"], collection=col, parent=root
    )
    add_handwheel("Prover_4Way_Valve", 0.16, 0.025, spoke_count=4, mat_rim=m["valve_red"], mat_hub=m["stainless"],
                  location=(lx + 0.10, ly - 0.84, 0.86), bake_front_xz=True, collection=col, parent=root)

    # Centrifugal Volute Export Pump + Finned Electric Drive Motor
    add_cylinder("Volute_Casing", 0.34, 0.26, segments=16, mat=m["slate"],
                 location=(lx + 0.45, ly, 0.66), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    add_cylinder("Pump_Discharge_Neck", 0.12, 0.45, segments=12, mat=m["pipe_oil"],
                 location=(lx + 0.45, ly, 0.98), collection=col, parent=root)
    add_cylinder("Pump_Shaft_Guard", 0.13, 0.28, segments=10, mat=m["safety_yellow"],
                 location=(lx + 0.72, ly, 0.64), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)
    add_cylinder("Pump_Motor", 0.36, 0.86, segments=16, mat=m["slate"],
                 location=(lx + 1.24, ly, 0.64), rotation=(0.0, math.pi / 2, 0.0), collection=col, parent=root)

    # Tank-to-LACT suction header & Export flange out to x_local = +6.4
    add_pipe_run("Tank_To_LACT", [(tank_r - 0.05, ly, 0.64), (lx - 1.15, ly, 0.64)],
                 0.11, segments=10, mat=m["pipe_oil"], collection=col, parent=root)
    add_flange_with_bolts("Export_Header_Flange", 0.22, 0.06, bolt_count=6, mat_flange=m["stainless"], mat_bolt=m["dark_steel"],
                          location=(lx + 0.45, ly, 1.22), collection=col, parent=root)

    merge_static_by_material(root, ["Gauge_Needle_Lact"], collection=col)

    repo_root = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
    glb_out = os.path.join(repo_root, "src", "KirkukProductionStudio.App", "wwwroot", "models", "tank_lact_export.glb")
    png_out = os.path.join(repo_root, "output", "blender_previews", "tank_lact_export_preview.png")

    export_glb(root, glb_out, max_kb=250)
    render_png_preview(png_out, target_center=(1.8, 0.0, 1.8), cam_pos=(7.5, -10.0, 5.2), res_x=960, res_y=720)


if __name__ == "__main__":
    build_tank_lact_export()
