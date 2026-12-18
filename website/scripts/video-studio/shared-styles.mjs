// Shared Tango editorial fintech styling, SVG marks, and deterministic animation helpers
// Logical canvas: 1280 x 720 (rendered at deviceScaleFactor 1.5 => 1920 x 1080 crisp HD)

export const SHARED_CSS = /* css */ `
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  :root {
    --navy: #1F2440;
    --navy-deep: #14182D;
    --navy-card: #262C4D;
    --ivory: #FAF6F0;
    --alabaster: #FAF8F5;
    --white: #FFFFFF;
    --coral: #E85D3D;
    --coral-dark: #C94527;
    --peach: #F2B880;
    --slate: #6B7290;
    --mist: #A8ADC4;
    --beige: #E0D7C9;
    --emerald: #059669;
    --emerald-light: #34D399;
    --emerald-deep: #064E3B;
    --emerald-bg: #ECFDF5;
    --amber-bg: #FFFBEB;
    --amber-text: #92400E;
    --font-editorial: 'Oranienbaum', 'Iowan Old Style', Georgia, serif;
    --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  }

  html, body {
    width: 1280px;
    height: 720px;
    overflow: hidden;
    background: var(--navy-deep);
    color: var(--navy);
    font-family: var(--font-sans);
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    text-rendering: geometricPrecision;
  }

  #stage {
    position: relative;
    width: 1280px;
    height: 720px;
    overflow: hidden;
  }

  .scene {
    position: absolute;
    inset: 0;
    width: 1280px;
    height: 720px;
    opacity: 0;
    visibility: hidden;
    will-change: opacity, transform;
    overflow: hidden;
  }

  .bg-navy {
    background:
      radial-gradient(920px 560px at 82% 18%, rgba(232, 93, 61, 0.14), transparent 62%),
      radial-gradient(760px 520px at 14% 88%, rgba(242, 184, 128, 0.11), transparent 60%),
      linear-gradient(155deg, #232948 0%, #181D35 60%, #12162A 100%);
    color: var(--ivory);
  }

  .bg-ivory {
    background:
      radial-gradient(880px 520px at 90% 10%, rgba(242, 184, 128, 0.18), transparent 58%),
      radial-gradient(700px 460px at 8% 92%, rgba(232, 93, 61, 0.06), transparent 56%),
      var(--ivory);
    color: var(--navy);
  }

  .bg-grid-light::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(to right, rgba(31, 36, 64, 0.04) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(31, 36, 64, 0.04) 1px, transparent 1px);
    background-size: 64px 64px;
    pointer-events: none;
  }

  .bg-grid-dark::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(to right, rgba(250, 246, 240, 0.038) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(250, 246, 240, 0.038) 1px, transparent 1px);
    background-size: 64px 64px;
    pointer-events: none;
  }

  .editorial {
    font-family: var(--font-editorial);
    font-weight: 400;
    letter-spacing: -0.012em;
    line-height: 1.08;
    text-wrap: balance;
  }

  .mono {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-feature-settings: "tnum" 1;
  }

  .eyebrow {
    font-family: var(--font-mono);
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.13em;
    text-transform: uppercase;
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }

  .eyebrow-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--coral);
    flex-shrink: 0;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 6px 12px;
    border-radius: 3px;
    font-family: var(--font-mono);
    font-size: 12.5px;
    font-weight: 600;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }

  .pill-ivory {
    background: rgba(224, 215, 201, 0.55);
    border: 1px solid rgba(31, 36, 64, 0.2);
    color: var(--navy);
  }

  .pill-dark {
    background: rgba(250, 246, 240, 0.07);
    border: 1px solid rgba(168, 173, 196, 0.28);
    color: var(--ivory);
  }

  .pill-coral {
    background: rgba(232, 93, 61, 0.13);
    border: 1px solid rgba(232, 93, 61, 0.42);
    color: #B43619;
  }

  .pill-coral-dark {
    background: rgba(232, 93, 61, 0.2);
    border: 1px solid rgba(232, 93, 61, 0.55);
    color: #FFB4A1;
  }

  .pill-emerald {
    background: rgba(5, 150, 105, 0.12);
    border: 1px solid rgba(5, 150, 105, 0.36);
    color: #065F46;
  }

  .pill-emerald-dark {
    background: rgba(6, 78, 59, 0.65);
    border: 1px solid rgba(52, 211, 153, 0.48);
    color: #6EE7B7;
  }

  .pill-peach {
    background: rgba(242, 184, 128, 0.34);
    border: 1px solid rgba(232, 93, 61, 0.38);
    color: #7C2D12;
  }

  .pill-peach-dark {
    background: rgba(242, 184, 128, 0.16);
    border: 1px solid rgba(242, 184, 128, 0.45);
    color: var(--peach);
  }

  /* Browser / App Window Chrome */
  .app-window {
    background: var(--white);
    border: 1px solid rgba(31, 36, 64, 0.2);
    border-radius: 6px;
    box-shadow:
      0 28px 64px -20px rgba(31, 36, 64, 0.24),
      0 6px 18px -6px rgba(31, 36, 64, 0.08);
    overflow: hidden;
  }

  .app-window-dark {
    background: #1B203A;
    border: 1px solid rgba(168, 173, 196, 0.28);
    border-radius: 6px;
    box-shadow:
      0 30px 70px -20px rgba(7, 9, 18, 0.6),
      0 6px 18px -6px rgba(7, 9, 18, 0.35);
    overflow: hidden;
    color: var(--ivory);
  }

  .win-bar {
    height: 40px;
    padding: 0 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid rgba(31, 36, 64, 0.12);
    background: var(--alabaster);
  }

  .win-bar-dark {
    background: rgba(250, 246, 240, 0.04);
    border-bottom: 1px solid rgba(168, 173, 196, 0.18);
  }

  .win-dots {
    display: flex;
    gap: 7px;
  }

  .win-dots i {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: rgba(31, 36, 64, 0.18);
    display: block;
  }

  .win-dots-dark i {
    background: rgba(250, 246, 240, 0.22);
  }

  .win-url {
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--slate);
    background: rgba(255, 255, 255, 0.9);
    border: 1px solid rgba(31, 36, 64, 0.12);
    padding: 4px 14px;
    border-radius: 3px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  /* Persistent top-left subtle watermark on content scenes */
  .scene-chrome {
    position: absolute;
    top: 28px;
    left: 48px;
    right: 48px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    z-index: 5;
  }

  .brand-mini {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-family: var(--font-editorial);
    font-size: 22px;
    letter-spacing: 0.01em;
  }

  /* Stepper strip */
  .stepper {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: rgba(255, 255, 255, 0.85);
    border: 1px solid rgba(31, 36, 64, 0.14);
    padding: 6px 14px;
    border-radius: 4px;
  }

  .stepper-dark {
    background: rgba(250, 246, 240, 0.06);
    border: 1px solid rgba(168, 173, 196, 0.24);
  }

  .step-node {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-family: var(--font-mono);
    font-size: 12px;
    font-weight: 600;
    color: var(--slate);
    padding: 3px 8px;
    border-radius: 3px;
  }

  .step-node.active {
    background: var(--navy);
    color: var(--ivory);
  }

  .stepper-dark .step-node.active {
    background: var(--coral);
    color: var(--ivory);
  }

  .step-node.done {
    color: var(--emerald);
  }

  .stepper-dark .step-node.done {
    color: var(--emerald-light);
  }

  .step-sep {
    width: 18px;
    height: 1px;
    background: rgba(107, 114, 144, 0.35);
  }

  /* Tactile Animated Cursor */
  #cursor-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 40;
  }

  #cursor {
    position: absolute;
    left: 0;
    top: 0;
    width: 30px;
    height: 30px;
    transform: translate(-100px, -100px);
    filter: drop-shadow(0 6px 10px rgba(15, 19, 36, 0.38));
    opacity: 0;
  }

  #click-ripple {
    position: absolute;
    left: 0;
    top: 0;
    width: 56px;
    height: 56px;
    margin-left: -28px;
    margin-top: -28px;
    border-radius: 50%;
    border: 3px solid var(--coral);
    opacity: 0;
    transform: scale(0.2);
  }

  /* Primary Button */
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    padding: 13px 22px;
    border-radius: 4px;
    font-family: var(--font-sans);
    font-size: 15px;
    font-weight: 600;
    border: none;
    white-space: nowrap;
  }

  .btn-navy {
    background: var(--navy);
    color: var(--ivory);
  }

  .btn-coral {
    background: var(--coral);
    color: var(--ivory);
  }

  .btn-emerald {
    background: var(--emerald);
    color: #FFFFFF;
  }
`;

