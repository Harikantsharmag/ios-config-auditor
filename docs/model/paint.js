// Everything that is printed on the router: its name, the lines, the screens and the settings on the back.
import * as T from 'three';

const FONT = '"Mona Sans Variable", "Mona Sans", system-ui, sans-serif', INK = '#15181c';
let sharpness = 1;
export const setSharpness = (k) => { sharpness = k; };

export function sheet(w, h, ppu, draw) {
  const k = ppu * sharpness, c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'), t = new T.CanvasTexture(c);
  g.scale(k, k);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  const redraw = (...args) => { g.save(); g.clearRect(0, 0, w, h); draw(g, w, h, ...args); g.restore(); t.needsUpdate = true; };
  redraw();
  return { texture: t, redraw };
}
export function write(g, text, x, y, size, { weight = 600, stretch = 'normal', align = 'left', fill = INK, gap = 0, fit = 0 } = {}) {
  g.save(); g.translate(x, y); g.scale(size / 100, size / 100); // sizes on the model are tiny, so text is set at 100 times
  g.font = `${weight} 100px ${FONT}`;
  if ('fontStretch' in g) g.fontStretch = stretch;
  if ('letterSpacing' in g) g.letterSpacing = `${gap}px`;
  g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = fill;
  const wide = g.measureText(text).width, k = fit ? Math.min(1, (fit * 100) / size / wide) : 1;
  g.scale(k, k); g.fillText(text, 0, 0); g.restore();
  return (wide * k * size) / 100;
}
const BOLD = { weight: 780, stretch: 'semi-expanded', gap: -1.5 };

/** A name with the strip of colour in front of it. */
export const name = (words) => (g, w, h) => {
  g.fillStyle = '#e39a1c'; g.beginPath(); g.roundRect(0.02, 0.06, 0.13, h - 0.12, 0.05); g.fill();
  write(g, words, 0.36, h / 2 + 0.21, 0.6, { ...BOLD, fit: w - 0.4 });
};
export const TAGS = { stop: ['The router stops here', '#15181c', '#ffb43a'], never: ['Never read', '#fff', '#c8321c'], ok: ['Still used for the rest', '#15181c', '#cfd6da'] };
/** One line of the list. `tag` says what the router does with it. */
export const line = (number, words, size) => (g, w, h, tag = '', place = number) => {
  const grey = tag === 'never' ? 0.62 : 1;
  g.globalAlpha = grey;
  write(g, place, 0.62, 1.04, place.length > 1 ? 0.56 : 0.9, { ...BOLD, align: 'center' });
  words.forEach((text, i) => write(g, text, 1.3, (words.length > 1 ? 0.84 : 1.04) + i * 0.72, size, { ...BOLD, fit: w - 1.5 }));
  g.globalAlpha = 1;
  if (!tag) return;
  const [text, ink, paper] = TAGS[tag]; g.font = '700 1px sans-serif';
  const wide = write(g, text, -50, 0, 0.42, { weight: 700 }) + 0.5;
  g.fillStyle = paper; g.beginPath(); g.roundRect(1.28, h - 0.78, wide, 0.6, 0.12); g.fill();
  write(g, text, 1.53, h - 0.34, 0.42, { weight: 700, fill: ink });
};
/** A small screen: one big line and up to two small ones. */
export function screen(g, w, h, big = '', small = '', tone = '#fff', last = '') {
  g.fillStyle = '#0a0703'; g.fillRect(0, 0, w, h);
  const size = Math.min(0.74, h * 0.42);
  write(g, big, 0.24, h * (last ? 0.4 : 0.52), size, { weight: 760, stretch: 'semi-expanded', gap: -2, fill: tone, fit: w - 0.46 });
  write(g, small, 0.26, h * (last ? 0.66 : 0.84), size * 0.5, { weight: 580, fill: 'rgba(255,255,255,.9)', fit: w - 0.5 });
  if (last) write(g, last, 0.26, h * 0.87, size * 0.5, { weight: 580, fill: 'rgba(255,255,255,.9)', fit: w - 0.5 });
}
/** The settings file, in two columns. */
export const file = (place) => (g, w, h, lines = []) => lines.forEach((text, i) => {
  const [x, y, size] = place(i, lines.length);
  write(g, String(i + 1), x + 0.34, y + size * 0.3, size * 0.82, { weight: 600, align: 'right', fill: 'rgba(21,24,28,.75)' });
  write(g, text, x + 0.46, y + size * 0.3, size * 0.9, { weight: 620, fit: 3.62 });
});
export function glow(g, w, h) {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  for (let i = 0; i <= 10; i++) { const k = i / 10; r.addColorStop(k, `rgba(255,255,255,${(Math.exp(-k * k * 5) * (1 - k)).toFixed(4)})`); }
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = r; g.fillRect(0, 0, w, h);
}
export function shade(g, w, h) {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  r.addColorStop(0, 'rgba(0,0,0,.9)'); r.addColorStop(0.55, 'rgba(0,0,0,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, h);
}
