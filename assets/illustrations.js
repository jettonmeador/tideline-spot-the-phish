/* Spot the phish · illustrations and icons
   Hand-drawn SVG in the Tideline editorial style: flat cut-paper shapes,
   a thin ink line, teal and gold on warm paper. Colors come from tokens via
   the .il-* classes in module.css, so no color values live here. */
(function () {
  "use strict";

  const svg = (body, label) =>
    `<svg class="il" viewBox="0 0 480 360" ${label ? `role="img" aria-label="${label.replace(/"/g, "&quot;")}"` : 'aria-hidden="true"'} focusable="false">${body}</svg>`;

  /* A simplified person: no facial features. x = center, base = feet (or
     seat line when seated), h = full standing height. */
  function person({ x, base, h = 120, skin = "il-skin2", top = "il-teal", legs = "il-ink", hair = "il-ink", seated = false, hairStyle = "short" }) {
    const r = h * 0.095;
    const headY = base - h + r;
    const neck = headY + r + h * 0.02;
    const hip = seated ? base : base - h * 0.44;
    const w = h * 0.3;
    const c = r * 0.9;
    const torso = `M${x - w / 2} ${hip} L${x - w / 2} ${neck + c} Q${x - w / 2} ${neck} ${x - w / 2 + c} ${neck} L${x + w / 2 - c} ${neck} Q${x + w / 2} ${neck} ${x + w / 2} ${neck + c} L${x + w / 2} ${hip} Z`;
    let out = "";
    if (!seated) {
      const lw = w * 0.78;
      out += `<path class="${legs}" d="M${x - lw / 2} ${hip - 2} H${x + lw / 2} V${base} H${x - lw / 2} Z"/>`;
      out += `<path class="il-line-paper" d="M${x} ${hip + 8} V${base}"/>`;
    }
    out += `<path class="${top}" d="${torso}"/>`;
    out += `<rect class="${skin}" x="${x - r * 0.35}" y="${headY + r * 0.6}" width="${r * 0.7}" height="${r * 0.9}"/>`;
    out += `<circle class="${skin}" cx="${x}" cy="${headY}" r="${r}"/>`;
    if (hairStyle === "short") {
      out += `<path class="${hair}" d="M${x - r * 1.02} ${headY + r * 0.1} A${r * 1.02} ${r * 1.02} 0 0 1 ${x + r * 1.02} ${headY - r * 0.05} Q${x + r * 0.2} ${headY - r * 0.55} ${x - r * 1.02} ${headY + r * 0.1} Z"/>`;
    } else if (hairStyle === "long") {
      out += `<path class="${hair}" d="M${x - r * 1.1} ${headY + r * 1.5} L${x - r * 1.1} ${headY} A${r * 1.1} ${r * 1.1} 0 0 1 ${x + r * 1.1} ${headY} L${x + r * 1.1} ${headY + r * 1.5} L${x + r * 0.7} ${headY + r * 1.5} L${x + r * 0.7} ${headY - r * 0.1} Q${x} ${headY - r * 0.6} ${x - r * 0.7} ${headY - r * 0.1} L${x - r * 0.7} ${headY + r * 1.5} Z"/>`;
    } else if (hairStyle === "bun") {
      out += `<circle class="${hair}" cx="${x + r * 0.2}" cy="${headY - r * 1.05}" r="${r * 0.45}"/>`;
      out += `<path class="${hair}" d="M${x - r * 1.02} ${headY} A${r * 1.02} ${r * 1.02} 0 0 1 ${x + r * 1.02} ${headY} Q${x} ${headY - r * 0.4} ${x - r * 1.02} ${headY} Z"/>`;
    }
    out += `<path class="il-line" d="${torso}"/>`;
    out += `<circle class="il-line" cx="${x}" cy="${headY}" r="${r}"/>`;
    return out;
  }

  const waves = (y, x0, x1, cls = "il-line-tint", amp = 4, step = 22) => {
    let d = `M${x0} ${y}`;
    for (let x = x0; x < x1; x += step) d += ` q${step / 4} ${-amp} ${step / 2} 0 t${step / 2} 0`;
    return `<path class="${cls}" d="${d}"/>`;
  };

  const scenes = {};

  scenes.welcome = () =>
    svg(`
      <rect class="il-paper" width="480" height="360"/>
      <circle class="il-gold" cx="96" cy="92" r="30"/>
      <path class="il-line" d="M150 70 q6 -6 12 0 q6 -6 12 0 M186 96 q5 -5 10 0 q5 -5 10 0"/>
      <rect class="il-teal" x="0" y="182" width="480" height="96"/>
      ${waves(204, 20, 200)}${waves(226, 230, 470)}${waves(250, 60, 300)}
      <path class="il-sand" d="M0 262 C60 248 110 272 170 262 S290 246 350 258 S440 270 480 256 V360 H0 Z"/>
      <path class="il-line-white" d="M0 262 C60 248 110 272 170 262 S290 246 350 258 S440 270 480 256"/>
      <path class="il-line" d="M0 268 C60 254 110 278 170 268 S290 252 350 264 S440 276 480 262"/>
      <g transform="rotate(-7 268 300)">
        <rect class="il-white" x="208" y="262" width="122" height="78"/>
        <rect class="il-line" x="208" y="262" width="122" height="78"/>
        <path class="il-line" d="M208 262 L269 306 L330 262"/>
        <circle class="il-gold" cx="269" cy="306" r="9"/>
        <circle class="il-line" cx="269" cy="306" r="9"/>
      </g>
      <path class="il-line" d="M318 0 V214"/>
      <path class="il-line-thick" d="M318 214 V236 a12 12 0 0 1 -24 0 v-6"/>
      <path class="il-ink" d="M290 232 l4 -9 l4 9 Z"/>
      <circle class="il-rule" cx="318" cy="150" r="5"/>
    `);

  scenes.monday = (alt) =>
    svg(`
      <rect class="il-paper" width="480" height="360"/>
      <rect class="il-tint" x="36" y="36" width="156" height="112"/>
      <circle class="il-gold" cx="152" cy="78" r="15"/>
      <rect class="il-teal" x="36" y="104" width="156" height="44"/>
      ${waves(118, 44, 104)}${waves(132, 112, 184)}
      <rect class="il-line" x="36" y="36" width="156" height="112"/>
      <path class="il-line" d="M114 36 V148"/>
      <circle class="il-white" cx="262" cy="74" r="22"/>
      <circle class="il-line" cx="262" cy="74" r="22"/>
      <path class="il-line-thick" d="M262 74 L251.1 72.9 M262 74 L277.2 69.1"/>
      <rect class="il-sand" x="0" y="296" width="480" height="64"/>
      <path class="il-line" d="M0 296 H480"/>
      ${person({ x: 74, base: 300, h: 150, skin: "il-skin3", top: "il-gold", legs: "il-ink", hairStyle: "short" })}
      ${person({ x: 140, base: 300, h: 138, skin: "il-skin1", top: "il-stone", legs: "il-teal", hair: "il-rule", hairStyle: "bun" })}
      <path class="il-line" d="M186 300 V246 M184 246 h4"/>
      ${person({ x: 378, base: 232, h: 160, skin: "il-skin2", top: "il-teal", hair: "il-ink", seated: true, hairStyle: "long" })}
      <path class="il-teal-stroke" d="M356 186 Q340 206 330 222"/>
      <rect class="il-sand" x="282" y="178" width="66" height="50"/>
      <rect class="il-line" x="282" y="178" width="66" height="50"/>
      <circle class="il-gold" cx="315" cy="203" r="6"/>
      <rect class="il-ink" x="232" y="228" width="232" height="9"/>
      <rect class="il-white" x="244" y="237" width="208" height="59"/>
      <rect class="il-line" x="244" y="237" width="208" height="59"/>
      <path class="il-line" d="M348 237 V296 M330 266 h10 M356 266 h10"/>
      <rect class="il-white" x="248" y="214" width="26" height="14"/>
      <rect class="il-line" x="248" y="214" width="26" height="14"/>
      <path class="il-line" d="M252 220 h18 M252 224 h12"/>
      <rect class="il-ink" x="414" y="216" width="30" height="12" rx="2"/>
      <path class="il-line" d="M420 206 q9 -8 18 0 M416 198 q13 -12 26 0"/>
    `, alt);

  scenes.email = (alt) =>
    svg(`
      <rect class="il-paper" width="480" height="360"/>
      <rect class="il-sand" x="0" y="262" width="480" height="98"/>
      <path class="il-line" d="M0 262 H480"/>
      <rect class="il-ink" x="148" y="58" width="244" height="170" rx="6"/>
      <rect class="il-white" x="158" y="68" width="224" height="150"/>
      <rect class="il-gold" x="158" y="68" width="224" height="24"/>
      <circle class="il-ink" cx="174" cy="80" r="6"/>
      <rect class="il-ink" x="186" y="77" width="44" height="6" rx="3"/>
      <rect class="il-rule" x="174" y="106" width="150" height="6" rx="3"/>
      <rect class="il-rule" x="174" y="120" width="184" height="6" rx="3"/>
      <rect class="il-rule" x="174" y="134" width="120" height="6" rx="3"/>
      <rect class="il-teal" x="198" y="154" width="144" height="28" rx="2"/>
      <rect class="il-white" x="236" y="165" width="68" height="6" rx="3"/>
      <rect class="il-rule" x="174" y="196" width="96" height="6" rx="3"/>
      <path class="il-stone" d="M128 228 H412 L432 250 H108 Z"/>
      <path class="il-line" d="M128 228 H412 L432 250 H108 Z M246 239 h48"/>
      <circle class="il-gold" cx="62" cy="214" r="9"/><circle class="il-gold" cx="98" cy="214" r="9"/>
      <circle class="il-line" cx="62" cy="214" r="9"/><circle class="il-line" cx="98" cy="214" r="9"/>
      <circle class="il-white" cx="80" cy="234" r="27"/>
      <circle class="il-line" cx="80" cy="234" r="27"/>
      <path class="il-line-thick" d="M80 234 L73 222 M80 234 V215"/>
      <path class="il-line" d="M64 258 l-6 8 M96 258 l6 8 M40 210 l-10 -6 M38 226 h-12 M120 210 l10 -6 M122 226 h12"/>
      <rect class="il-white" x="430" y="216" width="28" height="34"/>
      <path class="il-line" d="M430 216 h28 v34 h-28 Z M458 224 q10 0 10 9 q0 9 -10 9"/>
      <path class="il-line" d="M438 206 q-4 -6 0 -12 M448 206 q-4 -6 0 -12"/>
    `, alt);

  scenes.hook = (alt) => {
    const fish = (x, y, s, cls, flip) =>
      `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})"><path class="${cls}" d="M-20 0 Q-4 -12 14 0 Q-4 12 -20 0 Z M14 0 L24 -8 L24 8 Z"/><path class="il-line" d="M-20 0 Q-4 -12 14 0 Q-4 12 -20 0 Z M14 0 L24 -8 L24 8 Z"/><circle class="il-ink" cx="-12" cy="-2" r="1.6"/></g>`;
    return svg(`
      <rect class="il-paper" width="480" height="360"/>
      <circle class="il-gold" cx="96" cy="80" r="24"/>
      <path class="il-line" d="M164 58 q5 -5 10 0 q5 -5 10 0"/>
      <rect class="il-teal" x="0" y="190" width="480" height="170"/>
      ${waves(206, 10, 200)}${waves(236, 250, 470)}${waves(300, 30, 160)}${waves(330, 300, 470)}
      ${person({ x: 384, base: 182, h: 92, skin: "il-skin1", top: "il-gold", hair: "il-stone", seated: true })}
      <path class="il-ink" d="M330 176 H440 L424 196 H346 Z"/>
      <path class="il-line-thick" d="M372 160 L300 104"/>
      <clipPath id="il-sky"><rect width="480" height="190"/></clipPath>
      <clipPath id="il-sea"><rect y="190" width="480" height="170"/></clipPath>
      <path class="il-line" clip-path="url(#il-sky)" d="M300 104 Q282 200 250 268"/>
      <path class="il-line-paper" clip-path="url(#il-sea)" d="M300 104 Q282 200 250 268"/>
      <path class="il-line-thick-paper" d="M250 268 v8 a7 7 0 0 1 -14 0"/>
      <g transform="rotate(10 252 296)">
        <rect class="il-white" x="226" y="280" width="50" height="34"/>
        <rect class="il-line" x="226" y="280" width="50" height="34"/>
        <path class="il-line" d="M226 280 L251 299 L276 280"/>
      </g>
      ${fish(140, 262, 1.1, "il-tint", false)}
      ${fish(330, 290, 1.25, "il-gold", true)}
      ${fish(90, 324, 0.9, "il-tint", true)}
      ${fish(420, 254, 0.85, "il-tint", false)}
    `, alt);
  };

  scenes.pause = (alt) =>
    svg(`
      <rect class="il-paper" width="480" height="360"/>
      <rect class="il-sand" x="0" y="300" width="480" height="60"/>
      <path class="il-line" d="M0 300 H480"/>
      <rect class="il-white" x="176" y="40" width="276" height="218"/>
      <rect class="il-line" x="176" y="40" width="276" height="218"/>
      <circle class="il-tint" cx="204" cy="70" r="13"/>
      <circle class="il-line" cx="204" cy="70" r="13"/>
      <rect class="il-ink" x="226" y="62" width="90" height="6" rx="3"/>
      <rect class="il-rule" x="226" y="74" width="140" height="5" rx="2.5"/>
      <path class="il-line" d="M190 98 H438"/>
      <rect class="il-rule" x="196" y="114" width="220" height="5" rx="2.5"/>
      <rect class="il-rule" x="196" y="128" width="180" height="5" rx="2.5"/>
      <rect class="il-teal" x="196" y="148" width="150" height="5" rx="2.5"/>
      <path class="il-teal-stroke-thin" d="M196 158 H346"/>
      <rect class="il-ink" x="224" y="174" width="212" height="40" rx="2"/>
      <rect class="il-gold" x="236" y="190" width="10" height="10"/>
      <rect class="il-paper" x="254" y="192" width="164" height="6" rx="3"/>
      <path class="il-white" d="M300 140 L300 168 L307 162 L312 173 L317 171 L312 160 L321 160 Z"/>
      <path class="il-line" d="M300 140 L300 168 L307 162 L312 173 L317 171 L312 160 L321 160 Z"/>
      <rect class="il-rule" x="196" y="232" width="120" height="5" rx="2.5"/>
      ${person({ x: 96, base: 304, h: 196, skin: "il-skin2", top: "il-teal", legs: "il-stone", hairStyle: "long" })}
      <path class="il-teal-stroke" d="M120 160 L134 192 L114 150"/>
      <circle class="il-skin2" cx="112" cy="146" r="6"/>
      <circle class="il-line" cx="112" cy="146" r="6"/>
    `, alt);

  scenes.lighthouse = (alt) => {
    const boat = (x, y, s) =>
      `<g transform="translate(${x} ${y}) scale(${s})"><path class="il-white" d="M0 -6 L0 -44 L-24 -6 Z"/><path class="il-line" d="M0 -6 L0 -44 L-24 -6 Z"/><path class="il-ink" d="M-28 -4 H16 L8 8 H-20 Z"/></g>`;
    return svg(`
      <rect class="il-paper" width="480" height="360"/>
      <path class="il-goldtint" d="M120 64 L480 0 V150 Z"/>
      <rect class="il-teal" x="0" y="214" width="480" height="146"/>
      ${waves(232, 190, 460)}${waves(268, 230, 470)}${waves(312, 180, 420)}
      <path class="il-sand" d="M0 150 Q70 140 150 184 Q190 210 214 226 L214 360 H0 Z"/>
      <path class="il-line" d="M0 150 Q70 140 150 184 Q190 210 214 226"/>
      <path class="il-ink" d="M222 232 q10 -14 22 -2 q6 8 -6 8 Z M254 244 q6 -9 14 -1 q4 5 -4 5 Z"/>
      <path class="il-white" d="M88 168 L98 62 H120 L130 168 Z"/>
      <path class="il-teal" d="M95.8 84 L94 104 H124 L122.2 84 Z M92.2 124 L90.4 144 H127.6 L125.8 124 Z"/>
      <path class="il-line" d="M88 168 L98 62 H120 L130 168 Z"/>
      <rect class="il-gold" x="98" y="44" width="22" height="18"/>
      <rect class="il-line" x="98" y="44" width="22" height="18"/>
      <path class="il-ink" d="M94 44 L109 30 L124 44 Z"/>
      <path class="il-line" d="M92 62 H126"/>
      ${boat(316, 226, 1)}${boat(398, 240, 0.85)}${boat(452, 214, 0.65)}
      ${person({ x: 158, base: 196, h: 64, skin: "il-skin3", top: "il-ink", legs: "il-stone", hairStyle: "bun" })}
    `, alt);
  };

  /* ---- Icons: simple outline SVGs that inherit currentColor ----------- */
  const P = {
    at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    paperclip: '<path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
    cross: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    shield: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    inbox: '<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5 5h14l2 8v6H3v-6z"/>',
    file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    lock: '<rect x="5" y="11" width="14" height="10"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    restart: '<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/>',
    exit: '<path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    star: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
  };
  const icon = (name, cls = "") =>
    `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${P[name] || ""}</svg>`;

  window.STP = window.STP || {};
  window.STP.scenes = scenes;
  window.STP.icon = icon;
})();
