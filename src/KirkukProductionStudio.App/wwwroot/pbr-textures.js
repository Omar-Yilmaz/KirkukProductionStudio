// Offline Procedural PBR Material Maps, Geological Strata & Industrial PMREM IBL Generator
// Deterministic & cached once at startup for zero runtime GC / 60fps desktop performance.
(function () {
  function seededRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (1664525 * s + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return [c, c.getContext("2d")];
  }

  function createStainlessMaps(THREE) {
    const rng = seededRng(104729);
    const [nCan, nCtx] = makeCanvas(512, 512);
    nCtx.fillStyle = "rgb(128,128,255)";
    nCtx.fillRect(0, 0, 512, 512);

    // Fine directional brushed streaks
    for (let y = 0; y < 512; y++) {
      const shift = Math.round((rng() - 0.5) * 28);
      nCtx.fillStyle = `rgb(${128 + shift}, 128, 255)`;
      nCtx.fillRect(0, y, 512, 1);
    }
    // Weld seam lines for realistic cylindrical tank plates
    nCtx.fillStyle = "rgba(95, 128, 255, 0.55)";
    nCtx.fillRect(0, 128, 512, 3);
    nCtx.fillRect(0, 384, 512, 3);
    nCtx.fillStyle = "rgba(155, 128, 255, 0.45)";
    nCtx.fillRect(0, 131, 512, 2);
    nCtx.fillRect(0, 387, 512, 2);

    const normalMap = new THREE.CanvasTexture(nCan);
    normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(2, 2);
    normalMap.colorSpace = THREE.NoColorSpace;

    const [rCan, rCtx] = makeCanvas(256, 256);
    rCtx.fillStyle = "rgb(66,66,66)";
    rCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6500; i++) {
      const g = Math.floor(42 + rng() * 56);
      rCtx.fillStyle = `rgb(${g},${g},${g})`;
      rCtx.fillRect(rng() * 256, rng() * 256, 4 + rng() * 24, 1);
    }
    const roughnessMap = new THREE.CanvasTexture(rCan);
    roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(2, 2);
    roughnessMap.colorSpace = THREE.NoColorSpace;

    return { normalMap, roughnessMap };
  }

  function createConcreteMaps(THREE, isLight) {
    const rng = seededRng(8821);
    const [aCan, aCtx] = makeCanvas(512, 512);
    aCtx.fillStyle = isLight ? "#C7D0DC" : "#2D394B";
    aCtx.fillRect(0, 0, 512, 512);

    // Aggregate speckle
    for (let i = 0; i < 12000; i++) {
      const d = rng();
      const lum = isLight ? Math.floor(175 + d * 42) : Math.floor(34 + d * 28);
      aCtx.fillStyle = `rgba(${lum},${lum + 6},${lum + 14},0.48)`;
      aCtx.fillRect(rng() * 512, rng() * 512, 2, 2);
    }
    // Expansion control joints
    aCtx.strokeStyle = isLight ? "rgba(71, 85, 105, 0.35)" : "rgba(10, 15, 25, 0.60)";
    aCtx.lineWidth = 2;
    for (let p = 0; p < 512; p += 128) {
      aCtx.beginPath();
      aCtx.moveTo(p, 0); aCtx.lineTo(p, 512);
      aCtx.moveTo(0, p); aCtx.lineTo(512, p);
      aCtx.stroke();
    }

    const map = new THREE.CanvasTexture(aCan);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(6, 4);
    map.colorSpace = THREE.SRGBColorSpace;

    const [bCan, bCtx] = makeCanvas(256, 256);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      const v = Math.floor(105 + rng() * 50);
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(rng() * 256, rng() * 256, 2, 2);
    }
    bCtx.strokeStyle = "#353535";
    bCtx.lineWidth = 2;
    for (let p = 0; p < 256; p += 64) {
      bCtx.beginPath();
      bCtx.moveTo(p, 0); bCtx.lineTo(p, 256);
      bCtx.moveTo(0, p); bCtx.lineTo(256, p);
      bCtx.stroke();
    }
    const bumpMap = new THREE.CanvasTexture(bCan);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(6, 4);
    bumpMap.colorSpace = THREE.NoColorSpace;

    return { map, bumpMap };
  }

  function createLimestoneMaps(THREE) {
    const rng = seededRng(54321);
    const [aCan, aCtx] = makeCanvas(512, 512);
    const grad = aCtx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, "#594A38");
    grad.addColorStop(0.24, "#6D5A43");
    grad.addColorStop(0.45, "#876A45");
    grad.addColorStop(0.76, "#694F32");
    grad.addColorStop(1.0, "#31271D");
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, 512, 512);

    // Undulating Kirkuk carbonate sedimentary beds (organic wavy strata, not flat planks)
    for (let y = 12; y < 512; y += 18) {
      aCtx.beginPath();
      aCtx.moveTo(0, y);
      for (let x = 0; x <= 512; x += 32) {
        const dy = Math.sin(x * 0.025 + y * 0.08) * 3.5 + (rng() - 0.5) * 2.5;
        aCtx.lineTo(x, y + dy);
      }
      aCtx.strokeStyle = rng() > 0.45 ? "rgba(232, 188, 122, 0.22)" : "rgba(24, 17, 11, 0.30)";
      aCtx.lineWidth = 1.5 + rng() * 2.2;
      aCtx.stroke();
    }
    // Carbonate vugs & mineral speckle
    for (let i = 0; i < 6500; i++) {
      const dark = rng() > 0.38;
      aCtx.fillStyle = dark ? "rgba(20, 15, 10, 0.40)" : "rgba(224, 185, 128, 0.26)";
      aCtx.fillRect(rng() * 512, rng() * 512, 1 + rng() * 3, 1 + rng() * 2);
    }

    const map = new THREE.CanvasTexture(aCan);
    map.colorSpace = THREE.SRGBColorSpace;
    const bumpMap = new THREE.CanvasTexture(aCan);
    bumpMap.colorSpace = THREE.NoColorSpace;

    // Top soil/caliche cap texture for horizontal reservoir trench ledge
    const [tCan, tCtx] = makeCanvas(256, 256);
    tCtx.fillStyle = "#524637";
    tCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4200; i++) {
      const lum = Math.floor(55 + rng() * 52);
      tCtx.fillStyle = `rgba(${lum + 16}, ${lum + 6}, ${lum - 8}, 0.42)`;
      tCtx.fillRect(rng() * 256, rng() * 256, 1 + rng() * 3, 1 + rng() * 3);
    }
    const topMap = new THREE.CanvasTexture(tCan);
    topMap.colorSpace = THREE.SRGBColorSpace;
    return { map, bumpMap, topMap };
  }

  function createHazardStripeMap(THREE) {
    const [c, ctx] = makeCanvas(128, 32);
    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(0, 0, 128, 32);
    ctx.fillStyle = "#111827";
    for (let x = -32; x < 160; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 32);
      ctx.lineTo(x + 16, 32);
      ctx.lineTo(x + 32, 0);
      ctx.lineTo(x + 16, 0);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createContactShadowMap(THREE) {
    const [c, ctx] = makeCanvas(128, 128);
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0, "rgba(0,0,0,0.62)");
    g.addColorStop(0.55, "rgba(0,0,0,0.28)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createIndustrialEnvMap(THREE, renderer, isLight) {
    const [c, ctx] = makeCanvas(512, 256);
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 256);
    if (isLight) {
      skyGrad.addColorStop(0.0, "#7AA8DC");
      skyGrad.addColorStop(0.42, "#D6E6F7");
      skyGrad.addColorStop(0.50, "#FFF4DB");
      skyGrad.addColorStop(0.54, "#94A3B8");
      skyGrad.addColorStop(1.0, "#475569");
    } else {
      skyGrad.addColorStop(0.0, "#0F1E36");
      skyGrad.addColorStop(0.38, "#1E3A5F");
      skyGrad.addColorStop(0.49, "#D97706");
      skyGrad.addColorStop(0.52, "#1E293B");
      skyGrad.addColorStop(1.0, "#070B12");
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 512, 256);

    // Bright specular key softbox arcs for realistic brushed-metal reflections
    const sunGrad = ctx.createRadialGradient(340, 88, 4, 340, 88, 68);
    sunGrad.addColorStop(0, "rgba(255, 250, 235, 0.95)");
    sunGrad.addColorStop(0.3, "rgba(255, 224, 170, 0.45)");
    sunGrad.addColorStop(1, "rgba(255, 224, 170, 0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = isLight ? "rgba(255,255,255,0.45)" : "rgba(56,189,248,0.32)";
    ctx.fillRect(60, 42, 130, 18);

    const eqTex = new THREE.CanvasTexture(c);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.colorSpace = THREE.SRGBColorSpace;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(eqTex);
    eqTex.dispose();
    pmrem.dispose();
    return envRT.texture;
  }

  function createGravelPadMaps(THREE, isLight) {
    const rng = seededRng(isLight ? 31415 : 27182);
    const [aCan, aCtx] = makeCanvas(512, 512);
    aCtx.fillStyle = isLight ? "#A89B87" : "#343D48";
    aCtx.fillRect(0, 0, 512, 512);

    // Crushed limestone & graded basalt aggregate with higher Dark-mode relief contrast
    for (let i = 0; i < 22000; i++) {
      const r = rng();
      if (isLight) {
        const v = Math.floor(136 + r * 62);
        aCtx.fillStyle = `rgba(${v + 14}, ${v + 5}, ${v - 10}, 0.56)`;
      } else {
        const lightChip = r > 0.68;
        const v = lightChip ? Math.floor(88 + (r - 0.68) * 145) : Math.floor(24 + r * 48);
        aCtx.fillStyle = lightChip
          ? `rgba(${v + 8}, ${v + 6}, ${v}, 0.64)`
          : `rgba(${v}, ${v + 5}, ${v + 12}, 0.58)`;
      }
      const sz = 1 + Math.floor(rng() * 3.2);
      aCtx.fillRect(rng() * 512, rng() * 512, sz, sz);
    }

    // Subtle compacted service lane grading streaks
    aCtx.fillStyle = isLight ? "rgba(120, 108, 92, 0.16)" : "rgba(14, 19, 27, 0.30)";
    for (let y = 40; y < 512; y += 96) {
      aCtx.fillRect(0, y, 512, 14);
    }

    const map = new THREE.CanvasTexture(aCan);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(9, 6);
    map.colorSpace = THREE.SRGBColorSpace;

    const [bCan, bCtx] = makeCanvas(256, 256);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 11000; i++) {
      const lum = Math.floor(56 + rng() * 144);
      bCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
      bCtx.fillRect(rng() * 256, rng() * 256, 2, 2);
    }
    const bumpMap = new THREE.CanvasTexture(bCan);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(9, 6);
    bumpMap.colorSpace = THREE.NoColorSpace;

    return { map, bumpMap };
  }

  function createDesertGroundMaps(THREE, isLight) {
    const rng = seededRng(99371);
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = isLight ? "#C7B8A1" : "#18202B";
    ctx.fillRect(0, 0, 512, 512);
    // Subtle desert wind-ripples & Kirkuk limestone gravel grit
    for (let y = 0; y < 512; y += 24) {
      ctx.fillStyle = isLight ? "rgba(175, 158, 134, 0.18)" : "rgba(38, 48, 64, 0.22)";
      ctx.fillRect(0, y, 512, 7);
    }
    for (let i = 0; i < 12000; i++) {
      const r = rng();
      ctx.fillStyle = isLight
        ? `rgba(${168 + Math.floor(r * 44)}, ${152 + Math.floor(r * 38)}, ${128 + Math.floor(r * 32)}, 0.40)`
        : `rgba(${32 + Math.floor(r * 34)}, ${40 + Math.floor(r * 36)}, ${52 + Math.floor(r * 40)}, 0.45)`;
      ctx.fillRect(rng() * 512, rng() * 512, 2 + rng() * 4, 2 + rng() * 3);
    }
    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(18, 14);
    map.colorSpace = THREE.SRGBColorSpace;
    return { map };
  }

  function createGaugeDialMap(THREE, opts = {}) {
    const maxVal = opts.maxVal || 1000;
    const majorSteps = opts.majorSteps || 5;
    const unit = opts.unit || "PSI";
    const tag = opts.tag || "PRESS";
    const warnFrac = opts.warnFrac ?? 0.72;
    const redFrac = opts.redFrac ?? 0.86;

    const [c, ctx] = makeCanvas(512, 512);
    const cx = 256, cy = 256, r = 244;

    // Crisp instrument dial background with subtle radial bevel
    const bg = ctx.createRadialGradient(cx, cy - 28, 24, cx, cy, r);
    bg.addColorStop(0.0, "#FFFFFF");
    bg.addColorStop(0.78, "#EEF2F7");
    bg.addColorStop(1.0, "#CBD5E1");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Outer dark bezel rim
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
    ctx.stroke();

    // Colored pressure range arcs matching needle sweep [-2.1 .. +2.1 rad from 12 o'clock]
    const angAt = f => -Math.PI * 0.5 + (f - 0.5) * 4.2;
    const drawArcBand = (f0, f1, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.arc(cx, cy, 206, angAt(f0), angAt(f1));
      ctx.stroke();
    };
    drawArcBand(0.0, warnFrac, "#059669");
    drawArcBand(warnFrac, redFrac, "#D97706");
    drawArcBand(redFrac, 1.0, "#DC2626");

    // Major & minor graduation ticks + crisp tabular labels
    const totalMinor = majorSteps * 4;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= totalMinor; i++) {
      const f = i / totalMinor;
      const ang = angAt(f);
      const isMajor = i % 4 === 0;
      const rOut = 196;
      const rIn = isMajor ? 164 : 178;
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = isMajor ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
      ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
      ctx.stroke();

      if (isMajor) {
        const val = Math.round((f * maxVal));
        const rTxt = 132;
        ctx.fillStyle = "#0F172A";
        ctx.font = "700 28px 'JetBrains Mono', 'Consolas', monospace";
        ctx.fillText(String(val), cx + Math.cos(ang) * rTxt, cy + Math.sin(ang) * rTxt);
      }
    }

    // Instrument tag & unit readout
    ctx.fillStyle = "#334155";
    ctx.font = "700 22px 'Plus Jakarta Sans', 'Segoe UI', sans-serif";
    ctx.fillText(tag, cx, cy + 72);
    ctx.fillStyle = "#0F172A";
    ctx.font = "800 26px 'JetBrains Mono', 'Consolas', monospace";
    ctx.fillText(unit, cx, cy + 106);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  window.StudioPbrAssets = {
    createStainlessMaps,
    createConcreteMaps,
    createGravelPadMaps,
    createDesertGroundMaps,
    createLimestoneMaps,
    createHazardStripeMap,
    createContactShadowMap,
    createGaugeDialMap,
    createIndustrialEnvMap
  };
})();
