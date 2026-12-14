// High-Craft 2D Industrial Elevation & First-Bubble Wellbore Cutaway (Offscreen-Cached 60fps)
class StudioScene2D {
  constructor(canvas, onSelectUnit) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onSelectUnit = onSelectUnit;
    this.running = false;
    this.rafId = 0;
    this.lastMs = 0;
    this.speed = 0.5;
    this.simTime = 0;
    this.snapshot = null;
    this.selectedUnit = "wellheadChoke";
    this.hoveredUnit = null;
    this.hitBoxes = [];
    this.onCrewAnchors = null;
    this.crewOn = true;
    this.sandfaceZoom = false;
    this.zoomBlend = 0;
    this.shockwaves = [];

    // Offscreen static geology/apron cache for zero-lag 60fps blitting
    this.bgCache = document.createElement("canvas");
    this.bgCacheKey = "";

    this.poreParticles = Array.from({ length: 34 }, (_, i) => ({
      side: i % 2 === 0 ? -1 : 1,
      yFrac: (i % 11) / 10,
      prog: (i * 0.13) % 1
    }));
    this.heroOils = [
      { side: -1, prog: 0.18, yFrac: 0.38, phase: 0 },
      { side: 1,  prog: 0.62, yFrac: 0.68, phase: 2.1 }
    ];
    this.poreGases = Array.from({ length: 24 }, (_, i) => ({
      side: i % 2 === 0 ? -1 : 1,
      distFrac: 0.10 + ((i * 0.37) % 0.84),
      yFrac: 0.14 + ((i * 0.29) % 0.72),
      phase: i * 0.7
    }));
    this.tubingBubbles = Array.from({ length: 20 }, (_, i) => ({
      prog: i / 20,
      xOff: Math.sin(i * 2.1) * 0.42,
      wobble: i * 0.8,
      isHero: i === 0
    }));

