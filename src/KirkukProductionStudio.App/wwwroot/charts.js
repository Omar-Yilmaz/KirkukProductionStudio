// High-DPI Interactive Charts for IPR/Nodal, Dimensionless Vogel, PVT/Nucleation, Flash & CSV Export
class StudioChartsRenderer {
  constructor(canvas, sideEl, onTargetPwfChange = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.sideEl = sideEl;
    this.onTargetPwfChange = onTargetPwfChange;
    this.mode = "ipr"; // 'ipr' | 'pvt' | 'separator'
    this.iprSubMode = "composite"; // 'composite' | 'dimensionless'
    this.showVlp = true;
    this.showLinearJ = true;
    this.snapshot = null;
    this.hoverPos = null;
    this.dragging = false;
    this.chartGeom = null;

    this.canvas.addEventListener("pointerdown", e => {
      if (this.mode !== "ipr" || !this.chartGeom) return;
      this.dragging = true;
      this.handleDrag(e.clientY);
    });
    window.addEventListener("pointermove", e => {
      if (this.dragging) this.handleDrag(e.clientY);
    });
    window.addEventListener("pointerup", () => {
      this.dragging = false;
    });
    this.canvas.addEventListener("mousemove", e => {
      const rect = this.canvas.getBoundingClientRect();
      this.hoverPos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (!this.dragging) this.render();
    });
    this.canvas.addEventListener("mouseleave", () => {
      this.hoverPos = null;
      this.render();
    });
  }

  handleDrag(clientY) {
    if (!this.chartGeom || !this.snapshot || !this.onTargetPwfChange) return;
    const rect = this.canvas.getBoundingClientRect();
    const y = clientY - rect.top;
    const { pad, ph, pMax } = this.chartGeom;
    const frac = Math.min(1, Math.max(0, 1 - (y - pad.t) / ph));
    const targetPwf = Math.round(frac * pMax);
    this.onTargetPwfChange(targetPwf);
  }

  setMode(mode) { this.mode = mode; this.render(); }
  setIprSubMode(sub) { this.iprSubMode = sub; this.render(); }
  setShowVlp(on) { this.showVlp = !!on; this.render(); }
  setShowLinearJ(on) { this.showLinearJ = !!on; this.render(); }
  setSnapshot(snap) { this.snapshot = snap; this.render(); }

  palette() {
    const light = document.documentElement.getAttribute("data-theme") === "light";
    return light
      ? {
          isLight: true,
          bg: "#FFFFFF",
          grid: "rgba(15, 23, 42, 0.08)",
          axis: "rgba(15, 23, 42, 0.35)",
          text: "#0F172A",
          muted: "#475569",
          amber: "#D97706",
          cyan: "#0284C7",
          good: "#059669",
          danger: "#DC2626",
          violet: "#7C3AED"
        }
      : {
          isLight: false,
          bg: "#111824",
          grid: "rgba(255, 255, 255, 0.07)",
          axis: "rgba(255, 255, 255, 0.30)",
          text: "#F3F6FA",
          muted: "#9EB0C6",
          amber: "#F59E0B",
          cyan: "#38BDF8",
          good: "#10B981",
          danger: "#EF4444",
          violet: "#A78BFA"
        };
  }

  render() {
    if (!this.snapshot) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.floor(rect.width), h = Math.floor(rect.height);
    if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
      this.canvas.width = w * dpr;
      this.canvas.height = h * dpr;
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pal = this.palette();
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);

