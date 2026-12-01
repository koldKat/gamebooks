// Each festival companion has an original silhouette, moving detail, and face.
function face(y, spacing = 7, mask = false) {
  const left = 24 - spacing, right = 24 + spacing;
  return `<g class="seasonal-variant__eyes">
    <path d="${mask ? `M${left - 4} ${y - 3}l8 3-3 3-4-1Zm${right - left + 8} 0-8 3 3 3 4-1Z` : `M${left - 4} ${y}q4-6 8 0-4 5-8 0Zm${right - left} 0q4-6 8 0-4 5-8 0Z`}" fill="${mask ? '#ead5a9' : '#fffdf7'}" stroke="#48352d" stroke-width="1"/>
    <g class="seasonal-variant__pupils" fill="#312621">
      <ellipse cx="${left}" cy="${y}" rx="1.25" ry="2"/>
      <ellipse cx="${right}" cy="${y}" rx="1.25" ry="2"/>
    </g>
  </g>${mask ? '' : `<path d="M21 ${y + 6}q3 2.5 6 0" fill="none" stroke="#58382d" stroke-width="1.35" stroke-linecap="round"/>`}`;
}

function artwork(shape, detail, eyeHeight, color, spacing, effect = '', mask = false) {
  return `<g class="variant-main"><g stroke="#514037" stroke-linejoin="round" stroke-width="1.35">${shape}</g>
    <g class="festival-detail">${detail}</g>${face(eyeHeight, spacing, mask)}${effect}</g>
    <g class="variant-effect festival-stars" fill="${color}">
      <path d="m6 11 1.4 3.8 3.7 1.4-3.7 1.3L6 21l-1.4-3.5L1 16.2l3.6-1.4ZM41 7l1.2 3.2 3.3 1.3-3.3 1.2-1.2 3.3-1.3-3.3-3.3-1.2 3.3-1.3Z"/>
      <circle cx="14" cy="5" r="1.2"/><circle cx="40" cy="34" r="1.5"/>
    </g><g class="variant-effect festival-trails" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round">
      <path d="M5 33q-5-7 0-13m34 17q8-2 7-10M10 10q5-5 10-5m14 2 4 3"/>
    </g>`;
}