export function tangoLoopSvg({
  idPrefix = "logo",
  width = 64,
  height = 44,
  variant = "dark",
} = {}) {
  const strokePrimary = variant === "dark" ? "#FAF6F0" : "#1F2440";
  return `<svg viewBox="0 0 64 44" width="${width}" height="${height}" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle id="${idPrefix}-c1" cx="23" cy="22" r="16" stroke="${strokePrimary}" stroke-width="3.2" stroke-linecap="round"/>
    <circle id="${idPrefix}-c2" cx="41" cy="22" r="16" stroke="#E85D3D" stroke-width="3.2" stroke-linecap="round"/>
    <path id="${idPrefix}-lens" d="M32 9.5C36.5 13 39 17.3 39 22C39 26.7 36.5 31 32 34.5C27.5 31 25 26.7 25 22C25 17.3 27.5 13 32 9.5Z" fill="#F2B880" fill-opacity="0.34"/>
  </svg>`;
}

export const LOCK_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;
export const CHECK_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
export const SHIELD_SVG = `<svg width="18" height="18" style="flex-shrink:0;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`;
export const FILE_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;
export const SPARK_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z"/></svg>`;
export const SCALE_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/></svg>`;
export const CURSOR_HTML = `
  <div id="cursor-layer">
    <div id="click-ripple"></div>
    <svg id="cursor" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M6 3L25 16.2L16.3 18.2L12.1 26.8L6 3Z" fill="#1F2440" stroke="#FAF6F0" stroke-width="2.2" stroke-linejoin="round"/>
    </svg>
  </div>
