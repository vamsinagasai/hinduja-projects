// The drawings: three rooms on a 720 by 520 plan, one desk in three states, and
// a small building for each space. Shapes only, no data from the server.

const INK = '#17171c';
const frame = (size, body, extra = '') =>
  `<svg viewBox="0 0 ${size}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;

const smile = (x, y, size = 1) =>
  `<g transform="translate(${x} ${y}) scale(${size})"><path d="M-7-4v3M7-4v3" stroke-width="3"/><path d="M-5 4q5 5 10 0"/></g>`;
const sleepy = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-10-2q3 3 6 0M4-2q3 3 6 0M-2 5h4"/></g>`;

const plant = (x, y, pot = '#ff9ec9') => `<g transform="translate(${x} ${y})">
  <path d="M0 0C-6-22-26-26-30-46-10-46 0-30 0 0zM0 0C6-22 26-26 30-46 10-46 0-30 0 0z" fill="#9be0c4"/>
  <path d="M0 0C-12-24-10-48 0-66 10-48 12-24 0 0z" fill="#cdf3e6"/>
  <path d="M-19 0h38l-5 32h-28z" fill="${pot}"/>${smile(0, 15, 0.8)}</g>`;

const stool = (x, y, fill) => `<circle cx="${x}" cy="${y}" r="15" fill="${fill}"/>`;

const lamp = (x, length, fill) =>
  `<path d="M${x} 0v${length}"/><path d="M${x - 22} ${length + 20}q0-20 22-20t22 20z" fill="${fill}"/><path d="M${x - 6} ${length + 20}q6 9 12 0" fill="#fff"/>`;

const clock = (x, y) => `<circle cx="${x}" cy="${y}" r="21" fill="#fff"/><path d="M${x} ${y - 12}v12l8 5"/>`;

const floorBoards = `<path d="M160 252h46M394 256h60M660 256h40M22 256h34M270 502h60M380 508h64M24 502h30M676 380h26" stroke-opacity=".2"/>`;

const room = (wall, floor, body) => frame('720 520', `
  <path d="M0 0h720v120H0z" fill="${wall}" stroke="none"/>
  <path d="M0 120h720v400H0z" fill="${floor}" stroke="none"/>
  <path d="M0 120h720"/>${floorBoards}${body}`, 'class="room" preserveAspectRatio="none"');

const treeWindow = (x) => `<rect x="${x}" y="20" width="190" height="82" rx="6" fill="#d9effb"/>
  <path d="M${x + 60} 102V72" stroke-width="7"/>
  <path d="M${x + 26} 74a18 18 0 0 1 8-32 28 28 0 0 1 52 0 18 18 0 0 1 8 32z" fill="#9be0c4"/>${smile(x + 60, 56, 0.9)}
  <circle cx="${x + 152}" cy="46" r="11" fill="#ffe08a"/>
  <path d="M${x + 112} 20v82M${x - 6} 102h202"/>`;

const seaWindow = `<rect x="40" y="20" width="420" height="82" rx="6" fill="#fff"/>
  <path d="M40 72q18-12 35 0t35 0 35 0 35 0 35 0 35 0 35 0 35 0 35 0 35 0 35 0 35 0V96q0 6-6 6H46q-6 0-6-6z" fill="#a9dcf5"/>
  <path d="M196 62h88l-16 24h-56z" fill="#ffdcef"/><path d="M218 62l22-34 22 34z" fill="#fff"/>${smile(240, 73, 0.8)}
  <circle cx="394" cy="44" r="12" fill="#ffe08a"/><path d="M96 42q7-7 13 0 6-7 13 0M150 20v82M330 20v82M34 102h432"/>`;

const skylight = (x) => `<path d="M${x + 14} 22h86l-14 76h-86z" fill="#d9effb"/><path d="M${x + 57} 22l-14 76M${x + 7} 60h86"/>`;