    this.canvas.addEventListener("mousemove", e => this.handleMove(e));
    this.canvas.addEventListener("click", e => this.handleClick(e));
  }

  setSnapshot(snap) {
    const prevBubble = this.snapshot?.pvt?.sandfaceBubbleIntensity ?? 0;
    this.snapshot = snap;
    const nowBubble = snap?.pvt?.sandfaceBubbleIntensity ?? 0;
    if (prevBubble <= 0.01 && nowBubble > 0.01) {
      this.triggerFirstBubblePulse();
    }
  }

  setSelectedUnit(u) { this.selectedUnit = u; }
  setSpeed(s) { this.speed = s; }
  setCrewOn(on) { this.crewOn = !!on; }
  setSandfaceZoom(on) { this.sandfaceZoom = !!on; }

  triggerFirstBubblePulse() {
    this.shockwaves.push({ r: 8, alpha: 1.0 });
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastMs = performance.now();
    const tick = now => {
      if (!this.running) return;
      const dtReal = Math.min(0.05, Math.max(0, (now - this.lastMs) / 1000));
      this.lastMs = now;
      this.draw(dtReal);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  handleMove(e) {
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    let found = null;
    for (const h of this.hitBoxes) {
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
        found = h.unit;
        break;
      }
    }
    this.hoveredUnit = found;
    this.canvas.style.cursor = found ? "pointer" : "default";
  }

  handleClick(e) {
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    for (const h of this.hitBoxes) {
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
        if (this.onSelectUnit) this.onSelectUnit(h.unit);
        return;
      }
    }
  }

  palette() {
    const light = document.documentElement.getAttribute("data-theme") === "light";
    return light
      ? {
          isLight: true,
          skyTop: "#DCE7F3", skyBot: "#EEF4FA",
          earth1: "#D2C4AE", earth2: "#BA9D75", earth3: "#8E714C",
          grainLight: "rgba(255,255,255,0.22)", grainDark: "rgba(68,46,22,0.18)",
          ground: "#CBD5E1", curb: "#D97706",
          panel: "rgba(255, 255, 255, 0.94)",
          panel2: "#F8FAFC",
          stroke: "rgba(15, 23, 42, 0.22)",
          text: "#0F172A", muted: "#475569",
          steel: "#475569", steelLight: "#94A3B8", steelHi: "#E2E8F0",
          amber: "#D97706", gold: "#EAB308", gas: "#0284C7",
          oil: "#78350F", oilHi: "#B45309", water: "#0EA5E9",
          good: "#059669", danger: "#DC2626"
        }
      : {
          isLight: false,
          skyTop: "#060B13", skyBot: "#0C1524",
          earth1: "#231B14", earth2: "#3D2B1B", earth3: "#18120C",
          grainLight: "rgba(245,180,90,0.08)", grainDark: "rgba(0,0,0,0.34)",
          ground: "#1E293B", curb: "#F59E0B",
          panel: "rgba(15, 23, 36, 0.92)",
          panel2: "#162133",
          stroke: "rgba(255, 255, 255, 0.16)",
          text: "#F2F6FA", muted: "#9EB0C6",
          steel: "#64748B", steelLight: "#CBD5E1", steelHi: "#E2E8F0",
          amber: "#F59E0B", gold: "#FACC15", gas: "#38BDF8",
          oil: "#7C360E", oilHi: "#D97706", water: "#0EA5E9",
          good: "#10B981", danger: "#EF4444"
        };
  }

  ensureBgCache(W, H, dpr, groundY, pal) {
    const key = `${W}|${H}|${dpr}|${groundY}|${pal.isLight}|${Math.round(this.zoomBlend * 20)}`;
    if (this.bgCacheKey === key) return;
    this.bgCacheKey = key;

    this.bgCache.width = Math.round(W * dpr);
    this.bgCache.height = Math.round(H * dpr);
    const bctx = this.bgCache.getContext("2d");
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Sky atmospheric gradient
    const skyG = bctx.createLinearGradient(0, 0, 0, groundY);
    skyG.addColorStop(0, pal.skyTop);
    skyG.addColorStop(1, pal.skyBot);
    bctx.fillStyle = skyG;
    bctx.fillRect(0, 0, W, groundY);

    // Subtle engineering grid lines in sky
    bctx.strokeStyle = pal.isLight ? "rgba(15,23,42,0.035)" : "rgba(56,189,248,0.035)";
    bctx.lineWidth = 1;
    for (let x = 0; x < W; x += 48) {
      bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x, groundY); bctx.stroke();
    }
    for (let y = 0; y < groundY; y += 48) {
      bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(W, y); bctx.stroke();
    }

    // Subsurface geological formations
    const earthH = H - groundY;
    bctx.fillStyle = pal.earth1;
    bctx.fillRect(0, groundY, W, earthH * 0.28);
    bctx.fillStyle = pal.earth2;
    bctx.fillRect(0, groundY + earthH * 0.28, W, earthH * 0.44);
    bctx.fillStyle = pal.earth3;
    bctx.fillRect(0, groundY + earthH * 0.72, W, earthH * 0.30);

    // Stratified limestone bedding planes & stippling (seeded deterministic)
    let seed = 4219;
    const rng = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    bctx.strokeStyle = pal.grainLight;
    bctx.lineWidth = 1;
    for (let y = groundY + 14; y < H - 10; y += 16) {
      bctx.beginPath();
      bctx.moveTo(0, y);
      for (let x = 40; x <= W; x += 60) {
        bctx.lineTo(x, y + (rng() - 0.5) * 3.5);
      }
      bctx.stroke();
    }
    for (let i = 0; i < 650; i++) {
      bctx.fillStyle = rng() > 0.45 ? pal.grainDark : pal.grainLight;
      bctx.fillRect(rng() * W, groundY + rng() * earthH, 2.2, 1.5);
    }

    // Concrete Plant Pad + Hazard Curb Trim
    bctx.fillStyle = pal.ground;
    bctx.fillRect(0, groundY - 7, W, 14);
    bctx.fillStyle = pal.curb;
    bctx.fillRect(0, groundY - 7, W, 2.5);
  }

  draw(dtReal) {
    if (!this.snapshot) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.floor(rect.width), H = Math.floor(rect.height);
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) {
      this.canvas.width = Math.round(W * dpr);
      this.canvas.height = Math.round(H * dpr);
    }

    // Smoothly tween zoomBlend between Full-Field (0) and Sandface Zoom (1)
    const targetZ = this.sandfaceZoom ? 1 : 0;
    this.zoomBlend += (targetZ - this.zoomBlend) * Math.min(1, dtReal * 5.5);
    if (Math.abs(targetZ - this.zoomBlend) < 0.004) this.zoomBlend = targetZ;

    const dtSim = dtReal * this.speed;
    this.simTime += dtSim;
    const pal = this.palette();
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.hitBoxes = [];

    const shell = document.getElementById("studio-shell");
    const leftOpen = shell?.classList.contains("rail-left-open");
    const rightOpen = shell?.classList.contains("rail-right-open");
    const padL = leftOpen ? 322 : 24;
    const padR = rightOpen ? 380 : 24;
    const workW = Math.max(460, W - padL - padR);
    const topY = 72, botY = H - 62;
    const groundY = Math.round(topY + (botY - topY) * (0.55 - this.zoomBlend * 0.25));

    this.ensureBgCache(W, H, dpr, groundY, pal);
    ctx.drawImage(this.bgCache, 0, 0, W, H);

    const s = this.snapshot;
    const pr = Math.max(1, s.inputs.reservoir.reservoirPressurePsi);
    const pb = s.pvt.activePbPsi;
    const pwf = s.nodal.operatingPwfPsi;
    const qNorm = Math.min(1.5, Math.max(0.08, s.nodal.operatingLiquidBpd / 700));
    const bubbleIntensity = s.pvt.sandfaceBubbleIntensity ?? 0;
    const boyleScale = s.pvt.sandfaceBubbleRadiusScale ?? 1.0;
    const drawdownFrac = Math.min(1, Math.max(0, (pr - pwf) / pr));
    const atFirstBubble = bubbleIntensity <= 0.06 && Math.abs(pwf - pb) <= Math.max(15, pr * 0.015) && pwf < pr - 1;
    const isShutIn = s.nodal.operatingOilStbd < 2 || Math.abs(pwf - pr) < 2;

    // In Zoom Sandface Mode, expand Reservoir/Wellbore across safe workspace!
    const z = this.zoomBlend;
    const wellX = Math.round(padL + workW * (0.15 + z * 0.35));
    const resW = Math.round((1 - z) * Math.min(310, Math.max(216, workW * 0.285)) + z * Math.min(680, workW * 0.88));
    const resBox = { x: Math.max(padL + 6, wellX - resW * 0.5), y: groundY + 34, w: resW, h: botY - groundY - 40 };
    const payTop = resBox.y + 42;
    const payH = resBox.h - 50;
    const tubHalf = Math.round(13 + z * 12);
    const casHalf = tubHalf + 11;

    // =========================================================================
    // 1. RESERVOIR PAY ZONE, RADIAL r_b BANK, p(r) CONE & WELLBORE CUTAWAY
    // =========================================================================
    const maxRbPx = Math.max(28, resW * 0.44 - casHalf);
    const rbPx = bubbleIntensity > 0.01 ? (16 + bubbleIntensity * maxRbPx) : 0;

    if (rbPx > 0) {
      const bankGrad = ctx.createRadialGradient(wellX, payTop + payH * 0.5, casHalf, wellX, payTop + payH * 0.5, casHalf + rbPx);
      bankGrad.addColorStop(0, "rgba(56, 189, 248, 0.34)");
      bankGrad.addColorStop(0.7, "rgba(245, 158, 11, 0.16)");
      bankGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = bankGrad;
      ctx.fillRect(resBox.x, payTop, resBox.w, payH);

      // Sparkling free gas micro-bubbles inside r_b rock pores
      ctx.fillStyle = "rgba(103, 232, 249, 0.82)";
      for (const pg of this.poreGases) {
        if (pg.distFrac <= bubbleIntensity + 0.15) {
          pg.phase += dtSim * 3.0;
          const rx = wellX + pg.side * (casHalf + 8 + pg.distFrac * rbPx * 0.92);
          const ry = payTop + 26 + pg.yFrac * (payH - 42) + Math.sin(pg.phase) * 2.5;
          ctx.beginPath();
          ctx.arc(rx, ry, 2.2 + z * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      const oilGlow = ctx.createRadialGradient(wellX, payTop + payH * 0.5, 10, wellX, payTop + payH * 0.5, resW * 0.46);
      oilGlow.addColorStop(0, "rgba(245, 158, 11, 0.18)");
      oilGlow.addColorStop(1, "rgba(245, 158, 11, 0.02)");
      ctx.fillStyle = oilGlow;
      ctx.fillRect(resBox.x, payTop, resBox.w, payH);
    }

    // Border around Pay Zone
    ctx.strokeStyle = pal.stroke;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(resBox.x, payTop, resBox.w, payH);

    // Live Radial Pressure Drawdown Funnel p(r) across Top of Payzone
    const coneTopY = resBox.y + 4;
    const coneBotY = payTop + 24;
    ctx.save();
    ctx.strokeStyle = pal.gas;
    ctx.lineWidth = 2.0;
    ctx.setLineDash([5, 3]);
    [-1, 1].forEach(side => {
      ctx.beginPath();
      const span = resW * 0.5 - casHalf - 10;
      for (let i = 0; i <= 18; i++) {
        const rNorm = i / 18;
        const px = wellX + side * (casHalf + 6 + rNorm * span);
        const pFrac = 1 - drawdownFrac * Math.pow(1 - rNorm, 2.2);
        const py = coneBotY - pFrac * (coneBotY - coneTopY);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });
    ctx.restore();

    // Pay Zone left-corner metadata (cleanly clear of casing)
    ctx.fillStyle = pal.amber;
    ctx.font = "700 10px 'Barlow', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("PAY ZONE", resBox.x + 8, payTop + 15);
    ctx.fillStyle = pal.text;
    ctx.font = "600 9.5px 'JetBrains Mono', monospace";
    ctx.fillText(`Pr ${pr.toFixed(0)} psi`, resBox.x + 8, payTop + 28);
    ctx.fillStyle = pal.gas;
    ctx.fillText(`Pb ${pb.toFixed(0)} psi`, resBox.x + 8, payTop + 41);

    // Animate radial oil particles
    for (const p of this.poreParticles) {
      p.prog = (p.prog + dtSim * (isShutIn ? 0 : 0.28 * qNorm)) % 1;
      const startX = wellX + p.side * (resW * 0.45);
      const endX = wellX + p.side * (casHalf + 2);
      const px = startX + (endX - startX) * p.prog;
      const py = payTop + 48 + p.yFrac * (payH - 58);
      ctx.fillStyle = pal.amber;
      ctx.beginPath();
      ctx.arc(px, py, 2.5 + z * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cemented Casing, Isolation Packers & Translucent Steel Tubing
    ctx.fillStyle = pal.steel;
    ctx.fillRect(wellX - casHalf, groundY, casHalf * 2, payTop + payH - groundY);
    // Annulus Isolation Packers above perforations
    ctx.fillStyle = pal.amber;
    ctx.fillRect(wellX - casHalf, payTop - 8, 9, 10);
    ctx.fillRect(wellX + casHalf - 9, payTop - 8, 9, 10);

    // Oil column inside Tubing
    const tubGrad = ctx.createLinearGradient(wellX - tubHalf, 0, wellX + tubHalf, 0);
    tubGrad.addColorStop(0, pal.oil);
    tubGrad.addColorStop(0.5, pal.oilHi);
    tubGrad.addColorStop(1, pal.oil);
    ctx.fillStyle = tubGrad;
    ctx.fillRect(wellX - tubHalf, groundY, tubHalf * 2, payTop + payH - groundY);
    ctx.strokeStyle = pal.steelLight;
    ctx.lineWidth = 2;
    ctx.strokeRect(wellX - tubHalf, groundY, tubHalf * 2, payTop + payH - groundY);

    // Perforation tunnels
    ctx.fillStyle = bubbleIntensity > 0.01 ? pal.gas : pal.amber;
    for (let k = 0; k < 5; k++) {
      const py = payTop + 36 + k * (14 + z * 6);
      ctx.fillRect(wellX - casHalf - 4, py, 15, 3.5);
      ctx.fillRect(wellX + casHalf - 11, py, 15, 3.5);
    }

    // Hero Expressive "Oily" Droplets flowing in rock & tubing (when Crew: On)
    if (this.crewOn) {
      const kro = s.pvt.sandfaceKro ?? 1.0;
      const straining = bubbleIntensity > 0.01 && kro < 0.88;
      for (const ho of this.heroOils) {
        ho.prog = (ho.prog + dtSim * (isShutIn ? 0 : 0.16 * qNorm)) % 1;
        ho.phase += dtSim * (isShutIn ? 1.5 : 8.0);
        if (ho.prog < 0.54) {
          const f = ho.prog / 0.54;
          const sx = wellX + ho.side * (resW * 0.43);
          const ex = wellX + ho.side * (casHalf + 10);
          const ox = sx + (ex - sx) * f;
          const oy = payTop + 52 + ho.yFrac * (payH - 70);
          this.drawMiniOily(ctx, ox, oy, -ho.side, ho.phase, isShutIn, straining, 0.72 + z * 0.35);
        } else {
          const u = (ho.prog - 0.54) / 0.46;
          const ox = wellX + ho.side * (tubHalf * 0.42);
          const oy = payTop + payH - 22 - u * (payTop + payH - groundY - 34);
          this.drawMiniOily(ctx, ox, oy, 0, ho.phase, isShutIn, straining, 0.68 + z * 0.32);
        }
      }
    }

    // Tubing Gas Bubbles & Hydrodynamic Taylor Slugs (strictly above exact P(z) < Pb depth!)
    const slugIntensity = isShutIn ? 0 : (s.nodal.slugIntensity ?? 0);
    const voidFrac2d = isShutIn ? 0 : (s.nodal.wellboreGasVoidFraction ?? 0);
    const slugHz2d = isShutIn ? 0 : (s.nodal.slugFrequencyHz ?? 0);
    const pb2dInfo = this.findPbDepthInfo(s);
    const tubTopY2d = groundY + 4;
    const tubBotY2d = payTop + payH - 18;
    const pbY2d = pb2dInfo.hasTwoPhase
      ? (pb2dInfo.atSandface ? tubBotY2d : tubTopY2d + pb2dInfo.fracFromTop * (tubBotY2d - tubTopY2d))
      : null;

    if (pbY2d !== null && !pb2dInfo.atSandface) {
      ctx.save();
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(wellX - tubHalf - 4, pbY2d);
      ctx.lineTo(wellX + tubHalf + 4, pbY2d);
      ctx.stroke();
      ctx.restore();
    }

    if (pbY2d !== null && slugIntensity > 0.14) {
      const slugSpan2d = Math.max(18, pbY2d - tubTopY2d);
      const slugCount = Math.min(6, 2 + Math.floor(voidFrac2d * 5));
      for (let k = 0; k < slugCount; k++) {
        const pSlug = (k / slugCount + this.simTime * Math.max(0.16, slugHz2d * 0.22)) % 1;
        const sy = pbY2d - pSlug * slugSpan2d;
        const sW = tubHalf * (1.28 + 0.34 * slugIntensity);
        const sH = 12 + slugIntensity * (14 + pSlug * 16);
        if (sy - sH > groundY + 4 && sy <= pbY2d) {
          ctx.save();
          const sGrad = ctx.createRadialGradient(wellX - sW * 0.25, sy - sH * 0.3, 1, wellX, sy, Math.max(sW, sH));
          sGrad.addColorStop(0, "rgba(186, 230, 253, 0.92)");
          sGrad.addColorStop(0.55, "rgba(56, 189, 248, 0.72)");
          sGrad.addColorStop(1, "rgba(14, 165, 233, 0.28)");
          ctx.fillStyle = sGrad;
          ctx.strokeStyle = "rgba(224, 242, 254, 0.85)";
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          // Bullet-shaped Taylor gas pocket (hemispherical dome + flat liquid wake)
          ctx.moveTo(wellX - sW * 0.5, sy);
          ctx.quadraticCurveTo(wellX - sW * 0.52, sy - sH * 0.85, wellX, sy - sH);
          ctx.quadraticCurveTo(wellX + sW * 0.52, sy - sH * 0.85, wellX + sW * 0.5, sy);
          ctx.quadraticCurveTo(wellX, sy + 3.5, wellX - sW * 0.5, sy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    for (const b of this.tubingBubbles) {
      b.prog = (b.prog + dtSim * (isShutIn ? 0 : 0.24 * qNorm)) % 1;
      b.wobble += dtSim * 4.5;
      if (pbY2d !== null) {
        const by = pbY2d - b.prog * Math.max(14, pbY2d - tubTopY2d);
        const bx = wellX + b.xOff * (tubHalf * 1.15) + Math.sin(b.wobble) * 2.2;
        const rBase = Math.min(8.5, 2.0 + b.prog * 2.8 * Math.min(2.3, boyleScale));
        const r = b.isHero ? Math.max(6.5, rBase * (1.28 + z * 0.25)) : rBase * (1 + z * 0.35);
        this.drawMiniBubi(ctx, bx, by, r, b.isHero && this.crewOn, b.wobble, atFirstBubble, pal);
      } else {
        const by = tubBotY2d - b.prog * (tubBotY2d - tubTopY2d);
        const bx = wellX + b.xOff * (tubHalf * 1.15) + Math.sin(b.wobble) * 2.2;
        ctx.fillStyle = "rgba(245, 158, 11, 0.68)";
        ctx.beginPath();
        ctx.arc(bx, by, 2.2 + z * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Expanding First-Bubble Nucleation Shockwaves at Sandface
    const sfCenterY = payTop + payH * 0.5;
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.r += dtReal * 130;
      sw.alpha -= dtReal * 1.15;
      if (sw.alpha <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(250, 204, 21, ${sw.alpha.toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(wellX, sfCenterY, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subsurface Pwf / Nucleation Status Pill (right of casing, zero overlap)
    ctx.fillStyle = pal.panel;
    ctx.strokeStyle = bubbleIntensity > 0.01 ? pal.gas : pal.amber;
    ctx.lineWidth = 1.4;
    this.roundRect(ctx, wellX + casHalf + 12, payTop + 10, 178, 42, 8, true, true);
    ctx.fillStyle = pal.text;
    ctx.font = "700 11px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`Pwf = ${pwf.toFixed(0)} psi`, wellX + casHalf + 20, payTop + 27);
    ctx.fillStyle = bubbleIntensity > 0.01 ? pal.gas : pal.good;
    ctx.font = "600 10.5px 'Barlow', sans-serif";
    ctx.fillText(bubbleIntensity > 0.01 ? `Pb Nucleation (${boyleScale.toFixed(1)}x Boyle)` : "Single-Phase Liquid (> Pb)", wellX + casHalf + 20, payTop + 43);

    this.registerHit("reservoir", resBox.x, payTop, resBox.w, payH, pal);
    this.registerHit("wellbore", wellX - casHalf - 8, groundY + 6, (casHalf + 8) * 2, payTop - groundY + 20, pal);

    // If Sandface Zoom is nearly full-screen, draw compact API 6A Wellhead cap cleanly and skip crowded midstream!
    const treeY = groundY - 82;
    this.drawChristmasTree(ctx, wellX, groundY, treeY, s, pal);
    const chokeX = wellX + 42, chokeY = treeY + 30;
    this.drawUnitBadge(
      ctx,
      Math.max(padL + 8, wellX - 130),
      Math.max(topY + 8, treeY - 82),
      `Choke ${s.inputs.choke.openingPct.toFixed(0)}%`,
      `Pwh ${s.nodal.wellheadPressurePsi.toFixed(0)} psi · T ${s.nodal.wellheadTempF.toFixed(0)}°F`,
      pal
    );
    this.registerHit("wellheadChoke", wellX - 36, treeY - 6, 102, 86, pal);

    if (this.zoomBlend > 0.65) {
      if (this.onCrewAnchors) {
        this.onCrewAnchors({
          rigby: { x: chokeX + 36, y: groundY - 2 },
          bubi:  null,
          oily:  null
        }, this.simTime);
      }
      return;
    }

    // Fade surface midstream out smoothly during Sandface Zoom transition
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - this.zoomBlend * 2.2);

    // =========================================================================
    // 2. MIDSTREAM FLOWLINE & 3-VALVE MANIFOLD
    // =========================================================================
    const manX = Math.round(padL + workW * 0.27);
    const sepBaseX = Math.round(padL + workW * 0.35);
    const pipeY = groundY - 52;
    this.drawPipe(ctx, chokeX + 16, chokeY, manX, chokeY, pal, qNorm, dtSim);
    this.drawManifoldBox(ctx, manX, chokeY - 22, 60, 44, `${s.midstream.flowline.flowRegime.split(" ")[0]}`, pal);
    this.drawPipe(ctx, manX + 60, chokeY, sepBaseX, pipeY + 12, pal, qNorm, dtSim);

    // =========================================================================
    // 3. API 12J 3-STAGE SEPARATORS (DIVERTER + WEIR + DEMISTER + OIL/WATER/GAS)
    // =========================================================================
    const stages = s.midstream.separatorTrain.stages;
    const sepW = Math.max(60, Math.round(workW * 0.068));
    const sepH = 50;
    const sepGap = Math.max(8, Math.round(workW * 0.010));
    for (let i = 0; i < 3; i++) {
      const sx = sepBaseX + i * (sepW + sepGap);
      const sy = pipeY - 7;
      this.drawCutawaySeparator(ctx, sx, sy, sepW, sepH, stages[i], i === 0 ? "HP Sep" : i === 1 ? "MP Sep" : "LP Sep", pal, this.simTime + i * 0.9, isShutIn, slugIntensity);
      if (i < 2) {
        this.drawPipe(ctx, sx + sepW, sy + 34, sx + sepW + sepGap, sy + 34, pal, qNorm, dtSim);
      }
    }
    this.registerHit("separatorTrain", sepBaseX - 4, pipeY - 18, sepW * 3 + sepGap * 2 + 8, sepH + 34, pal);

    // =========================================================================
    // 4. SCRUBBER + RECIPROCATING COMPRESSOR + TRAYED TEG CONTACTOR
    // =========================================================================
    const gasX = sepBaseX + 16;
    const gasH = Math.min(86, Math.max(64, pipeY - topY - 46));
    const gasY = Math.max(topY + 10, pipeY - gasH - 36);
    const gasW = Math.min(238, Math.max(196, Math.round(workW * 0.24)));
    ctx.strokeStyle = pal.gas;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(sepBaseX + sepW * 0.5, pipeY - 7);
    ctx.lineTo(sepBaseX + sepW * 0.5, gasY + gasH - 18);
    ctx.lineTo(gasX, gasY + gasH - 18);
    ctx.stroke();
    this.drawGasCompTegCutaway2D(ctx, gasX, gasY, gasW, gasH, s.midstream.gasConditioning, pal, qNorm, isShutIn);
    this.registerHit("gasConditioning", gasX, gasY, gasW, gasH, pal);

    // =========================================================================
    // 5. FIRE-TUBE HEATER-TREATER & HV ELECTROSTATIC DESALTER
    // =========================================================================
    const sepEnd = sepBaseX + 3 * sepW + 2 * sepGap;
    const treatX = sepEnd + 10;
    const treatW = Math.max(84, Math.round(workW * 0.092));
    this.drawPipe(ctx, sepEnd, pipeY + 26, treatX, pipeY + 26, pal, qNorm, dtSim);
    this.drawTreaterDesalter2D(ctx, treatX, pipeY - 2, treatW, 52, s.midstream.treaterDesalter, pal, dtSim);
    this.registerHit("treaterDesalter", treatX, pipeY - 2, treatW, 52, pal);

    // =========================================================================
    // 6. PRODUCED WATER SKIM & SWIRLING DE-OILING HYDROCYCLONE CUTAWAY
    // =========================================================================
    const watX = sepBaseX + 10;
    const watY = groundY + 18;
    const watH = Math.min(82, Math.max(62, botY - watY - 8));
    const watW = Math.min(204, Math.max(166, Math.round(workW * 0.21)));
    ctx.strokeStyle = pal.water;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sepBaseX + sepW * 0.5, pipeY + sepH);
    ctx.lineTo(sepBaseX + sepW * 0.5, watY + 26);
    ctx.lineTo(watX, watY + 26);
    ctx.stroke();
    this.drawHydrocycloneCutaway2D(ctx, watX, watY, watW, watH, s.midstream.producedWater, pal, qNorm, isShutIn);
    this.registerHit("producedWater", watX, watY, watW, watH, pal);

    // =========================================================================
    // 7. API 650 STORAGE TANK, LACT PROVER SKID & FLARE RELIEF STACK
    // =========================================================================
    const tankX = treatX + treatW + 10;
    const tankW = 44;
    const rightLimit = W - padR;
    let flareMinX = Math.max(tankX + tankW + 22, gasX + gasW + 26);
    if (tankX + tankW + 10 < rightLimit) {
      this.drawPipe(ctx, treatX + treatW, pipeY + 24, tankX, pipeY + 24, pal, qNorm, dtSim);
      const lvl = s.midstream.storageLactExport.tankLevelPct / 100;
      this.drawTank(ctx, tankX, pipeY - 26, tankW, 76, lvl, pal);

      const lactX = tankX + tankW + 10;
      const lactW = Math.min(102, Math.max(76, rightLimit - lactX - 42));
      if (lactX + 74 < rightLimit - 28) {
        this.drawPipe(ctx, tankX + tankW, pipeY + 28, lactX, pipeY + 28, pal, qNorm, dtSim);
        this.drawLactProverSkid2D(ctx, lactX, pipeY - 4, lactW, 56, s.midstream.storageLactExport, pal, qNorm, isShutIn);
        this.drawPipe(ctx, lactX + lactW, pipeY + 28, Math.min(rightLimit - 4, lactX + lactW + 22), pipeY + 28, pal, qNorm, dtSim);
        this.registerHit("storageLactExport", tankX - 6, pipeY - 30, tankW + lactW + 18, 90, pal);
        flareMinX = Math.max(flareMinX, lactX + lactW + 20);
      } else {
        this.drawUnitBadge(ctx, Math.min(rightLimit - 134, tankX - 8), pipeY + 56, `LACT ${s.midstream.storageLactExport.lactNetStandardOilStbd.toFixed(0)} STB/d`, `ΔP ${s.midstream.storageLactExport.exportPipelineDeltaPPsi.toFixed(0)} psi`, pal);
        this.registerHit("storageLactExport", tankX - 8, pipeY - 30, tankW + 16, 90, pal);
      }
    }

    const flareX = Math.min(rightLimit - 18, flareMinX);
    if (flareX >= Math.max(tankX + tankW + 16, gasX + gasW + 18)) {
      ctx.strokeStyle = pal.steelLight;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(gasX + gasW, gasY + 14);
      ctx.lineTo(flareX, gasY + 14);
      ctx.stroke();
      ctx.setLineDash([]);
      this.drawFlareTower2D(ctx, flareX, groundY, Math.max(topY + 10, gasY - 18), pal, qNorm, isShutIn, s.midstream.gasConditioning.inletGasMscfd);
    }

    ctx.restore();

    if (this.onCrewAnchors) {
      this.onCrewAnchors({
        rigby: { x: wellX - 38, y: groundY - 2 },
        bubi:  null,
        oily:  null
      }, this.simTime);
    }
  }

  findPbDepthInfo(s) {
    const prof = s?.vlp?.traverseProfile;
    const pb = s?.pvt?.activePbPsi ?? 2130;
    const pwf = s?.nodal?.operatingPwfPsi ?? 3000;
    if (s?.nodal?.operatingOilStbd <= 0.5) return { hasTwoPhase: false, atSandface: false, fracFromTop: 0 };
    if (pwf < pb) return { hasTwoPhase: true, atSandface: true, fracFromTop: 1.0 };
    if (!prof || prof.length < 2) return { hasTwoPhase: false, atSandface: false, fracFromTop: 0 };
    const maxD = Math.max(1, prof[prof.length - 1].depthFt);
    for (let i = prof.length - 1; i > 0; i--) {
      const pLo = prof[i];
      const pHi = prof[i - 1];
      if (pLo.pressurePsi >= pb && pHi.pressurePsi < pb) {
        const span = Math.max(1e-3, pLo.pressurePsi - pHi.pressurePsi);
        const t = (pLo.pressurePsi - pb) / span;
        const zCross = pLo.depthFt - t * (pLo.depthFt - pHi.depthFt);
        return { hasTwoPhase: true, atSandface: false, fracFromTop: Math.min(0.95, Math.max(0.05, zCross / maxD)) };
      }
    }
    if (prof[0].pressurePsi < pb) return { hasTwoPhase: true, atSandface: false, fracFromTop: 0.2 };
    return { hasTwoPhase: false, atSandface: false, fracFromTop: 0 };
  }

  drawGasCompTegCutaway2D(ctx, x, y, w, h, gc, pal, qNorm, isShutIn) {
    ctx.save();
    ctx.fillStyle = pal.panel;
    ctx.strokeStyle = this.selectedUnit === "gasConditioning" ? pal.amber : pal.gas;
    ctx.lineWidth = this.selectedUnit === "gasConditioning" ? 2.2 : 1.5;
    this.roundRect(ctx, x, y, w, h, 10, true, true);

    // Header
    ctx.fillStyle = pal.text;
    ctx.font = "700 10.5px 'Barlow', sans-serif";
    ctx.fillText("Gas Scrubber · Recip Comp · TEG Trays", x + 8, y + 14, w - 16);

    const bodyTop = y + 22;
    const bodyBot = y + h - 18;
    const bodyH = Math.max(24, bodyBot - bodyTop);

    // 1. Inlet Scrubber Drum (left)
    const scX = x + 10, scW = 24;
    ctx.fillStyle = pal.panel2;
    ctx.strokeStyle = pal.steelLight;
    ctx.lineWidth = 1.2;
    this.roundRect(ctx, scX, bodyTop + 4, scW, bodyH - 4, 5, true, true);
    // Mist pad + NGL boot
    ctx.strokeStyle = pal.gas;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(scX + 3, bodyTop + 11);
    ctx.lineTo(scX + scW - 3, bodyTop + 11);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(245, 158, 11, 0.55)";
    ctx.fillRect(scX + 2, bodyBot - 8, scW - 4, 6);

    // 2. Reciprocating Compressor Cylinder + Animated Piston (center)
    const compX = scX + scW + 10;
    const compW = Math.round(w * 0.34);
    const cylY = bodyTop + bodyH * 0.28;
    const cylH = Math.max(18, bodyH * 0.52);
    ctx.fillStyle = pal.panel2;
    ctx.strokeStyle = pal.steel;
    ctx.lineWidth = 1.3;
    this.roundRect(ctx, compX, cylY, compW, cylH, 4, true, true);

    const stroke = isShutIn ? 0 : Math.sin(this.simTime * 10 * Math.max(0.3, qNorm)) * (compW * 0.24);
    const headX = compX + compW * 0.5 + stroke;
    ctx.strokeStyle = pal.steelHi;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(compX + 4, cylY + cylH * 0.5);
    ctx.lineTo(headX, cylY + cylH * 0.5);
    ctx.stroke();
    ctx.fillStyle = pal.amber;
    ctx.fillRect(headX - 3, cylY + 3, 6, cylH - 6);

    // Compression ratio / stage pipe to TEG tower
    const tegW = 36;
    const tegX = x + w - tegW - 10;
    ctx.strokeStyle = pal.gas;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(scX + scW, bodyTop + 16);
    ctx.lineTo(compX, cylY + cylH * 0.5);
    ctx.moveTo(compX + compW, cylY + cylH * 0.5);
    ctx.lineTo(tegX, bodyBot - 8);
    ctx.stroke();

    // 3. Trayed TEG Contactor Tower (right)
    ctx.fillStyle = pal.panel2;
    ctx.strokeStyle = pal.gas;
    ctx.lineWidth = 1.4;
    this.roundRect(ctx, tegX, bodyTop - 2, tegW, bodyH + 4, 6, true, true);
    const nTrays = 5;
    for (let t = 1; t <= nTrays; t++) {
      const ty = bodyTop + (t / (nTrays + 1)) * bodyH;
      const fromLeft = t % 2 === 1;
      ctx.strokeStyle = pal.steelLight;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(fromLeft ? tegX + 2 : tegX + 9, ty);
      ctx.lineTo(fromLeft ? tegX + tegW - 9 : tegX + tegW - 2, ty);
      ctx.stroke();
      // Rising gas bubbles through TEG trays
      if (!isShutIn) {
        const bx = tegX + 7 + ((t * 9 + this.simTime * 14) % (tegW - 14));
        ctx.fillStyle = pal.gas;
        ctx.beginPath();
        ctx.arc(bx, ty - 2.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Lean TEG pool at bottom
    ctx.fillStyle = "rgba(16, 185, 129, 0.45)";
    ctx.fillRect(tegX + 2, bodyBot - 4, tegW - 4, 4);

    // Footer telemetry
    ctx.fillStyle = pal.muted;
    ctx.font = "600 9.5px 'JetBrains Mono', monospace";
    ctx.fillText(
      `${gc.inletGasMscfd.toFixed(0)} Mscf/d · ${gc.compressorPowerHp.toFixed(0)} HP · ${gc.tegWaterOutLbMmscf.toFixed(1)} lb/MM`,
      x + 8,
      y + h - 5,
      w - 16
    );
    ctx.restore();
  }

  drawHydrocycloneCutaway2D(ctx, x, y, w, h, pw, pal, qNorm, isShutIn) {
    ctx.save();
    ctx.fillStyle = pal.panel;
    ctx.strokeStyle = this.selectedUnit === "producedWater" ? pal.amber : pal.water;
    ctx.lineWidth = this.selectedUnit === "producedWater" ? 2.2 : 1.5;
    this.roundRect(ctx, x, y, w, h, 10, true, true);

    ctx.fillStyle = pal.text;
    ctx.font = "700 10.5px 'Barlow', sans-serif";
    ctx.fillText("De-Oiling Hydrocyclone Cutaway", x + 8, y + 14, w - 16);

    // Conical hydrocyclone shell
    const cLeft = x + 22;
    const cRight = x + w - 16;
    const cMidY = y + h * 0.52;
    const rWide = Math.min(16, h * 0.24);
    const rNarrow = 5;

    ctx.fillStyle = pal.panel2;
    ctx.strokeStyle = pal.steelLight;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cLeft, cMidY - rWide);
    ctx.lineTo(cLeft + 26, cMidY - rWide);
    ctx.lineTo(cRight, cMidY - rNarrow);
    ctx.lineTo(cRight, cMidY + rNarrow);
    ctx.lineTo(cLeft + 26, cMidY + rWide);
    ctx.lineTo(cLeft, cMidY + rWide);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Swirling outer water vortex helices + central reverse oil core
    const swirlPh = isShutIn ? 0 : this.simTime * 7 * Math.max(0.35, qNorm);
    ctx.strokeStyle = pal.water;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const f = i / 24;
      const sx = cLeft + 8 + f * (cRight - cLeft - 12);
      const localR = (rWide * (1 - f) + rNarrow * f) * 0.72;
      const sy = cMidY + Math.sin(f * 14 - swirlPh) * localR;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // Axial reverse-flow light oil reject core moving left
    ctx.strokeStyle = pal.amber;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cRight - 14, cMidY);
    ctx.lineTo(cLeft - 12, cMidY);
    ctx.stroke();
    if (!isShutIn) {
      const rx = cRight - 18 - ((this.simTime * 28 * qNorm) % Math.max(20, cRight - cLeft - 20));
      ctx.fillStyle = pal.amber;
      ctx.beginPath();
      ctx.arc(rx, cMidY, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = pal.muted;
    ctx.font = "600 9.5px 'JetBrains Mono', monospace";
    ctx.fillText(
      `${pw.waterRateBwpd.toFixed(0)} BWPD · ${pw.oilInWaterOutPpm.toFixed(1)} mg/L · η ${pw.skimEfficiencyPct.toFixed(0)}%`,
      x + 8,
      y + h - 5,
      w - 16
    );
    ctx.restore();
  }

  drawLactProverSkid2D(ctx, x, y, w, h, ex, pal, qNorm, isShutIn) {
    ctx.save();
    ctx.fillStyle = pal.panel;
    ctx.strokeStyle = this.selectedUnit === "storageLactExport" ? pal.amber : pal.good;
    ctx.lineWidth = this.selectedUnit === "storageLactExport" ? 2.2 : 1.4;
    this.roundRect(ctx, x, y, w, h, 8, true, true);

    ctx.fillStyle = pal.text;
    ctx.font = "700 9.5px 'Barlow', sans-serif";
    ctx.fillText("LACT & Prover", x + 6, y + 12, w - 12);

    // Bi-directional U-loop prover pipe
    const ux = x + 12, uw = w - 24, uy = y + 20, uh = 16;
    ctx.strokeStyle = pal.steelLight;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(ux, uy);
    ctx.lineTo(ux + uw - 8, uy);
    ctx.arc(ux + uw - 8, uy + uh * 0.5, uh * 0.5, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(ux, uy + uh);
    ctx.stroke();

    // Animated prover sphere inside loop
    if (!isShutIn) {
      const pLoop = (this.simTime * 0.45 * Math.max(0.3, qNorm)) % 1;
      const sx = pLoop < 0.5 ? ux + (pLoop * 2) * (uw - 8) : ux + (1 - (pLoop - 0.5) * 2) * (uw - 8);
      const sy = pLoop < 0.5 ? uy : uy + uh;
      ctx.fillStyle = pal.amber;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = pal.muted;
    ctx.font = "600 9px 'JetBrains Mono', monospace";
    ctx.fillText(`${ex.lactNetStandardOilStbd.toFixed(0)} STB/d`, x + 6, y + h - 5, w - 12);
    ctx.restore();
  }

  drawFlareTower2D(ctx, fx, groundY, tipY, pal, qNorm, isShutIn, gasMscfd) {
    ctx.save();
    // KO Drum base
    ctx.fillStyle = pal.panel2;
    ctx.strokeStyle = pal.steel;
    ctx.lineWidth = 1.4;
    this.roundRect(ctx, fx - 12, groundY - 18, 24, 18, 4, true, true);

    // Lattice flare riser
    ctx.strokeStyle = pal.steelLight;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(fx, groundY - 18);
    ctx.lineTo(fx, tipY);
    ctx.stroke();

    // Pilot & flare combustion plume
    const flick = Math.sin(this.simTime * 18) * 1.8;
    const plumeH = isShutIn || gasMscfd < 1 ? 7 : Math.min(22, 9 + qNorm * 8);
    const plumeW = isShutIn || gasMscfd < 1 ? 3.5 : Math.min(9, 4 + qNorm * 3.5);
    const grad = ctx.createRadialGradient(fx, tipY - plumeH * 0.4, 1, fx, tipY - plumeH * 0.5, plumeH);
    grad.addColorStop(0, "#FEF08A");
    grad.addColorStop(0.55, "#F97316");
    grad.addColorStop(1, "rgba(239, 68, 68, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(fx - plumeW, tipY);
    ctx.quadraticCurveTo(fx - plumeW * 0.6 + flick, tipY - plumeH * 0.7, fx + flick * 0.8, tipY - plumeH);
    ctx.quadraticCurveTo(fx + plumeW * 0.6 + flick, tipY - plumeH * 0.7, fx + plumeW, tipY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.muted;
    ctx.font = "700 8.5px 'Barlow', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("FLARE", fx, groundY + 12);
    ctx.restore();
  }

  drawChristmasTree(ctx, wellX, groundY, treeY, s, pal) {
    // Master & swab valve stack + bolted cross tee
    ctx.fillStyle = pal.steel;
    ctx.fillRect(wellX - 12, treeY, 24, 78);
    ctx.fillRect(wellX - 28, treeY + 24, 56, 12);
    ctx.fillStyle = pal.danger;
    ctx.fillRect(wellX - 15, treeY + 12, 30, 7);
    ctx.fillRect(wellX - 15, treeY + 52, 30, 7);

    // Choke valve + animated spoked wheel
    const chokeX = wellX + 42, chokeY = treeY + 30;
    ctx.fillStyle = pal.amber;
    ctx.beginPath();
    ctx.arc(chokeX, chokeY, 15.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 2;
    const wheelAngle = (s.inputs.choke.openingPct / 100) * Math.PI * 3;
    for (let sp = 0; sp < 4; sp++) {
      const a = wheelAngle + (sp * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(chokeX, chokeY);
      ctx.lineTo(chokeX + Math.cos(a) * 13.5, chokeY + Math.sin(a) * 13.5);
      ctx.stroke();
    }
  }

  drawManifoldBox(ctx, x, y, w, h, regimeWord, pal) {
    this.drawUnitBox(ctx, x, y, w, h, "Manifold", regimeWord, pal, "flowlineManifold");
    // Mini 3-valve red dots
    ctx.fillStyle = pal.danger;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(x + 14 + i * 14, y + 4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawTreaterDesalter2D(ctx, x, y, w, h, td, pal, dtSim) {
    ctx.save();
    ctx.fillStyle = pal.panel;
    ctx.strokeStyle = pal.amber;
    ctx.lineWidth = 1.6;
    this.roundRect(ctx, x, y, w, h, 10, true, true);

    // Left fire-tube U-burner glow + Right HV electrostatic plates (cleanly in lower heater zone)
    const pulse = 0.55 + Math.sin(this.simTime * 6 + dtSim) * 0.25;
    ctx.fillStyle = `rgba(249, 115, 22, ${pulse.toFixed(2)})`;
    ctx.fillRect(x + 10, y + h - 11, w * 0.36, 4);
    ctx.strokeStyle = pal.gas;
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 3; g++) {
      const gx = x + w * 0.58 + g * 8;
      ctx.beginPath();
      ctx.moveTo(gx, y + h - 13);
      ctx.lineTo(gx, y + h - 5);
      ctx.stroke();
    }

    ctx.fillStyle = pal.text;
    ctx.font = "700 10.5px 'Barlow', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Treater / Desalter", x + w * 0.5, y + 15);
    ctx.fillStyle = pal.muted;
    ctx.font = "600 9.5px 'JetBrains Mono', monospace";
    ctx.fillText(`BS&W ${td.outletBswPct.toFixed(2)}% · ${td.saltOutPtb.toFixed(1)} PTB`, x + w * 0.5, y + 29, Math.max(60, w - 8));
    ctx.textAlign = "left";
    ctx.restore();
  }

  drawCutawaySeparator(ctx, x, y, w, h, st, title, pal, simT = 0, isShutIn = false, slugInt = 0) {
    ctx.save();
    const rad = Math.round(h * 0.42);

    // Outer ASME dished pressure-vessel silhouette
    ctx.fillStyle = pal.panel;
    ctx.strokeStyle = pal.steelLight;
    ctx.lineWidth = 2;
    this.roundRect(ctx, x, y, w, h, rad, true, true);

    // Weld seam vertical lines separating ellipsoidal heads from cylindrical shell
    const headPad = Math.round(rad * 0.55);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + headPad, y + 3);
    ctx.lineTo(x + headPad, y + h - 3);
    ctx.moveTo(x + w - headPad, y + 3);
    ctx.lineTo(x + w - headPad, y + h - 3);
    ctx.stroke();

    // Clipped cutaway multiphase interior
    ctx.save();
    this.roundRect(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(8, rad - 2), false, false);
    ctx.clip();

    const liqFrac = Math.max(0.20, Math.min(0.76, st.liquidLevelPct / 100));
    const liqH = (h - 6) * liqFrac;
    const watH = Math.min(liqH * 0.42, Math.max(4, liqH * (st.waterRateBwpd / Math.max(1, st.oilRateStbd + st.waterRateBwpd))));
    const weirX = x + w * 0.68;
    const oilTopY = y + h - 2 - liqH;
    const watTopY = y + h - 2 - watH;

    // 1. Gas mist zone (subtle gradient toward demister)
    const gasGrad = ctx.createLinearGradient(x, y, x, oilTopY);
    gasGrad.addColorStop(0, "rgba(56, 189, 248, 0.22)");
    gasGrad.addColorStop(1, "rgba(56, 189, 248, 0.06)");
    ctx.fillStyle = gasGrad;
    ctx.fillRect(x + 2, y + 2, w - 4, oilTopY - y);

    // 2. Rippling Settling Oil Bed + Emulsion Foam Collar + Produced Water (left of weir)
    const waveAmp = isShutIn ? 0.3 : (1.1 + slugInt * 1.4);
    ctx.fillStyle = pal.oilHi;
    ctx.beginPath();
    ctx.moveTo(x + 2, watTopY);
    ctx.lineTo(weirX, watTopY);
    for (let px = weirX; px >= x + 2; px -= 4) {
      const wy = oilTopY + Math.sin((px - x) * 0.22 - simT * 4.2) * waveAmp;
      ctx.lineTo(px, wy);
    }
    ctx.closePath();
    ctx.fill();

    // Frothy gold foam ribbon at oil-gas meniscus
    if (!isShutIn) {
      ctx.strokeStyle = "rgba(253, 224, 71, 0.72)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let px = x + 4; px <= weirX; px += 4) {
        const wy = oilTopY + Math.sin((px - x) * 0.22 - simT * 4.2) * waveAmp;
        if (px === x + 4) ctx.moveTo(px, wy);
        else ctx.lineTo(px, wy);
      }
      ctx.stroke();
    }

    // Produced Water bottom phase
    ctx.fillStyle = pal.water;
    ctx.fillRect(x + 2, watTopY, weirX - x - 2, y + h - 2 - watTopY);

    // 3. Clean Oil Sump right of weir + active spillover cascade
    const sumpTop = Math.min(y + h - 8, oilTopY + 5);
    ctx.fillStyle = pal.oil;
    ctx.fillRect(weirX + 2, sumpTop, x + w - weirX - 3, y + h - 2 - sumpTop);
    if (!isShutIn) {
      ctx.strokeStyle = pal.amber;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(weirX, oilTopY + 1);
      ctx.quadraticCurveTo(weirX + 5, oilTopY + 3, weirX + 6, sumpTop + 4);
      ctx.stroke();
    }

    // 4. Coalescing vane plate louvers (angled stainless fins)
    ctx.strokeStyle = "rgba(203, 213, 225, 0.55)";
    ctx.lineWidth = 1;
    for (let v = 0; v < 3; v++) {
      const vx = x + w * 0.28 + v * 5;
      ctx.beginPath();
      ctx.moveTo(vx, oilTopY + 2);
      ctx.lineTo(vx - 3, watTopY - 2);
      ctx.stroke();
    }

    // 5. Curved Inlet Momentum-Breaker Deflector + live spray droplets
    ctx.strokeStyle = pal.steelLight;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 9);
    ctx.quadraticCurveTo(x + 15, y + 12, x + 13, y + h * 0.54);
    ctx.stroke();

    if (!isShutIn) {
      ctx.fillStyle = "rgba(245, 158, 11, 0.85)";
      for (let d = 0; d < 4; d++) {
        const dp = (d * 0.25 + simT * 0.9) % 1;
        const dx = x + 9 + dp * 11;
        const dy = y + 15 + dp * dp * (h * 0.36);
        ctx.beginPath();
        ctx.arc(dx, dy, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      // Rising gas bubbles out of oil layer toward wire-mesh demister
      ctx.fillStyle = "rgba(125, 211, 252, 0.88)";
      for (let b = 0; b < 5; b++) {
        const bp = (b * 0.21 + simT * 0.65) % 1;
        const bx = x + 18 + ((b * 9) % Math.max(10, weirX - x - 24));
        const by = watTopY - 3 - bp * (watTopY - y - 10);
        ctx.beginPath();
        ctx.arc(bx, by, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Brass Overflow Weir & Wire-Mesh Demister Extractor Pad (with crosshatch)
    ctx.fillStyle = pal.amber;
    ctx.fillRect(weirX, oilTopY - 1, 2.5, y + h - oilTopY);

    const demX = x + w - 22, demY = y + 4, demW = 14, demH = 7;
    ctx.fillStyle = "rgba(148, 163, 184, 0.42)";
    ctx.fillRect(demX, demY, demW, demH);
    ctx.strokeStyle = pal.steelLight;
    ctx.lineWidth = 0.8;
    for (let lx = demX + 2; lx < demX + demW; lx += 3) {
      ctx.beginPath();
      ctx.moveTo(lx, demY);
      ctx.lineTo(lx - 2, demY + demH);
      ctx.stroke();
    }
    ctx.restore();

    // External Sight-Glass Level Bridle (right flange)
    ctx.fillStyle = pal.panel;
    ctx.strokeStyle = pal.steelLight;
    ctx.lineWidth = 1;
    ctx.fillRect(x + w + 2, y + 9, 4, h - 18);
    ctx.strokeRect(x + w + 2, y + 9, 4, h - 18);
    const gaugeFillH = (h - 20) * Math.max(0.2, Math.min(0.85, st.liquidLevelPct / 100));
    ctx.fillStyle = pal.amber;
    ctx.fillRect(x + w + 2.5, y + h - 10 - gaugeFillH, 3, gaugeFillH);

    ctx.fillStyle = pal.text;
    ctx.font = "700 11px 'Barlow', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(title, x + w * 0.5, y - 7);
    ctx.fillStyle = pal.muted;
    ctx.font = "600 9.5px 'JetBrains Mono', monospace";
    const vf = st.vaporMoleFraction ?? st.vaporFraction ?? 0;
    ctx.fillText(`${st.pressurePsia.toFixed(0)}p · ${(vf * 100).toFixed(0)}%G`, x + w * 0.5, y + h + 13, w + 2);
    ctx.textAlign = "left";
    ctx.restore();
  }

  drawMiniBubi(ctx, x, y, r, showHeroFace, wobble, atFirstBubble, pal) {
    ctx.save();
    ctx.fillStyle = showHeroFace ? "rgba(103, 232, 249, 0.9)" : "rgba(56, 189, 248, 0.78)";
    ctx.strokeStyle = showHeroFace ? pal.gold : "#FFFFFF";
    ctx.lineWidth = showHeroFace ? 1.8 : 0.9;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (showHeroFace && r >= 5.5) {
      const wave = Math.sin(wobble * 1.8) * 2.5;
      ctx.strokeStyle = "#BAE6FD";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - r, y); ctx.lineTo(x - r * 1.45, y - r * 0.4 + wave);
      ctx.moveTo(x + r, y); ctx.lineTo(x + r * 1.45, y - r * 0.4 - wave);
      ctx.stroke();

      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.arc(x - r * 0.28, y - r * 0.14, r * 0.16, 0, Math.PI * 2);
      ctx.arc(x + r * 0.28, y - r * 0.14, r * 0.16, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      if (atFirstBubble) ctx.arc(x, y + r * 0.25, r * 0.18, 0, Math.PI * 2);
      else ctx.arc(x, y + r * 0.12, r * 0.26, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawMiniOily(ctx, x, y, dirX, phase, isShutIn, straining, sc = 0.75) {
    ctx.save();
    ctx.translate(x, y + (isShutIn ? 0 : Math.abs(Math.sin(phase)) * -2));
    ctx.scale(sc, sc);
    ctx.fillStyle = "#F59E0B";
    ctx.strokeStyle = "#451A03";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.bezierCurveTo(6.5, -2, 8, 3, 6.5, 6);
    ctx.arc(0, 4, 7, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.bezierCurveTo(-8, 3, -6.5, -2, 0, -10);
    ctx.fill();
    ctx.stroke();
    // Cyan headband
    ctx.strokeStyle = "#38BDF8";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-5, -2); ctx.lineTo(5, -2); ctx.stroke();
    // Eyes
    ctx.fillStyle = "#0F172A";
    ctx.beginPath();
    ctx.arc(-2.5 + dirX * 0.8, 2, 1.3, 0, Math.PI * 2);
    ctx.arc(2.5 + dirX * 0.8, 2, 1.3, 0, Math.PI * 2);
    ctx.fill();
    if (straining) {
      ctx.fillStyle = "#67E8F9";
      ctx.beginPath(); ctx.arc(6.5, -2.5, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  drawTank(ctx, x, y, w, h, lvlFrac, pal) {
    ctx.save();
    // Concrete Dike Berm Lines
    ctx.fillStyle = pal.steel;
    ctx.fillRect(x - 6, y + h - 8, w + 12, 8);

    ctx.fillStyle = pal.panel;
    ctx.strokeStyle = pal.steelLight;
    ctx.lineWidth = 1.8;
    ctx.fillRect(x, y + 12, w, h - 12);
    ctx.strokeRect(x, y + 12, w, h - 12);

    const fillH = Math.max(8, (h - 14) * Math.min(0.95, Math.max(0.08, lvlFrac)));
    ctx.fillStyle = pal.oil;
    ctx.fillRect(x + 2, y + h - fillH, w - 4, fillH);

    // Cone roof & tank ladder rungs
    ctx.fillStyle = pal.steel;
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 12);
    ctx.lineTo(x + w * 0.5, y);
    ctx.lineTo(x + w + 4, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = pal.amber;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 14);
    ctx.lineTo(x - 4, y + h);
    ctx.stroke();

    ctx.fillStyle = pal.text;
    ctx.font = "700 10.5px 'Barlow', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Storage Tank", x + w * 0.5, y - 6);
    ctx.textAlign = "left";
    ctx.restore();
  }

  drawUnitBox(ctx, x, y, w, h, title, sub, pal, unitId, accentCol = null) {
    ctx.save();
    ctx.fillStyle = pal.panel;
    ctx.strokeStyle = this.selectedUnit === unitId ? pal.amber : (accentCol || pal.stroke);
    ctx.lineWidth = this.selectedUnit === unitId ? 2.2 : 1.4;
    this.roundRect(ctx, x, y, w, h, 10, true, true);
    ctx.fillStyle = pal.text;
    ctx.font = "700 11px 'Barlow', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(title, x + w * 0.5, y + 20, Math.max(20, w - 8));
    ctx.fillStyle = pal.muted;
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.fillText(sub, x + w * 0.5, y + 38, Math.max(20, w - 8));
    ctx.textAlign = "left";
    this.registerHit(unitId, x, y, w, h, pal);
    ctx.restore();
  }

  drawUnitBadge(ctx, x, y, title, sub, pal) {
    ctx.save();
    ctx.font = "700 11px 'JetBrains Mono', monospace";
    const w = Math.max(ctx.measureText(title).width, ctx.measureText(sub).width) + 20;
    ctx.fillStyle = pal.panel;
    ctx.strokeStyle = pal.stroke;
    ctx.lineWidth = 1.1;
    this.roundRect(ctx, x, y, w, 38, 8, true, true);
    ctx.fillStyle = pal.text;
    ctx.fillText(title, x + 9, y + 16);
    ctx.fillStyle = pal.muted;
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.fillText(sub, x + 9, y + 31);
    ctx.restore();
  }

  drawPipe(ctx, x1, y1, x2, y2, pal, qNorm, dtSim) {
    ctx.save();
    ctx.strokeStyle = pal.steel;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = pal.amber;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -(this.simTime * 36 * qNorm);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  registerHit(unit, x, y, w, h, pal) {
    this.hitBoxes.push({ unit, x, y, w, h });
    if (this.selectedUnit === unit || this.hoveredUnit === unit) {
      this.ctx.save();
      this.ctx.strokeStyle = pal.amber;
      this.ctx.lineWidth = 2;
      this.roundRect(this.ctx, x - 3, y - 3, w + 6, h + 6, 10, false, true);
      this.ctx.restore();
    }
  }

  roundRect(ctx, x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }
}

window.StudioScene2D = StudioScene2D;
