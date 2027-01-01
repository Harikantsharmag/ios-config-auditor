// Puts the router in the studio and tells the story with it. The page only calls the functions at the bottom.
import * as T from 'three';
import { createStage } from './stage.js';
import { createRouter, SLOT, TOP, LEFT } from './router.js';
import { setSharpness } from './paint.js';
import { RESULTS } from './results.js';
import { views, between, at, END } from './story.js';

const FOV = 19, { clamp, lerp, smoothstep: ss, degToRad } = T.MathUtils;
const DAY = new T.Color('#ffffff'), GEL = ['#f08614', '#f08a18', '#e87412', '#f09018', '#f0dcb4'].map((c) => new T.Color(c));
const RED = '#ff8a70', GREEN = '#58f0a8', AMBER = new T.Color('#ffa21f'), STOP = new T.Color('#ff4a2a');

export async function createScene(canvas, { level, onFrame = () => {} }) {
  await Promise.all(['780 40px "Mona Sans Variable"', '580 40px "Mona Sans Variable"'].map((f) => document.fonts.load(f, 'Router'))).catch(() => {});
  setSharpness(level.sharp);
  const stage = createStage(canvas, level), { camera, lights: lamps } = stage, d = createRouter(), { slats } = d;
  stage.scene.add(d.root);

  let width = 1, height = 1, list = [], T_ = 0, goal = 0, time = 0, chapter = -1, tasks = [], shape = '', right = false, ball = { y: TOP, to: TOP, on: 1, want: 1 }, pulse = 9;
  let file = { ...RESULTS.before, bad: new Set() }, read = 0, readTo = 0;
  const lean = { x: 0, y: 0, tx: 0, ty: 0 }, after = (wait, act) => tasks.push([time + wait, act]), hue = new T.Color(AMBER), hueTo = new T.Color(AMBER);

  // ---- The list: `right` is true when the strict line comes first ----
  function order(good, now = false) {
    right = good; slats.let.slot = good ? 1 : 0; slats.keep.slot = good ? 0 : 1;
    if (now) for (const s of Object.values(slats)) { s.y = SLOT[s.slot]; s.lift = 0; }
  }
  const tags = (a = '', b = '') => { const [first, second] = right ? ['keep', 'let'] : ['let', 'keep']; slats[first].tag(a, '1'); slats[second].tag(b, '2'); };
  const server = (open) => (open ? d.answer('Staff got in', 'This should not', RED, 'be possible') : d.answer('Kept out', 'Staff can’t open', GREEN, 'this server'));
  function settled() { ball.y = ball.to = SLOT[0]; ball.on = ball.want = 1; hueTo.copy(right ? STOP : AMBER); tags('stop', right ? 'ok' : 'never'); server(!right); }
  /** A request arrives: the ball runs down and stops at the first line that fits. */
  function ask(wait = 0) {
    tasks = []; tags(); d.answer('Waiting', 'Someone asks', '#fff', 'to come in');
    after(wait, () => { ball.y = TOP; ball.on = 0; ball.want = 1; hueTo.copy(AMBER); hue.copy(AMBER); ball.to = TOP; });
    after(wait + 0.45, () => { ball.to = SLOT[0]; });
    after(wait + 1.15, () => { tags('stop', right ? 'ok' : 'never'); if (right) { hueTo.copy(STOP); server(false); } else pulse = 0; });
    if (!right) after(wait + 1.65, () => server(true));
  }

  // ---- The tool reads the settings file ----
  function scan(version, found = null, quick = false) {
    const lines = RESULTS[version].lines, all = found || RESULTS[version].found;
    file = { lines, count: all.length, bad: new Set(all.map(([n]) => n)) }; readTo = lines.length; read = quick ? readTo : 0; told = '';
  }
  let told = '';
  function tell() {
    if (told === 'hold') return;
    const n = Math.floor(read), now = n < file.lines.length ? `Line ${n + 1}` : 'done'; if (now === told) return; told = now;
    if (now !== 'done') d.readout('Checking', `line ${n + 1} of ${file.lines.length}`, '#ffd27a');
    else if (file.count) d.readout(`${file.count} problems`, `in ${file.lines.length} lines`, RED); else d.readout('No problems', `in ${file.lines.length} lines`, GREEN);
  }

  function enter(c, quick) {
    chapter = c; tasks = [];
    if (c === 0 || c === 2) { order(false, quick || c === 0); settled(); }
    if (c === 1) { order(false, quick); if (quick) settled(); else ask(0.5); }
    if (c === 3) scan('before', null, quick);
    else if (told === 'hold') told = '';
    if (c === 4) { order(true, true); settled(); }
  }

  function resize(w, h, ratio, tops) { width = w; height = h; list = views(w, h, FOV, tops); stage.size(w, h, ratio); shape = ''; }

  // ---- Camera ----
  const eye = new T.Vector3(), aim = new T.Vector3();
  function look(t) {
    const [i, j, k] = between(t), a = list[i], b = list[j], v = {};
    for (const key of Object.keys(a)) v[key] = lerp(a[key], b[key], k);
    v.d += Math.sin(k * Math.PI) * 2.4;
    const rest = t - Math.round(t), az = degToRad(v.az + lean.x * 3 - rest * 8), el = degToRad(clamp(v.el - lean.y * 1.6 + rest * 2, 1, 80));
    aim.set(v.x, v.y, v.z);
    eye.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(v.d).add(aim);
    camera.position.copy(eye); camera.lookAt(aim);
    camera.setViewOffset(width, height, -v.sx * width, -v.sy * height, width, height);
  }

  const gel = new T.Color(), tone = new T.Color();
  let quiet = false, busyNow = true;
  function draw(dt, blind = false) {
    time += dt;
    T_ += (goal - T_) * (1 - Math.exp(-dt * 9)); if (Math.abs(goal - T_) < 0.0004) T_ = goal;
    const follow = 1 - Math.exp(-dt * 3.5); lean.x += (lean.tx - lean.x) * follow; lean.y += (lean.ty - lean.y) * follow;
    const here = clamp(Math.round(T_), 0, END);
    if (here !== chapter) enter(here, Math.abs(goal - T_) > 1.2);
    for (const task of tasks.filter(([when]) => when <= time)) { const n = tasks.indexOf(task); if (n < 0) continue; tasks.splice(n, 1); task[1](); }

    const spin = at('spin', T_), away = at('away', T_), flip = at('flip', T_), day = at('day', T_);
    let moving = false;
    d.body.rotation.y = spin * Math.PI; d.stand(lerp(LEFT, 0, away), lerp(5.3, 25, away));
    d.server.visible = away < 0.999; d.cable.mesh.visible = away < 0.02;

    // The lines change places: one passes in front of the other
    for (const s of Object.values(slats)) {
      const to = SLOT[s.slot], gap = to - s.y;
      if (Math.abs(gap) > 0.004) { s.y += clamp(gap * (1 - Math.exp(-dt * 7)), -dt * 9, dt * 9); moving = true; } else s.y = to;
      const mid = clamp(1 - Math.abs((s.y - (SLOT[0] + SLOT[1]) / 2) / ((SLOT[0] - SLOT[1]) / 2)), 0, 1);
      s.lift = Math.sin(mid * Math.PI / 2) * (s === slats.keep ? 1.3 : 0.1);
      const turn = clamp(flip * 1.35 - (s === slats.keep ? 0.35 : 0), 0, 1);
      s.g.position.set(0.62, s.y, 0.1 + s.lift + Math.sin(turn * Math.PI) * 1.5); s.g.rotation.x = ss(turn, 0, 1) * Math.PI;
    }
    if (Math.abs(ball.to - ball.y) > 0.004) { ball.y += clamp(ball.to - ball.y, -dt * 3.2, dt * 3.2); moving = true; }
    if (Math.abs(ball.want - ball.on) > 0.004) { ball.on += clamp(ball.want - ball.on, -dt * 4, dt * 4); moving = true; }
    if (Math.abs(hue.g - hueTo.g) > 0.004) { hue.lerp(hueTo, 1 - Math.exp(-dt * 9)); moving = true; }
    d.ball.position.y = ball.y; d.ball.scale.setScalar(Math.max(0.001, ball.on)); d.ball.rotation.x = 0;
    d.core.emissive.copy(hue); d.core.color.copy(hue).lerp(DAY, 0.35); d.core.emissiveIntensity = lerp(1.5, 0.9, day); d.halo.material.color.copy(hue).multiplyScalar(lerp(0.62, 0.2, day));
    if (pulse < 1.3) { pulse += dt / 0.5; moving = true; } d.cable.uniforms.uPulse.value = pulse;
    if (chapter === 3 && read < readTo) { read = Math.min(readTo, read + dt * 30); moving = true; }
    if (spin > 0.2 && spin < 1.8) { d.settings(file.lines, file.bad, read); tell(); }

    const [a, b, m] = between(T_), dip = 1 - 0.55 * Math.sin(m * Math.PI) ** 2 * (b === END ? 0.4 : 1);
    gel.copy(GEL[a]).lerp(GEL[b], ss(m, 0.3, 0.7)).multiplyScalar(dip);
    stage.roomU.uGel.value.copy(gel); stage.daylight(day); stage.roomU.uGlow.value = 1;
    lamps.rim.color.copy(tone.copy(gel).lerp(DAY, 0.18)).lerp(DAY, day); lamps.back.color.copy(lamps.rim.color);
    lamps.key.intensity = lerp(2300, 3200, day); lamps.rim.intensity = lerp(3900, 900, day); lamps.back.intensity = lerp(1500, 500, day);
    lamps.sky.intensity = day * 1.5; stage.scene.environmentIntensity = lerp(0.42, 0.9, day);
    stage.floor.material.opacity = lerp(0.36, 0.16, day); d.under.material.opacity = lerp(0.6, 0.2, day);
    look(T_);
    const now = [spin.toFixed(3), away.toFixed(3), flip.toFixed(3)].join(); if (now !== shape || moving) { shape = now; stage.renderer.shadowMap.needsUpdate = true; }
    busyNow = Boolean(moving || tasks.length || T_ !== goal || Math.abs(lean.tx - lean.x) > 0.002 || Math.abs(lean.ty - lean.y) > 0.002);
    if (blind) return;
    stage.render();
    if (!quiet) onFrame({ t: T_, day });
  }

  /** Draws every part once, unseen, so that nothing has to be prepared while the page moves. */
  async function warm(pause) {
    const back = [T_, goal]; quiet = true;
    for (const t of [0, 1, 1.55, 2, 2.6, 3, 3.5, 4]) { T_ = goal = t; draw(0); await pause(); }
    [T_, goal] = back; quiet = false; chapter = -1; read = 0;
  }

  const ray = new T.Raycaster(), spotAt = new T.Vector2();
  function over(px, py) {
    spotAt.set((px / width) * 2 - 1, 1 - (py / height) * 2); ray.setFromCamera(spotAt, camera);
    return ray.intersectObject(d.touch).length > 0;
  }
  order(false, true); d.settings(file.lines, new Set(), 0);

  return {
    resize, draw, warm, stage, over, scan, step: (dt) => draw(dt, true),
    go(t, now = false) { goal = t; if (now) T_ = t; },
    lean(x, y) { lean.tx = x; lean.ty = y; },
    swap(good) { if (chapter !== 1 || good === right) return; order(good); ask(0.75); },
    starting() { d.readout('Starting', 'the real program', '#ffd27a'); told = 'hold'; },
    get right() { return right; }, get t() { return T_; }, get goal() { return goal; }, get busy() { return busyNow; }, wake() { busyNow = true; }, get chapter() { return chapter; },
  };
}
