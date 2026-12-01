// Small, softly shaded companions share the pumpkin's hand-drawn outlines and lively eyes.
const eyes=(y=25)=>`<g class="seasonal-variant__eyes"><path d="M12 ${y}q5-7 10 0-5 6-10 0Zm14 0q5-7 10 0-5 6-10 0Z" fill="#fffdf7" stroke="#5e4936" stroke-width="1.1"/><g class="seasonal-variant__pupils"><ellipse cx="17" cy="${y}" rx="1.5" ry="2.5" fill="#302a27"/><ellipse cx="31" cy="${y}" rx="1.5" ry="2.5" fill="#302a27"/></g></g>`;
const smile='<path d="M20 34q4 3 8 0" fill="none" stroke="#634234" stroke-width="1.5" stroke-linecap="round"/>';
const sparkles=`<g class="variant-effect autumn-sparkles" fill="#efd49a"><path d="m8 7 1 3 3 1-3 1-1 3-1-3-3-1 3-1Zm31 4 1 3 3 1-3 1-1 3-1-3-3-1 3-1Zm-2 25 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/></g>`;
const steam=`<g class="variant-effect autumn-steam" fill="none" stroke="#ded5c4" stroke-width="1.4" stroke-linecap="round"><path d="M16 12q-5-4 0-8t0-6"/><path d="M25 10q5-4 0-8t0-6"/><path d="M33 12q-5-4 0-8t0-6"/></g>`;
const leaves=`<g class="variant-effect autumn-leaves" stroke="#78523b" stroke-width=".7"><path d="M4 8q9-2 7 7-8 0-7-7Z" fill="#bd8452"/><path d="M39 4q-8 2-5 9 8-2 5-9Z" fill="#cda35a"/><path d="M41 25q-7-2-7 6 8 1 7-6Z" fill="#8b9b62"/></g>`;
const turkey=`<g class="variant-main"><g class="turkey-tail" stroke="#765136" stroke-width="1.1"><path d="M24 33C-3 28-2 7 8 12Q1-2 15 7q2-16 9-2 8-14 11 2 13-8 5 6 16-4 4 13Z" fill="#a66c42"/><path d="M24 31 9 14m15 17L16 9m8 22V7m0 24 9-22m-9 22 16-16" stroke="#d0a163" stroke-width="2.5" stroke-linecap="round"/></g><path d="M11 27q0-15 13-15t13 15q-1 16-13 16T11 27Z" fill="#a67b53" stroke="#674b35" stroke-width="1.3"/><path d="M14 23q0-7 7-9m13 17-3 7" fill="none" stroke="#d8b181" stroke-width="1.2" stroke-linecap="round"/>${eyes(24)}<path class="turkey-wattle" d="M25 31q7 2 3 9-5-1-3-9" fill="#ae6255" stroke="#704337"/><path class="turkey-beak" d="m20 29 9 1-5 5Z" fill="#dbb366" stroke="#8a633d"/><path d="m17 42-3 3m16-3 3 3" stroke="#aa824e" stroke-width="1.5"/></g>${leaves}`;
const acorn=`<g class="variant-main"><g class="variant-effect acorn-sprout" stroke="#587448" stroke-width="1.1"><path d="M25 15V1"/><path d="M25 7Q11 9 15 1q8-1 10 6m0-2q11-9 12-1-4 7-12 1" fill="#93a56b"/></g><path d="M10 19q0 20 14 25 14-5 14-25Z" fill="#ba8e59" stroke="#795637" stroke-width="1.3"/><path d="M14 23q0 11 7 15m13-15q0 9-4 14" fill="none" stroke="#d9b67d" stroke-width="1.1"/><g class="acorn-cap"><path d="M9 19Q7 7 24 7t15 12q-15 7-30 0Z" fill="#826649" stroke="#574532" stroke-width="1.3"/><path d="m13 13 5 6 6-8 7 8 5-5m-24 3 7-6 9 9 6-9" fill="none" stroke="#ad8d64" stroke-width=".8"/><path d="M24 7q-2-5 3-6" fill="none" stroke="#715438" stroke-width="2.5" stroke-linecap="round"/></g>${eyes(27)}${smile}</g>${leaves}`;
const pie=`<g class="variant-main"><path d="m7 23 4 17q13 7 26 0l4-17" fill="#a67f5a" stroke="#73523b" stroke-width="1.2"/><path d="m13 28 3 12m8-11v14m11-15-3 12" stroke="#d0ac80" stroke-width="1"/><ellipse cx="24" cy="23" rx="18" ry="11" fill="#b77848" stroke="#765135" stroke-width="1.3"/><path class="pie-crust" d="M7 22q-4-7 2-8 1-6 7-3 4-7 8-2 7-5 10 1 7-2 7 5 6 2 0 8-1-4-5-3-3-6-7-2-4-5-8-1-5-4-8 1-6-2-6 4Z" fill="#d5b074" stroke="#8e663e" stroke-width="1"/>${eyes(27)}<path d="M20 35q4 3 8 0" fill="none" stroke="#674234" stroke-width="1.4"/><g class="pie-berries" fill="#8f5962" stroke="#624347" stroke-width=".8"><circle cx="19" cy="15" r="2.6"/><circle cx="25" cy="14" r="2.6"/><circle cx="23" cy="18" r="2.6"/></g></g>${steam}${sparkles}`;
const nicholas=`<g class="variant-main"><path d="M43 40V15c0-6-8-7-8-2 0 2 2 3 3 2" fill="none" stroke="#d4ae69" stroke-width="2.1" stroke-linecap="round"/><path d="M10 26q-4 13 5 17l9 4 10-5q8-5 4-16Z" fill="#d9d4c1" stroke="#8c8070" stroke-width="1.2"/><path d="M12 18q12-9 24 0v12q-2 9-12 10-10-1-12-10Z" fill="#cba182" stroke="#805b47" stroke-width="1.1"/><path d="M10 34q7-6 14 0 7-6 14 0-6 9-14 3-8 6-14-3Z" fill="#e5deca" stroke="#a2967e" stroke-width=".8"/>${eyes(25)}<path d="M22 37h4" stroke="#87574d" stroke-width="1.5"/><g class="nicholas-mitre"><path d="M12 19 13 6 24 0l11 6 1 13q-12-3-24 0Z" fill="#a75d55" stroke="#6b4039" stroke-width="1.2"/><path d="M24 2v14m-6-7h12M13 17q11-4 22 0" fill="none" stroke="#d7ba77" stroke-width="2"/><path d="m16 6 5-3" stroke="#cb8c76" stroke-width="1"/></g><g class="variant-effect nicholas-bell"><path d="M38 27q6-1 6 7l2 3H34l2-3q0-6 2-7" fill="#d2b571" stroke="#806037"/><circle cx="40" cy="39" r="1.6" fill="#af834e"/></g></g>${sparkles}`;
const gift=`<g class="variant-main"><path d="M9 20h30v22q-15 6-30 0Z" fill="#a76158" stroke="#6b4439" stroke-width="1.3"/><path d="M22 21h5v24h-5Z" fill="#d3b176"/><path d="M12 25v14m24-14v14" stroke="#cf8e79" stroke-width="1"/><g class="gift-lid"><path d="M6 16q18-5 36 0v7q-18 3-36 0Z" fill="#b67560" stroke="#6b4439" stroke-width="1.2"/><path d="M21 14h7v10h-7Z" fill="#d9bd83"/><g class="gift-bow" fill="none" stroke="#d9bd83" stroke-width="2.8"><path d="M24 14C1 16 10-4 24 14 38-4 47 16 24 14Z"/></g></g>${eyes(29)}<path d="M20 37q4 3 8 0" fill="none" stroke="#633f36" stroke-width="1.4"/><g class="gift-ribbon">
  <path d="M27 21q10 3 8 9" fill="none" stroke="#ecd29a" stroke-width="1.5"/>
  <path d="m34 27 9 2-1 10-10-2Z" fill="#ead4a6" stroke="#865d43"/>
  <path d="m35 31 5 1m-5 2 4 1" stroke="#986e55" stroke-linecap="round"/>
</g></g>${sparkles}`;
const boot=`<g class="variant-main">
  <g class="boot-candy">
    <path d="M19 23 25 8l8 3-9 13Z" fill="#c9784d" stroke="#804d39"/>
    <path d="m27 9-2-6 4 3 2-6 2 7 6-2-6 7" fill="#7e936b" stroke="#4e654e"/>
    <path d="m26 13 3 1m-6 3 2 1" stroke="#e4a96b" stroke-linecap="round"/>
  </g>
  <g class="variant-effect boot-cookie">
    <circle cx="37" cy="17" r="6" fill="#c2934d" stroke="#805b3b"/>
    <circle cx="37" cy="17" r="4" fill="none" stroke="#eed096" stroke-width=".8"/>
    <path d="m37 14 .9 2 2.1.2-1.6 1.4.4 2.1-1.8-1-1.8 1 .4-2.1-1.6-1.4 2.1-.2Z" fill="#f3d9a0"/>
  </g>
  <path d="M5 33q4-7 13-9 4-2 9-10h8l2 11 6 6 1 8q-8 7-25 5-15-1-15-7Z" fill="#c2955e" stroke="#67472e" stroke-width="1.4"/>
  <path d="M25 19q5-7 12-4l1 7-9 3Z" fill="#624735" stroke="#765139"/>
  <path d="m23 24 6 3m-9-1 6 3m-9-2 5 3" fill="none" stroke="#efcc93" stroke-width="1.3" stroke-linecap="round"/>
  <path d="M4 35q12 11 39 1v5q-18 7-37 0Z" fill="#94613f"/>
  <path d="M8 32q6-4 11-4m15-3 5 6" fill="none" stroke="#e5b981" stroke-width="1.3"/>
  ${eyes(31)}<path d="M20 38q4 3 8 0" fill="none" stroke="#694238" stroke-width="1.3"/>
</g>${steam}`;
const flame=(x,y)=>`<g class="autumn-flame" style="transform-origin:${x}px ${y}px"><path d="M${x} ${y}q-8-3-3-10l3-6q-1 6 3 9 6 5-3 7Z" fill="#df9c50" stroke="#a46a36" stroke-width=".7"/><path d="M${x} ${y-1}q-4-2 0-7 4 6 0 7" fill="#f4deb0"/></g>`;
const luciaStarBoy = `<g class="variant-main">
  <path d="M12 41q2-9 12-9t12 9l2 5H10Z" fill="#e1ddc8" stroke="#857a69" stroke-width="1.2"/>
  <path d="M16 40q8 3 16 0M18 42l-1 4m13-4 1 4" fill="none" stroke="#baa993" stroke-width="1" stroke-linecap="round"/>
  <path d="M13 25q0-13 11-13t11 13v5q-1 9-11 9t-11-9Z" fill="#cea686" stroke="#765744" stroke-width="1.2"/>
  <path d="M11 22 24 2l13 20q-13-3-26 0Z" fill="#f2e7cb" stroke="#8f826b" stroke-width="1.2"/>
  <path d="m24 8 1.2 3.3 3.5.2-2.7 2.2.9 3.4-2.9-1.9-2.9 1.9.9-3.4-2.7-2.2 3.5-.2Z" fill="#c6a05d"/>
  <path d="M13 22h22m-13 18 2 3 2-3" fill="none" stroke="#a79981" stroke-width="1.2"/>
  ${eyes(28)}${smile}
  <g class="lucia-star-wand">
    <path d="M38 43V26" stroke="#966f42" stroke-width="1.8" stroke-linecap="round"/>
    <path d="m38 20 1.8 3.8 4.2.6-3 3 .7 4.1-3.7-2-3.7 2 .7-4.1-3-3 4.2-.6Z" fill="#e9c779" stroke="#9a7445" stroke-width=".9"/>
  </g>
</g>${sparkles}`;
const bun=`<g class="variant-main"><path d="M9 22C-2 2 27-2 30 11 33 23 12 26 15 36 19 48 45 43 40 28q-1-7-8-9" fill="#cba05d" stroke="#84613c" stroke-width="1.4"/><path class="bun-coil" d="M12 15q-7-9 6-9 13 1 8 10-3 4-10 4m18 10q7 10-7 10-12 0-8-9 2-4 9-5" fill="none" stroke="#efcd8d" stroke-width="2.2" stroke-linecap="round"/><path d="M11 18q7 4 18 0l9 7q-1 11-14 12-13 0-13-10Z" fill="#d4b070" stroke="#a47b49" stroke-width=".8"/>${eyes(26)}${smile}<ellipse cx="16" cy="12" rx="2.4" ry="3" fill="#765344"/><ellipse cx="32" cy="35" rx="2.2" ry="2.8" fill="#765344"/></g>${steam}${sparkles}`;
const crown=`<g class="variant-main"><path d="M8 26q16-8 32 0l-2 13q-14 7-28 0Z" fill="#82916a" stroke="#4e634b" stroke-width="1.3"/><path d="M8 30q6-10 13-6l-4 5 6-1-3 6-8 1Zm32 0q-6-10-13-6l4 5-6-1 3 6 8 1Z" fill="#a3a976" stroke="#61714e"/>
<path d="m9 31 10-4m20 4-10-4" fill="none" stroke="#bbc491"/><g class="crown-candles" fill="#e6dcc1" stroke="#9a8c70" stroke-width=".8"><path d="M8 16h5v12H8Zm13-4h6v16h-6Zm14 4h5v12h-5Z"/></g><g class="crown-fire">${flame(10.5,15)}${flame(24,11)}${flame(37.5,15)}</g><path d="M12 29q12-5 24 0v8q-12 8-24 0Z" fill="#b6a276" stroke="#70613f"/>${eyes(32)}<path d="M21 39q3 2 6 0" fill="none" stroke="#67543e" stroke-width="1.3"/>
<path d="M6 38q3 3 10 2m26-2q-3 3-10 2" fill="none" stroke="#779568" stroke-width="1.5" stroke-linecap="round"/>
<g fill="#a45151" stroke="#704347" stroke-width=".6"><circle cx="8" cy="32" r="2"/><circle cx="11" cy="35" r="1.5"/><circle cx="40" cy="33" r="2"/><circle cx="37" cy="36" r="1.5"/></g></g>${sparkles}`;
export const lateAutumnArtwork={turkey,acorn,'harvest-pie':pie,nicholas,'ribbon-gift':gift,'treat-boot':boot,'lucia-candle':luciaStarBoy,'saffron-bun':bun,'candle-crown':crown};
