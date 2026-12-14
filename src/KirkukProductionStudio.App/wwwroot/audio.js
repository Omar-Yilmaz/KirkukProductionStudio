// Real CC0 Foley WebAudio Engine — Zero Synthesized Oscillators
class StudioAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.buffers = {};
    this.bedSrc = null;
    this.flowSrc = null;
    this.frothSrc = null;
    this.bedGain = null;
    this.flowGain = null;
    this.frothGain = null;
    this.volume = 0.55;
    this.muted = false;
    this.unlocked = false;
    this.lastChokeTime = 0;
    this.lastDetentPct = -10;
    this.lastBelowPb = false;
    this.slugTimerSec = 0;
    this.nextSlugPeriodSec = 0.85;
    this.activeSlugIntensity = 0;
    this.activeSlugHz = 0;
    this.activeSpeed = 0.5;
    this.slugIntervalId = null;
    this.camPreset = "full";
    this.camWeights = { bed: 0.55, flow: 0.38, froth: 0.32, slug: 0.35 };
    this.lastSnapshot = null;
    this.lastCamAudioMs = 0;
  }

  setCameraProximity(preset, camPos, targetPos) {
    this.camPreset = preset || "full";
    if (!camPos) return;
    const tx = targetPos ? targetPos.x : camPos.x;
    const ty = targetPos ? targetPos.y : camPos.y;
    const tz = targetPos ? targetPos.z : camPos.z;
    const fx = camPos.x * 0.65 + tx * 0.35;
    const fy = camPos.y * 0.65 + ty * 0.35;
    const fz = camPos.z * 0.65 + tz * 0.35;
    const dist = (px, py, pz) => Math.hypot(fx - px, fy - py, fz - pz);

    const wWell = Math.exp(-dist(-14.2, 0.5, 2.35) / 14.0);
    const wSep = Math.exp(-dist(0.0, 1.5, 0.4) / 14.0);
    const wFlare = Math.exp(-dist(5.0, 5.0, -6.2) / 18.0);

    const presetBias = {
      full:       { bed: 0.50, flow: 0.34, froth: 0.28, slug: 0.30 },
      reservoir:  { bed: 0.55, flow: 0.42, froth: 0.72, slug: 0.85 },
      sandface:   { bed: 0.50, flow: 0.40, froth: 0.78, slug: 0.90 },
      choke:      { bed: 0.58, flow: 0.48, froth: 0.74, slug: 0.88 },
      separators: { bed: 0.58, flow: 0.86, froth: 0.68, slug: 0.35 },
      treater:    { bed: 0.52, flow: 0.66, froth: 0.30, slug: 0.16 },
      flare:      { bed: 0.88, flow: 0.38, froth: 0.22, slug: 0.12 },
      export:     { bed: 0.48, flow: 0.60, froth: 0.22, slug: 0.10 }
    }[this.camPreset] || { bed: 0.55, flow: 0.38, froth: 0.32, slug: 0.35 };

    this.camWeights = {
      bed: Math.min(1.0, presetBias.bed * 0.75 + wFlare * 0.25),
      flow: Math.min(1.0, presetBias.flow * 0.70 + wSep * 0.30),
      froth: Math.min(1.0, presetBias.froth * 0.70 + Math.max(wWell, wSep) * 0.25),
      slug: Math.min(1.0, presetBias.slug * 0.75 + wWell * 0.25)
    };
    const nowMs = performance.now();
    if (this.unlocked && this.lastSnapshot && nowMs - this.lastCamAudioMs > 120) {
      this.lastCamAudioMs = nowMs;
      this.applyLoopMix(this.lastSnapshot, this.activeSpeed);
    }
  }

  async init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume * 0.65;
    this.master.connect(this.ctx.destination);

    const files = {
      bed: "assets/audio/plant_bed.wav",
      flow: "assets/audio/flow_stream.wav",
      froth: "assets/audio/bubble_froth.wav",
      bubble: "assets/audio/bubble_nucleate.wav",
      slug: "assets/audio/slug_thump.wav",
      choke: "assets/audio/choke_turn.wav",
      click: "assets/audio/ui_click.wav",
      preset: "assets/audio/preset_load.wav",
      alarm: "assets/audio/alarm_soft.wav"
    };

    await Promise.all(Object.entries(files).map(async ([key, url]) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        if (arr.byteLength < 512) return;
        this.buffers[key] = await this.ctx.decodeAudioData(arr);
      } catch {
        // Offline / unsupported codec fail-safe
      }
    }));

    if (this.unlocked) this.startLoops();
  }

  async unlock() {
    if (!this.ctx) await this.init();
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") {
      try { await this.ctx.resume(); } catch { return; }
    }
    if (!this.unlocked) {
      this.unlocked = true;
      this.startLoops();
    }
  }

  startLoops() {
    if (!this.ctx || !this.unlocked || this.bedSrc) return;
    const now = this.ctx.currentTime;

    if (this.buffers.bed) {
      this.bedGain = this.ctx.createGain();
      this.bedGain.gain.setValueAtTime(0.08, now);
      this.bedGain.connect(this.master);
      this.bedSrc = this.ctx.createBufferSource();
      this.bedSrc.buffer = this.buffers.bed;
      this.bedSrc.loop = true;
      this.bedSrc.connect(this.bedGain);
      this.bedSrc.start();
    }

    if (this.buffers.flow) {
      this.flowGain = this.ctx.createGain();
      this.flowGain.gain.setValueAtTime(0.0, now);
      this.flowGain.connect(this.master);
      this.flowSrc = this.ctx.createBufferSource();
      this.flowSrc.buffer = this.buffers.flow;
      this.flowSrc.loop = true;
      this.flowSrc.connect(this.flowGain);
      this.flowSrc.start();
    }

    if (this.buffers.froth) {
      this.frothGain = this.ctx.createGain();
      this.frothGain.gain.setValueAtTime(0.0, now);
      this.frothGain.connect(this.master);
      this.frothSrc = this.ctx.createBufferSource();
      this.frothSrc.buffer = this.buffers.froth;
      this.frothSrc.loop = true;
      this.frothSrc.connect(this.frothGain);
      this.frothSrc.start();
    }

    if (!this.slugIntervalId) {
      let lastT = performance.now();
      this.slugIntervalId = setInterval(() => {
        const cur = performance.now();
        const dt = Math.min(0.25, (cur - lastT) / 1000);
        lastT = cur;
        this.tickSlugScheduler(dt);
      }, 65);
    }
  }

  tickSlugScheduler(dt) {
    if (!this.unlocked || this.muted || this.activeSpeed <= 0.01) return;
    if (this.activeSlugIntensity < 0.14 || this.activeSlugHz <= 0.05) {
      this.slugTimerSec = 0;
      return;
    }
    const basePeriod = Math.max(0.45, Math.min(2.8, 1.0 / (this.activeSlugHz * Math.max(0.35, this.activeSpeed))));
    this.slugTimerSec += dt;
    if (this.slugTimerSec >= this.nextSlugPeriodSec) {
      this.slugTimerSec = 0;
      this.nextSlugPeriodSec = basePeriod * (0.72 + Math.random() * 0.56);
      const slugWeight = this.camWeights?.slug ?? 0.4;
      const g = Math.min(0.28, (0.05 + this.activeSlugIntensity * 0.22) * (0.35 + slugWeight * 0.65));
      const rate = 0.82 + Math.random() * 0.32;
      this.playOneShot("slug", g, rate);
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.65, this.ctx.currentTime, 0.04);
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.65, this.ctx.currentTime, 0.04);
    }
  }

  playOneShot(key, gainVal = 0.25, rate = 1.0) {
    if (this.muted || !this.ctx || !this.buffers[key]) return;
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[key];
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gainVal;
    src.connect(g);
    g.connect(this.master);
    src.start();
  }

  playClick() { this.playOneShot("click", 0.22, 1.0); }
  playPreset() { this.playOneShot("preset", 0.28, 1.0); }
  playFirstBubble() { this.playOneShot("bubble", 0.36, 0.96 + Math.random() * 0.08); }
  playSlugThump(intensity = 0.7) { this.playOneShot("slug", Math.min(0.52, 0.14 + intensity * 0.36), 0.92 + Math.random() * 0.16); }

  playChokeDetent(openPct) {
    const now = performance.now();
    if (Math.abs(openPct - this.lastDetentPct) >= 2.8 && now - this.lastChokeTime > 55) {
      this.lastDetentPct = openPct;
      this.lastChokeTime = now;
      this.playOneShot("choke", 0.20, 0.94 + (openPct / 100) * 0.14);
    }
  }

  updateFromState(snapshot, speed) {
    if (!snapshot) return;
    this.lastSnapshot = snapshot;
    const n = snapshot.nodal || {};
    const qNorm = Math.min(1.0, (n.operatingOilStbd || 0) / Math.max(400, snapshot.ipr?.qomaxStbd || 2500));
    const voidFrac = Math.min(1.0, n.wellboreGasVoidFraction || 0);
    const slugInt = Math.min(1.0, n.slugIntensity || 0);
    const slugHz = n.slugFrequencyHz || 0;
    const isShutIn = (n.operatingOilStbd || 0) <= 0.5;

    this.activeSlugIntensity = isShutIn ? 0 : slugInt;
    this.activeSlugHz = isShutIn ? 0 : slugHz;
    this.activeSpeed = speed;

    this.applyLoopMix(snapshot, speed);

    const belowPb = !isShutIn && n.operatingPwfPsi < (snapshot.pvt?.activePbPsi || 2130);
    if (belowPb && !this.lastBelowPb) {
      this.playFirstBubble();
    }
    this.lastBelowPb = belowPb;
  }

  applyLoopMix(snapshot, speed) {
    if (!snapshot || !this.ctx || !this.unlocked) return;
    const n = snapshot.nodal || {};
    const qNorm = Math.min(1.0, (n.operatingOilStbd || 0) / Math.max(400, snapshot.ipr?.qomaxStbd || 2500));
    const voidFrac = Math.min(1.0, n.wellboreGasVoidFraction || 0);
    const slugInt = Math.min(1.0, n.slugIntensity || 0);
    const isShutIn = (n.operatingOilStbd || 0) <= 0.5;
    const now = this.ctx.currentTime;
    const runGain = speed > 0 ? 1.0 : 0.0;
    const w = this.camWeights || { bed: 0.55, flow: 0.38, froth: 0.32, slug: 0.35 };
    const organicMod = Math.sin(now * 0.63) * 0.028 + Math.cos(now * 0.41) * 0.018;
    if (this.bedGain) {
      const bedTarget = isShutIn ? 0.03 : (0.042 + 0.058 * w.bed) * runGain;
      this.bedGain.gain.setTargetAtTime(bedTarget, now, 0.18);
    }
    if (this.flowGain && this.flowSrc) {
      const flowTarget = isShutIn ? 0.0 : (0.04 + 0.18 * qNorm) * w.flow * runGain;
      this.flowGain.gain.setTargetAtTime(flowTarget, now, 0.16);
      this.flowSrc.playbackRate.setTargetAtTime(0.86 + 0.28 * qNorm * Math.max(0.4, speed) + organicMod, now, 0.25);
    }
    if (this.frothGain && this.frothSrc) {
      const frothTarget = isShutIn ? 0.0 : Math.min(0.16, voidFrac * 0.14 + slugInt * 0.06) * w.froth * runGain;
      this.frothGain.gain.setTargetAtTime(frothTarget, now, 0.18);
      this.frothSrc.playbackRate.setTargetAtTime(0.88 + 0.24 * voidFrac - organicMod, now, 0.25);
    }
  }

  playAlarm() { this.playOneShot("alarm", 0.24, 1.0); }
}

window.StudioAudioEngine = StudioAudioEngine;
