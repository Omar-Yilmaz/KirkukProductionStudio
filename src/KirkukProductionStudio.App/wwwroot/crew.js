// Physics-Reactive Expressive Oilfield Crew: Eng. Rigby, Bubi, and Oily
class StudioCrewManager {
  constructor(layerEl) {
    this.layer = layerEl;
    this.enabled = true;
    this.lastChoke = null;
    this.lastBubbleActive = false;
    this.chokeOpenPct = 56;
    this.pwhPsi = 400;
    this.rigbyTurningUntil = 0;
    this.bubbleTimerUntil = 0;
    this.activeBubbleOwner = null;
    this.activeBubbleText = "";
    this.mood = "darcy"; // 'shut_in' | 'darcy' | 'first_bubble' | 'two_phase' | 'max_aof'
    this.actors = this.createActors();
    Object.values(this.actors).forEach(a => this.layer.appendChild(a.el));
  }

  createActors() {
    const makeActor = (id, name, svgHtml) => {
      const el = document.createElement("div");
      el.className = "crew-actor";
      el.dataset.actor = id;
      el.innerHTML = `<div class="crew-bubble hidden"></div>${svgHtml}`;
      return { el, bubble: el.querySelector(".crew-bubble"), name };
    };

    const rigbySvg = `
      <svg viewBox="0 0 100 116" width="80" height="92" aria-label="Eng. Rigby">
        <defs>
          <linearGradient id="rigbyFR" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1D4ED8"/><stop offset="100%" stop-color="#1E3A8A"/>
          </linearGradient>
          <linearGradient id="rigbyHelm" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#FBBF24"/><stop offset="100%" stop-color="#D97706"/>
          </linearGradient>
        </defs>
        <ellipse cx="48" cy="109" rx="22" ry="5" fill="rgba(0,0,0,0.28)"/>
        <!-- FR Coverall Legs + Reflective Ankle Striping -->
        <rect x="33" y="80" width="11" height="23" rx="4" fill="#1E3A8A"/>
        <rect x="51" y="80" width="11" height="23" rx="4" fill="#1E3A8A"/>
        <rect x="33" y="92" width="11" height="3" fill="#FBBF24"/>
        <rect x="51" y="92" width="11" height="3" fill="#FBBF24"/>
        <rect x="31" y="99" width="14" height="7" rx="3" fill="#0F172A"/>
        <rect x="50" y="99" width="14" height="7" rx="3" fill="#0F172A"/>
        <!-- FR Coveralls Torso + High-Vis Collar & Chest Striping -->
        <rect x="28" y="48" width="40" height="36" rx="10" fill="url(#rigbyFR)"/>
        <path d="M40 48 L48 56 L56 48" stroke="#93C5FD" stroke-width="2" fill="none"/>
        <rect x="29" y="61" width="38" height="4" rx="1.5" fill="#F59E0B"/>
        <rect x="29" y="62.2" width="38" height="1.6" fill="#FEF3C7"/>
        <rect x="33" y="49" width="4" height="34" rx="1" fill="#F59E0B" opacity="0.9"/>
        <rect x="59" y="49" width="4" height="34" rx="1" fill="#F59E0B" opacity="0.9"/>
        <!-- Right Arm Adjusting Choke Wrench -->
        <g id="rigby-arm" transform-origin="66 56">
          <path d="M64 54 Q80 54 84 44" stroke="#1D4ED8" stroke-width="9" stroke-linecap="round" fill="none"/>
          <circle cx="84" cy="43" r="5" fill="#F1C27D"/>
          <path d="M84 43 L92 31" stroke="#94A3B8" stroke-width="4" stroke-linecap="round"/>
          <circle cx="92" cy="30" r="4" fill="none" stroke="#CBD5E1" stroke-width="2.5"/>
        </g>
        <!-- Left Arm Holding Analog Choke Pressure Gauge -->
        <path d="M30 55 Q17 61 18 68" stroke="#1D4ED8" stroke-width="8" stroke-linecap="round" fill="none"/>
        <circle cx="15" cy="68" r="10.5" fill="#0F172A" stroke="#CBD5E1" stroke-width="1.8"/>
        <circle cx="15" cy="68" r="8.2" fill="#F8FAFC"/>
        <path d="M9 71 A6.5 6.5 0 0 1 21 71" fill="none" stroke="#94A3B8" stroke-width="1.2"/>
        <line id="rigby-gauge-needle" x1="15" y1="68" x2="15" y2="61.5" stroke="#EF4444" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="15" cy="68" r="1.6" fill="#0F172A"/>
        <!-- Head + Face + Visor Hardhat -->
        <circle cx="48" cy="33" r="14" fill="#F1C27D"/>
        <circle cx="42" cy="32" r="1.8" fill="#0F172A"/>
        <circle cx="54" cy="32" r="1.8" fill="#0F172A"/>
        <path id="rigby-mouth" d="M43 39 Q48 43 53 39" stroke="#7C2D12" stroke-width="2" fill="none" stroke-linecap="round"/>
        <g id="rigby-hat">
          <path d="M31 27 Q48 10 65 27 Z" fill="url(#rigbyHelm)"/>
          <rect x="29" y="25" width="38" height="4.5" rx="2.2" fill="#FDE68A"/>
          <!-- Protective Face Visor Shield -->
          <path d="M33 28 L63 28 L61 36.5 Q48 38.5 35 36.5 Z" fill="rgba(56, 189, 248, 0.24)" stroke="#38BDF8" stroke-width="1.2"/>
          <rect x="44" y="19" width="8" height="5" rx="1.5" fill="#E0F2FE" stroke="#0284C7" stroke-width="1"/>
          <text id="rigby-bang" x="72" y="18" font-size="14" font-weight="900" fill="#FDE047" opacity="0">!</text>
        </g>
      </svg>`;

    const bubiSvg = `
      <svg viewBox="0 0 96 112" width="68" height="80" aria-label="Bubi">
        <defs>
          <linearGradient id="bubiSuit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0284C7"/><stop offset="100%" stop-color="#0369A1"/>
          </linearGradient>
        </defs>
        <ellipse cx="48" cy="106" rx="20" ry="4.5" fill="rgba(0,0,0,0.26)"/>
        <rect x="35" y="80" width="10" height="22" rx="4" fill="#0F172A"/>
        <rect x="51" y="80" width="10" height="22" rx="4" fill="#0F172A"/>
        <rect x="30" y="50" width="36" height="34" rx="10" fill="url(#bubiSuit)"/>
        <rect x="33" y="62" width="30" height="4" rx="1.5" fill="#E0F2FE" opacity="0.85"/>
        <path d="M31 56 Q20 63 23 71" stroke="#0284C7" stroke-width="7.5" stroke-linecap="round" fill="none"/>
        <path d="M65 56 Q77 59 76 68" stroke="#0284C7" stroke-width="7.5" stroke-linecap="round" fill="none"/>
        <circle cx="76" cy="69" r="4.5" fill="#F1C27D"/>
        <circle cx="48" cy="34" r="13.5" fill="#F1C27D"/>
        <rect x="37" y="29" width="10" height="6.5" rx="2" fill="rgba(56,189,248,0.28)" stroke="#38BDF8" stroke-width="1.3"/>
        <rect x="49" y="29" width="10" height="6.5" rx="2" fill="rgba(56,189,248,0.28)" stroke="#38BDF8" stroke-width="1.3"/>
        <circle cx="42" cy="32.2" r="1.6" fill="#0F172A"/>
        <circle cx="54" cy="32.2" r="1.6" fill="#0F172A"/>
        <path d="M44 40 Q48 43 52 40" stroke="#7C2D12" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        <path d="M32 27 Q48 11 64 27 Z" fill="#E0F2FE"/>
        <rect x="30" y="25" width="36" height="4" rx="2" fill="#38BDF8"/>
      </svg>`;

    const oilySvg = `
      <svg viewBox="0 0 80 96" width="58" height="70" aria-label="Oily">
        <defs>
          <radialGradient id="oilyBody" cx="38%" cy="35%" r="65%">
            <stop offset="0%" stop-color="#F59E0B"/>
            <stop offset="45%" stop-color="#78350F"/>
            <stop offset="100%" stop-color="#1C1008"/>
          </radialGradient>
        </defs>
        <ellipse cx="40" cy="89" rx="17" ry="4" fill="rgba(0,0,0,0.25)"/>
        <path d="M40 14 C56 38 64 52 64 65 A24 24 0 1 1 16 65 C16 52 24 38 40 14 Z" fill="url(#oilyBody)" stroke="#F59E0B" stroke-width="1.5"/>
        <!-- Sporty Cyan Headband -->
        <path d="M23 48 Q40 42 57 48" stroke="#38BDF8" stroke-width="4" stroke-linecap="round" fill="none"/>
        <circle cx="33" cy="60" r="4.3" fill="#FFFFFF"/>
        <circle cx="47" cy="60" r="4.3" fill="#FFFFFF"/>
        <circle cx="34" cy="60" r="2.2" fill="#0F172A"/>
        <circle cx="48" cy="60" r="2.2" fill="#0F172A"/>
        <path id="oily-smile" d="M33 70 Q40 76 47 70" stroke="#FDE68A" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <path id="oily-sweat" d="M62 42 Q66 49 62 53 Q58 49 62 42 Z" fill="#38BDF8" opacity="0"/>
        <path d="M29 24 Q40 14 51 24 Z" fill="#FBBF24"/>
        <rect x="27" y="22.5" width="26" height="3" rx="1.5" fill="#FEF3C7"/>
      </svg>`;

    return {
      rigby: makeActor("rigby", "Eng. Rigby", rigbySvg),
      bubi: makeActor("bubi", "Bubi", bubiSvg),
      oily: makeActor("oily", "Oily", oilySvg)
    };
  }