export const winterFestivalArtwork = {
  'magi-crown': artwork(
    `<path d="M12 32Q8 19 14 14q10-8 20 0 6 5 2 18Z" fill="#715383"/>
    <path d="m5 17 10 5 9-13 9 13 10-5-5 21q-14 10-28 0Z" fill="#c69a4e"/>
    <path d="m8 21 9 6 7-11 7 11 9-6-4 14q-12-5-24 0Z" fill="#eac478"/>
    <path d="M10 36q14-5 28 0v3q-14 8-28 0Z" fill="#a57539"/>`,
    `<path d="m24 10 3 5-3 5-3-5Z" fill="#a65977" stroke="#794657"/>
    <circle cx="7" cy="17" r="2.1" fill="#f4db9b"/><circle cx="41" cy="17" r="2.1" fill="#f4db9b"/>
    <path d="M12 38q12-4 24 0" fill="none" stroke="#efd89c" stroke-width="1.6"/>
    <path d="m14 36 2-1 2 1-2 2Zm16 0 2-1 2 1-2 2Z" fill="#856a9f"/>`,
    28, '#ecd18c', 6,
    '<path class="variant-effect festival-reveal" d="m24 3 2 4 5 1-4 3 1 4-4-2-4 2 1-4-4-3 5-1Z" fill="#ffe5a0" stroke="#a27940"/>'),
  'rosca': artwork(
    '<path fill-rule="evenodd" d="M4 27C4 8 44 8 44 27S4 46 4 27Zm12-4c0 6 16 6 16 0s-16-6-16 0Z" fill="#b8794e"/><path fill-rule="evenodd" d="M7 25C7 10 41 10 41 25S7 40 7 25Zm9-2c0 5 16 5 16 0s-16-5-16 0Z" fill="#d9a369"/>',
    `<path d="m10 22 3-5 5 3-3 4Zm19-7 6 2-1 4-5-2Z" fill="#b85d62"/>
    <path d="m20 16 4-3 3 3-3 3Zm15 9 4-3 2 4-4 2Z" fill="#76884f"/>
    <path d="m8 28 1-1m2 6 1-1m25 1 1-1m2-3 1-1M19 19l1-1m8 0 1-1" stroke="#f3dca5" stroke-width="1.85" stroke-linecap="round"/>`,
    32, '#ecd2a2', 7,
    '<g class="variant-effect festival-reveal" stroke="#836146" stroke-width=".9"><path d="m20 12 1-4 3 2 3-2 1 4Z" fill="#eac063"/><circle cx="24" cy="14" r="2.7" fill="#fff1d2"/><path d="M22 16h4l2 5h-8Z" fill="#a96c81"/></g>'),
  'kings-shoe': artwork(
    `<path d="M22 30h4v16h-4Z" fill="#816342"/>
    <path d="m24 3 5 10 11-2-4 10 9 7-11 3-1 11-9-6-9 6-1-11-11-3 9-7-4-10 11 2Z" fill="#bd8a46"/>
    <path d="m24 7 4 9 8-2-3 8 8 5-10 2-1 9-6-5-6 5-1-9-10-2 8-5-3-8 8 2Z" fill="#f3ce80"/>`,
    `<path d="M24 13v5m-6-2 2 4m10-4-2 4M10 26l5-1m23 1-5-1" stroke="#fff0b3" stroke-width="1.6" stroke-linecap="round"/>
    <path class="magi-star-ribbons" d="M23 37q-8 0-15 6m17-6q8 0 15 6" fill="none" stroke="#a97a9d" stroke-width="2.4" stroke-linecap="round"/>`,
    23, '#efd38c', 6,
    `<circle class="variant-effect festival-reveal" cx="24" cy="23" r="20" fill="none" stroke="#f1d891" stroke-width="1.6"/>
    <g class="variant-effect magi-parade-sweets" stroke="#63474d" stroke-width=".8">
      <path d="m3 13 3 2 3-2v3l3 2-4 1-3-2-3 1 1-3Z" fill="#b8789a"/>
      <path d="m37 12 3 1 2-2 1 3 3 1-2 2-3-1-3 2v-3Z" fill="#ddbb76"/>
      <path d="m7 31 2-2 2 2 3-1-1 3-3 2-3-1-2 1Z" fill="#8faf96"/>
    </g>`),
  'survakar-mask': artwork(
    `<path d="M16 20C6 21 1 11 4 3c2 6 7 8 12 8l5 8M32 20C42 21 47 11 44 3c-2 6-7 8-12 8l-5 8" fill="#d5bc8e"/>
    <path d="m10 30-5 3 3 2-1 6 5-2 1 7 6-3 5 4 5-4 6 3 1-7 5 2-1-6 3-2-5-3" fill="#4a3733"/>
    <path d="m10 17 6-5 8 3 8-3 6 5 3 10-6 1 3 6-7 9-4-3-3 7-3-7-4 3-7-9 3-6-6-1Z" fill="#746454"/>
    <path d="M11 28l5-8 8-3 8 3 5 8-5 9-8 5-8-5Z" fill="#a34e43"/>
    <path d="m11 29 5 2 2 9-8-5Zm26 0-5 2-2 9 8-5Z" fill="#ddd0ae"/>
    <path d="m5 7 3 2m-1 4 5 1m-2 4 5-1m28-10-3 2m1 4-5 1m2 4-5-1" fill="none" stroke="#9e8064"/>
    <path d="m13 34 3 5m19-5-3 5" fill="none" stroke="#b09a76"/>
    <path d="M16 34q8-2 16 0l-3 6-5 2-5-2Z" fill="#412c2b"/>
    <path d="m17 34 3 1 1 4 3-3 3 3 1-4 3-1" fill="#e1c194" stroke="none"/>`,
    `<path d="m24 20-3 10 3 2 3-2Z" fill="#3f3030"/>
    <path d="M7 10q4 2 3 5m31-5q-4 2-3 5M14 23l5-2m10 0 5 2" fill="none" stroke="#e0b56d" stroke-width="2"/>
    <path d="m9 31 8 6m22-6-8 6" stroke="#e4b999" stroke-width="2" stroke-linecap="round"/>
    <path d="M24 15l4 4-4 3-4-3Z" fill="#bac5b9" stroke="#65473f" stroke-width=".8"/>
    <path d="m24 16 2 2-3 2" fill="none" stroke="#f4e3bf" stroke-width=".9"/>
    <path d="m7 33 4 1m-2 4 4 1m1 3 3-2m24-7-4 1m2 4-4 1m-1 3-3-2" stroke="#a98866" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M14 29l4 2m12 0 4-2M14 32l3 2m14 0 3-2" fill="none" stroke="#e1ae78" stroke-width="1.25" stroke-linecap="round"/>`,
    26, '#d89465', 8,
    `<path class="variant-effect festival-reveal" d="M6 28q-4-6 0-12m36 12q4-6 0-12" fill="none" stroke="#ebaf79" stroke-width="1.6" stroke-linecap="round"/>
    <g class="variant-effect surova-embers" fill="#efb368"><path d="m4 34 3-5 1 5-3 2Zm36-5 3-5 1 5-3 2ZM7 18l2-4 1 3-2 3Zm32 2 2-4 1 3-2 2Z"/><circle cx="2" cy="27" r="1"/><circle cx="46" cy="34" r="1"/></g>`, true),
  'surva-bell': artwork(
    `<path d="M13 20 11 12l5 1-1-8 5 2 4-7 4 7 5-2-1 8 5-1-2 8 5 3-4 9 1 7-7-2-2 7-4-5-4 5-2-7-7 2 1-7-4-9Z" fill="#d4c6a9"/>
    <path d="m23 5 2 5-2 6 3-2 2 7-4 3-3-4 1-5-3 2 2-7Z" fill="#68564c" stroke="none"/>
    <path d="m12 18 2 2-3 3 4 1-2 5m23-11-2 2 3 3-4 1 2 5M8 29l4 2-3 3 3 2m28-7-4 2 3 3-3 2" fill="none" stroke="#f6e8cd" stroke-width="1.2"/>
    <path d="m17 9-2 8m4-5-2 8m12-11 3 8m-2-3 4 6M10 24l4 4m20 0 4-4M12 36l4 2m16 0 4-2" fill="none" stroke="#9d8972" stroke-width="1.5"/>
    <path d="m13 24 11-5 11 5-3 10-8 6-8-6Z" fill="#52433f"/>
    <path d="m23 24-4 9 5 1 5-1-4-9Z" fill="#bc604a" stroke="#4b3935"/>
    <path d="m18 35 6 1 6-1-2 5-4-1-4 1Z" fill="#b86a54"/>
    <path d="m13 13 3 1-1 5 3-1-2 7m18-12-3 1 1 5-3-1 2 7M15 31l-4 3 4 1m18-4 4 3-4 1" fill="none" stroke="#f1dfb8" stroke-linecap="round"/>`,
    `<g class="surova-bells"><path d="m11 35-2 5-3 4h11l-2-5-2-4Zm24 0-2 5-2 4h11l-3-4-2-5Z" fill="#b58a54" stroke="#584638"/>
    <path d="M7 44h10m14 0h10" stroke="#e8c486" stroke-width="1.5"/>
    <circle cx="11" cy="45.5" r="1" fill="#805739"/><circle cx="37" cy="45.5" r="1" fill="#805739"/></g>`,
    27, '#e1ba7e', 7,
    '<path class="variant-effect surova-bell-rings" d="M6 38 3 35m3 7H2m40-4 3-3m-3 7h4" fill="none" stroke="#efc68b" stroke-width="1.4" stroke-linecap="round"/>', true),
  'surva-bonfire': artwork(
    `<path d="M19 30C4 27 0 17 4 8q9 3 13 14Q8 10 13 3q8 4 10 19Q20 9 24 0q5 8 2 22 3-16 11-19 4 8-4 19 5-11 12-14 5 11-11 22Z" fill="#625142"/>
    <path d="M5 11q8 6 14 15L14 6q7 8 9 18L24 3q4 9 2 21L35 6q2 8-6 20l13-16q1 10-10 18" fill="#a87d59" stroke="none"/>
    <path d="M6 14l5 5-2 1 5 1 4 5m-2-15 3 7-2-1 4 4m5-13-1 8m10-5-4 8 3-1-5 7m13-11-6 8 3-2-5 6" fill="none" stroke="#e0c397" stroke-width="1.35" stroke-linecap="round"/>
    <path d="m5 17 4 3m-2 2 5 2m2-12 3 4m16-4-3 4m13 1-4 3m2 2-5 2" fill="none" stroke="#3b342e" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M11 29q4-11 13-11t13 11l-4 10-9 6-9-6Z" fill="#8a493b"/>
    <path d="m14 29 10-6 10 6-4 10-6 3-6-3Z" fill="#b76646"/>
    <path d="m14 34-4 7 6-2 1 5 4-4m13-6 4 7-6-2-1 5-4-4" fill="#a34e43"/>
    <path d="m17 37 2 5 5-2 5 2 2-5" fill="#e9c796" stroke="#6f4a38"/>`,
    `<g class="surova-feather-fan" fill="none" stroke-linecap="round">
      <path d="M8 11q6 6 10 12m-5-4-5-1m8 3v-6m24-4q-6 6-10 12m5-4 5-1m-8 3v-6" stroke="#dbc69b" stroke-width="1.6"/>
      <path d="M24 6v11m0-7-2-2m2 5 2-3" stroke="#e1c298" stroke-width="1.4"/>
    </g><path d="m24 19 4 3-4 4-4-4Z" fill="#dcb26e" stroke="#75463c"/>
    <circle cx="14" cy="34" r="1.5" fill="#d8ae6f"/><circle cx="34" cy="34" r="1.5" fill="#d8ae6f"/>`,
    30, '#ecb578', 8,
    '<g class="surova-beak" stroke="#694636" stroke-linejoin="round"><path class="surova-beak-jaw" d="m20 36 7 1-4 6 1-5Z" fill="#a67851"/><path d="M24 29q5 3 5 7l-6 3 1-2-5-1Z" fill="#d4ae70"/></g>', true),
  'sinulog-fan': artwork(
    `<path d="M12 19q12-4 24 0v20q-12 7-24 0Z" fill="#efd5a1"/>
    <path d="M12 21q5 5 10 0 8 5 14-1v-1q-12 4-24 0Z" fill="#fff0cb"/>
    <path d="M7 36q17 7 34 0l-4 6q-13 6-26 0Z" fill="#a85d55"/>
    <path d="m14 40 3 2 3-1 4 2 4-2 3 1 3-2" fill="none" stroke="#ebba77"/>`,
    `<path d="M24 20v-3" stroke="#533f33" stroke-width="1.5"/>
    <g class="sinulog-candle-flame">
      <path d="M24 18q-8-2-4-8l5-8q0 5 3 8 4 6-4 8Z" fill="#dc9353" stroke="#9e6345"/>
      <path d="M24 17q-4-1-2-4l2-4q0 3 2 4 2 3-2 4Z" fill="#fbe4a0"/>
    </g>`,
    27, '#efbc85', 7,
    '<path class="variant-effect sinulog-candle-glow" d="M13 14h-3m5-6-3-2m22 8h4m-6-6 3-2M24 3V1" fill="none" stroke="#f2bc70" stroke-width="1.7" stroke-linecap="round"/>'),
  'sinulog-drum': artwork(
    '<path d="m7 15 4 24q13 6 26 0l4-24Z" fill="#98525d"/><ellipse cx="24" cy="15" rx="17" ry="7" fill="#ddba89"/><path d="m9 21 5 16 5-14 5 15 5-15 5 14 5-16M11 39q13 4 26 0" fill="none" stroke="#efc787"/>',
    `<g class="sinulog-drumsticks"><path d="m12 12 11-8m12 8-10-8" stroke="#64402f" stroke-width="3.3" stroke-linecap="round"/>
    <path d="m12 12 11-8m12 8-10-8" stroke="#e5c48f" stroke-width="1.5" stroke-linecap="round"/></g>
    <path d="M11 37q13 5 26 0" fill="none" stroke="#936748" stroke-width="1.7"/>`,
    28, '#cfa775', 6,
    '<g class="variant-effect sinulog-drum-rhythm" fill="none" stroke="#eec78f" stroke-width="1.7" stroke-linecap="round"><path d="M4 13 1 11m6-2L5 5m36 8 6-2m-6-2 2-4"/></g>'),
  'sinulog-headdress': artwork(
    `<path d="M20 24Q7 24 1 15q8-2 17 4Q6 10 8 4q9 2 14 14Q18 7 24 1q6 6 3 17Q31 6 40 4q2 6-10 15 9-6 17-4-6 9-19 9Z" fill="#426d72"/>
    <path d="M19 25C9 24 4 14 4 9q10 3 16 13C14 14 13 8 16 4q6 4 8 15C24 10 28 5 31 3q4 6-2 17 7-14 15-12 1 11-14 19Z" fill="#bb5e79"/>
    <path d="M6 12q3 8 13 12m-2-16 5 12M30 7q-4 6-5 15m17-12q-3 9-12 15" fill="none" stroke="#f0ae72" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M9 26q15-13 30 0l-4 12q-11 8-22 0Z" fill="#a76b60"/>
    <path d="M9 26q15-13 30 0l-3 2q-12-8-24 0Z" fill="#efcb83"/>`,
    `<path d="m24 16 4 4-4 4-4-4Z" fill="#ebcb8a" stroke="#815449"/>
    <g class="sinulog-beads" fill="#f0c47e" stroke="#79525a" stroke-width=".6">
      <path d="M12 25q-1 12-5 15m29-15q1 12 5 15" fill="none" stroke="#e7b767" stroke-width="1.3"/>
      <circle cx="10.6" cy="31" r="1.6"/><circle cx="9.3" cy="35.5" r="1.6"/><circle cx="7" cy="40" r="1.6"/>
      <circle cx="37.4" cy="31" r="1.6"/><circle cx="38.7" cy="35.5" r="1.6"/><circle cx="41" cy="40" r="1.6"/>
    </g>`,
    29, '#afcbc1', 7,
    '<path class="variant-effect sinulog-ribbon-sweep" d="M10 30Q4 29 2 21m7 12Q4 35 1 33m37-3q6-1 8-9m-7 12q5 2 8 0" fill="none" stroke="#e7ad69" stroke-width="2" stroke-linecap="round"/>'),
  'red-envelope': artwork(
    '<rect x="10" y="12" width="28" height="31" rx="3" fill="#ae453e"/><path d="m11 14 13 10 13-10v9l-13 5-13-5Z" fill="#cf6653"/><path d="M13 22v13q4 0 4 5h14q0-5 4-5V22" stroke="#e1b572" fill="none"/>',
    `<circle cx="24" cy="19" r="4.6" fill="#dfb870" stroke="#854f45"/><rect x="22.6" y="17.6" width="2.8" height="2.8" fill="#a75b4b"/>
    <path d="m14 36 3 3-3 2m20-5-3 3 3 2" stroke="#e2b977" stroke-width="1.5" fill="none"/>
    <path class="red-envelope-flap" d="m11 14 13 10 13-10" stroke="#f2cd84" stroke-width="1.4" fill="none"/>`,
    32, '#debb77', 6,
    '<g class="variant-effect lunar-envelope-coin"><circle cx="24" cy="12" r="6" fill="#eac573" stroke="#956643"/><path d="M22.4 10.4h3.2v3.2h-3.2Z" fill="#965a40"/></g>'),
  'lunar-lion': artwork(
    `<path d="M7 19Q0 10 5 6q7-2 12 8l3-4 4-6 4 6 3 4q5-10 12-8 5 4-2 13l4 7-3 5 2 4-6 3-3 6-6-1-5 4-5-4-6 1-3-6-6-3 2-4-3-5Z" fill="#ba594b"/>
    <path d="M8 22q4-7 11-5l5 5 5-5q7-2 11 5l-3 5 1 8-7 3-7-2-7 2-7-3 1-8Z" fill="#e2c482"/>
    <path d="M12 34q5-7 12-3 7-4 12 3l-4 7H16Z" fill="#e9ddbb"/>
    <path d="M15 37q9-4 18 0v3H15Z" fill="#673b38"/>
    <g class="lunar-lion-jaw"><path d="M15 37q9 4 18 0l-2 5q-7 4-14 0Z" fill="#bd6451"/><path d="M19 41q5 2 10 0" fill="none" stroke="#f0cb8b"/></g>`,
    `<circle cx="24" cy="14" r="4" fill="#b9d1c2" stroke="#d99a54" stroke-width="1.4"/>
    <path d="M21 31q3-2 6 0l-3 3Z" fill="#944841"/><path d="M10 23q5-4 10-1m8 0q5-3 10 1" fill="none" stroke="#69816b" stroke-width="2.4"/>
    <path d="M5 25q-3 3 0 5m1 3q-2 4 2 6m35-14q3 3 0 5m-1 3q2 4-2 6" fill="none" stroke="#f1dcb3" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M7 22q3-5 8-4l-1 2 5-1-1 2 4 .5M41 22q-3-5-8-4l1 2-5-1 1 2-4 .5" fill="none" stroke="#f4e2bc" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M6 13q3-5 7 2m22 0q4-7 7-2M19 11l5-6 5 6" fill="none" stroke="#e9b86c" stroke-width="1.6" stroke-linecap="round"/>`,
    27, '#e8c77a', 8,
    '<g class="variant-effect lunar-lion-envelope"><rect x="20" y="35" width="8" height="10" rx="1" fill="#b7463e" stroke="#743e36"/><path d="m20 36 4 3 4-3" fill="none" stroke="#efcc82"/></g>'),
  'mandarin': artwork(
    '<path d="M7 26q0-13 17-13t17 13q0 17-17 17T7 26Z" fill="#d3904e"/><path d="M12 25q1-6 6-8m16 14q-1 6-5 7m-17-4h.1m3 2h.1m18-16h.1m3 2h.1" fill="none" stroke="#f2bc77" stroke-width="1.6" stroke-linecap="round"/>',
    '<path d="M23 14Q13 5 7 10q3 7 16 4Zm1 0q6-11 13-10-1 8-13 10Z" fill="#84946a" stroke="#586645"/><path d="M24 15V8" stroke="#6d6946" stroke-width="1.5"/>',
    27, '#e4b773', 7,
    `<g class="variant-effect festival-reveal">
      <path d="M32 10q0-6 7-6t7 6q0 7-7 7t-7-7Z" fill="#e1a15a" stroke="#986444"/>
      <path d="M39 5q0-5 5-4-1 4-5 4Z" fill="#84946a" stroke="#586645" stroke-width=".7"/>
      <path d="M35 10q0-3 3-4" fill="none" stroke="#f4c888" stroke-linecap="round"/>
    </g><g class="variant-effect mandarin-pair" stroke="#986444" stroke-width="1.2">
      <circle cx="10" cy="13" r="6" fill="#e1a15a"/><circle cx="38" cy="13" r="6" fill="#e1a15a"/>
      <path d="M10 8q-5-2-4-5 4 0 4 5Zm28 0q5-2 4-5-4 0-4 5Z" fill="#84946a" stroke="#586645"/>
      <path d="M8 11h.1m28 0h.1" stroke="#f4c888" stroke-width="2" stroke-linecap="round"/>
    </g>`),
};
