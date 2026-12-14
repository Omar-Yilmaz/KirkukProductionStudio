# Progress — Milestone B2 Complete (Separator Internals, Live Gauges & 3D Polish)

- **Status:** Milestone B2 verified and published (`output\Publish\KirkukProductionStudio.exe`, `70.76 MB` / `74,198,762` bytes single self-contained `win-x64`). Pre-Milestone-B2 backup at `backups\pre_milestone_b2_20261211_023517\` (`58` wwwroot, `9` blender files).
- **Separator Internals (`scripts/blender/build_separators.py` -> `separator_stage.glb`, `220.4 KB`; `scene3d.js`):**
  - Added curved momentum-breaker **Inlet Diverter** facing `Nozzle_Inlet_End`, conformed solid brass **Oil Weir** (`+0.19L`) blocking bottom water, bottom **Water outlet** (`+0.04L`, before weir) & **Oil outlet** (`+1.06L`, after weir in oil bucket), open-window knitted **Wire-Mesh Demister Pad** under `Nozzle_GasOut`, and tucked `Sight_Bridle` clear of cutaway.
  - Updated `scene3d.js` fluids so water stays strictly before the weir, **only top oil** cascades over the weir crest into the oil bucket (`zero` water right of weir), moved catwalk to rear `-Z`, and replaced mid-air dots with smooth spheres rising strictly from oil to gas-oil meniscus.
- **Live Gauges & Dials (`_common.py`, `build_gas_conditioning.py`, `pbr-textures.js`, `scene3d.js`):**
  - Added centered `[0..1]` UV dial discs + `createGaugeDialMap` high-contrast radial dials across all vessels, added `Gauge_Needle_Comp` (`gas_conditioning.glb`, `243.8 KB`), exposed `Gauge_Needle_Sep1..3`, and bound `WHP`, `Sep1` (`nodal.SeparatorInletPsi` + flowline surge), `Sep2..3`, `Treater`, `Gas`, `Comp`, and `Lact` needles with smooth damping.
- **Camera Presets, Flare, Grounded Wellpad & Foley (`scene3d.js`, `pbr-textures.js`, `audio.js`):**
  - Carved geological viewing pit in `desertFloor` `ShapeGeometry` (`Wellbore` zero floor clipping), recalibrated `choke`, `separators`, `treater`, `flare`, `export`, and `full` presets; upgraded flare to soft `SpriteMaterial` plumes + wisps + dynamic `PointLight` (Dark + Daylight blending).
  - Boosted dark gravel contrast, fixed 6-face carbonate rock top UVs, refined metallic steel clearcoat + oil meniscus caps, lowered Foley loop gains with jittered slug scheduling and camera-proximity attenuation.
- **Verification (All Passed After Final Edit):**
  - `wwwroot/models/` (`7` `.glb` files, `1,172.3 KB` total, all `< 250 KB`, `0` embedded images/textures).
  - `node --check` on all `8` `wwwroot/*.js` (`PASS`); `dotnet build -c Release --no-incremental` (`0 Warning(s), 0 Error(s)`); `dotnet test -c Release --no-build` (`26/26 Passed`).
  - Published `.exe` WebView2 QA (`output\qa_milestone_b2\`, `QA_EXIT_CODE=0`, `lastJsError: null`, `failedResources: []`, `modelErrors: []`, `modelsReady: true`, `plantModelsLoaded: true`, `21/21` PNGs passed `verify_media.py`).
- **Next Step:** Ready for user review or fresh-chat handoff (`@docs/PROGRESS.md`).