  setEnabled(on) {
    this.enabled = !!on;
    this.layer.classList.toggle("hidden", !this.enabled);
  }

  notifyState(snapshot) {
    const choke = snapshot?.inputs?.choke?.openingPct ?? 50;
    this.chokeOpenPct = choke;
    this.pwhPsi = snapshot?.nodal?.wellheadPressurePsi ?? 400;
    const pr = snapshot?.inputs?.reservoir?.reservoirPressurePsi ?? 3000;
    const pb = snapshot?.pvt?.activePbPsi ?? 2130;
    const pwf = snapshot?.nodal?.operatingPwfPsi ?? pr;
    const q = snapshot?.nodal?.operatingOilStbd ?? 0;
    const bubbleTol = Math.max(15, pr * 0.014);

    if (q < 3 || Math.abs(pwf - pr) < 2) this.mood = "shut_in";
    else if (Math.abs(pwf - pb) <= bubbleTol && pwf < pr - 1) this.mood = "first_bubble";
    else if (pwf > pb) this.mood = "darcy";
    else if (choke >= 95) this.mood = "max_aof";
    else this.mood = "two_phase";

    const bubbleNow = (snapshot?.pvt?.sandfaceBubbleIntensity ?? 0) > 0.01;
    const now = performance.now();

    if (this.lastChoke !== null && Math.abs(choke - this.lastChoke) > 0.25) {
      const dir = choke > this.lastChoke ? "Opening" : "Closing";
      this.rigbyTurningUntil = now + 1100;
      if (!this.lastBubbleActive && bubbleNow) {
        this.showBubble("oily", `Pb crossed! Bubi nucleating!`, 2400);
      } else {
        this.showBubble("rigby", `${dir} choke -> ${choke.toFixed(0)}%`, 1600);
      }
    } else if (!this.lastBubbleActive && bubbleNow) {
      this.showBubble("oily", `1st Gas Bubble released @ Pb!`, 2400);
    } else if (snapshot?.alarms?.length > 0 && now > this.bubbleTimerUntil) {
      const topAlarm = snapshot.alarms[0];
      if (topAlarm.code === "PB_NUCLEATION") {
        this.showBubble("oily", `Gas bubbles evolving (kro drops!)`, 2200);
      } else if (topAlarm.code === "API14E_EROSION") {
        this.showBubble("rigby", `Check API 14E flowline velocity!`, 2400);
      } else if (topAlarm.code === "EXPORT_BSW_SALT") {
        this.showBubble("bubi", `Treater / wash water check needed`, 2400);
      }
    }

    this.lastBubbleActive = bubbleNow;
    this.lastChoke = choke;
    this.updateExpressions();
  }

