// The story. T is the place in it: 0 start, 1 your turn, 2 the real settings, 3 the tool, 4 the right order.
import { MathUtils } from 'three';
const { smootherstep: sss, lerp, degToRad } = MathUtils;
export const END = 4;

/** The camera. A box (w, h) around `at` always fits in the free part of the window. */
const VIEW = {
  wide: [
    { at: [0.45, 4.35, 0], az: 12, el: 10, w: 15.2, h: 9.8, area: [0.415, 0.07, 0.985, 0.985] },
    { at: [0.45, 4.4, 0], az: -3, el: 7, w: 15.1, h: 9.7, area: [0.415, 0.07, 0.985, 0.985] },
    { at: [0.45, 4.4, 0], az: 8, el: 8, w: 15.1, h: 9.7, area: [0.415, 0.07, 0.985, 0.985] },
    { at: [0, 4.5, 0], az: -6, el: 5, w: 10.2, h: 9.2, area: [0.44, 0.08, 0.985, 0.985] },
    { at: [0.45, 4.35, 0], az: -13, el: 11, w: 15.3, h: 9.8, area: [0.415, 0.06, 0.985, 0.985] },
  ],
  tall: [
    { at: [0.5, 4.35, 0], az: 9, el: 10, w: 15.2, h: 10, area: [0, 0.075, 1, 0.52] },
    { at: [0.5, 4.4, 0], az: -2, el: 7, w: 15.1, h: 9.8, area: [0, 0.075, 1, 0.52] },
    { at: [0.5, 4.4, 0], az: 6, el: 8, w: 15.1, h: 9.8, area: [0, 0.075, 1, 0.52] },
    { at: [0, 4.5, 0], az: -4, el: 5, w: 9.9, h: 9.3, area: [0, 0.075, 1, 0.52] },
    { at: [0.5, 4.35, 0], az: -10, el: 11, w: 15.3, h: 9.8, area: [0, 0.075, 1, 0.52] },
  ],
};
/** `tops`: on a phone, how far down the text of each part starts. The router stays above it. */
export function views(width, height, fov, tops) {
  const wide = width / height > 0.95, tan = Math.tan(degToRad(fov / 2));
  return VIEW[wide ? 'wide' : 'tall'].map((v, n) => {
    const [x0, y0, x1, last] = v.area, y1 = wide || !tops ? last : Math.min(0.64, Math.max(0.28, tops[n] - 0.01));
    const perPixel = Math.max(v.w / ((x1 - x0) * width), v.h / ((y1 - y0) * height));
    return { x: v.at[0], y: v.at[1], z: v.at[2], az: v.az, el: v.el, d: (perPixel * height) / (2 * tan), sx: (x0 + x1) / 2 - 0.5, sy: (y0 + y1) / 2 - 0.5 };
  });
}
export function between(t) {
  const i = Math.min(END - 1, Math.max(0, Math.floor(t + 0.15)));
  return [i, i + 1, sss(t, i + 0.16, i + 0.86)];
}
function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], sss(t, keys[i - 1][0], keys[i][0]));
  return keys[keys.length - 1][1];
}
const KEYS = {
  flip: [[1.26, 0], [1.84, 1], [2.9, 1], [2.95, 0]], // the two lines turn over and show the real settings
  spin: [[2.28, 0], [2.86, 1], [3.14, 1], [3.7, 2]], // the router turns to its back, and round to the front
  away: [[2.2, 0], [2.72, 1], [3.26, 1], [3.74, 0]], // the server makes room
  day: [[3.58, 0], [4, 1]],
};
export const at = (name, t) => track(KEYS[name], t);
