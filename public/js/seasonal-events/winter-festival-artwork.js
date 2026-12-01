// Each festival companion has an original silhouette, moving detail, and face.
function face(y, spacing = 7) {
  const left = 24 - spacing, right = 24 + spacing;
  return `<g class="seasonal-variant__eyes">
    <path d="M${left - 4} ${y}q4-6 8 0-4 5-8 0Zm${right - left} 0q4-6 8 0-4 5-8 0Z" fill="#fffdf7" stroke="#48352d" stroke-width="1"/>
    <g class="seasonal-variant__pupils" fill="#312621">
      <ellipse cx="${left}" cy="${y}" rx="1.25" ry="2"/>
      <ellipse cx="${right}" cy="${y}" rx="1.25" ry="2"/>
    </g>
  </g><path d="M21 ${y + 6}q3 2.5 6 0" fill="none" stroke="#58382d" stroke-width="1.35" stroke-linecap="round"/>`;
}

function artwork(shape, detail, eyeHeight, color, spacing) {
  return `<g class="variant-main"><g stroke="#514037" stroke-linejoin="round" stroke-width="1.35">${shape}</g>
    <g class="festival-detail">${detail}</g>${face(eyeHeight, spacing)}</g>
    <g class="variant-effect festival-stars" fill="${color}">
      <path d="m6 11 1.4 3.8 3.7 1.4-3.7 1.3L6 21l-1.4-3.5L1 16.2l3.6-1.4ZM41 7l1.2 3.2 3.3 1.3-3.3 1.2-1.2 3.3-1.3-3.3-3.3-1.2 3.3-1.3Z"/>
      <circle cx="14" cy="5" r="1.2"/><circle cx="40" cy="34" r="1.5"/>
    </g><g class="variant-effect festival-trails" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round">
      <path d="M5 33q-5-7 0-13m34 17q8-2 7-10M10 10q5-5 10-5m14 2 4 3"/>
    </g>`;
}

