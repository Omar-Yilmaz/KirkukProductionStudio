# Design Tokens & Visual Architecture

## Surface Archetype
Operate-mode Industrial Oil & Gas Digital Twin: full-bleed (`>= 75%` viewport) 3D PBR / 2D cutaway stage framed by floating translucent glass HUD rails and a quiet hairline grid. Zero nested card clutter, zero fake live dots, `tabular-nums` on every engineering value.

## Color System (`oklch` / Hex Dual-Theme)
- **Dark Studio (`[data-theme="dark"]`):**
  - Canvas: `#080B10` | Elevated Glass: `rgba(13, 18, 26, 0.84)` | Card Surface: `#111722`
  - Text Primary: `#F2F6FA` | Text Secondary: `#9EB0C6` | Hairline: `rgba(255, 255, 255, 0.10)`
  - Primary Accent: `#F59E0B` (Choke Brass / Amber) | Gas/Telemetry: `#38BDF8` | Oil: `#D97706` | Water: `#0EA5E9` | Nominal: `#10B981` | Warning: `#EF4444`
- **Daylight Studio (`[data-theme="light"]`):**
  - Canvas: `#EEF2F6` | Elevated Glass: `rgba(255, 255, 255, 0.90)` | Card Surface: `#FFFFFF`
  - Text Primary: `#0F172A` | Text Secondary: `#475569` | Hairline: `rgba(15, 23, 42, 0.12)`
  - Primary Accent: `#D97706` | Gas/Telemetry: `#0284C7` | Nominal: `#059669` | Warning: `#DC2626`

## Typography & Math
- UI & Headings: `Plus Jakarta Sans` | Arabic Explainer: `Cairo` (`dir="rtl"`, `<bdi dir="ltr">` around numbers/units)
- Telemetry & Code: `JetBrains Mono` (`font-variant-numeric: tabular-nums`)
- Equations: Local offline **KaTeX** (`katex.min.js` + `katex.min.css`), English math symbols & units across both EN and AR modes.