`;

export const RUNTIME_HELPERS_JS = /* js */ `
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const prog = (t, t0, t1) => t1 <= t0 ? (t >= t1 ? 1 : 0) : clamp((t - t0) / (t1 - t0), 0, 1);
  const lerp = (a, b, u) => a + (b - a) * u;
  const easeOut = (u) => 1 - Math.pow(1 - clamp(u), 3);
  const easeExpo = (u) => { const x = clamp(u); return x === 1 ? 1 : 1 - Math.pow(2, -10 * x); };
  const easeInOut = (u) => { const x = clamp(u); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const easeBack = (u) => { const x = clamp(u); const c1 = 1.45; const c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

  const $ = (id) => document.getElementById(id);

  function setScene(id, t, start, end, fadeIn = 0.42, fadeOut = 0.36) {
    const el = $(id);
    if (!el) return -1;
    const margin = 0.05;
    if (t < start - margin || t > end + margin) {
      el.style.visibility = 'hidden';
      el.style.opacity = '0';
      return -1;
    }
    el.style.visibility = 'visible';
    let op = 1;
    if (fadeIn > 0 && t < start + fadeIn) op = Math.min(op, easeInOut(prog(t, start, start + fadeIn)));
    if (fadeOut > 0 && t > end - fadeOut) op = Math.min(op, easeInOut(prog(t, end, end - fadeOut)));
    el.style.opacity = op.toFixed(4);
    return t - start;
  }

  function reveal(id, localT, t0, dur = 0.52, dy = 20, dx = 0, scaleFrom = 1) {
    const el = $(id);
    if (!el) return;
    const u = easeExpo(prog(localT, t0, t0 + dur));
    el.style.opacity = u.toFixed(4);
    const ty = lerp(dy, 0, u).toFixed(2);
    const tx = lerp(dx, 0, u).toFixed(2);
    const sc = lerp(scaleFrom, 1, u).toFixed(4);
    el.style.transform = scaleFrom === 1
      ? \`translate3d(\${tx}px, \${ty}px, 0)\`
      : \`translate3d(\${tx}px, \${ty}px, 0) scale(\${sc})\`;
  }

  function pop(id, localT, t0, dur = 0.44) {
    const el = $(id);
    if (!el) return;
    const p = prog(localT, t0, t0 + dur);
    el.style.opacity = easeOut(clamp(p * 1.8)).toFixed(4);
    const sc = lerp(0.84, 1, easeBack(p)).toFixed(4);
    el.style.transform = \`scale(\${sc})\`;
  }

  function setCursor(x, y, opacity = 1, scale = 1) {
    const c = $('cursor');
    if (!c) return;
    c.style.opacity = clamp(opacity).toFixed(4);
    c.style.transform = \`translate3d(\${x.toFixed(1)}px, \${y.toFixed(1)}px, 0) scale(\${scale.toFixed(3)})\`;
  }

  function hideCursor() {
    setCursor(-100, -100, 0, 1);
    const r = $('click-ripple');
    if (r) r.style.opacity = '0';
  }

  function setRipple(x, y, localT, clickT, color = '#E85D3D') {
    const r = $('click-ripple');
    if (!r) return;
    const p = prog(localT, clickT, clickT + 0.52);
    if (p <= 0 || p >= 1) {
      r.style.opacity = '0';
      return;
    }
    r.style.left = x.toFixed(1) + 'px';
    r.style.top = y.toFixed(1) + 'px';
    r.style.borderColor = color;
    r.style.opacity = ((1 - p) * 0.85).toFixed(4);
    r.style.transform = \`scale(\${lerp(0.25, 1.35, easeOut(p)).toFixed(3)})\`;
  }

  function animateLogo(prefix, localT, t0 = 0, dur = 1.15) {
    const circ = 2 * Math.PI * 16; // ~100.53
    const c1 = $(prefix + '-c1');
    const c2 = $(prefix + '-c2');
    const lens = $(prefix + '-lens');
    const u1 = easeExpo(prog(localT, t0, t0 + dur));
    const u2 = easeExpo(prog(localT, t0 + 0.16, t0 + dur + 0.16));
    const ul = easeOut(prog(localT, t0 + dur * 0.55, t0 + dur * 1.1));
    if (c1) {
      c1.setAttribute('stroke-dasharray', circ.toFixed(2));
      c1.setAttribute('stroke-dashoffset', (circ * (1 - u1)).toFixed(2));
    }
    if (c2) {
      c2.setAttribute('stroke-dasharray', circ.toFixed(2));
      c2.setAttribute('stroke-dashoffset', (circ * (1 - u2)).toFixed(2));
    }
    if (lens) {
      lens.style.opacity = ul.toFixed(4);
    }
  }

  function fmtEur(amount, isFr, decimals = 2) {
    const rounded = decimals === 0 ? Math.round(amount) : Math.round(amount * 100) / 100;
    const parts = rounded.toFixed(decimals).split('.');
    const intPart = parts[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, isFr ? '\\u202f' : ',');
    if (isFr) {
      return decimals > 0 ? intPart + ',' + parts[1] + '\\u00a0€' : intPart + '\\u00a0€';
    }
    return decimals > 0 ? '€' + intPart + '.' + parts[1] : '€' + intPart;
  }
`;

export function wrapDocument({ title, extraCss, bodyHtml, renderScript }) {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <link rel="stylesheet" href="/fonts/local-fonts.css" />
  <style>${SHARED_CSS}\n${extraCss}</style>
</head>
<body>
  <div id="stage">
    ${bodyHtml}
    ${CURSOR_HTML}
  </div>
  <script>
    ${RUNTIME_HELPERS_JS}
    ${renderScript}
    window.__setTime(0);
  </script>
</body>
</html>`;
}
