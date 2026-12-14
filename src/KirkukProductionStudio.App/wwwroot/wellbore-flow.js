// Dedicated High-Craft 2D Wellbore, Radial Drawdown, First-Bubble & Taylor Slug Flow Canvas
// Designed for the Order-First Side-by-Side IPR & Flow Workspace (Dark & Daylight Themes)
class StudioWellboreFlowRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.running = false;
    this.rafId = 0;
    this.lastMs = 0;
    this.speed = 0.5;
    this.simTime = 0;
    this.snapshot = null;
    this.crewOn = true;
    this.sandfaceZoom = false;
    this.zoomBlend = 0;
    this.shockwaves = [];
    this.lastBelowPb = false;

    this.oilParticles = Array.from({ length: 34 }, (_, i) => ({
      side: i % 2 === 0 ? -1 : 1,
      lane: ((i * 0.29) % 0.86) + 0.07,
      prog: (i * 0.17) % 1
    }));

    this.poreGases = Array.from({ length: 32 }, (_, i) => ({
      side: i % 2 === 0 ? -1 : 1,
      distFrac: ((i * 0.37) % 0.90) + 0.06,
      lane: ((i * 0.43) % 0.84) + 0.08,
      phase: i * 0.85
    }));

    this.heroOils = Array.from({ length: 4 }, (_, i) => ({
      side: i % 2 === 0 ? -1 : 1,
      lane: 0.18 + (i % 2) * 0.48,
      prog: (i * 0.25) % 1,
      phase: i * 1.4
    }));

    this.bubbles = Array.from({ length: 28 }, (_, i) => ({
      xOff: (((i * 0.618) % 1) - 0.5) * 1.45,
      prog: i / 28,
      wobble: i * 1.1,
      isHero: i === 0,
      rScale: 0.72 + (i % 5) * 0.16
    }));

    this.filmDrops = Array.from({ length: 14 }, (_, i) => ({
      side: i % 2 === 0 ? -1 : 1,
      prog: (i * 0.21) % 1
    }));
  }

  setSnapshot(snap) {
    const prevBelow = this.lastBelowPb;
    const isShutIn = (snap?.nodal?.operatingOilStbd ?? 0) <= 0.5;
    const nowBelow = !isShutIn && (snap?.nodal?.operatingPwfPsi ?? 3000) < (snap?.pvt?.activePbPsi ?? 2130);
    if (nowBelow && !prevBelow) this.triggerFirstBubblePulse();
    this.lastBelowPb = nowBelow;
    this.snapshot = snap;
  }

  setSpeed(s) { this.speed = Number.isFinite(s) ? s : 0.5; }
  setCrewOn(on) { this.crewOn = !!on; }
  setSandfaceZoom(on) { this.sandfaceZoom = !!on; }

  triggerFirstBubblePulse() {
    this.shockwaves.push({ r: 10, alpha: 0.98 });
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastMs = performance.now();
    const tick = now => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastMs) / 1000));
      this.lastMs = now;
      this.draw(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  palette() {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    return isLight ? {
      isLight: true,
      bg: "#EDF3F9",
      deckBg: "#E2EBF4",
      overTop: "#DDE6F0",
      overBot: "#CBD8E6",
      strata: "rgba(15, 23, 42, 0.08)",
      rockTop: "#C69A6B",
      rockMid: "#B48352",
      rockBot: "#8E6238",
      rockGrain: "rgba(92, 56, 24, 0.20)",
      casing: "#334155",
      steel: "#64748B",
      steelHi: "#94A3B8",
      oilDark: "#78350F",
      oilMid: "#D97706",
      amber: "#D97706",
      gold: "#CA8A04",
      gas: "#0284C7",
      gasHi: "#38BDF8",
      tree: "#0F766E",
      treeHi: "#0EA5E9",
      text: "#0F172A",
      muted: "#475569",
      pillBg: "rgba(255, 255, 255, 0.94)",
      pillBorder: "#CBD5E1",
      warn: "#DC2626",
      good: "#059669"
    } : {
      isLight: false,
      bg: "#070B14",
      deckBg: "#0A101E",
      overTop: "#0B1324",
      overBot: "#121E36",
      strata: "rgba(148, 163, 184, 0.08)",
      rockTop: "#3A2411",
      rockMid: "#4D3117",
      rockBot: "#26170A",
      rockGrain: "rgba(251, 191, 36, 0.09)",
      casing: "#1E293B",
      steel: "#64748B",
      steelHi: "#CBD5E1",
      oilDark: "#3B1704",
      oilMid: "#8A3F12",
      amber: "#F59E0B",
      gold: "#FACC15",
      gas: "#38BDF8",
      gasHi: "#BAE6FD",
      tree: "#0284C7",
      treeHi: "#38BDF8",
      text: "#F1F5F9",
      muted: "#94A3B8",
      pillBg: "rgba(11, 17, 30, 0.92)",
      pillBorder: "rgba(56, 189, 248, 0.35)",
      warn: "#EF4444",
      good: "#10B981"
    };
  }

  draw(dtReal) {
    if (!this.canvas || !this.snapshot) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(rect.width), H = Math.round(rect.height);
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) {
      this.canvas.width = Math.round(W * dpr);
      this.canvas.height = Math.round(H * dpr);
    }

    const zTarget = this.sandfaceZoom ? 1 : 0;
    this.zoomBlend += (zTarget - this.zoomBlend) * Math.min(1, dtReal * 5.8);
    if (Math.abs(zTarget - this.zoomBlend) < 0.004) this.zoomBlend = zTarget;
    const z = this.zoomBlend;

    const dtSim = dtReal * this.speed;
    this.simTime += dtSim;

    const pal = this.palette();
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const s = this.snapshot;
    const pr = Math.max(1, s.inputs.reservoir.reservoirPressurePsi);
    const pb = s.pvt.activePbPsi;
    const pwf = s.nodal.operatingPwfPsi;
    const pwh = s.nodal.wellheadPressurePsi;
    const qo = s.nodal.operatingOilStbd;
    const voidFrac = s.nodal.wellboreGasVoidFraction ?? 0;
    const slugInt = s.nodal.slugIntensity ?? 0;
    const slugHz = s.nodal.slugFrequencyHz ?? 0;
    const regimeText = s.nodal.wellboreFlowRegime || "1-Phase Liquid";
    const isShutIn = qo <= 0.5;
    const bubbleInt = isShutIn ? 0 : (s.pvt.sandfaceBubbleIntensity ?? 0);
    const boyleScale = s.pvt.sandfaceBubbleRadiusScale ?? 1.0;
    const qNorm = isShutIn ? 0 : Math.min(1.8, Math.max(0.14, s.nodal.operatingLiquidBpd / Math.max(300, s.ipr.qomaxStbd * 0.45)));
    const drawdownFrac = Math.min(1, Math.max(0, (pr - pwf) / pr));
    const atFirstBubble = !isShutIn && Math.abs(pwf - pb) <= Math.max(16, pr * 0.015);

    const cx = W * 0.5;
    const wellTop = 58;
    const payTop = Math.round(H * (0.52 - z * 0.22));
    const payBot = H - 36;
    const tubHalf = Math.round(23 + z * 11);
    const casHalf = tubHalf + 9;
    const maxSpan = Math.max(30, cx - casHalf - 10);

    // 1. Background + Overburden Stratigraphy
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);

    const overGrad = ctx.createLinearGradient(0, wellTop, 0, payTop);
    overGrad.addColorStop(0, pal.overTop);
    overGrad.addColorStop(1, pal.overBot);
    ctx.fillStyle = overGrad;
    ctx.fillRect(0, wellTop, W, payTop - wellTop);

    ctx.strokeStyle = pal.strata;
    ctx.lineWidth = 1;
    for (let sy = wellTop + 26; sy < payTop; sy += 26) {
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(W, sy);
      ctx.stroke();
    }

    // 2. Porous Sandstone / Carbonate Pay Zone + Rock Grain
    const rockGrad = ctx.createLinearGradient(0, payTop, 0, payBot);
    rockGrad.addColorStop(0, pal.rockTop);
    rockGrad.addColorStop(0.55, pal.rockMid);
    rockGrad.addColorStop(1, pal.rockBot);
    ctx.fillStyle = rockGrad;
    ctx.fillRect(0, payTop, W, payBot - payTop);

    ctx.fillStyle = pal.rockGrain;
    for (let g = 0; g < 36; g++) {
      const gx = ((g * 73) % (W - 20)) + 10;
      const gy = payTop + 10 + ((g * 47) % Math.max(20, payBot - payTop - 20));
      ctx.fillRect(gx, gy, 2.2, 2.2);
    }

    // 3. Expanding Two-Phase Gas-Liberation Bank r_b + Pore Micro-Bubbles
    const rbPx = bubbleInt > 0.01 ? (16 + bubbleInt * maxSpan * 0.85) : 0;
    const sfMidY = (payTop + payBot) * 0.5;
    if (rbPx > 0) {
      const halo = ctx.createRadialGradient(cx, sfMidY, casHalf, cx, sfMidY, casHalf + rbPx);
      halo.addColorStop(0, pal.isLight ? "rgba(2, 132, 199, 0.36)" : "rgba(56, 189, 248, 0.40)");
      halo.addColorStop(0.68, "rgba(245, 158, 11, 0.16)");
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, payTop, W, payBot - payTop);

      // Sparkling rock pore gas bubbles within r_b
      ctx.fillStyle = pal.gasHi;
      for (const pg of this.poreGases) {
        if (pg.distFrac <= bubbleInt + 0.14) {
          pg.phase += dtSim * 3.4;
          const rx = cx + pg.side * (casHalf + 9 + pg.distFrac * rbPx * 0.88);
          const ry = payTop + 18 + pg.lane * (payBot - payTop - 32) + Math.sin(pg.phase) * 2.2;
          ctx.beginPath();
          ctx.arc(rx, ry, 2.1 + z * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Dashed r_b perimeter bracket labels
      ctx.strokeStyle = pal.gas;
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.2;
      [-1, 1].forEach(side => {
        const bx = cx + side * (casHalf + rbPx * 0.92);
        if (bx > 18 && bx < W - 18) {
          ctx.beginPath();
          ctx.moveTo(bx, payTop + 20);
          ctx.lineTo(bx, payBot - 8);
          ctx.stroke();
        }
      });
      ctx.setLineDash([]);
    }

    // 4. Live Radial Drawdown Cone Curve p(r) across Top of Pay Zone
    const coneTopY = payTop - 32;
    const coneBotY = payTop + 24;
    ctx.save();
    ctx.strokeStyle = pal.gas;
    ctx.lineWidth = 2.0;
    ctx.setLineDash([5, 3]);
    [-1, 1].forEach(side => {
      ctx.beginPath();
      for (let i = 0; i <= 18; i++) {
        const rNorm = i / 18;
        const px = cx + side * (casHalf + 4 + rNorm * maxSpan);
        const pFrac = 1 - drawdownFrac * Math.pow(1 - rNorm, 2.3);
        const py = coneBotY - pFrac * (coneBotY - coneTopY);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });
    ctx.restore();

    // Pay Boundary Labels stacked cleanly on left edge so right-side tubing callouts never overlap
    ctx.font = "700 10.5px 'JetBrains Mono', monospace";
    ctx.fillStyle = pal.amber;
    ctx.textAlign = "left";
    ctx.fillText(`Pr = ${pr.toFixed(0)} psi`, 10, payTop + 15);
    ctx.fillStyle = pal.gas;
    ctx.fillText(`Pb = ${pb.toFixed(0)} psi`, 10, payTop + 31);

    // 5. Hatched Cement Sheath, Casing, Annular Brine above Packer, Isolation Packers & Steel Tubing
    const cemHalf = casHalf + 7;
    ctx.save();
    ctx.fillStyle = pal.isLight ? "#94A3B8" : "#334155";
    ctx.fillRect(cx - cemHalf, wellTop, cemHalf - casHalf, payBot - wellTop);
    ctx.fillRect(cx + casHalf, wellTop, cemHalf - casHalf, payBot - wellTop);
    ctx.strokeStyle = pal.isLight ? "rgba(15, 23, 42, 0.36)" : "rgba(226, 232, 240, 0.25)";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    for (let hy = wellTop + 4; hy < payBot - 2; hy += 9) {
      ctx.moveTo(cx - cemHalf, hy);
      ctx.lineTo(cx - casHalf, hy + 6);
      ctx.moveTo(cx + casHalf, hy + 6);
      ctx.lineTo(cx + cemHalf, hy);
    }
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = pal.casing;
    ctx.fillRect(cx - casHalf, wellTop, casHalf * 2, payBot - wellTop);

    // Completion Brine Column in Casing-Tubing Annulus above Packer
    const packerY = payTop - 10;
    ctx.fillStyle = pal.isLight ? "rgba(2, 132, 199, 0.20)" : "rgba(14, 165, 233, 0.24)";
    ctx.fillRect(cx - casHalf + 1.5, wellTop + 4, casHalf - tubHalf - 1.5, Math.max(0, packerY - (wellTop + 4)));
    ctx.fillRect(cx + tubHalf, wellTop + 4, casHalf - tubHalf - 1.5, Math.max(0, packerY - (wellTop + 4)));
    ctx.strokeStyle = pal.gasHi;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(cx - casHalf + 2, wellTop + 8);
    ctx.lineTo(cx - tubHalf, wellTop + 8);
    ctx.moveTo(cx + tubHalf, wellTop + 8);
    ctx.lineTo(cx + casHalf - 2, wellTop + 8);
    ctx.stroke();

    // Production Isolation Packers above perforations
    ctx.fillStyle = pal.amber;
    ctx.fillRect(cx - casHalf + 1, packerY, casHalf - tubHalf - 1, 11);
    ctx.fillRect(cx + tubHalf, packerY, casHalf - tubHalf - 1, 11);

    const oilGrad = ctx.createLinearGradient(cx - tubHalf, 0, cx + tubHalf, 0);
    oilGrad.addColorStop(0, pal.oilDark);
    oilGrad.addColorStop(0.5, pal.oilMid);
    oilGrad.addColorStop(1, pal.oilDark);
    ctx.fillStyle = oilGrad;
    ctx.fillRect(cx - tubHalf, wellTop, tubHalf * 2, payBot - wellTop);

    ctx.strokeStyle = pal.steelHi;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - tubHalf, wellTop);
    ctx.lineTo(cx - tubHalf, payBot);
    ctx.moveTo(cx + tubHalf, wellTop);
    ctx.lineTo(cx + tubHalf, payBot);
    ctx.stroke();

    // Animated Subsurface Safety Valve (SCSSV) Flapper driven by DeltaP4ScssvPsi
    const dp4 = s.nodal.deltaP4ScssvPsi ?? 0;
    const scssvY = wellTop + Math.max(32, (payTop - wellTop) * 0.30);
    ctx.fillStyle = pal.steel;
    ctx.fillRect(cx - tubHalf - 3, scssvY - 7, 4, 14);
    ctx.fillRect(cx + tubHalf - 1, scssvY - 7, 4, 14);
    const flapOpenFrac = isShutIn
      ? 0.0
      : Math.min(1.0, Math.max(0.32, 0.32 + (dp4 / (dp4 + 18.0)) * 0.68));
    const flapFlutter = (!isShutIn && slugInt > 0.12 && this.speed > 0)
      ? Math.sin(this.simTime * 16) * slugInt * 0.06
      : 0;
    const flapAngle = Math.max(0.0, flapOpenFrac * (Math.PI * 0.46) + flapFlutter);
    const hingeX = cx + tubHalf - 1;
    const flapLen = tubHalf * 2 - 2;
    const tipX = hingeX - Math.cos(flapAngle) * flapLen;
    const tipY = scssvY - Math.sin(flapAngle) * flapLen;
    ctx.strokeStyle = isShutIn ? pal.warn : pal.gold;
    ctx.lineWidth = 3.0;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(hingeX, scssvY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.fillStyle = pal.muted;
    ctx.font = "600 8.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`SCSSV ΔP4 ${dp4.toFixed(1)}p`, cx + cemHalf + 6, scssvY);

    // Tapered Shaped-Charge Sandface Perforation Tunnels
    ctx.fillStyle = bubbleInt > 0.01 ? pal.gasHi : pal.amber;
    ctx.strokeStyle = pal.steelHi;
    ctx.lineWidth = 0.8;
    for (let py = payTop + 26; py < payBot - 16; py += 20) {
      // Left perforation tunnel
      ctx.beginPath();
      ctx.moveTo(cx - casHalf + 2, py - 2.6);
      ctx.lineTo(cx - cemHalf - 9, py);
      ctx.lineTo(cx - casHalf + 2, py + 2.6);
      ctx.closePath();
      ctx.fill();
      // Right perforation tunnel
      ctx.beginPath();
      ctx.moveTo(cx + casHalf - 2, py - 2.6);
      ctx.lineTo(cx + cemHalf + 9, py);
      ctx.lineTo(cx + casHalf - 2, py + 2.6);
      ctx.closePath();
      ctx.fill();
    }

    // 6. Radial Pore Oil Droplets -> Ascending Tubing Flow
    for (const op of this.oilParticles) {
      op.prog = (op.prog + dtSim * (isShutIn ? 0 : 0.24 * qNorm)) % 1;
      ctx.fillStyle = pal.amber;
      if (op.prog < 0.44) {
        const f = op.prog / 0.44;
        const sx = cx + op.side * (W * 0.46);
        const ex = cx + op.side * (casHalf + 2);
        const px = sx + (ex - sx) * f;
        const py = payTop + 24 + op.lane * (payBot - payTop - 40);
        ctx.beginPath();
        ctx.arc(px, py, 2.4 + z * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const u = (op.prog - 0.44) / 0.56;
        const px = cx + (op.lane - 0.5) * (tubHalf * 1.45);
        const py = (payBot - 12) - u * (payBot - wellTop - 16);
        ctx.beginPath();
        ctx.arc(px, py, 2.6 + z * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 7. Expressive "Oily" Droplets (Crew: On)
    if (this.crewOn) {
      const kro = s.pvt.sandfaceKro ?? 1.0;
      const straining = bubbleInt > 0.01 && kro < 0.85;
      for (const ho of this.heroOils) {
        ho.prog = (ho.prog + dtSim * (isShutIn ? 0 : 0.14 * qNorm)) % 1;
        ho.phase += dtSim * (isShutIn ? 1.2 : 7.5);
        if (ho.prog < 0.52) {
          const f = ho.prog / 0.52;
          const sx = cx + ho.side * (W * 0.42);
          const ex = cx + ho.side * (casHalf + 8);
          this.drawMiniOily(ctx, sx + (ex - sx) * f, payTop + 32 + ho.lane * (payBot - payTop - 52), -ho.side, ho.phase, isShutIn, straining, 0.78 + z * 0.25);
        } else {
          const u = (ho.prog - 0.52) / 0.48;
          this.drawMiniOily(ctx, cx + ho.side * (tubHalf * 0.36), (payBot - 18) - u * (payBot - wellTop - 28), 0, ho.phase, isShutIn, straining, 0.74 + z * 0.25);
        }
      }
    }

    // Compute exact depth where P(z) < Pb from VLP traverseProfile
    const pbInfo = this.findPbDepthInfo(s);
    const pbY = pbInfo.hasTwoPhase
      ? (pbInfo.atSandface ? (payBot - 14) : (wellTop + 10 + pbInfo.fracFromTop * (payBot - wellTop - 24)))
      : null;

    if (pbY !== null && !pbInfo.atSandface) {
      ctx.save();
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx - tubHalf - 6, pbY);
      ctx.lineTo(cx + tubHalf + 6, pbY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = pal.gold;
      ctx.font = "700 8.5px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText("P(z)=Pb", cx - cemHalf - 6, pbY);
      ctx.restore();
    }

    // 8. Hydrodynamic Taylor Gas Slugs & Wall Liquid Film Fallback (strictly above coalescence depth where P(z) < Pb)
    if (pbY !== null && slugInt > 0.14) {
      const slugSpan = Math.max(24, pbY - (wellTop + 10));
      const slugOriginY = pbInfo.atSandface ? pbY : Math.max(wellTop + 28, pbY - slugSpan * 0.15);
      const nSlugs = Math.min(7, 2 + Math.floor(voidFrac * 5.5));
      for (let k = 0; k < nSlugs; k++) {
        const pSlug = (k / nSlugs + this.simTime * Math.max(0.16, slugHz * 0.22)) % 1;
        const sy = slugOriginY - pSlug * Math.max(20, slugOriginY - (wellTop + 8));
        const sW = tubHalf * (1.26 + 0.38 * slugInt);
        const sH = 14 + slugInt * (16 + pSlug * 20);
        if (sy - sH > wellTop + 4 && sy <= pbY) {
          ctx.save();
          const sGrad = ctx.createRadialGradient(cx - sW * 0.22, sy - sH * 0.35, 1, cx, sy - sH * 0.3, Math.max(sW, sH));
          sGrad.addColorStop(0, "rgba(224, 242, 254, 0.96)");
          sGrad.addColorStop(0.55, "rgba(56, 189, 248, 0.74)");
          sGrad.addColorStop(1, "rgba(14, 165, 233, 0.30)");
          ctx.fillStyle = sGrad;
          ctx.strokeStyle = "rgba(224, 242, 254, 0.90)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(cx - sW * 0.5, sy);
          ctx.quadraticCurveTo(cx - sW * 0.54, sy - sH * 0.86, cx, sy - sH);
          ctx.quadraticCurveTo(cx + sW * 0.54, sy - sH * 0.86, cx + sW * 0.5, sy);
          // Concave wake indentation at bottom tail
          ctx.quadraticCurveTo(cx, sy + 4.5, cx - sW * 0.5, sy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Churn wake micro-bubbles right below each Taylor bullet slug
          ctx.fillStyle = "rgba(186, 230, 253, 0.78)";
          for (let w = 0; w < 3; w++) {
            const wx = cx + (w - 1) * (sW * 0.28) + Math.sin(this.simTime * 8 + w) * 2;
            const wy = sy + 4 + (w % 2) * 4;
            ctx.beginPath();
            ctx.arc(wx, wy, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // Falling Annular Liquid Film Droplets trickling downward past rising gas slugs
      ctx.fillStyle = "rgba(245, 158, 11, 0.88)";
      for (const fd of this.filmDrops) {
        fd.prog = (fd.prog + dtSim * (0.28 + slugInt * 0.28)) % 1;
        const fy = wellTop + 12 + fd.prog * Math.max(20, pbY - wellTop - 20);
        const fx = cx + fd.side * (tubHalf - 3.2);
        ctx.fillRect(fx - 1, fy, 2, 5.5);
      }
    }

    // 9. Nucleating Free-Gas Bubbles + Hero "Bubi • 1st Bubble!" strictly where P(z) < Pb
    if (pbY !== null) {
      const activeCount = bubbleInt > 0.01
        ? Math.min(28, 4 + Math.round(bubbleInt * 24))
        : Math.min(12, Math.max(4, Math.round(voidFrac * 24)));
      const riseSpan = Math.max(18, pbY - wellTop - 10);
      for (let i = 0; i < activeCount; i++) {
        const b = this.bubbles[i];
        b.prog = (b.prog + dtSim * (0.22 * qNorm + 0.08)) % 1;
        b.wobble += dtSim * 4.5;
        const by = pbY - b.prog * riseSpan;
        const bx = cx + b.xOff * (tubHalf * 0.78) + Math.sin(b.wobble) * 2.2;
        const rBase = Math.min(8.5, 2.2 * b.rScale + b.prog * 2.8 * Math.min(2.2, boyleScale));
        const r = b.isHero ? Math.max(6.8, rBase * (1.28 + z * 0.2)) : rBase * (1 + z * 0.25);

        if (b.isHero) {
          this.drawHeroBubi(ctx, bx, by, r, this.crewOn, b.wobble, atFirstBubble, pal);
          if (by > wellTop + 26 && by < payBot - 16) {
            const tagX = cx + tubHalf + 12;
            ctx.strokeStyle = pal.gold;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(bx + r, by);
            ctx.lineTo(tagX - 2, by);
            ctx.stroke();

            ctx.fillStyle = pal.pillBg;
            ctx.strokeStyle = pal.gold;
            this.roundRect(ctx, tagX - 2, by - 11, 126, 22, 5, true, true);
            ctx.fillStyle = pal.text;
            ctx.font = "700 10px 'Barlow', sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(this.crewOn ? "Bubi · 1st Bubble!" : "1st Bubble (P<Pb)", tagX + 6, by);
          }
        } else {
          const gGrad = ctx.createRadialGradient(bx - r * 0.3, by - r * 0.3, 0.5, bx, by, r);
          gGrad.addColorStop(0, "#FFFFFF");
          gGrad.addColorStop(0.55, pal.gasHi);
          gGrad.addColorStop(1, pal.gas);
          ctx.fillStyle = gGrad;
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 10. Expanding 1st-Bubble Nucleation Shockwaves at Sandface
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.r += dtReal * 135;
      sw.alpha -= dtReal * 1.15;
      if (sw.alpha <= 0) { this.shockwaves.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(250, 204, 21, ${sw.alpha.toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, sfMidY, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 11. Surface Wellhead Deck, API 6A Tree & Vibrating Choke + Eng. Rigby
    ctx.fillStyle = pal.deckBg;
    ctx.fillRect(0, 0, W, wellTop);
    ctx.strokeStyle = pal.steel;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, wellTop);
    ctx.lineTo(W, wellTop);
    ctx.stroke();

    const treeVib = (!isShutIn && slugInt > 0.16 && this.speed > 0)
      ? Math.sin(this.simTime * (18 + slugHz * 14)) * (slugInt * 2.2)
      : 0;
    const tx = cx + treeVib;
    ctx.fillStyle = pal.tree;
    ctx.fillRect(tx - 10, wellTop - 36, 20, 36);
    ctx.fillStyle = pal.treeHi;
    ctx.fillRect(tx - 20, wellTop - 26, 40, 7);
    // Rotating Choke Handwheel indicator on right wing + Joule-Thomson Frost/Condensation Halo
    const wx = tx + 24, wy = wellTop - 22;
    const jtDrop = s.nodal.jouleThomsonDeltaTF ?? 0;
    const whTemp = s.nodal.wellheadTempF ?? 110;
    const frostAlpha = isShutIn ? 0 : Math.min(1, Math.max((jtDrop - 3.5) / 22.0, (66.0 - whTemp) / 26.0));
    if (frostAlpha > 0.04) {
      ctx.save();
      const fGrad = ctx.createRadialGradient(wx, wy, 3, wx, wy, 20);
      fGrad.addColorStop(0, `rgba(224, 242, 254, ${(0.55 * frostAlpha).toFixed(2)})`);
      fGrad.addColorStop(0.65, `rgba(125, 211, 252, ${(0.28 * frostAlpha).toFixed(2)})`);
      fGrad.addColorStop(1, "rgba(186, 230, 253, 0)");
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.arc(wx, wy, 20, 0, Math.PI * 2);
      ctx.fill();

      // Condensation / frost crystal ticks around choke wing
      ctx.strokeStyle = `rgba(224, 242, 254, ${(0.85 * frostAlpha).toFixed(2)})`;
      ctx.lineWidth = 1.1;
      for (let f = 0; f < 4; f++) {
        const fa = f * (Math.PI / 2) + 0.35;
        const fx = wx + Math.cos(fa) * 11;
        const fy = wy + Math.sin(fa) * 11;
        ctx.beginPath();
        ctx.moveTo(fx - 2, fy); ctx.lineTo(fx + 2, fy);
        ctx.moveTo(fx, fy - 2); ctx.lineTo(fx, fy + 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    const ang = (s.inputs.choke.openingPct / 100) * Math.PI * 4;
    ctx.strokeStyle = pal.warn;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(wx, wy, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx - Math.cos(ang) * 6, wy - Math.sin(ang) * 6);
    ctx.lineTo(wx + Math.cos(ang) * 6, wy + Math.sin(ang) * 6);
    ctx.stroke();

    // Mini Eng. Rigby beside the Choke Handwheel when 2D Mascots are On
    if (this.crewOn) {
      this.drawMiniRigby(ctx, tx - 30, wellTop - 2, isShutIn, atFirstBubble, slugInt, s.inputs.choke.openingPct, pal);
    }

    ctx.fillStyle = pal.text;
    ctx.font = "700 10.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Qo ${qo.toFixed(0)} STB/d`, 10, 19);
    ctx.fillStyle = whTemp < 55 ? pal.gasHi : pal.muted;
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.fillText(`Pwh ${pwh.toFixed(0)}p · ${whTemp.toFixed(0)}°F`, 10, 38);

    ctx.textAlign = "right";
    ctx.fillStyle = pal.gas;
    ctx.font = "700 10.5px 'JetBrains Mono', monospace";
    ctx.fillText(`ΔP ${(pr - pwf).toFixed(0)} psi`, W - 10, 19);
    ctx.fillStyle = slugInt > 0.35 ? pal.gold : pal.muted;
    ctx.font = "600 9.5px 'Barlow', sans-serif";
    ctx.fillText(regimeText, W - 10, 41, Math.max(68, W - (wx + 24)));

    // 12. Bottom Sandface Status Strip
    ctx.fillStyle = pal.deckBg;
    ctx.fillRect(0, payBot, W, H - payBot);
    ctx.strokeStyle = pal.steel;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, payBot);
    ctx.lineTo(W, payBot);
    ctx.stroke();

    ctx.fillStyle = isShutIn ? pal.muted : (atFirstBubble ? pal.gold : (bubbleInt > 0.01 ? pal.gas : pal.good));
    ctx.font = "700 10.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    const slugTxt = slugInt > 0.15 ? ` · Slug ${slugHz.toFixed(1)}Hz` : "";
    ctx.fillText(
      `Pwf ${pwf.toFixed(0)} psi · αg ${(voidFrac * 100).toFixed(0)}%${slugTxt}`,
      cx,
      payBot + (H - payBot) * 0.52
    );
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

  drawHeroBubi(ctx, x, y, r, showFace, wobble, atPb, pal) {
    ctx.save();
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
    g.addColorStop(0, "#FFFFFF");
    g.addColorStop(0.45, "#67E8F9");
    g.addColorStop(1, "rgba(2, 132, 199, 0.94)");
    ctx.fillStyle = g;
    ctx.strokeStyle = atPb ? "#FDE047" : pal.gold;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (showFace && r >= 6) {
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.arc(x - r * 0.28, y - r * 0.14, 1.35, 0, Math.PI * 2);
      ctx.arc(x + r * 0.28, y - r * 0.14, 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      if (atPb) ctx.arc(x, y + r * 0.2, r * 0.24, 0, Math.PI * 2);
      else ctx.arc(x, y + r * 0.14, r * 0.28, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawMiniOily(ctx, x, y, dirX, phase, isShutIn, straining, sc = 0.8) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    const bounce = isShutIn ? 0 : Math.abs(Math.sin(phase)) * 1.4;
    ctx.fillStyle = "#78350F";
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -10 - bounce);
    ctx.bezierCurveTo(6.5, -2 - bounce, 7.5, 5 - bounce, 0, 7 - bounce);
    ctx.bezierCurveTo(-7.5, 5 - bounce, -6.5, -2 - bounce, 0, -10 - bounce);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    const eyeOff = dirX * 1.1;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(-2 + eyeOff, -1 - bounce, 1.8, 0, Math.PI * 2);
    ctx.arc(2 + eyeOff, -1 - bounce, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0F172A";
    ctx.beginPath();
    ctx.arc(-1.8 + eyeOff, -1 - bounce, 0.9, 0, Math.PI * 2);
    ctx.arc(2.2 + eyeOff, -1 - bounce, 0.9, 0, Math.PI * 2);
    ctx.fill();
    if (straining) {
      ctx.strokeStyle = "#FEF3C7";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-3.5, -4 - bounce);
      ctx.lineTo(0, -2.6 - bounce);
      ctx.lineTo(3.5, -4 - bounce);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawMiniRigby(ctx, x, y, isShutIn, atPb, slugInt, chokePct, pal) {
    ctx.save();
    const vib = (!isShutIn && slugInt > 0.25 && this.speed > 0) ? Math.sin(this.simTime * 24) * 0.9 : 0;
    ctx.translate(x + vib, y);
    // FR Coveralls + High-Vis Amber Chest & Ankle Stripes
    ctx.fillStyle = "#1E3A8A";
    ctx.fillRect(-5.5, -14, 11, 13);
    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(-5.5, -10.5, 11, 2.2);
    ctx.fillRect(-5.5, -3.5, 4.2, 1.6);
    ctx.fillRect(1.3, -3.5, 4.2, 1.6);
    // Head + Visor Safety Hardhat
    ctx.fillStyle = "#FDBA74";
    ctx.beginPath();
    ctx.arc(0, -20.5, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FACC15";
    ctx.beginPath();
    ctx.arc(0, -22.5, 6.2, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-7.5, -23, 15, 2.2);
    // Protective Clear/Cyan Visor
    ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
    ctx.strokeStyle = "#38BDF8";
    ctx.lineWidth = 0.8;
    ctx.fillRect(-5, -21.2, 10, 4.2);
    ctx.strokeRect(-5, -21.2, 10, 4.2);
    // Handheld Analog Gauge synced to choke opening angle
    ctx.fillStyle = "#F8FAFC";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(-9.5, -10.5, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const gAng = (-120 + (Math.max(0, Math.min(100, chokePct ?? 50)) / 100) * 240 - 90) * Math.PI / 180;
    ctx.strokeStyle = "#EF4444";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-9.5, -10.5);
    ctx.lineTo(-9.5 + Math.cos(gAng) * 3.1, -10.5 + Math.sin(gAng) * 3.1);
    ctx.stroke();
    // Raised celebrating arm at 1st Bubble / choke adjustment wave
    ctx.strokeStyle = "#1D4ED8";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(5.5, -12);
    ctx.lineTo(12, atPb ? -24 : (isShutIn ? -9 : -15 + Math.sin(this.simTime * 6) * 2));
    ctx.stroke();
    ctx.restore();
  }

  roundRect(ctx, x, y, w, h, r, fill, stroke) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }
}

window.StudioWellboreFlowRenderer = StudioWellboreFlowRenderer;