  updateExpressions() {
    const hat = this.actors.rigby.el.querySelector("#rigby-hat");
    const bang = this.actors.rigby.el.querySelector("#rigby-bang");
    const mouth = this.actors.rigby.el.querySelector("#rigby-mouth");
    const oilySmile = this.actors.oily.el.querySelector("#oily-smile");
    const oilySweat = this.actors.oily.el.querySelector("#oily-sweat");

    if (hat && bang && mouth) {
      if (this.mood === "first_bubble" || this.mood === "max_aof") {
        hat.setAttribute("transform", "translate(0 -4)");
        bang.setAttribute("opacity", "1");
        mouth.setAttribute("d", "M44 38 A4 4 0 1 0 52 38 A4 4 0 1 0 44 38");
      } else {
        hat.setAttribute("transform", "translate(0 0)");
        bang.setAttribute("opacity", "0");
        mouth.setAttribute("d", this.mood === "shut_in" ? "M44 40 L52 40" : "M43 39 Q48 43 53 39");
      }
    }
    if (oilySmile && oilySweat) {
      const straining = this.mood === "two_phase";
      oilySmile.setAttribute("d", straining ? "M34 73 Q40 69 46 73" : "M33 70 Q40 76 47 70");
      oilySweat.setAttribute("opacity", straining ? "1" : "0");
    }
  }