const book = (x, bottom, width, height, fill) => `<rect x="${x}" y="${bottom - height}" width="${width}" height="${height}" rx="2" fill="${fill}"/>`;
const bookcase = `<rect x="44" y="18" width="190" height="196" rx="6" fill="#ffd3b8"/>
  <path d="M54 28h170v48H54zM54 86h170v52H54zM54 148h170v54H54z" fill="#fff"/>
  ${book(60, 76, 14, 38, '#8f86f0')}${book(74, 76, 11, 32, '#ffe08a')}${book(85, 76, 16, 41, '#9be0c4')}${book(150, 76, 13, 36, '#ff9ec9')}${book(163, 76, 13, 40, '#d9effb')}
  ${book(62, 138, 13, 42, '#ff9ec9')}${book(75, 138, 30, 38, '#e3e1ff')}${smile(90, 118, 0.7)}${book(105, 138, 12, 32, '#9be0c4')}${book(196, 138, 12, 42, '#ffe08a')}${book(208, 138, 11, 34, '#8f86f0')}
  ${book(60, 202, 16, 40, '#d9effb')}${book(76, 202, 12, 44, '#ffe08a')}${book(148, 202, 15, 38, '#8f86f0')}${book(163, 202, 12, 43, '#ffdcef')}${book(204, 202, 14, 40, '#9be0c4')}
  <path d="M158 226l24-206M196 226l14-206M161 196h38M165 164h36M169 132h35M172 100h34M176 68h32M180 38h28" stroke-width="7"/>
  <path d="M158 226l24-206M196 226l14-206M161 196h38M165 164h36M169 132h35M172 100h34M176 68h32M180 38h28" stroke="#ffe08a" stroke-width="3"/>`;

const cat = (x, y) => `<g transform="translate(${x} ${y})"><path d="M34 6q22-4 18-22" stroke-width="7"/><path d="M34 6q22-4 18-22" stroke="#fff" stroke-width="3"/>
  <ellipse cx="6" cy="6" rx="34" ry="18" fill="#fff"/><path d="M-42-16l4-15 10 8h10l10-8 4 15q2 21-19 21t-19-21z" fill="#fff"/>${sleepy(-23, -10)}<path d="M10-11q4 8 2 16M22-8q4 7 2 13"/></g>`;

const rooms = {
  'banyan-house': room('#cdf3e6', '#f1fbf7', `
    ${treeWindow(66)}${treeWindow(464)}${clock(360, 58)}
    <ellipse cx="360" cy="378" rx="158" ry="98" fill="#e3e1ff"/><ellipse cx="360" cy="378" rx="138" ry="82" stroke="#8f86f0" stroke-dasharray="7 7"/>
    ${stool(360, 306, '#ffdcef')}${stool(360, 452, '#ffdcef')}${stool(280, 380, '#ffe08a')}${stool(440, 380, '#ffe08a')}
    <circle cx="360" cy="378" r="56" fill="#fff"/>${smile(360, 378, 1.7)}
    ${plant(360, 200)}${plant(226, 476, '#ffe08a')}${plant(494, 476, '#ffe08a')}`),

  'paper-boat': room('#d9effb', '#f3fafe', `
    ${seaWindow}
    <path d="M510 88h180v24H510z" fill="#ffe08a"/>
    <rect x="534" y="40" width="52" height="48" rx="6" fill="#ff9ec9"/>${smile(560, 58)}<path d="M548 76h24"/>
    <path d="M614 68h26v12q0 8-8 8h-10q-8 0-8-8zM640 72q9 0 9 5t-9 5M622 58q-4-5 0-9t0-9M632 58q-4-5 0-9t0-9" fill="#fff"/>
    <path d="M488 236V150M470 236h36" stroke-width="3"/><path d="M462 152q2-26 26-26t26 26z" fill="#ffe08a"/>
    <rect x="34" y="276" width="330" height="200" rx="12" fill="#ffdcef"/><rect x="48" y="290" width="302" height="172" rx="6" stroke="#ff7fb5" stroke-dasharray="7 7"/>
    ${[120, 200, 280].map((x) => stool(x, 320, '#cdf3e6') + stool(x, 434, '#cdf3e6')).join('')}
    <rect x="86" y="334" width="228" height="86" rx="12" fill="#fff"/>${smile(200, 376, 1.7)}<path d="M112 360h28v18h-28zM262 382h26"/>
    ${plant(682, 476)}`),

  'ladder-loft': room('#ffdcef', '#fff5fa', `
    ${skylight(290)}${skylight(420)}${skylight(550)}${bookcase}
    <rect x="202" y="280" width="316" height="196" rx="98" fill="#d9effb"/><rect x="220" y="296" width="280" height="164" rx="82" stroke="#5aa9d6" stroke-dasharray="7 7"/>
    ${stool(294, 344, '#ffe08a')}${stool(294, 412, '#ffe08a')}${stool(406, 344, '#ffe08a')}
    <rect x="308" y="328" width="84" height="100" rx="12" fill="#fff"/>${smile(350, 376, 1.5)}
    ${cat(454, 412)}${plant(206, 474, '#e3e1ff')}${lamp(684, 26, '#ffe08a')}`),
};