export const winterFestivalArtwork = {
  'magi-crown': artwork(
    '<path d="m7 16 9 8 8-14 8 14 9-8-4 21q-13 9-26 0Z" fill="#cfaa64"/><path d="M11 33q13-5 26 0v5q-13 8-26 0Z" fill="#e1c38a"/>',
    '<path d="m24 13 3 5-3 5-3-5Z" fill="#a45865" stroke="#784b53"/><circle cx="8" cy="15" r="2" fill="#f3d996"/><circle cx="40" cy="15" r="2" fill="#f3d996"/>',
    28, '#ecd18c', 6),
  'rosca': artwork(
    '<path fill-rule="evenodd" d="M4 27C4 8 44 8 44 27S4 46 4 27Zm12-4c0 6 16 6 16 0s-16-6-16 0Z" fill="#b8794e"/><path fill-rule="evenodd" d="M7 25C7 10 41 10 41 25S7 40 7 25Zm9-2c0 5 16 5 16 0s-16-5-16 0Z" fill="#d9a369"/>',
    '<path d="m12 18 2-3 4 2-2 3Zm17-3 5 1-1 3-5-1Z" fill="#ae5d62"/><path d="m21 15 3-2 2 3-3 2Zm14 9 3-2 2 3-3 2Z" fill="#708355"/>',
    32, '#ecd2a2', 7),
  'kings-shoe': artwork(
    '<path d="M9 10h14l2 15 11 3q8 2 7 8v5H7l1-12Z" fill="#7e6a98"/><path d="M7 36q17 4 36 0v6H7Z" fill="#53465e"/>',
    '<path d="M10 17h13m-13 5 13 1" stroke="#d7bb79" stroke-width="2.2" stroke-linecap="round"/><path d="M9 11v-4h5v4" fill="none" stroke="#d7bb79" stroke-width="1.6"/>',
    30, '#d6bc8d', 6),
  'survakar-mask': artwork(
    '<path d="M12 19 5 14 4 5l8 5 4-6 7 7 8-7 4 6 8-5-1 9-7 5 4 8-5 12-10 5-10-5-5-12Z" fill="#aa7757"/><path d="m12 22 12-9 12 9-3 16-9 5-9-5Z" fill="#c29470"/><path d="m10 22 6-2m16 0 6 2m-23 13 2 5m14-5-2 5" stroke="#775141"/>',
    '<path d="m13 13 3-5 4 5m8 0 4-5 3 5" stroke="#e1ba76" stroke-width="1.7" fill="none"/><circle cx="24" cy="21" r="2" fill="#883e44"/>',
    28, '#d89465', 7),
  'surva-bell': artwork(
    '<path d="M18 10q0-5 6-5t6 5v4H18Z" fill="#a16f4b"/><path d="M24 13q10 0 12 11 1 7 6 11-2 5-18 5T6 35q5-4 6-11 2-11 12-11Z" fill="#bc8a5d"/><path d="M7 35q17-6 34 0" fill="none" stroke="#edd19a"/>',
    '<path d="M22 40h4l1 3q-3 4-6 0Z" fill="#e3b976" stroke="#644937"/>',
    26, '#e1ba7e', 7),
  'surva-bonfire': artwork(
    '<path d="m8 38 29-8 3 6-29 8Zm0-4 4-5 27 9-3 6Z" fill="#86604c"/><path d="M12 28q-1-8 7-13 4-3 4-11 11 7 10 17l4-4q7 13-5 19-16 7-20-8Z" fill="#c57448"/><path d="M18 28q0-5 6-10 1 5 5 7 5 7-4 10-7 1-7-7Z" fill="#e9b377"/>',
    '<path d="m15 12 1-4m20 5 2-3m-9-3 1-3" stroke="#eab672" stroke-width="1.6" stroke-linecap="round"/>',
    25, '#ecb578', 5),
  'sinulog-fan': artwork(
    '<path d="M24 39C16 39 5 29 4 16q10-12 20-12t20 12q-1 18-20 23Z" fill="#ab697b"/><path d="M24 39 10 12m14 27L18 6m6 33 6-33m-6 33 14-27" stroke="#dca573" fill="none"/><path d="M23 39h3v6h-3Z" fill="#936748"/>',
    '<path d="M5 17Q24-3 43 17" fill="none" stroke="#e7bc85" stroke-width="2.2"/><path d="M15 20q9-5 18 0" fill="none" stroke="#d594a1"/>',
    26, '#efbc85', 7),
  'sinulog-drum': artwork(
    '<path d="m7 15 4 24q13 6 26 0l4-24Z" fill="#a36653"/><ellipse cx="24" cy="15" rx="17" ry="7" fill="#ddba89"/><path d="m10 22 5 14 6-13m6 0 6 13 5-14M11 39q13 4 26 0" fill="none" stroke="#dfae75"/>',
    '<path d="m27 11 11-8m-9 10 13-4" stroke="#e5c48f" stroke-width="2" stroke-linecap="round"/>',
    28, '#cfa775', 6),
  'sinulog-headdress': artwork(
    '<path d="M15 24Q4 19 7 6q8 4 12 13Q18 7 24 3q6 4 5 16 4-9 12-13 3 13-8 18Z" fill="#77948c"/><path d="M11 23q13-11 26 0l-2 13q-11 9-22 0Z" fill="#b77c63"/><path d="M11 23q13-7 26 0" stroke="#efc986" fill="none"/>',
    '<path d="m8 9 7 11m9-14v13m16-10-7 11" fill="none" stroke="#b8b476" stroke-width="1.5"/><path d="m24 17 2 3-2 3-2-3Z" fill="#dbb375"/>',
    29, '#afcbc1', 7),
  'red-envelope': artwork(
    '<rect x="10" y="12" width="28" height="31" rx="3" fill="#a85554"/><path d="m11 14 13 10 13-10v9l-13 5-13-5Z" fill="#c8776b"/><path d="M13 16v23m22-23v23" stroke="#d4ab70" fill="none"/>',
    '<circle cx="24" cy="20" r="4" fill="#d6af72" stroke="#865846"/><path d="M24 18v4m-2-2h4" stroke="#9e684c"/>',
    32, '#debb77', 6),
  'lunar-lion': artwork(
    '<path d="M8 16q-7-7-3-10 8-2 11 8 8-5 16 0Q35 4 43 6q4 3-3 10 5 7 2 15-3 10-18 11-15-1-18-11-3-8 2-15Z" fill="#b57061"/><path d="M9 27q6-10 15-4 9-6 15 4l-3 8q-12 8-24 0Z" fill="#e0c493"/><path d="M17 37q7 5 14 0" fill="none" stroke="#7d5847" stroke-width="2"/>',
    '<path d="m24 8 3 4-3 4-3-4Z" fill="#e9c77c" stroke="#805244"/><path d="M17 20q3-3 5-2m4 0q2-1 5 2" fill="none" stroke="#e8c68b" stroke-width="2"/>',
    28, '#e8c77a', 8),
  'mandarin': artwork(
    '<path d="M7 26q0-13 17-13t17 13q0 17-17 17T7 26Z" fill="#cb8a50"/><path d="M12 25q1-6 6-8m16 14q-1 6-5 7" fill="none" stroke="#edba76"/>',
    '<path d="M23 14Q13 5 7 10q3 7 16 4Zm1 0q6-11 13-10-1 8-13 10Z" fill="#84946a" stroke="#586645"/><path d="M24 15V8" stroke="#6d6946" stroke-width="1.5"/>',
    27, '#e4b773', 7),
};