  showBubble(who, text, ms = 1800) {
    this.activeBubbleOwner = who;
    this.activeBubbleText = text;
    this.bubbleTimerUntil = performance.now() + ms;
  }

  updatePositions(anchors, tSec) {
    if (!this.enabled || !anchors) {
      this.layer.classList.add("hidden");
      return;
    }
    this.layer.classList.remove("hidden");
    const now = performance.now();

    const rigbyArm = this.actors.rigby.el.querySelector("#rigby-arm");
    if (rigbyArm) {
      const turning = now < this.rigbyTurningUntil;
      const angle = turning ? Math.sin(tSec * 14) * 18 : Math.sin(tSec * 1.6) * 2.5;
      rigbyArm.setAttribute("transform", `rotate(${angle.toFixed(1)} 66 56)`);
    }
    const rigbyNeedle = this.actors.rigby.el.querySelector("#rigby-gauge-needle");
    if (rigbyNeedle) {
      // Dial sweep -120 deg (0% closed) -> +120 deg (100% open) synced to choke angle
      const needleDeg = -120 + (Math.max(0, Math.min(100, this.chokeOpenPct)) / 100) * 240;
      rigbyNeedle.setAttribute("transform", `rotate(${needleDeg.toFixed(1)} 15 68)`);
    }

    const mapping = [
      ["rigby", anchors.rigby, 0],
      ["bubi",  anchors.bubi,  1.2],
      ["oily",  anchors.oily,  2.4]
    ];

    for (const [key, pos, phase] of mapping) {
      const actor = this.actors[key];
      if (!pos || pos.x < -60 || pos.x > window.innerWidth + 60 || pos.y < 60 || pos.y > window.innerHeight + 60) {
        actor.el.style.opacity = "0";
        continue;
      }
      const amp = this.mood === "first_bubble" && key === "rigby" ? 4.5 : 2.3;
      const bob = Math.sin(tSec * 2.5 + phase) * amp;
      actor.el.style.opacity = "1";
      actor.el.style.left = `${pos.x.toFixed(1)}px`;
      actor.el.style.top = `${(pos.y + bob).toFixed(1)}px`;

      if (this.activeBubbleOwner === key && now < this.bubbleTimerUntil) {
        actor.bubble.textContent = this.activeBubbleText;
        actor.bubble.classList.remove("hidden");
        if (pos.x < 440) {
          actor.bubble.style.left = "0%";
          actor.bubble.style.transform = "translateX(-10%)";
        } else if (pos.x > window.innerWidth - 360) {
          actor.bubble.style.left = "100%";
          actor.bubble.style.transform = "translateX(-90%)";
        } else {
          actor.bubble.style.left = "50%";
          actor.bubble.style.transform = "translateX(-50%)";
        }
      } else {
        actor.bubble.classList.add("hidden");
      }
    }
  }
}

window.StudioCrew = StudioCrewManager;