export const roomDrawing = (slug) => rooms[slug] ?? room('#e3e1ff', '#fff', '');

const buildings = {
  'banyan-house': `<path d="M14 74V38l30-22 30 22v36z" fill="#fff"/><path d="M6 42l38-28 38 28" stroke-width="3"/><path d="M36 74V58h16v16" fill="#ffe08a"/>${smile(44, 44)}
    <path d="M88 74V56"/><path d="M76 58a10 10 0 0 1 4-18 11 11 0 0 1 18 1 9 9 0 0 1 0 17z" fill="#9be0c4"/><path d="M4 74h100"/>`,
  'paper-boat': `<path d="M4 64q9-7 17 0t17 0 17 0 17 0 17 0 17 0v12H4z" fill="#a9dcf5"/><path d="M12 40h84L82 64H26z" fill="#ffdcef"/><path d="M30 40l24-30 24 30z" fill="#fff"/>${smile(54, 51)}`,
  'ladder-loft': `<path d="M20 74V30h52v44z" fill="#ffd3b8"/><path d="M14 30l14-18h36l14 18z" fill="#8f86f0"/><path d="M40 74V60h14v14" fill="#fff"/>${smile(46, 45)}
    <path d="M80 74l10-62M96 74l4-62M82 62h15M84 48h14M86 34h13M88 22h12"/><path d="M4 74h100"/>`,
};

export const buildingDrawing = (slug) => frame('108 80', buildings[slug] ?? buildings['banyan-house']);

const hair = [
  '<path d="M41 17q0-15 15-15t15 15q-6-6-15-6t-15 6z" fill="#17171c"/>',
  '<path d="M39 30q-4-28 17-28t17 28q-4-4-5-15-12 3-24 0-1 11-5 15z" fill="#8f86f0"/>',
  '<circle cx="56" cy="0" r="6" fill="#ff7fb5"/><path d="M41 17q0-15 15-15t15 15q-6-6-15-6t-15 6z" fill="#ff7fb5"/>',
  '<path d="M41 18q0-16 15-16t15 16l-8-7-7 4-7-4z" fill="#b0683c"/>',
];

const deskTop = (front) => `<path d="M8 46h96v32q0 4-4 4H12q-4 0-4-4z" fill="${front}"/><rect x="3" y="40" width="106" height="9" rx="4" fill="#fff"/>`;
const laptop = (lid, face) => `<rect x="35" y="10" width="42" height="29" rx="5" fill="${lid}"/><path d="M29 40h54" stroke-width="4"/>${face}`;

const desks = {
  free: deskTop('#cdf3e6') + laptop('#fff', smile(56, 24, 0.9)) + '<path d="M12 30h10v8H12zM22 32q5 0 5 2t-5 2" fill="#ffe08a"/>',
  taken: (id) => `<circle cx="56" cy="19" r="15" fill="#ffd3b8"/>${hair[id % hair.length]}<path d="M50 20v2M62 20v2" stroke-width="3"/>${deskTop('#d5d4de')}<path d="M36 40l-2-11q0-2 2-2h40q2 0 2 2l-2 11z" fill="#8f8e9c"/><circle cx="56" cy="34" r="2" fill="#fff"/>`,
  yours: deskTop('#ffe08a') + laptop('#e3e1ff', smile(56, 25, 0.9))
    + '<path d="M95 40c-11-8-14-13-10-18 3-4 8-2 10 2 2-4 7-6 10-2 4 5 1 10-10 18z" transform="translate(-1 -4)" fill="#ff7fb5"/>',
};

export function deskDrawing(state, id = 0) {
  const art = desks[state];
  return frame('112 84', typeof art === 'function' ? art(id) : art);
}
