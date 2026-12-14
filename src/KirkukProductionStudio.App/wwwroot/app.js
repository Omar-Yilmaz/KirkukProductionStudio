// Main Application Controller — Digital Twin HUD, 3-Way Controls, KaTeX EN/AR Explainer & WebView2 Bridge
(function () {
  "use strict";
  window.addEventListener("error", e => { window.__QA_LAST_ERR = e.message + " @ " + e.filename + ":" + e.lineno; });
  window.addEventListener("unhandledrejection", e => { window.__QA_LAST_ERR = String(e.reason); });

  const state = {
    presets: [],
    explainers: {},
    snapshot: null,
    inputs: null,
    viewMode: "ipr",      // 'ipr' | '2d' | '3d' | 'pvt' | 'separator'
    speed: 0.5,           // 0 | 0.25 | 0.5 | 1.0 (default 0.5x Study!)
    theme: "dark",        // 'dark' | 'light'
    explainerLang: "en",  // 'en' | 'ar'
    selectedUnit: "wellheadChoke",
    activeLeftTab: "reservoir",
    leftRailOpen: true,
    rightRailOpen: false,
    crewOn: true,
    sandfaceZoom: false,
    muted: false,
    updatePending: false
  };

  let scene3d = null;
  let scene2d = null;
  let wellboreFlow = null;
  let charts = null;
  let crew = null;
  let sweepTimer = null;
  let sweepKind = null;

  const el = id => document.getElementById(id);

  function postHost(msg) {
    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.postMessage(msg);
    }
  }

  let pendingRafId = 0;

  function cancelPendingSimUpdate() {
    if (pendingRafId) {
      cancelAnimationFrame(pendingRafId);
      pendingRafId = 0;
    }
    state.updatePending = false;
  }

  function scheduleSimUpdate() {
    if (state.updatePending || !state.inputs) return;
    state.updatePending = true;
    pendingRafId = requestAnimationFrame(() => {
      pendingRafId = 0;
      state.updatePending = false;
      postHost({ type: "updateInputs", payload: state.inputs });
    });
  }

  // Deep path helpers
  function getPath(obj, path) {
    return path.split(".").reduce((acc, k) => (acc ? acc[k] : undefined), obj);
  }
  function setPath(obj, path, val) {
    const keys = path.split(".");
    let cur = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!cur[keys[i]]) cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = val;
  }

  // 3-Way Direct Numeric Control: Mouse-Wheel, Click-to-Type + Enter, Smooth Slider
  function createNumericControl({ label, path, min, max, step, unit, decimals = 0, onChangeExtra = null, getLiveValue = null }) {
    const row = document.createElement("div");
    row.className = "param-row";
    row.dataset.paramPath = path;
    row.dataset.decimals = String(decimals);
    const readCur = () => {
      const raw = getLiveValue ? getLiveValue() : getPath(state.inputs, path);
      return Number(raw ?? min);
    };
    const curVal = readCur();

    row.innerHTML = `
      <div class="param-head">
        <span class="param-label">${label}</span>
        <span class="param-num-pill" title="Scroll wheel to nudge · Click number to type exact value">
          <span class="param-val-text">${curVal.toFixed(decimals)}</span>
          <span class="param-unit">${unit}</span>
        </span>
      </div>
      <input class="param-slider" type="range" min="${min}" max="${max}" step="${step}" value="${curVal}">
    `;

    const pill = row.querySelector(".param-num-pill");
    const valSpan = row.querySelector(".param-val-text");
    const slider = row.querySelector(".param-slider");

    const commitVal = raw => {
      let v = Number(raw);
      if (!Number.isFinite(v)) return;
      v = Math.max(min, Math.min(max, v));
      slider.value = String(v);
      valSpan.textContent = v.toFixed(decimals);
      setPath(state.inputs, path, v);
      if (onChangeExtra) onChangeExtra(v);
      scheduleSimUpdate();
    };

    // 1. Slider Drag
    slider.addEventListener("input", () => {
      commitVal(slider.value);
    });

    // 2. Mouse-wheel Scroll over pill or row
    const handleWheel = e => {
      e.preventDefault();
      const mult = e.shiftKey ? 5 : 1;
      const dir = e.deltaY < 0 ? 1 : -1;
      const cur = readCur();
      commitVal(Number((cur + dir * step * mult).toFixed(4)));
    };
    pill.addEventListener("wheel", handleWheel, { passive: false });
    slider.addEventListener("wheel", handleWheel, { passive: false });

    // 3. Click-to-Type directly on number
    pill.addEventListener("click", () => {
      if (pill.querySelector("input")) return;
      const cur = readCur();
      const inp = document.createElement("input");
      inp.type = "number";
      inp.className = "param-inline-input";
      inp.step = String(step);
      inp.value = String(Number(cur.toFixed(decimals)));
      valSpan.classList.add("hidden");
      pill.insertBefore(inp, valSpan);
      inp.focus();
      inp.select();

      let done = false;
      const finish = save => {
        if (done) return;
        done = true;
        if (save) commitVal(inp.value);
        inp.remove();
        valSpan.classList.remove("hidden");
      };

      inp.addEventListener("keydown", ev => {
        if (ev.key === "Enter") { ev.preventDefault(); finish(true); }
        else if (ev.key === "Escape") { ev.preventDefault(); finish(false); }
      });
      inp.addEventListener("blur", () => finish(true));
    });

    return row;
  }

  function createSelectControl({ label, path, options, onChangeExtra = null }) {
    const row = document.createElement("div");
    row.className = "param-row";
    const curVal = String(getPath(state.inputs, path) ?? options[0].value);
    row.innerHTML = `<span class="param-label">${label}</span><select class="param-select"></select>`;
    const sel = row.querySelector("select");
    options.forEach(o => {
      const opt = document.createElement("option");
      opt.value = o.value;
      opt.textContent = o.label;
      if (o.value.toLowerCase() === curVal.toLowerCase()) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener("change", () => {
      window.StudioAudio.playClick();
      setPath(state.inputs, path, sel.value);
      if (onChangeExtra) onChangeExtra(sel.value);
      scheduleSimUpdate();
    });
    return row;
  }

  function createToggleControl({ label, path, onChangeExtra = null }) {
    const row = document.createElement("div");
    row.className = "param-row";
    const cur = !!getPath(state.inputs, path);
    row.innerHTML = `
      <div class="param-head">
        <span class="param-label">${label}</span>
        <button type="button" class="seg-btn ${cur ? "active" : ""}">${cur ? "Enabled" : "Off"}</button>
      </div>`;
    const btn = row.querySelector("button");
    btn.addEventListener("click", () => {
      window.StudioAudio.playClick();
      const next = !getPath(state.inputs, path);
      setPath(state.inputs, path, next);
      btn.classList.toggle("active", next);
      btn.textContent = next ? "Enabled" : "Off";
      if (onChangeExtra) onChangeExtra(next);
      scheduleSimUpdate();
    });
    return row;
  }

  function syncNumericControl(path, rawVal) {
    const row = document.querySelector(`.param-row[data-param-path="${path}"]`);
    if (!row || !Number.isFinite(Number(rawVal))) return;
    const dec = Number(row.dataset.decimals || 0);
    const slider = row.querySelector(".param-slider");
    const valSpan = row.querySelector(".param-val-text");
    const v = Math.max(Number(slider?.min ?? -Infinity), Math.min(Number(slider?.max ?? Infinity), Number(rawVal)));
    if (slider) slider.value = String(v);
    if (valSpan) valSpan.textContent = v.toFixed(dec);
  }

  function renderChokeHeroCard(container) {
    const open = Number(state.inputs?.choke?.openingPct ?? 56);
    const bean = Number(state.inputs?.choke?.beanSize64thIn ?? 37.6);
    const card = document.createElement("div");
    card.className = "choke-hero-card";
    const rotDeg = (open / 100) * 300 - 150;

    card.innerHTML = `
      <div class="choke-hero-top">
        <div>
          <div style="font-size:12.5px;font-weight:700;">Wellhead Choke Handwheel</div>
          <div id="choke-hero-meta" class="tabular" style="font-size:11px;color:var(--ink-secondary);">Bean: ${bean.toFixed(1)}/64" · ${state.snapshot?.nodal?.isCriticalChokeFlow ? "CRITICAL (Sonic)" : "Subcritical"}</div>
        </div>
        <svg class="choke-dial-svg" viewBox="0 0 60 60" title="Scroll wheel to rotate choke handwheel">
          <circle cx="30" cy="30" r="24" fill="none" stroke="var(--border-strong)" stroke-width="4"/>
          <circle id="choke-hero-arc" cx="30" cy="30" r="24" fill="none" stroke="var(--accent)" stroke-width="4"
                  stroke-dasharray="${(open / 100 * 150.8).toFixed(1)} 150.8" stroke-linecap="round"
                  transform="rotate(-90 30 30)"/>
          <g id="hud-choke-spokes" transform="rotate(${rotDeg.toFixed(1)} 30 30)">
            <line x1="30" y1="10" x2="30" y2="50" stroke="var(--ink-primary)" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="10" y1="30" x2="50" y2="30" stroke="var(--ink-primary)" stroke-width="2.5" stroke-linecap="round"/>
            <circle cx="30" cy="30" r="6" fill="var(--accent)"/>
          </g>
        </svg>
      </div>`;

    const applyChokeOpen = pct => {
      stopActiveSweep();
      window.StudioAudio?.unlock();
      state.inputs.wellbore.targetPwfPsiOverride = null;
      state.inputs.choke.openingPct = pct;
      state.inputs.choke.beanSize64thIn = Number((4 + 0.6 * pct).toFixed(1));
      window.StudioAudio?.playChokeDetent(pct);
      updateChokeDialVisual();
      updatePwfCardVisual();
      scheduleSimUpdate();
    };

    const dialSvg = card.querySelector(".choke-dial-svg");
    dialSvg.addEventListener("wheel", e => {
      e.preventDefault();
      const step = e.shiftKey ? 5 : 2;
      const next = Math.max(0, Math.min(100, Number(state.inputs.choke.openingPct) + (e.deltaY < 0 ? step : -step)));
      applyChokeOpen(next);
    }, { passive: false });

    card.appendChild(createNumericControl({
      label: "Choke Opening",
      path: "choke.openingPct",
      min: 0, max: 100, step: 1, unit: "%", decimals: 0,
      onChangeExtra: v => applyChokeOpen(v)
    }));

    card.appendChild(createNumericControl({
      label: "Orifice Bean Size",
      path: "choke.beanSize64thIn",
      min: 4, max: 64, step: 0.5, unit: "/64\"", decimals: 1,
      onChangeExtra: v => {
        const nextOpen = Number(Math.max(0, Math.min(100, (v - 4) / 0.6)).toFixed(1));
        applyChokeOpen(nextOpen);
      }
    }));

    container.appendChild(card);
  }

  function renderPwfHeroCard(container) {
    const pr = Math.max(100, Number(state.inputs?.reservoir?.reservoirPressurePsi ?? 3000));
    const pb = Math.max(0, Math.min(pr, Number(state.snapshot?.pvt?.activePbPsi ?? state.inputs?.reservoir?.bubblePointPressurePsi ?? 2130)));
    const override = state.inputs?.wellbore?.targetPwfPsiOverride;
    const isOverride = override !== null && override !== undefined;
    const curPwf = Math.max(0, Math.min(pr, Number(isOverride ? override : (state.snapshot?.nodal?.operatingPwfPsi ?? pr))));
    const pbPct = (pb / pr) * 100;
    const lblPct = Math.max(13, Math.min(87, pbPct));

    const card = document.createElement("div");
    card.className = "pwf-hero-card";
    card.innerHTML = `
      <div class="param-head">
        <span style="font-size:12px;font-weight:700;">Bottomhole Pwf Drawdown</span>
        <button id="pwf-mode-badge" type="button" class="hero-mode-badge ${isOverride ? "pwf-study" : "coupled"}" style="border:none;cursor:pointer;" title="${isOverride ? "Click to re-couple Pwf to Wellhead Choke" : "Driven by Wellhead Choke (IPR = VLP)"}">
          ${isOverride ? "Study Override · Re-Couple" : "Coupled to Choke"}
        </button>
      </div>`;

    const badge = card.querySelector("#pwf-mode-badge");
    badge.addEventListener("click", () => {
      if (state.inputs?.wellbore?.targetPwfPsiOverride == null) return;
      stopActiveSweep();
      window.StudioAudio?.playClick();
      state.inputs.wellbore.targetPwfPsiOverride = null;
      updatePwfCardVisual();
      scheduleSimUpdate();
    });

    if (isOverride) state.inputs.wellbore.targetPwfPsiOverride = curPwf;
    const pwfRow = createNumericControl({
      label: "Sandface Pwf",
      path: "wellbore.targetPwfPsiOverride",
      min: 0, max: pr, step: 10, unit: "psi", decimals: 0,
      getLiveValue: () => state.inputs?.wellbore?.targetPwfPsiOverride ?? state.snapshot?.nodal?.operatingPwfPsi ?? pr,
      onChangeExtra: v => {
        stopActiveSweep();
        window.StudioAudio?.unlock();
        state.inputs.wellbore.targetPwfPsiOverride = v;
        updatePwfCardVisual();
      }
    });
    const pwfSlider = pwfRow.querySelector(".param-slider");

    const wrap = document.createElement("div");
    wrap.className = "pwf-dual-wrap";
    pwfSlider.parentNode.insertBefore(wrap, pwfSlider);
    wrap.appendChild(pwfSlider);
    wrap.insertAdjacentHTML("beforeend", `
      <div id="pwf-pb-tick" class="pwf-pb-tick" style="left:${pbPct.toFixed(1)}%"></div>
      <div id="pwf-pb-lbl" class="pwf-pb-lbl" style="left:${lblPct.toFixed(1)}%">Pb ${pb.toFixed(0)}</div>
    `);

    card.appendChild(pwfRow);
    container.appendChild(card);
  }

  function updateChokeDialVisual() {
    if (!state.inputs) return;
    const open = Number(state.inputs.choke.openingPct);
    const bean = Number(state.inputs.choke.beanSize64thIn);
    const g = document.getElementById("hud-choke-spokes");
    if (g) g.setAttribute("transform", `rotate(${((open / 100) * 300 - 150).toFixed(1)} 30 30)`);
    const arc = document.getElementById("choke-hero-arc");
    if (arc) arc.setAttribute("stroke-dasharray", `${(open / 100 * 150.8).toFixed(1)} 150.8`);
    const meta = document.getElementById("choke-hero-meta");
    if (meta) meta.textContent = `Bean: ${bean.toFixed(1)}/64" · ${state.snapshot?.nodal?.isCriticalChokeFlow ? "CRITICAL (Sonic)" : "Subcritical"}`;
    syncNumericControl("choke.openingPct", open);
    syncNumericControl("choke.beanSize64thIn", bean);
  }

  function updatePwfCardVisual() {
    if (!state.inputs) return;
    const pr = Math.max(100, Number(state.inputs.reservoir?.reservoirPressurePsi ?? 3000));
    const pb = Math.max(0, Math.min(pr, Number(state.snapshot?.pvt?.activePbPsi ?? state.inputs.reservoir?.bubblePointPressurePsi ?? 2130)));
    const override = state.inputs.wellbore?.targetPwfPsiOverride;
    const isOverride = override !== null && override !== undefined;
    const pwf = Math.max(0, Math.min(pr, Number(isOverride ? override : (state.snapshot?.nodal?.operatingPwfPsi ?? pr))));

    const badge = document.getElementById("pwf-mode-badge");
    if (badge) {
      badge.className = `hero-mode-badge ${isOverride ? "pwf-study" : "coupled"}`;
      badge.textContent = isOverride ? "Study Override · Re-Couple" : "Coupled to Choke";
      badge.title = isOverride ? "Click to re-couple Pwf to Wellhead Choke" : "Driven by Wellhead Choke (IPR = VLP)";
    }
    const row = document.querySelector(`.param-row[data-param-path="wellbore.targetPwfPsiOverride"]`);
    if (row) {
      const sl = row.querySelector(".param-slider");
      if (sl) sl.max = String(pr);
    }
    syncNumericControl("wellbore.targetPwfPsiOverride", pwf);

    const pbPct = (pb / pr) * 100;
    const tick = document.getElementById("pwf-pb-tick");
    const lbl = document.getElementById("pwf-pb-lbl");
    if (tick) tick.style.left = `${pbPct.toFixed(1)}%`;
    if (lbl) {
      lbl.style.left = `${Math.max(13, Math.min(87, pbPct)).toFixed(1)}%`;
      lbl.textContent = `Pb ${pb.toFixed(0)}`;
    }
  }

  function syncLeftRailDynamicValues() {
    updateChokeDialVisual();
    updatePwfCardVisual();
  }

  function renderLeftRail() {
    if (!state.inputs) return;
    const body = el("left-rail-body");
    body.innerHTML = "";

    // Pin Choke Handwheel + Bottomhole Pwf Drawdown Study Card at top
    renderChokeHeroCard(body);
    renderPwfHeroCard(body);

    const tab = state.activeLeftTab;
    if (tab === "reservoir") {
      const m = state.inputs.reservoir.model;
      body.appendChild(createSelectControl({
        label: "IPR Correlation Model",
        path: "reservoir.model",
        options: [
          { value: "vogelUndersaturated", label: "Vogel Undersaturated (Pr > Pb)" },
          { value: "vogelSaturated", label: "Vogel Saturated (Pr ≤ Pb)" },
          { value: "darcySaturated", label: "Darcy Linear PSS" },
          { value: "standingFlowEfficiency", label: "Standing FE & Future IPR" },
          { value: "wigginsThreePhase", label: "Wiggins 3-Phase IPR" },
          { value: "fetkovichPowerLaw", label: "Fetkovich Power-Law (C, n)" },
          { value: "klinsClark", label: "Klins-Clark (Exponent d)" },
          { value: "muskatEvingerCase3", label: "Muskat-Evinger Case 3" },
          { value: "commingledZonal", label: "Commingled Oil-Water Crossflow" },
          { value: "horizontalWell", label: "Horizontal Well (Joshi/Borisov)" }
        ],
        onChangeExtra: () => renderLeftRail()
      }));

      body.appendChild(createNumericControl({ label: "Avg Reservoir Pressure Pr", path: "reservoir.reservoirPressurePsi", min: 400, max: 6000, step: 25, unit: "psi" }));
      body.appendChild(createNumericControl({ label: "Bubble-Point Pressure Pb", path: "reservoir.bubblePointPressurePsi", min: 150, max: 4800, step: 25, unit: "psi" }));

      if (m === "horizontalWell") {
        body.appendChild(createSelectControl({
          label: "Horizontal Method",
          path: "reservoir.horizontalMethod",
          options: [
            { value: "joshi", label: "Joshi (1991)" },
            { value: "borisov", label: "Borisov (1984)" },
            { value: "gigerReissJourdan", label: "Giger-Reiss-Jourdan" },
            { value: "renardDupuy", label: "Renard-Dupuy" }
          ]
        }));
        body.appendChild(createNumericControl({ label: "Horizontal Length L", path: "reservoir.horizontalLengthFt", min: 200, max: 6000, step: 50, unit: "ft" }));
        body.appendChild(createNumericControl({ label: "Permeability kh", path: "reservoir.permeabilityMd", min: 1, max: 500, step: 5, unit: "md" }));
        body.appendChild(createNumericControl({ label: "Vertical Perm kv", path: "reservoir.verticalPermeabilityMd", min: 1, max: 500, step: 5, unit: "md" }));
      } else {
        body.appendChild(createToggleControl({
          label: "Compute J from Darcy (k, h, s)",
          path: "reservoir.useDarcyProperties",
          onChangeExtra: () => renderLeftRail()
        }));
        if (state.inputs.reservoir.useDarcyProperties) {
          body.appendChild(createNumericControl({ label: "Permeability k", path: "reservoir.permeabilityMd", min: 1, max: 500, step: 2, unit: "md" }));
          body.appendChild(createNumericControl({ label: "Net Pay h", path: "reservoir.netPayFt", min: 5, max: 200, step: 1, unit: "ft" }));
          body.appendChild(createNumericControl({ label: "Skin Factor s", path: "reservoir.skinFactor", min: -4, max: 20, step: 0.25, unit: "", decimals: 2 }));
        } else {
          body.appendChild(createNumericControl({ label: "Productivity Index J", path: "reservoir.productivityIndex", min: 0.05, max: 12, step: 0.05, unit: "STB/d/psi", decimals: 2 }));
        }
      }

      if (m === "standingFlowEfficiency") {
        body.appendChild(createNumericControl({ label: "Flow Efficiency FE", path: "reservoir.flowEfficiency", min: 0.3, max: 2.0, step: 0.05, unit: "", decimals: 2 }));
      }
      if (m === "fetkovichPowerLaw") {
        body.appendChild(createNumericControl({ label: "Fetkovich Exponent n", path: "reservoir.fetkovichN", min: 0.5, max: 1.0, step: 0.01, unit: "", decimals: 3 }));
      }

      body.appendChild(createNumericControl({ label: "Water Cut WC", path: "reservoir.waterCutPct", min: 0, max: 85, step: 1, unit: "%" }));
      body.appendChild(createNumericControl({ label: "Future Pressure Pr,f", path: "reservoir.futureReservoirPressurePsi", min: 300, max: 5500, step: 25, unit: "psi" }));
      body.appendChild(createNumericControl({ label: "Oil Gravity", path: "reservoir.apiGravity", min: 15, max: 55, step: 0.5, unit: "°API", decimals: 1 }));
      body.appendChild(createNumericControl({ label: "Reservoir Temp", path: "reservoir.reservoirTempF", min: 90, max: 300, step: 5, unit: "°F" }));
      body.appendChild(createNumericControl({ label: "Solution GOR Rsb", path: "reservoir.solutionGorScfStb", min: 100, max: 2400, step: 25, unit: "scf/STB" }));
    } else if (tab === "wellbore") {
      body.appendChild(createSelectControl({
        label: "Vertical Lift Correlation",
        path: "wellbore.vlpMethod",
        options: [
          { value: "beggsBrill", label: "Beggs & Brill (1973 Segmental)" },
          { value: "ros", label: "Ros Slip Holdup (PE18)" },
          { value: "poettmannCarpenter", label: "Poettmann-Carpenter (PE18)" },
          { value: "gilbertChart", label: "Gilbert Working Charts (PE19)" }
        ]
      }));
      body.appendChild(createNumericControl({ label: "Tubing Depth MD", path: "wellbore.tubingDepthFt", min: 1500, max: 15000, step: 250, unit: "ft" }));
      body.appendChild(createNumericControl({ label: "Tubing ID", path: "wellbore.tubingIdIn", min: 1.38, max: 4.5, step: 0.05, unit: "in", decimals: 3 }));
      body.appendChild(createNumericControl({ label: "Wellbore Deviation θ", path: "wellbore.deviationDeg", min: 25, max: 90, step: 5, unit: "deg" }));
      body.appendChild(createNumericControl({ label: "Producing GLR", path: "wellbore.glrScfStb", min: 100, max: 5000, step: 25, unit: "scf/STB" }));
      body.appendChild(createNumericControl({ label: "Flowline Length Lf", path: "midstream.flowlineLengthFt", min: 100, max: 8000, step: 100, unit: "ft" }));
      body.appendChild(createNumericControl({ label: "Flowline ID df", path: "midstream.flowlineIdIn", min: 2.0, max: 8.0, step: 0.5, unit: "in", decimals: 1 }));
      body.appendChild(createNumericControl({ label: "API RP 14E C-Factor", path: "midstream.api14ECFactor", min: 75, max: 150, step: 5, unit: "" }));
    } else {
      body.appendChild(createNumericControl({ label: "1st-Stage HP Separator", path: "midstream.hpSeparatorPsia", min: 60, max: 750, step: 10, unit: "psia" }));
      body.appendChild(createNumericControl({ label: "HP Separator Temp", path: "midstream.hpSeparatorTempF", min: 55, max: 150, step: 2, unit: "°F" }));
      body.appendChild(createNumericControl({ label: "2nd-Stage MP Separator", path: "midstream.mpSeparatorPsia", min: 25, max: 380, step: 5, unit: "psia" }));
      body.appendChild(createNumericControl({ label: "3rd-Stage LP Separator", path: "midstream.lpSeparatorPsia", min: 16, max: 110, step: 2, unit: "psia" }));
      body.appendChild(createNumericControl({ label: "Heater-Treater Temp", path: "midstream.treaterTempF", min: 90, max: 210, step: 2, unit: "°F" }));
      body.appendChild(createNumericControl({ label: "Desalter Wash Water", path: "midstream.washWaterPct", min: 1, max: 14, step: 0.5, unit: "%", decimals: 1 }));
      body.appendChild(createNumericControl({ label: "Hydrocyclone ΔP", path: "midstream.hydrocycloneDeltaPPsi", min: 8, max: 70, step: 2, unit: "psi" }));
      body.appendChild(createNumericControl({ label: "Gas Compressor Disch.", path: "midstream.compressorDischargePsia", min: 400, max: 1600, step: 25, unit: "psia" }));
      body.appendChild(createNumericControl({ label: "TEG Circulation Rate", path: "midstream.tegCirculationGpm", min: 2, max: 30, step: 0.5, unit: "gpm", decimals: 1 }));
      body.appendChild(createNumericControl({ label: "Export Pipe Length", path: "midstream.exportPipelineLengthMiles", min: 2, max: 60, step: 1, unit: "mi" }));
    }
  }

  function buildUnitTelemetry(uid, s) {
    const n = s.nodal, m = s.midstream, p = s.pvt;
    switch (uid) {
      case "reservoir":
        return [
          ["Static Pressure Pr", `${s.inputs.reservoir.reservoirPressurePsi.toFixed(0)} psi`],
          ["Bubble Point Pb", `${p.activePbPsi.toFixed(0)} psi`],
          ["Sandface Pwf", `${n.operatingPwfPsi.toFixed(0)} psi`],
          ["AOF Potential", `${s.ipr.qomaxStbd.toFixed(0)} STB/d`],
          ["Productivity J", `${s.ipr.effectiveJ.toFixed(3)} STB/d/psi`],
          ["Boyle Bubble Scale", p.sandfaceBubbleRadiusScale > 0 ? `${p.sandfaceBubbleRadiusScale.toFixed(2)}x` : "0 (Liquid)"]
        ];
      case "wellbore":
        return [
          ["Tubing Shoe Pwf", `${n.operatingPwfPsi.toFixed(0)} psi`],
          ["Tubing Head Pwh", `${n.wellheadPressurePsi.toFixed(0)} psi`],
          ["Hydrostatic ΔP", `${s.vlp.hydrostaticDropPsi.toFixed(0)} psi`],
          ["Friction ΔP", `${s.vlp.frictionDropPsi.toFixed(0)} psi`],
          ["Liquid Holdup HL", `${(s.vlp.liquidHoldup * 100).toFixed(1)} %`],
          ["Mix Density ρm", `${s.vlp.mixtureDensityLbFt3.toFixed(1)} lb/ft³`]
        ];
      case "wellheadChoke":
        return [
          ["Upstream Pwh", `${n.wellheadPressurePsi.toFixed(0)} psi`],
          ["Downstream Pdsc", `${n.downstreamChokePsi.toFixed(0)} psi`],
          ["Choke ΔP5", `${n.deltaP5ChokePsi.toFixed(0)} psi`],
          ["Choke Ratio", `${n.chokeCritRatio.toFixed(3)} (${n.isCriticalChokeFlow ? "Sonic" : "Subcrit"})`],
          ["JT Cooling ΔT", `${n.jouleThomsonDeltaTF.toFixed(1)} °F`],
          ["Wellhead Temp", `${n.wellheadTempF.toFixed(1)} °F`]
        ];
      case "flowlineManifold":
        return [
          ["Manifold Inlet", `${m.flowline.manifoldPressurePsia.toFixed(0)} psia`],
          ["Sep Inlet", `${m.flowline.separatorInletPsia.toFixed(0)} psia`],
          ["Flowline ΔP6", `${m.flowline.flowlineDeltaPPsi.toFixed(1)} psi`],
          ["Flow Regime", m.flowline.flowRegime],
          ["Mix Velocity vm", `${m.flowline.mixtureVelocityFps.toFixed(1)} ft/s`],
          ["API 14E Ve", `${m.flowline.erosionalVelocityFps.toFixed(1)} ft/s (${(m.flowline.erosionalRatio * 100).toFixed(0)}%)`]
        ];
      case "separatorTrain": {
        const sep = m.separatorTrain;
        return [
          ["Stock-Tank Oil", `${sep.stockTankOilStbd.toFixed(0)} STB/d`],
          ["Total Flash Gas", `${sep.totalGasMscfd.toFixed(0)} Mscf/d`],
          ["Stock-Tank API", `${sep.stockTankApi.toFixed(2)} °API`],
          ["Overall Bo / Rs", `${sep.overallBoRbStb.toFixed(3)} · ${sep.overallRsScfStb.toFixed(0)}`],
          ["Optimum P1", `${sep.optimumFirstStagePsia.toFixed(0)} psia`],
          ["HP / MP / LP P", `${sep.stages[0].pressurePsia.toFixed(0)} / ${sep.stages[1].pressurePsia.toFixed(0)} / ${sep.stages[2].pressurePsia.toFixed(0)}`]
        ];
      }
      case "treaterDesalter": {
        const tr = m.treaterDesalter;
        return [
          ["Inlet → Out BS&W", `${tr.inletBswPct.toFixed(2)}% → ${tr.outletBswPct.toFixed(2)}%`],
          ["Inlet → Out Salt", `${tr.saltInPtb.toFixed(0)} → ${tr.saltOutPtb.toFixed(1)} PTB`],
          ["Treater Temp", `${tr.heaterTempF.toFixed(0)} °F`],
          ["Thermal Duty", `${tr.heatDutyMMBtuHr.toFixed(2)} MMBtu/hr`],
          ["Emulsion Visc", `${tr.emulsionViscosityCp.toFixed(2)} cp`],
          ["Export Spec", tr.specMet ? "PASS (≤0.5% / ≤10 PTB)" : "OFF-SPEC"]
        ];
      }
      case "producedWater": {
        const w = m.producedWater;
        return [
          ["Water Rate", `${w.waterRateBwpd.toFixed(0)} BWPD`],
          ["Oil In → Out", `${w.oilInWaterInPpm.toFixed(0)} → ${w.oilInWaterOutPpm.toFixed(1)} mg/L`],
          ["Hydrocyclone Eff", `${w.skimEfficiencyPct.toFixed(1)} %`],
          ["Reject ΔP", `${w.hydrocycloneDeltaPPsi.toFixed(0)} psi`],
          ["Skim Recovered", `${w.recoveredSkimOilBpd.toFixed(2)} STB/d`],
          ["Reinjection Spec", w.reinjectionSpecMet ? "PASS (≤29 mg/L)" : "EXCEEDED"]
        ];
      }
      case "gasConditioning": {
        const g = m.gasConditioning;
        return [
          ["Inlet Gas", `${g.inletGasMscfd.toFixed(0)} Mscf/d`],
          ["Scrubber NGL", `${g.scrubberCondensateBpd.toFixed(1)} bpd`],
          ["Ps → Pd", `${g.suctionPressurePsia.toFixed(0)} → ${g.dischargePressurePsia.toFixed(0)} psia`],
          ["Comp Stages / HP", `${g.compressionStages} Stg · ${g.compressorPowerHp.toFixed(0)} HP`],
          ["TEG H2O Out", `${g.tegWaterOutLbMmscf.toFixed(2)} lb/MMscf`],
          ["Pipeline Spec", g.pipelineGasSpecMet ? "PASS (≤7 lb/MMscf)" : "WET GAS"]
        ];
      }
      default: {
        const ex = m.storageLactExport;
        return [
          ["Tank Level", `${ex.tankLevelPct.toFixed(1)} % (${ex.tankCapacityBbl.toFixed(0)} bbl)`],
          ["VRU Gas", `${ex.vaporRecoveryMscfd.toFixed(1)} Mscf/d`],
          ["LACT Net Oil", `${ex.lactNetStandardOilStbd.toFixed(0)} STB/d`],
          ["Pump Power", `${ex.exportPumpPowerHp.toFixed(1)} HP`],
          ["Pipe Inlet → Out", `${ex.exportPipelineInletPsia.toFixed(0)} → ${ex.exportPipelineOutletPsia.toFixed(0)} psia`],
          ["Pipeline ΔP", `${ex.exportPipelineDeltaPPsi.toFixed(1)} psi`]
        ];
      }
    }
  }

  function wrapBdiNums(str) {
    return str.replace(/([A-Za-z0-9Δμρ]+(?:[./°%-][A-Za-z0-9Δμρ]+)*(?:\s*(?:psi|psia|psig|STB\/d|Mscf\/d|BWPD|mg\/L|lb\/MMscf|PTB|°F|°API|cp|ft\/s))?)/g,
      m => `<bdi dir="ltr">${m}</bdi>`);
  }

  function renderExplainer() {
    const uid = state.selectedUnit;
    const def = state.explainers[uid.toLowerCase()];
    if (!def || !state.snapshot) return;

    const isAr = state.explainerLang === "ar";
    el("explainer-lang-btn").textContent = isAr ? "EN" : "العربية";

    document.querySelectorAll(".unit-chip").forEach(c => {
      c.classList.toggle("active", c.dataset.unit === uid);
    });

    const telRows = buildUnitTelemetry(uid, state.snapshot);
    const unitAlarms = (state.snapshot.alarms || []).filter(a => a.unit.toLowerCase() === uid.toLowerCase());

    const body = el("right-rail-body");
    body.innerHTML = `
      <div>
        <div class="explainer-citation">${def.code} · ${def.citation}</div>
        <h3 class="explainer-title ${isAr ? "mechanism-box rtl" : ""}" style="background:none;border:none;padding:2px 0;font-size:15px;">${isAr ? def.nameAr : def.nameEn}</h3>
      </div>

      <div class="telemetry-grid">
        ${telRows.map(([k, v]) => `<div class="tel-cell"><div class="tel-k">${k}</div><div class="tel-v">${v}</div></div>`).join("")}
      </div>

      ${unitAlarms.map(a => `<div class="alarm-banner ${a.severity} ${isAr ? "rtl" : ""}">${isAr ? wrapBdiNums(a.titleAr) : a.titleEn}</div>`).join("")}

      <div>
        <div class="param-section-title">${isAr ? "الآلية الفيزيائية" : "Physical Mechanism"}</div>
        <div class="mechanism-box ${isAr ? "rtl" : ""}">
          ${isAr ? wrapBdiNums(def.mechanismAr) : def.mechanismEn}
        </div>
      </div>

      <div>
        <div class="param-section-title">${isAr ? "المعادلات الحاكمة (رموز ووحدات هندسية)" : "Governing Equations (LaTeX)"}</div>
        <div id="explainer-eq-list" style="display:flex;flex-direction:column;gap:8px;"></div>
      </div>
    `;

    const eqList = el("explainer-eq-list");
    (def.equations || []).forEach(eq => {
      const card = document.createElement("div");
      card.className = "eq-card";
      card.innerHTML = `
        <div class="eq-label ${isAr ? "rtl" : ""}">${isAr ? eq.labelAr : eq.labelEn}</div>
        <div class="eq-math"></div>
      `;
      eqList.appendChild(card);
      const mathEl = card.querySelector(".eq-math");
      if (window.katex) {
        try {
          window.katex.render(eq.latex, mathEl, { displayMode: true, throwOnError: false });
        } catch {
          mathEl.textContent = eq.latex;
        }
      } else {
        mathEl.textContent = eq.latex;
      }
    });
  }

  function renderBottomKpis() {
    if (!state.snapshot) return;
    const n = state.snapshot.nodal;
    const m = state.snapshot.midstream;
    const pvt = state.snapshot.pvt;
    const pb = pvt.activePbPsi;
    const belowPb = n.operatingPwfPsi < pb;

    el("kpi-strip").innerHTML = `
      <div class="kpi-item"><span class="kpi-lbl">Pwf</span><span class="kpi-num ${belowPb ? "cyan" : ""}">${n.operatingPwfPsi.toFixed(0)} psi</span></div>
      <div class="kpi-item"><span class="kpi-lbl">Pb</span><span class="kpi-num">${pb.toFixed(0)} psi</span></div>
      <div class="kpi-item"><span class="kpi-lbl">Qo</span><span class="kpi-num accent">${n.operatingOilStbd.toFixed(0)} STB/d</span></div>
      <div class="kpi-item"><span class="kpi-lbl">Qg</span><span class="kpi-num cyan">${n.operatingGasMscfd.toFixed(0)} Mscf/d</span></div>
      <div class="kpi-item"><span class="kpi-lbl">Pwh</span><span class="kpi-num">${n.wellheadPressurePsi.toFixed(0)} psi</span></div>
      <div class="kpi-item"><span class="kpi-lbl">Choke</span><span class="kpi-num accent">${state.inputs.choke.openingPct.toFixed(0)}%</span></div>
      <div class="kpi-item"><span class="kpi-lbl">Tank API</span><span class="kpi-num good">${m.separatorTrain.stockTankApi.toFixed(1)}°</span></div>
      <div class="kpi-item"><span class="kpi-lbl">LACT Net</span><span class="kpi-num good">${m.storageLactExport.lactNetStandardOilStbd.toFixed(0)} STB/d</span></div>
    `;

    // Sync Subsurface Fluid Gauges inside Study Pod
    const kro = pvt.sandfaceKro ?? 1.0;
    const sg = pvt.sandfaceGasSatPct ?? 0.0;
    const viscMult = pvt.viscosityMultiplier ?? 1.0;
    if (el("sg-kro")) {
      el("sg-kro").textContent = kro.toFixed(2);
      el("sg-kro-bar").style.width = `${Math.min(100, kro * 100).toFixed(0)}%`;
      el("sg-sg").textContent = `${sg.toFixed(1)}%`;
      el("sg-sg-bar").style.width = `${Math.min(100, sg * 2.1).toFixed(0)}%`;
      el("sg-muo").textContent = `${viscMult.toFixed(2)}x`;
      el("sg-muo-bar").style.width = `${Math.min(100, (viscMult / 2.2) * 100).toFixed(0)}%`;
    }
  }

  function renderPresetModal(filterText = "") {
    const list = el("preset-list");
    const q = filterText.trim().toLowerCase();
    const groups = new Map();
    for (const p of state.presets) {
      if (q && !(p.title + " " + p.subtitle + " " + p.sourceCitation + " " + p.category).toLowerCase().includes(q)) continue;
      if (!groups.has(p.category)) groups.set(p.category, []);
      groups.get(p.category).push(p);
    }

    list.innerHTML = "";
    for (const [cat, items] of groups.entries()) {
      const sec = document.createElement("div");
      sec.innerHTML = `<div class="preset-cat-title">${cat}</div><div class="preset-grid"></div>`;
      const grid = sec.querySelector(".preset-grid");
      items.forEach(p => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = `preset-card ${state.inputs?.activePresetId === p.id ? "active" : ""}`;
        card.innerHTML = `
          <span class="preset-card-cite">${p.sourceCitation}</span>
          <span class="preset-card-title">${p.title}</span>
          <span class="preset-card-sub">${p.subtitle}</span>
          <span class="preset-card-exp">${p.expectedSummary}</span>
        `;
        card.addEventListener("click", () => {
          window.StudioAudio.playPreset();
          el("preset-modal").classList.add("hidden");
          cancelPendingSimUpdate();
          postHost({ type: "applyPreset", presetId: p.id });
        });
        grid.appendChild(card);
      });
      list.appendChild(sec);
    }
  }

  function syncCrewToggleUi() {
    const btn = el("crew-btn");
    if (!btn) return;
    const is3d = state.viewMode === "3d";
    const showInCurrentView = !is3d && state.crewOn;
    btn.disabled = is3d;
    btn.classList.toggle("active", showInCurrentView);
    btn.textContent = is3d ? "Crew: Off" : (state.crewOn ? "Crew: 2D Mascots" : "Crew: Off");
    btn.title = is3d
      ? "3D PBR Digital Twin stays clean (Crew: Off); switch to 2D Plant or IPR Flow for 2D Mascots"
      : "Toggle Crew: Off / 2D Mascots";
    if (crew) crew.setEnabled(state.viewMode === "2d" && state.crewOn);
    if (scene2d) scene2d.setCrewOn(state.crewOn);
    if (wellboreFlow) wellboreFlow.setCrewOn(state.crewOn);
  }

  function switchViewMode(mode) {
    state.viewMode = mode;
    document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === mode));

    const c3d = el("canvas-3d");
    const c2d = el("canvas-2d");
    const chartStage = el("chart-stage");
    const crewLayer = el("crew-layer");

    scene3d.stop();
    scene2d.stop();
    wellboreFlow?.stop();
    c3d.classList.add("hidden");
    c2d.classList.add("hidden");
    chartStage.classList.add("hidden");
    el("cam-strip-3d")?.classList.toggle("hidden", mode !== "3d");

    if (mode === "3d") {
      c3d.classList.remove("hidden");
      el("study-pod").classList.remove("hidden");
      scene3d.resize();
      scene3d.start();
    } else if (mode === "2d") {
      c2d.classList.remove("hidden");
      el("study-pod").classList.remove("hidden");
      scene2d.start();
    } else {
      chartStage.classList.remove("hidden");
      el("study-pod").classList.add("hidden");
      crewLayer.classList.add("hidden");
      const isIpr = mode === "ipr";
      chartStage.classList.toggle("ipr-split", isIpr);
      el("chart-canvas-wrap")?.classList.toggle("ipr-split-grid", isIpr);
      el("wellbore-flow-pane")?.classList.toggle("hidden", !isIpr);
      [
        "ipr-shutin-btn", "ipr-pb-btn", "ipr-sweep-btn", "ipr-aof-btn", "ipr-zoom-btn",
        "btn-ipr-submode", "btn-ipr-vlp", "btn-ipr-linj"
      ].forEach(id => el(id)?.classList.toggle("hidden", !isIpr));
      el("chart-ipr-tools")?.querySelectorAll(".tool-sep").forEach(sep => sep.classList.toggle("hidden", !isIpr));

      const titles = {
        ipr: ["IPR, Nodal & Live Wellbore Flow", "Drag curve point, sweep Pwf through Pb, or turn Choke to watch gas nucleation & Taylor slugging"],
        pvt: ["Live PVT Curves & First-Bubble Boyle Expansion", "Standing Rs & Bo, Beggs-Robinson Viscosity, DAK Z-Factor, and Bubble Growth below Pb"],
        separator: ["3-Stage Flash & Optimum 1st-Stage Pressure (Tarek Ch. 15)", "Rachford-Rice stage separation sweep maximizing stock-tank °API and minimizing Bo & GOR"]
      };
      el("chart-title").textContent = titles[mode][0];
      el("chart-sub").textContent = titles[mode][1];
      charts.setMode(mode);
      if (isIpr) {
        wellboreFlow?.setSpeed(state.speed);
        wellboreFlow?.start();
      }
      requestAnimationFrame(() => charts.render());
    }
    syncCrewToggleUi();
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    el("theme-btn").textContent = theme === "dark" ? "Daylight" : "Dark";
    if (scene3d) scene3d.applyTheme(theme);
    if (charts && state.viewMode !== "3d" && state.viewMode !== "2d") charts.render();
  }

  function selectUnit(uid) {
    state.selectedUnit = uid;
    window.StudioAudio.playClick();
    if (scene3d) scene3d.setSelectedUnit(uid);
    if (scene2d) scene2d.setSelectedUnit(uid);
    if (!state.rightRailOpen) toggleRightRail(true);
    renderExplainer();
  }

  function toggleLeftRail(force = null) {
    state.leftRailOpen = force !== null ? force : !state.leftRailOpen;
    el("rail-left").classList.toggle("collapsed", !state.leftRailOpen);
    el("studio-shell").classList.toggle("rail-left-open", state.leftRailOpen);
    el("toggle-left-btn").classList.toggle("active", state.leftRailOpen);
    if (charts && !el("chart-stage").classList.contains("hidden")) setTimeout(() => charts.render(), 210);
  }

  function toggleRightRail(force = null) {
    state.rightRailOpen = force !== null ? force : !state.rightRailOpen;
    el("rail-right").classList.toggle("collapsed", !state.rightRailOpen);
    el("studio-shell").classList.toggle("rail-right-open", state.rightRailOpen);
    el("toggle-right-btn").classList.toggle("active", state.rightRailOpen);
    if (charts && !el("chart-stage").classList.contains("hidden")) setTimeout(() => charts.render(), 210);
  }

  function updateIprButtonStates() {
    if (!state.snapshot || !state.inputs) return;
    const n = state.snapshot.nodal;
    const pr = Math.max(100, Number(state.inputs.reservoir.reservoirPressurePsi));
    const pb = state.snapshot.pvt.activePbPsi;
    const isShut = n.operatingOilStbd <= 0.5;
    const atPb = !isShut && Math.abs(n.operatingPwfPsi - pb) <= Math.max(18, pr * 0.015);
    const atAof = !isShut && n.operatingPwfPsi <= 15;
    el("ipr-shutin-btn")?.classList.toggle("active", isShut);
    el("ipr-pb-btn")?.classList.toggle("active", atPb);
    el("ipr-aof-btn")?.classList.toggle("active", atAof);
  }

  function updateSnapshot(snapshot, isPresetLoad = false) {
    const prevSlug = state.snapshot?.nodal?.slugIntensity ?? 0;
    state.snapshot = snapshot;
    state.inputs = snapshot.inputs;

    const activePreset = state.presets.find(p => p.id === state.inputs.activePresetId);
    if (activePreset) {
      el("active-preset-name").textContent = activePreset.title;
      el("active-preset-badge").textContent = activePreset.sourceCitation.split(" ")[0];
    }

    if (isPresetLoad) renderLeftRail();
    else syncLeftRailDynamicValues();

    scene3d.setSnapshot(snapshot);
    scene2d.setSnapshot(snapshot);
    wellboreFlow?.setSnapshot(snapshot);
    charts.setSnapshot(snapshot);
    crew.notifyState(snapshot);
    window.StudioAudio?.updateFromState(snapshot, state.speed);

    const currSlug = snapshot.nodal?.slugIntensity ?? 0;
    if (prevSlug < 0.18 && currSlug >= 0.25 && state.speed > 0 && snapshot.nodal?.operatingOilStbd > 0.5) {
      window.StudioAudio?.playSlugThump(currSlug);
    }

    updateIprButtonStates();
    renderExplainer();
    renderBottomKpis();
  }

  function stopActiveSweep() {
    if (sweepTimer) {
      clearInterval(sweepTimer);
      sweepTimer = null;
    }
    sweepKind = null;
    el("btn-auto-sweep")?.classList.remove("active");
    if (el("auto-sweep-lbl")) el("auto-sweep-lbl").textContent = "Auto-Sweep";
    if (el("ipr-sweep-btn")) {
      el("ipr-sweep-btn").classList.remove("active");
      el("ipr-sweep-btn").textContent = "Auto-Sweep";
    }
  }

  function triggerFirstBubbleFeedback() {
    scene3d.triggerFirstBubblePulse();
    scene2d.triggerFirstBubblePulse();
    wellboreFlow?.triggerFirstBubblePulse();
    window.StudioAudio?.unlock();
    window.StudioAudio?.playFirstBubble();
  }

  function setSandfaceZoom(on) {
    state.sandfaceZoom = !!on;
    el("btn-zoom-sandface")?.classList.toggle("active", state.sandfaceZoom);
    el("ipr-zoom-btn")?.classList.toggle("active", state.sandfaceZoom);
    scene3d.setSandfaceZoom(state.sandfaceZoom);
    scene2d.setSandfaceZoom(state.sandfaceZoom);
    wellboreFlow?.setSandfaceZoom(state.sandfaceZoom);
  }

  function applyDrawdownStudyPwf(targetPwf, rebuildRail = false) {
    stopActiveSweep();
    if (!state.inputs) return;
    const pr = Math.max(100, Number(state.inputs.reservoir.reservoirPressurePsi));
    state.inputs.wellbore.targetPwfPsiOverride = Math.max(0, Math.min(pr, Math.round(targetPwf)));
    if (rebuildRail) renderLeftRail();
    else syncLeftRailDynamicValues();
    scheduleSimUpdate();
  }

  function wireEvents() {
    // View mode buttons
    document.querySelectorAll("[data-view]").forEach(btn => {
      btn.addEventListener("click", () => {
        window.StudioAudio.playClick();
        switchViewMode(btn.dataset.view);
      });
    });

    // Study Speed buttons (0.5x Study default)
    document.querySelectorAll("[data-speed]").forEach(btn => {
      btn.addEventListener("click", () => {
        window.StudioAudio?.playClick();
        state.speed = Number(btn.dataset.speed);
        document.querySelectorAll("[data-speed]").forEach(b => b.classList.toggle("active", b === btn));
        scene3d.setSpeed(state.speed);
        scene2d.setSpeed(state.speed);
        wellboreFlow?.setSpeed(state.speed);
        window.StudioAudio?.updateFromState(state.snapshot, state.speed);
      });
    });

    // Left rail tabs
    document.querySelectorAll("[data-left-tab]").forEach(tab => {
      tab.addEventListener("click", () => {
        window.StudioAudio.playClick();
        state.activeLeftTab = tab.dataset.leftTab;
        document.querySelectorAll("[data-left-tab]").forEach(t => t.classList.toggle("active", t === tab));
        renderLeftRail();
      });
    });

    // Unit explainer chips
    document.querySelectorAll(".unit-chip").forEach(ch => {
      ch.addEventListener("click", () => {
        selectUnit(ch.dataset.unit);
      });
    });

    // Camera presets
    document.querySelectorAll("[data-cam]").forEach(btn => {
      btn.addEventListener("click", () => {
        window.StudioAudio.playClick();
        if (state.viewMode !== "3d") switchViewMode("3d");
        scene3d.focusCamera(btn.dataset.cam);
      });
    });

    // Top bar toggles
    el("preset-open-btn").addEventListener("click", () => {
      window.StudioAudio.playClick();
      renderPresetModal(el("preset-search").value);
      el("preset-modal").classList.remove("hidden");
      el("preset-search").focus();
    });
    el("preset-close-btn").addEventListener("click", () => el("preset-modal").classList.add("hidden"));
    el("preset-modal").addEventListener("click", e => {
      if (e.target === el("preset-modal")) el("preset-modal").classList.add("hidden");
    });
    el("preset-search").addEventListener("input", e => renderPresetModal(e.target.value));

    el("theme-btn").addEventListener("click", () => {
      window.StudioAudio.playClick();
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });

    el("crew-btn").addEventListener("click", () => {
      window.StudioAudio?.playClick();
      if (state.viewMode === "3d") {
        // Keep 3D Digital Twin clean; switch to 2D Plant if user clicks while in 3D or toggle preference
        state.crewOn = !state.crewOn;
      } else {
        state.crewOn = !state.crewOn;
      }
      syncCrewToggleUi();
    });

    // Subsurface Study Pod + IPR Flow Toolbar: Shut-In, 1st Bubble Pb, Auto-Sweep, Max AOF, Sandface Zoom
    const startChokeSweep = () => {
      if (sweepKind === "choke") { stopActiveSweep(); return; }
      stopActiveSweep();
      window.StudioAudio?.unlock();
      if (!state.inputs) return;
      sweepKind = "choke";
      el("btn-auto-sweep")?.classList.add("active");
      if (el("auto-sweep-lbl")) el("auto-sweep-lbl").textContent = "Stop Sweep";
      state.inputs.wellbore.targetPwfPsiOverride = null;
      state.inputs.choke.openingPct = 6;
      state.inputs.choke.beanSize64thIn = 7.6;
      let prevAbovePb = true;
      let pauseTicks = 0;
      renderLeftRail();
      scheduleSimUpdate();

      sweepTimer = setInterval(() => {
        if (pauseTicks > 0) { pauseTicks--; return; }
        const curOpen = Number(state.inputs.choke.openingPct);
        const pb = state.snapshot?.pvt?.activePbPsi ?? 2130;
        const pwf = state.snapshot?.nodal?.operatingPwfPsi ?? 3000;
        if (prevAbovePb && pwf <= pb) {
          prevAbovePb = false;
          pauseTicks = 16; // Dramatic 1.8s pause right at First Bubble Pb!
          triggerFirstBubbleFeedback();
          return;
        }
        if (curOpen >= 100) { stopActiveSweep(); return; }
        const nextOpen = Math.min(100, curOpen + 2);
        state.inputs.choke.openingPct = nextOpen;
        state.inputs.choke.beanSize64thIn = Number((4 + 0.6 * nextOpen).toFixed(1));
        window.StudioAudio?.playChokeDetent(nextOpen);
        syncLeftRailDynamicValues();
        scheduleSimUpdate();
      }, 110);
    };

    const startPwfSweep = () => {
      if (sweepKind === "pwf") { stopActiveSweep(); return; }
      stopActiveSweep();
      window.StudioAudio?.unlock();
      if (!state.inputs) return;
      sweepKind = "pwf";
      el("ipr-sweep-btn")?.classList.add("active");
      if (el("ipr-sweep-btn")) el("ipr-sweep-btn").textContent = "Stop Sweep";

      const pr = Math.max(100, Number(state.inputs.reservoir.reservoirPressurePsi));
      const pb = Math.max(0, Math.min(pr, Number(state.snapshot?.pvt?.activePbPsi ?? state.inputs.reservoir.bubblePointPressurePsi ?? 2130)));
      let curPwf = pr;
      let prevAbovePb = pr > pb + 8;
      let pauseTicks = 0;
      const stepPsi = Math.max(14, pr / 52);

      state.inputs.wellbore.targetPwfPsiOverride = pr;
      renderLeftRail();
      scheduleSimUpdate();

      sweepTimer = setInterval(() => {
        if (pauseTicks > 0) { pauseTicks--; return; }
        if (curPwf <= 0) { stopActiveSweep(); return; }
        let nextPwf = Math.max(0, curPwf - stepPsi);
        if (prevAbovePb && nextPwf <= pb) {
          nextPwf = pb;
          prevAbovePb = false;
          pauseTicks = 16; // Pause cleanly right at Bubble Point Pb!
          triggerFirstBubbleFeedback();
        }
        curPwf = nextPwf;
        state.inputs.wellbore.targetPwfPsiOverride = Math.round(curPwf);
        syncLeftRailDynamicValues();
        scheduleSimUpdate();
      }, 95);
    };

    const pulseAtBubblePoint = () => {
      stopActiveSweep();
      window.StudioAudio?.unlock();
      if (!state.inputs || !state.snapshot) return;
      const pb = state.snapshot.pvt.activePbPsi;
      const pr = state.inputs.reservoir.reservoirPressurePsi;
      if (pr > pb) {
        // Undersaturated: exact Pb gives Qo = Qob > 0 and triggers 1st-bubble nucleation
        state.inputs.wellbore.targetPwfPsiOverride = Math.round(pb);
      } else {
        // Saturated (Pr <= Pb): ensure flow is open below Pb rather than shut-in at Pwf = Pr
        state.inputs.wellbore.targetPwfPsiOverride = null;
        const nextOpen = Math.max(24, Number(state.inputs.choke.openingPct || 0));
        state.inputs.choke.openingPct = nextOpen;
        state.inputs.choke.beanSize64thIn = Number((4 + 0.6 * nextOpen).toFixed(1));
      }
      renderLeftRail();
      scheduleSimUpdate();
      triggerFirstBubbleFeedback();
    };

    el("btn-auto-sweep").addEventListener("click", startChokeSweep);
    el("ipr-sweep-btn")?.addEventListener("click", startPwfSweep);

    el("btn-pulse-pb").addEventListener("click", pulseAtBubblePoint);
    el("ipr-pb-btn")?.addEventListener("click", pulseAtBubblePoint);

    el("ipr-shutin-btn")?.addEventListener("click", () => {
      stopActiveSweep();
      window.StudioAudio?.unlock();
      if (!state.inputs) return;
      state.inputs.wellbore.targetPwfPsiOverride = null;
      state.inputs.choke.openingPct = 0;
      state.inputs.choke.beanSize64thIn = 4;
      window.StudioAudio?.playChokeDetent(0);
      renderLeftRail();
      scheduleSimUpdate();
    });

    el("ipr-aof-btn")?.addEventListener("click", () => {
      window.StudioAudio?.unlock();
      window.StudioAudio?.playClick();
      applyDrawdownStudyPwf(0, true);
    });

    el("btn-zoom-sandface").addEventListener("click", () => {
      window.StudioAudio?.playClick();
      setSandfaceZoom(!state.sandfaceZoom);
    });
    el("ipr-zoom-btn")?.addEventListener("click", () => {
      window.StudioAudio?.playClick();
      setSandfaceZoom(!state.sandfaceZoom);
    });

    // Interactive IPR chart controls + Formatted CSV Report Export
    el("btn-ipr-submode").addEventListener("click", () => {
      window.StudioAudio.playClick();
      const next = charts.iprSubMode === "composite" ? "dimensionless" : "composite";
      charts.setIprSubMode(next);
      el("btn-ipr-submode").classList.toggle("active", next === "dimensionless");
      el("btn-ipr-submode").textContent = next === "dimensionless" ? "Composite (Pwf vs Q)" : "Dimensionless Vogel";
    });
    el("btn-ipr-vlp").addEventListener("click", () => {
      window.StudioAudio.playClick();
      charts.setShowVlp(!charts.showVlp);
      el("btn-ipr-vlp").classList.toggle("active", charts.showVlp);
    });
    el("btn-ipr-linj").addEventListener("click", () => {
      window.StudioAudio.playClick();
      charts.setShowLinearJ(!charts.showLinearJ);
      el("btn-ipr-linj").classList.toggle("active", charts.showLinearJ);
    });
    el("btn-export-csv").addEventListener("click", () => {
      window.StudioAudio.playClick();
      const csv = charts.buildCsvReport(state.snapshot);
      if (!csv) return;
      const fn = `Kirkuk_IPR_${state.inputs?.activePresetId || "Simulation"}.csv`;
      if (window.chrome?.webview) {
        postHost({ type: "exportCsv", fileName: fn, csv });
      } else {
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = fn; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    });

    el("mute-btn").addEventListener("click", () => {
      window.StudioAudio.unlock();
      state.muted = !state.muted;
      window.StudioAudio.setMuted(state.muted);
      el("mute-btn").textContent = state.muted ? "Muted" : "Audio";
      el("mute-btn").classList.toggle("active", !state.muted);
    });
    el("vol-slider").addEventListener("input", e => {
      window.StudioAudio.unlock();
      window.StudioAudio.setVolume(Number(e.target.value));
    });

    el("explainer-lang-btn").addEventListener("click", () => {
      window.StudioAudio.playClick();
      state.explainerLang = state.explainerLang === "en" ? "ar" : "en";
      renderExplainer();
    });

    el("toggle-left-btn").addEventListener("click", () => { window.StudioAudio?.playClick(); toggleLeftRail(); });
    el("toggle-right-btn").addEventListener("click", () => { window.StudioAudio?.playClick(); toggleRightRail(); });
    el("chart-back-btn").addEventListener("click", () => { window.StudioAudio?.playClick(); switchViewMode("2d"); });

    // Expose automation QA hook for desktop verification script
    window.__STUDIO_QA__ = {
      setView: v => switchViewMode(v),
      setTheme: t => applyTheme(t),
      setLang: l => { state.explainerLang = l; renderExplainer(); },
      selectUnit: u => selectUnit(u),
      focusCam: c => scene3d.focusCamera(c),
      setCamPose: (pos, tgt) => scene3d.setCamPose(pos, tgt),
      applyPreset: id => { cancelPendingSimUpdate(); postHost({ type: "applyPreset", presetId: id }); },
      setRails: (l, r) => { toggleLeftRail(l); toggleRightRail(r); },
      setSandfaceZoom: on => setSandfaceZoom(on),
      setTargetPwf: pwf => applyDrawdownStudyPwf(pwf, true),
      setChoke: pct => {
        stopActiveSweep();
        if (!state.inputs) return;
        state.inputs.wellbore.targetPwfPsiOverride = null;
        state.inputs.choke.openingPct = Math.max(0, Math.min(100, Number(pct)));
        state.inputs.choke.beanSize64thIn = Number((4 + 0.6 * state.inputs.choke.openingPct).toFixed(1));
        renderLeftRail();
        scheduleSimUpdate();
      },
      pulsePb: () => el("btn-pulse-pb").click(),
      openPresets: on => {
        if (on) { renderPresetModal(""); el("preset-modal").classList.remove("hidden"); }
        else { el("preset-modal").classList.add("hidden"); }
      },
      areModelsReady: () => scene3d?.areModelsReady ? scene3d.areModelsReady() : true,
      get3dDebug: () => scene3d?.getDebugState ? scene3d.getDebugState() : null,
      getLastError: () => window.__QA_LAST_ERR || null
    };
  }

  function bootstrap() {
    if (!window.StudioAudio && window.StudioAudioEngine) {
      window.StudioAudio = new window.StudioAudioEngine();
      const volEl = el("vol-slider");
      if (volEl) window.StudioAudio.setVolume(Number(volEl.value));
    }
    const unlockOnGesture = () => {
      window.StudioAudio?.unlock();
      document.removeEventListener("pointerdown", unlockOnGesture, true);
      document.removeEventListener("keydown", unlockOnGesture, true);
    };
    document.addEventListener("pointerdown", unlockOnGesture, true);
    document.addEventListener("keydown", unlockOnGesture, true);

    scene3d = new window.StudioScene3D(el("canvas-3d"), uid => selectUnit(uid));
    scene2d = new window.StudioScene2D(el("canvas-2d"), uid => selectUnit(uid));
    wellboreFlow = new window.StudioWellboreFlowRenderer(el("wellbore-flow-canvas"));
    wellboreFlow.setCrewOn(state.crewOn);
    wellboreFlow.setSpeed(state.speed);

    charts = new window.StudioCharts(el("chart-canvas"), el("chart-side"), targetPwf => {
      applyDrawdownStudyPwf(targetPwf, false);
    });
    crew = new window.StudioCrew(el("crew-layer"));
    scene2d.setCrewOn(state.crewOn);

    scene2d.onCrewAnchors = (anc, t) => { if (state.viewMode === "2d" && state.crewOn) crew.updatePositions(anc, t); };

    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.addEventListener("message", ev => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === "init") {
          state.presets = msg.presets || [];
          state.explainers = msg.explainers || {};
          updateSnapshot(msg.snapshot, true);
          switchViewMode("ipr");
        } else if (msg.type === "presetApplied") {
          if (msg.focusUnit) {
            const fu = msg.focusUnit.charAt(0).toLowerCase() + msg.focusUnit.slice(1);
            state.selectedUnit = fu;
            scene3d.setSelectedUnit(fu);
            scene2d.setSelectedUnit(fu);
          }
          updateSnapshot(msg.snapshot, true);
        } else if (msg.type === "state") {
          updateSnapshot(msg.snapshot, false);
        }
      });
      postHost({ type: "ready" });
    }

    wireEvents();
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})();
