import { base, sheet } from './lib/styles.js';

export const MOODS = ['happy', 'joy', 'love', 'wow', 'wink', 'think', 'code', 'sad', 'sleep', 'boot'];

const CHEEKS = '<path d="M80 166h14M160 166h14" stroke="#ff9ec9" stroke-width="7"/>';
const heart = (x, y, size, fill = '#ff7fb5') => `<path transform="translate(${x} ${y}) scale(${size})" d="M0 9C-9 2-11-3-8-7c3-4 7-1 8 2 1-3 5-6 8-2 3 4 1 9-8 16z" fill="${fill}"/>`;

const DRAWING = `<svg viewBox="0 0 256 300" aria-hidden="true"><ellipse class="sh" cx="127" cy="289" rx="76" ry="7" fill="var(--_ink)" stroke="none"/>
  <g class="bod"><path d="M96 240v44M96 284H80M158 240v44M158 284h16" stroke-width="5"/>
  <g class="aL"><path d="M46 164C24 154 14 132 20 106" stroke-width="5"/></g><g class="aR"><path d="M208 164C230 154 240 132 234 106" stroke-width="5"/></g>
  <g class="lid"><rect x="44" y="96" width="166" height="122" rx="13" fill="var(--_paper)"/><rect x="56" y="108" width="142" height="96" rx="7" fill="var(--_fill)"/>
  <g class="f f-happy"><g class="look"><g class="blink"><path d="M102 141v11M152 141v11" stroke-width="5.5"/></g></g><path d="M112 165q15 16 30 0"/>${CHEEKS}</g>
  <g class="f f-joy"><path d="M93 151q9-13 18 0M143 151q9-13 18 0" stroke-width="4"/><path d="M109 164h36q-2 20-18 20t-18-20z" fill="#ff7fb5"/>${CHEEKS}</g>
  <g class="f f-love"><g class="beat">${heart(102, 146, 1.25)}${heart(152, 146, 1.25)}</g><path d="M112 168q15 15 30 0"/>${CHEEKS}</g>
  <g class="f f-wow"><path d="M93 128q9-7 17-2M144 126q9-5 17 2"/><g fill="var(--_ink)" stroke="none"><circle cx="102" cy="147" r="7.5"/><circle cx="152" cy="147" r="7.5"/></g><g fill="var(--_paper)" stroke="none"><circle cx="104.5" cy="144.5" r="2.5"/><circle cx="154.5" cy="144.5" r="2.5"/></g><ellipse cx="127" cy="175" rx="8" ry="10" fill="#ff7fb5"/>${CHEEKS}</g>
  <g class="f f-wink"><path d="M102 141v11" stroke-width="5.5"/><path d="M143 149q9-9 18 0" stroke-width="4"/><path d="M112 165q17 15 31-3"/><path d="M127 173v5q0 6 6 5t5-8" fill="#ff7fb5"/>${CHEEKS}</g>
  <g class="f f-think"><path d="M93 131q9-6 17-2"/><g class="scan"><circle cx="102" cy="148" r="9" fill="var(--_paper)"/><circle cx="152" cy="148" r="9" fill="var(--_paper)"/><g fill="var(--_ink)" stroke="none"><circle cx="106" cy="145" r="4.5"/><circle cx="156" cy="145" r="4.5"/></g></g><path d="M115 172q13 9 25-3"/>${CHEEKS}</g>
  <g class="f f-code"><circle cx="101" cy="148" r="16" fill="var(--_paper)"/><circle cx="153" cy="148" r="16" fill="var(--_paper)"/><path d="M117 146q10-5 20 0"/><g class="read" fill="var(--_ink)" stroke="none"><circle cx="99" cy="152" r="4.5"/><circle cx="151" cy="152" r="4.5"/></g><path d="M118 178q9 6 18 0"/></g>
  <g class="f f-sad"><path d="M92 136l16-7M162 136l-16-7"/><path d="M102 144v10M152 144v10" stroke-width="5.5"/><path d="M113 178q14-14 28 0"/><path class="tear" d="M163 158q7 10 0 13-7-3 0-13z" fill="#9fdcf7"/></g>
  <g class="f f-sleep"><path d="M93 147q9 9 18 0M143 147q9 9 18 0" stroke-width="4"/><ellipse cx="127" cy="174" rx="5" ry="4" fill="var(--_paper)"/>${CHEEKS}</g>
  <g class="f f-boot"><path d="M84 140l12 11-12 11" stroke-width="5"/><path class="cur" d="M106 164h20" stroke-width="5"/></g>
  <g class="flower"><g fill="#ffdcef"><circle cx="196" cy="82" r="10"/><circle cx="212" cy="94" r="10"/><circle cx="206" cy="112" r="10"/><circle cx="186" cy="112" r="10"/><circle cx="180" cy="94" r="10"/></g><circle cx="196" cy="98" r="8" fill="#ffe08a"/></g></g><path d="M26 216h202l-14 28H40z" fill="var(--_pop)"/><path d="M106 230h42"/>
  <g class="f f-love"><g class="up">${heart(28, 70, 1)}</g><g class="up b">${heart(228, 58, 1.3)}</g><g class="up c">${heart(210, 28, 0.8, '#ffc4de')}</g></g>
  <g class="f f-sleep"><g class="up"><path d="M230 78h12l-12 14h12"/></g><g class="up b"><path d="M222 48h9l-9 11h9"/></g></g>
  <g class="f f-joy"><path class="pop" d="M34 84L20 70M56 72l-6-20M14 104l-12-4" /></g>
  <g class="f f-wow"><path class="pop" d="M127 78V48M108 80l-8-22M146 80l8-22"/></g>
  <g class="f f-think"><g class="up"><path d="M216 66q0-9 9-9t9 8q0 6-9 9v5M225 88h.1" stroke-width="4"/></g></g></g></svg>`;