    if (this.mode === "ipr") this.drawIprNodal(ctx, w, h, pal);
    else if (this.mode === "pvt") this.drawPvtNucleation(ctx, w, h, pal);
    else if (this.mode === "separator") this.drawSeparatorOptimum(ctx, w, h, pal);
  }

  drawGridAndAxes(ctx, pad, pw, ph, xMax, yMax, xLabel, yLabel, pal, xUnit = "", yUnit = "") {
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.font = "600 11px 'JetBrains Mono', monospace";
    ctx.fillStyle = pal.muted;

    for (let i = 0; i <= 5; i++) {
      const y = pad.t + (ph * i) / 5;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
      const valY = yMax * (1 - i / 5);
      ctx.textAlign = "right";
      ctx.fillText(valY.toFixed(yMax <= 1.5 ? 2 : yMax < 10 ? 2 : 0), pad.l - 8, y + 4);
    }
    for (let i = 0; i <= 6; i++) {
      const x = pad.l + (pw * i) / 6;
      ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
      const valX = (xMax * i) / 6;
      ctx.textAlign = "center";
      ctx.fillText(valX.toFixed(xMax <= 1.5 ? 2 : xMax < 10 ? 1 : 0), x, pad.t + ph + 17);
    }

    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, pad.t + ph);
    ctx.lineTo(pad.l + pw, pad.t + ph);
    ctx.stroke();

    ctx.fillStyle = pal.text;
    ctx.font = "700 12px 'Barlow', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${xLabel}${xUnit ? ` (${xUnit})` : ""}`, pad.l + pw / 2, pad.t + ph + 36);

    ctx.save();
    ctx.translate(16, pad.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${yLabel}${yUnit ? ` (${yUnit})` : ""}`, 0, 0);
    ctx.restore();
  }

  drawPolyline(ctx, pts, xMap, yMap, color, width = 2.5, dashed = false) {
    if (!pts || pts.length < 2) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    if (dashed) ctx.setLineDash([6, 5]);
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const px = xMap(pt.x), py = yMap(pt.y);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  }

  drawMiniBubiMarker(ctx, x, y, r) {
    ctx.save();
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
    g.addColorStop(0, "#FFFFFF");
    g.addColorStop(0.45, "#38BDF8");
    g.addColorStop(1, "#0284C7");
    ctx.fillStyle = g;
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawIprNodal(ctx, w, h, pal) {
    const s = this.snapshot;
    const ipr = s.ipr;
    const vlp = s.vlp;
    const nodal = s.nodal;
    const pb = s.pvt.activePbPsi;
    const pr = s.inputs.reservoir.reservoirPressurePsi;
    const kro = s.pvt.sandfaceKro ?? 1.0;
    const sg = s.pvt.sandfaceGasSatPct ?? 0.0;
    const viscMult = s.pvt.viscosityMultiplier ?? 1.0;

    const pad = { l: 64, r: 24, t: 28, b: 48 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    if (this.iprSubMode === "dimensionless") {
      this.chartGeom = { pad, ph, pMax: pr };
      const xMap = qd => pad.l + qd * pw;
      const yMap = pd => pad.t + (1 - pd) * ph;
      this.drawGridAndAxes(ctx, pad, pw, ph, 1.0, 1.0, "Dimensionless Oil Rate Qo / Qo,max", "Dimensionless Pressure Pwf / Pr", pal);

      // Reference Vogel 1968 dimensionless curve
      const vogelPts = [];
      for (let i = 0; i <= 100; i++) {
        const pd = 1 - i / 100;
        const qd = Math.max(0, 1 - 0.2 * pd - 0.8 * pd * pd);
        vogelPts.push({ x: qd, y: pd });
      }
      this.drawPolyline(ctx, vogelPts, xMap, yMap, pal.good, 3.0);

      // Present curve normalized
      const qom = Math.max(1, ipr.qomaxStbd);
      const normPts = ipr.presentCurve.map(p => ({ x: Math.min(1, p.rate / qom), y: Math.min(1, p.pressure / Math.max(1, pr)) }));
      this.drawPolyline(ctx, normPts, xMap, yMap, pal.amber, 2.2, true);

      const qdOp = Math.min(1, nodal.operatingOilStbd / qom);
      const pdOp = Math.min(1, nodal.operatingPwfPsi / Math.max(1, pr));
      const ox = xMap(qdOp), oy = yMap(pdOp);
      ctx.fillStyle = pal.cyan;
      ctx.beginPath(); ctx.arc(ox, oy, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal.bg; ctx.lineWidth = 2; ctx.stroke();

      ctx.fillStyle = pal.text;
      ctx.font = "700 11px 'JetBrains Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(`OP (qD=${qdOp.toFixed(3)}, pD=${pdOp.toFixed(3)})`, Math.min(pad.l + pw - 190, ox + 10), Math.max(pad.t + 16, oy - 12));
    } else {
      const linearAof = ipr.effectiveJ * pr;
      const allRates = [...ipr.presentCurve, ...vlp.vlpCurve].map(p => p.rate);
      if (this.showLinearJ && linearAof > 0 && linearAof < ipr.qomaxStbd * 2.4) allRates.push(linearAof);
      const allPres = [...ipr.presentCurve, ...vlp.vlpCurve, { pressure: pr }].map(p => p.pressure);
      const qMax = Math.max(100, ...allRates) * 1.06;
      const pMax = Math.max(500, ...allPres) * 1.06;
      this.chartGeom = { pad, ph, pMax };

      const xMap = q => pad.l + (q / qMax) * pw;
      const yMap = p => pad.t + (1 - p / pMax) * ph;

      // Single-Phase vs Two-Phase Regime Shaded Bands
      if (pr > pb && pb > 0 && pr < pMax) {
        ctx.fillStyle = pal.isLight ? "rgba(2,132,199,0.06)" : "rgba(56,189,248,0.06)";
        ctx.fillRect(pad.l, yMap(pr), pw, Math.max(0, yMap(pb) - yMap(pr)));
      }
      if (pb > 0 && pb < pMax) {
        ctx.fillStyle = pal.isLight ? "rgba(5,150,105,0.06)" : "rgba(16,185,129,0.06)";
        ctx.fillRect(pad.l, yMap(pb), pw, Math.max(0, yMap(0) - yMap(pb)));
      }

      this.drawGridAndAxes(ctx, pad, pw, ph, qMax, pMax, "Liquid / Oil Flow Rate Q (Drag vertically on chart to test Pwf)", "Bottomhole Flowing Pressure Pwf", pal, "STB/d", "psi");

      // Bubble-Point threshold line & Mini-Bubi marker
      if (pb > 0 && pb < pMax) {
        const pyPb = yMap(pb);
        ctx.save();
        ctx.strokeStyle = pal.violet;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(pad.l, pyPb); ctx.lineTo(pad.l + pw, pyPb); ctx.stroke();
        ctx.fillStyle = pal.violet;
        ctx.font = "700 11px 'JetBrains Mono', monospace";
        ctx.textAlign = "right";
        ctx.fillText(`Pb = ${pb.toFixed(0)} psi (First Bubble)`, pad.l + pw - 6, pyPb - 6);
        ctx.restore();

        if (ipr.qobStbd >= 0 && ipr.qobStbd <= qMax) {
          this.drawMiniBubiMarker(ctx, xMap(ipr.qobStbd), pyPb, 6.5);
        }
      }

      // Linear J Extrapolation dashed line
      if (this.showLinearJ && linearAof > 0) {
        this.drawPolyline(ctx, [{ x: 0, y: pr }, { x: Math.min(qMax, linearAof), y: Math.max(0, pr - Math.min(qMax, linearAof) / Math.max(1e-5, ipr.effectiveJ)) }], xMap, yMap, pal.danger, 1.8, true);
      }

      if (ipr.oilZoneCurve?.length > 1) {
        this.drawPolyline(ctx, ipr.oilZoneCurve.map(p => ({ x: p.rate, y: p.pressure })), xMap, yMap, pal.amber, 1.8, true);
        this.drawPolyline(ctx, ipr.waterZoneCurve.map(p => ({ x: p.rate, y: p.pressure })), xMap, yMap, pal.good, 1.8, true);
      } else if (ipr.futureCurve?.length > 1) {
        this.drawPolyline(ctx, ipr.futureCurve.map(p => ({ x: p.rate, y: p.pressure })), xMap, yMap, pal.muted, 1.8, true);
      }

      this.drawPolyline(ctx, ipr.presentCurve.map(p => ({ x: p.rate, y: p.pressure })), xMap, yMap, pal.amber, 3.0, false);
      if (this.showVlp) {
        this.drawPolyline(ctx, vlp.vlpCurve.map(p => ({ x: p.rate, y: p.pressure })), xMap, yMap, pal.cyan, 2.8, false);
      }

      const opX = xMap(nodal.operatingOilStbd);
      const opY = yMap(nodal.operatingPwfPsi);
      ctx.save();
      ctx.strokeStyle = pal.good;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(opX, pad.t + ph); ctx.lineTo(opX, opY); ctx.lineTo(pad.l, opY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = pal.good;
      ctx.beginPath(); ctx.arc(opX, opY, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal.bg;
      ctx.lineWidth = 2;
      ctx.stroke();

      const opTxt = `OP: ${nodal.operatingOilStbd.toFixed(0)} STB/d @ ${nodal.operatingPwfPsi.toFixed(0)} psi`;
      ctx.font = "700 11.5px 'JetBrains Mono', monospace";
      const tw = ctx.measureText(opTxt).width + 14;
      const bx = opX > pad.l + pw * 0.60 ? opX - tw - 10 : opX + 10;
      const by = Math.max(pad.t + 8, opY - 32);
      ctx.fillStyle = pal.bg;
      ctx.globalAlpha = 0.90;
      ctx.fillRect(bx, by, tw, 22);
      ctx.globalAlpha = 1.0;
      ctx.strokeStyle = pal.good;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, tw, 22);
      ctx.fillStyle = pal.text;
      ctx.textAlign = "left";
      ctx.fillText(opTxt, bx + 7, by + 15);
      ctx.restore();

      const vlpLabelMap = {
        beggsBrill: "Beggs & Brill",
        ros: "Ros",
        poettmannCarpenter: "Poettmann-Carpenter",
        gilbertChart: "Gilbert Chart"
      };
      const items = [
        { c: pal.amber, t: "Present IPR" },
        ...(this.showVlp ? [{ c: pal.cyan, t: `VLP (${vlpLabelMap[vlp.method] || vlp.method})` }] : []),
        ...(this.showLinearJ ? [{ c: pal.danger, t: "Linear J" }] : []),
        { c: pal.good, t: "Operating Pt" }
      ];
      let lx = pad.l + 10;
      ctx.font = "600 11px 'Barlow', sans-serif";
      ctx.textAlign = "left";
      for (const it of items) {
        ctx.fillStyle = it.c;
        ctx.fillRect(lx, 10, 12, 4);
        ctx.fillStyle = pal.text;
        ctx.fillText(it.t, lx + 16, 15);
        lx += ctx.measureText(it.t).width + 30;
      }
    }

    const linErrPct = nodal.operatingOilStbd > 1
      ? (((ipr.effectiveJ * (pr - nodal.operatingPwfPsi)) - nodal.operatingOilStbd) / nodal.operatingOilStbd) * 100
      : 0;

    this.sideEl.innerHTML = `
      <div class="param-section-title">Nodal & Rock Physics Summary</div>
      <div class="telemetry-grid">
        <div class="tel-cell"><div class="tel-k">Operating Qo</div><div class="tel-v">${nodal.operatingOilStbd.toFixed(1)} STB/d</div></div>
        <div class="tel-cell"><div class="tel-k">Operating Pwf</div><div class="tel-v">${nodal.operatingPwfPsi.toFixed(0)} psi</div></div>
        <div class="tel-cell"><div class="tel-k">1st Bubble Qob</div><div class="tel-v">${ipr.qobStbd.toFixed(0)} STB/d</div></div>
        <div class="tel-cell"><div class="tel-k">AOF (Qomax)</div><div class="tel-v">${ipr.qomaxStbd.toFixed(0)} STB/d</div></div>
        <div class="tel-cell"><div class="tel-k">Oil Perm kro</div><div class="tel-v">${kro.toFixed(2)}</div></div>
        <div class="tel-cell"><div class="tel-k">Free Gas Sg</div><div class="tel-v">${sg.toFixed(1)}% · ${viscMult.toFixed(2)}x μo</div></div>
        <div class="tel-cell"><div class="tel-k">Effective J</div><div class="tel-v">${ipr.effectiveJ.toFixed(3)}</div></div>
        <div class="tel-cell"><div class="tel-k">Linear J Error</div><div class="tel-v">${linErrPct >= 0 ? "+" : ""}${linErrPct.toFixed(1)}%</div></div>
      </div>
      <div class="param-section-title">PE7 System ΔP Waterfall</div>
      ${this.renderDeltaBars(nodal)}
      <div class="alarm-banner info">${nodal.bottleneckDiagnosis}</div>
    `;
  }

  buildCsvReport(snapshot) {
    if (!snapshot) return "";
    const q = v => `"${String(v).replace(/"/g, '""')}"`;
    const r = snapshot.inputs.reservoir;
    const n = snapshot.nodal;
    const p = snapshot.pvt;
    const m = snapshot.midstream;
    const sep = m.separatorTrain;
    const lines = [
      [q("KIRKUK UNIVERSITY - COLLEGE OF ENGINEERING (PETROLEUM ENGINEERING DEPARTMENT)"), "", "", "", ""].join(","),
      [q("KIRKUK PRODUCTION STUDIO - UPSTREAM TO MIDSTREAM SIMULATION REPORT"), q("Authors: Omar Yilmaz & Bilal Rabah"), q(`Preset: ${snapshot.inputs.activePresetId}`), "", ""].join(","),
      "",
      [q("Parameter / Outcome"), q("Symbol"), q("Value"), q("Unit"), q("Engineering Notes")].join(","),
      [q("Reservoir Pressure"), q("Pr"), r.reservoirPressurePsi.toFixed(2), q("psi"), q("Static drainage pressure")].join(","),
      [q("Active Bubble Point"), q("Pb"), p.activePbPsi.toFixed(2), q("psi"), q(n.operatingPwfPsi < p.activePbPsi ? "2-Phase Sandface (Gas Liberated)" : "Single-Phase Liquid (> Pb)")].join(","),
      [q("Operating Sandface Pressure"), q("Pwf"), n.operatingPwfPsi.toFixed(2), q("psi"), q(`Drawdown dP = ${(r.reservoirPressurePsi - n.operatingPwfPsi).toFixed(1)} psi`)].join(","),
      [q("Operating Oil Rate"), q("Qo"), n.operatingOilStbd.toFixed(2), q("STB/d"), q(`Wellhead Choke ${snapshot.inputs.choke.openingPct.toFixed(0)}%`)].join(","),
      [q("First-Bubble Rate"), q("Qob"), snapshot.ipr.qobStbd.toFixed(2), q("STB/d"), q("Flow rate at Pb")].join(","),
      [q("Absolute Open Flow"), q("Qomax"), snapshot.ipr.qomaxStbd.toFixed(2), q("STB/d"), q("AOF at Pwf = 0 psi")].join(","),
      [q("Effective Oil Perm"), q("kro"), (p.sandfaceKro ?? 1).toFixed(4), q("fraction"), q(`Free Gas Sat Sg = ${(p.sandfaceGasSatPct ?? 0).toFixed(1)}%`)].join(","),
      [q("Oil Viscosity Ratio"), q("mu_o / mu_ob"), (p.viscosityMultiplier ?? 1).toFixed(4), q("ratio"), q(`Sandface mu_o = ${(p.sandfaceMuoCp ?? p.reservoirMuoCp).toFixed(3)} cp`)].join(","),
      [q("Stock-Tank Oil API"), q("API"), sep.stockTankApi.toFixed(2), q("deg API"), q(`3-Stage Optimum P1 = ${sep.optimumFirstStagePsia.toFixed(0)} psia`)].join(","),
      [q("LACT Net Standard Oil"), q("Qo,LACT"), m.storageLactExport.lactNetStandardOilStbd.toFixed(2), q("STB/d"), q(`BS&W ${m.treaterDesalter.outletBswPct.toFixed(3)}% | Salt ${m.treaterDesalter.saltOutPtb.toFixed(1)} PTB`)].join(","),
      "",
      [q("IPR Curve Pwf (psi)"), q("IPR Rate Qo (STB/d)"), q("VLP Required Pwf (psi)"), q("Vogel Linear Qo (STB/d)"), q("Regime")].join(",")
    ];

    snapshot.ipr.presentCurve.forEach((pt, idx) => {
      const vlpPt = snapshot.vlp.vlpCurve[idx];
      const linQ = Math.max(0, snapshot.ipr.effectiveJ * (r.reservoirPressurePsi - pt.pressure));
      const reg = pt.pressure > p.activePbPsi ? "1-Phase Darcy" : "2-Phase Vogel";
      lines.push([pt.pressure.toFixed(1), pt.rate.toFixed(2), vlpPt ? vlpPt.pressure.toFixed(1) : "", linQ.toFixed(2), q(reg)].join(","));
    });
    return "\uFEFF" + lines.join("\r\n");
  }

  renderDeltaBars(n) {
    const segs = [
      { lbl: "ΔP7 Reservoir + Skin", val: n.deltaP7InflowSummaryPsi, col: "var(--accent)" },
      { lbl: "ΔP8 Vertical Tubing Lift", val: n.deltaP8VerticalLiftSummaryPsi, col: "var(--cyan)" },
      { lbl: "ΔP9 Choke + Flowline", val: n.deltaP9SurfaceSummaryPsi, col: "var(--good)" }
    ];
    const tot = Math.max(1, segs.reduce((a, b) => a + b.val, 0));
    return segs.map(g => {
      const pct = Math.min(100, (g.val / tot) * 100);
      return `<div class="delta-bar-row">
        <div class="delta-bar-head"><span>${g.lbl}</span><span class="tabular">${g.val.toFixed(0)} psi (${pct.toFixed(0)}%)</span></div>
        <div class="delta-bar-track"><div class="delta-bar-fill" style="width:${pct.toFixed(1)}%;background:${g.col}"></div></div>
      </div>`;
    }).join("");
  }

  drawPvtNucleation(ctx, w, h, pal) {
    const pvt = this.snapshot.pvt;
    const pts = pvt.curve;
    const pad = { l: 64, r: 58, t: 28, b: 48 };
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;

    const pMax = Math.max(500, ...pts.map(p => p.pressurePsi));
    const rsMax = Math.max(200, ...pts.map(p => p.rsScfStb)) * 1.1;

    const xMap = p => pad.l + (p / pMax) * pw;
    const yRs = rs => pad.t + (1 - rs / rsMax) * ph;
    const yBo = bo => pad.t + (1 - Math.min(2.2, Math.max(0.95, bo)) / 2.2) * ph;
    const yBubb = r => pad.t + (1 - Math.min(4.0, r) / 4.0) * ph;

    this.drawGridAndAxes(ctx, pad, pw, ph, pMax, rsMax, "System Pressure P", "Solution GOR Rs", pal, "psia", "scf/STB");

    const pxPb = xMap(pvt.activePbPsi);
    ctx.save();
    ctx.strokeStyle = pal.violet;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(pxPb, pad.t); ctx.lineTo(pxPb, pad.t + ph); ctx.stroke();
    ctx.fillStyle = pal.violet;
    ctx.font = "700 11px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`Pb = ${pvt.activePbPsi.toFixed(0)} psi`, Math.min(pad.l + pw - 110, pxPb + 6), pad.t + 16);
    ctx.restore();

    this.drawPolyline(ctx, pts.map(p => ({ x: p.pressurePsi, y: p.rsScfStb })), xMap, yRs, pal.amber, 2.8);
    this.drawPolyline(ctx, pts.map(p => ({ x: p.pressurePsi, y: p.boRbStb })), xMap, yBo, pal.cyan, 2.4);
    this.drawPolyline(ctx, pts.map(p => ({ x: p.pressurePsi, y: p.bubbleRadiusScale })), xMap, yBubb, pal.good, 2.4, true);

    const opPwf = this.snapshot.nodal.operatingPwfPsi;
    const pxOp = xMap(opPwf);
    ctx.save();
    ctx.strokeStyle = pal.danger;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(pxOp, pad.t); ctx.lineTo(pxOp, pad.t + ph); ctx.stroke();
    ctx.fillStyle = pal.danger;
    ctx.font = "700 11px 'JetBrains Mono', monospace";
    ctx.textAlign = pxOp >= pxPb ? "left" : "right";
    const pwfLblX = pxOp >= pxPb ? Math.min(pad.l + pw - 90, pxOp + 6) : Math.max(pad.l + 85, pxOp - 6);
    ctx.fillText(`Pwf = ${opPwf.toFixed(0)} psi`, pwfLblX, pad.t + 38);
    ctx.restore();

    let lx = pad.l + 10;
    ctx.font = "600 11px 'Barlow', sans-serif";
    ctx.textAlign = "left";
    for (const [c, t] of [[pal.amber, "Rs (scf/STB)"], [pal.cyan, "Bo (rb/STB)"], [pal.good, "Boyle Bubble Radius rb/r0"]]) {
      ctx.fillStyle = c; ctx.fillRect(lx, 10, 12, 4);
      ctx.fillStyle = pal.text; ctx.fillText(t, lx + 16, 15);
      lx += ctx.measureText(t).width + 32;
    }

    this.sideEl.innerHTML = `
      <div class="param-section-title">PVT & Nucleation Telemetry</div>
      <div class="telemetry-grid">
        <div class="tel-cell"><div class="tel-k">Active Pb</div><div class="tel-v">${pvt.activePbPsi.toFixed(0)} psia</div></div>
        <div class="tel-cell"><div class="tel-k">Standing Pb</div><div class="tel-v">${pvt.standingPbPsi.toFixed(0)} psia</div></div>
        <div class="tel-cell"><div class="tel-k">Sandface Rs</div><div class="tel-v">${pvt.sandfaceRsScfStb.toFixed(0)} scf/STB</div></div>
        <div class="tel-cell"><div class="tel-k">Sandface Bo</div><div class="tel-v">${pvt.sandfaceBoRbStb.toFixed(3)} rb/STB</div></div>
        <div class="tel-cell"><div class="tel-k">Oil Perm kro</div><div class="tel-v">${(pvt.sandfaceKro ?? 1).toFixed(2)}</div></div>
        <div class="tel-cell"><div class="tel-k">Free Gas Sg</div><div class="tel-v">${(pvt.sandfaceGasSatPct ?? 0).toFixed(1)}%</div></div>
        <div class="tel-cell"><div class="tel-k">Nucleation</div><div class="tel-v">${(pvt.sandfaceBubbleIntensity * 100).toFixed(0)}%</div></div>
        <div class="tel-cell"><div class="tel-k">Boyle Scale</div><div class="tel-v">${pvt.sandfaceBubbleRadiusScale.toFixed(2)}x</div></div>
      </div>
      <div class="mechanism-box">
        When flowing bottomhole pressure <b>Pwf</b> falls below <b>Pb</b>, solution gas nucleates at sandface pores, lowers oil relative permeability <b>kro</b>, raises viscosity <b>μo</b>, and expands bubbles by Boyle's Law up the tubing.
      </div>
    `;
  }

  drawSeparatorOptimum(ctx, w, h, pal) {
    const sep = this.snapshot.midstream.separatorTrain;
    const sweep = sep.optimumSweep || [];
    const pad = { l: 64, r: 28, t: 28, b: 48 };
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;

    const pMax = Math.max(800, ...sweep.map(s => s.firstStagePsia));
    const apiMin = Math.min(...sweep.map(s => s.stockTankApi), sep.stockTankApi) - 1.0;
    const apiMax = Math.max(...sweep.map(s => s.stockTankApi), sep.stockTankApi) + 1.0;
    const span = Math.max(2.0, apiMax - apiMin);

    const xMap = p => pad.l + (p / pMax) * pw;
    const yApi = a => pad.t + (1 - (a - apiMin) / span) * ph;

    ctx.strokeStyle = pal.grid;
    ctx.font = "600 11px 'JetBrains Mono', monospace";
    ctx.fillStyle = pal.muted;
    for (let i = 0; i <= 5; i++) {
      const y = pad.t + (ph * i) / 5;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText((apiMax - (span * i) / 5).toFixed(1), pad.l - 8, y + 4);
    }
    for (let i = 0; i <= 6; i++) {
      const x = pad.l + (pw * i) / 6;
      ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(((pMax * i) / 6).toFixed(0), x, pad.t + ph + 17);
    }
    ctx.strokeStyle = pal.axis;
    ctx.beginPath(); ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, pad.t + ph); ctx.lineTo(pad.l + pw, pad.t + ph); ctx.stroke();
    ctx.fillStyle = pal.text;
    ctx.font = "700 12px 'Barlow', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("1st-Stage Separator Pressure P1 (psia) — Tarek Ahmed Ch. 15", pad.l + pw / 2, pad.t + ph + 36);
    ctx.save(); ctx.translate(16, pad.t + ph / 2); ctx.rotate(-Math.PI / 2);
    ctx.fillText("Stock-Tank Oil Gravity (°API)", 0, 0); ctx.restore();

    this.drawPolyline(ctx, sweep.map(p => ({ x: p.firstStagePsia, y: p.stockTankApi })), xMap, yApi, pal.amber, 3.0);

    const optX = xMap(sep.optimumFirstStagePsia);
    const optY = yApi(sep.optimumStockTankApi);
    ctx.fillStyle = pal.good;
    ctx.beginPath(); ctx.arc(optX, optY, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.font = "700 11px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`Optimum P1 = ${sep.optimumFirstStagePsia.toFixed(0)} psia (${sep.optimumStockTankApi.toFixed(2)}° API)`, Math.min(pad.l + pw - 230, optX + 10), Math.max(pad.t + 16, optY - 8));

    const curP1 = this.snapshot.inputs.midstream.hpSeparatorPsia;
    ctx.fillStyle = pal.cyan;
    ctx.beginPath(); ctx.arc(xMap(curP1), yApi(sep.stockTankApi), 6.5, 0, Math.PI * 2); ctx.fill();

    const stagesHtml = sep.stages.map(st => `
      <div class="tel-cell">
        <div class="tel-k">${st.stageName} (${st.pressurePsia.toFixed(0)} psia)</div>
        <div class="tel-v">nv=${st.vaporMoleFraction.toFixed(3)} · ${st.gasRateMscfd.toFixed(0)} Mscf/d</div>
      </div>
    `).join("");

    this.sideEl.innerHTML = `
      <div class="param-section-title">3-Stage Flash Results (Tarek Ch. 15)</div>
      <div class="telemetry-grid">
        <div class="tel-cell"><div class="tel-k">Stock-Tank API</div><div class="tel-v">${sep.stockTankApi.toFixed(2)} °API</div></div>
        <div class="tel-cell"><div class="tel-k">Overall Bo</div><div class="tel-v">${sep.overallBoRbStb.toFixed(3)} bbl/STB</div></div>
        <div class="tel-cell"><div class="tel-k">Overall Rs</div><div class="tel-v">${sep.overallRsScfStb.toFixed(0)} scf/STB</div></div>
        <div class="tel-cell"><div class="tel-k">Liquid Recovery</div><div class="tel-v">${(sep.overallLiquidRecoveryMoleFrac * 100).toFixed(1)}% mol</div></div>
      </div>
      <div class="param-section-title">Stage Breakdown</div>
      <div class="telemetry-grid">${stagesHtml}</div>
    `;
  }
}

window.StudioCharts = StudioChartsRenderer;