const styles = sheet(`
  :host { display: block; width: 200px; max-width: 100%; }
  svg { display: block; width: 100%; height: auto; overflow: visible; stroke: var(--_ink); stroke-width: 2.6; }
  .f { display: none; }
  ${MOODS.map((mood) => `.${mood} .f-${mood}`)} { display: inline; }
  .sh { opacity: .13; }
  .bod { transform-origin: 127px 288px; }
  .aL { transform-origin: 46px 164px; rotate: -78deg; }
  .aR { transform-origin: 208px 164px; rotate: 78deg; }
  :is(.joy, .wow) .aL, :is(.joy, .wow, .wink, .think) .aR { rotate: 0deg; }
  .love .aL { rotate: 14deg; }
  .love .aR { rotate: -14deg; }
  .flower { transform-origin: 196px 98px; }
  .blink, .beat { transform-origin: 127px 147px; }

  @media (prefers-reduced-motion: no-preference) {
    .aL, .aR { transition: rotate .35s cubic-bezier(.3, 1.6, .5, 1); }
    .bod { animation: breathe 3.4s ease-in-out infinite; }
    .blink { animation: blink 4.6s infinite; }
    .flower { animation: sway 4s ease-in-out infinite; }
    .beat { animation: beat .7s infinite; }
    .up { animation: rise 2.2s infinite; }
    .up.b { animation-delay: .6s; }
    .up.c { animation-delay: 1.2s; }
    .cur { animation: cursor .7s steps(1) infinite; }
    .scan, .read { animation: scan 2.6s ease-in-out infinite; }
    .tear { animation: tear 1.4s infinite; }
    .jump .bod { animation: jump .62s ease-out; }
  }
  @keyframes breathe { 50% { transform: scale(1.012, .985); } }
  @keyframes blink { 0%, 94%, 100% { transform: scaleY(1); } 97% { transform: scaleY(.1); } }
  @keyframes sway { 50% { transform: rotate(14deg); } }
  @keyframes beat { 50% { transform: scale(1.14); } }
  @keyframes rise { 0% { transform: translateY(10px); opacity: 0; } 30% { opacity: 1; } 100% { transform: translateY(-22px); opacity: 0; } }
  @keyframes cursor { 50% { opacity: 0; } }
  @keyframes scan { 0%, 100% { transform: translateX(-5px); } 50% { transform: translateX(4px); } }
  @keyframes tear { to { transform: translateY(24px); opacity: 0; } }
  @keyframes jump { 0%, 100% { transform: none; } 18% { transform: scale(1.08, .88); } 48% { transform: translateY(-34px) scale(.96, 1.05); } 78% { transform: scale(1.06, .92); } }
`);

// The laptop mascot. Decoration by default, so screen readers skip it. Give it a
// label when the mood tells people something the text does not.
export class DoodleLappy extends HTMLElement {
  static observedAttributes = ['mood', 'label'];
  #timer = 0;

  constructor() {
    super();
    this.internals = this.attachInternals();
    const root = this.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [base, styles];
    root.innerHTML = DRAWING;
    this.svg = root.firstElementChild;
    this.svg.addEventListener('animationend', (event) => {
      if (event.animationName === 'jump') this.svg.classList.remove('jump');
    });
    this.#draw();
  }

  attributeChangedCallback() {
    this.#draw();
  }

  get mood() {
    const mood = this.getAttribute('mood');
    return MOODS.includes(mood) ? mood : 'happy';
  }
  set mood(mood) { this.setAttribute('mood', mood); }

  // Shows a mood for a moment, then goes back to the one set before.
  react(mood, { jump = false, time = 2200 } = {}) {
    clearTimeout(this.#timer);
    this.#draw(mood);
    if (jump) {
      this.svg.classList.remove('jump');
      this.svg.getBoundingClientRect();
      this.svg.classList.add('jump');
    }
    this.#timer = setTimeout(() => this.#draw(), time);
  }

  #draw(mood = this.mood) {
    this.svg.classList.remove(...MOODS);
    this.svg.classList.add(mood);
    const label = this.getAttribute('label');
    this.internals.role = label ? 'img' : 'presentation';
    this.internals.ariaLabel = label;
  }
}

customElements.define('doodle-lappy', DoodleLappy);
