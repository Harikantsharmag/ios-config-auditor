// The office router: a white case with its list of rules on the front. A glowing ball is somebody's request.
// It runs down beside the list and stops at the first line that fits. The main server stands next to it.
// On the back are all the lines of the settings file.
import * as T from 'three';
import { plate, rod, merge, rrect } from './geo.js';
import { sheet, name, line, screen, file, glow, shade } from './paint.js';
import { createCable } from './cable.js';

export const WIDE = 9.2, HIGH = 8.2, MID = 4.6, LEFT = -2.5;
const DEEP = 1.9, FACE = DEEP / 2, LIST = { x: 0, y: -0.62, w: 8.5, h: 6.3 }, GROOVE = -3.62;
export const SLOT = [0.9, -2.14], TOP = 2.05; // where line 1 and line 2 sit, and where the ball starts

const std = (o) => new T.MeshStandardMaterial(o), phys = (o) => new T.MeshPhysicalMaterial(o);
const mats = {
  enamel: phys({ color: '#eceff1', roughness: 0.48, clearcoat: 0.4, clearcoatRoughness: 0.32 }),
  frame: phys({ color: '#23272c', roughness: 0.42, metalness: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.4 }),
  well: phys({ color: '#14110d', roughness: 0.5, clearcoat: 0.3 }),
  dark: std({ color: '#060504', roughness: 0.8 }),
  steel: std({ color: '#b9bdc1', roughness: 0.3, metalness: 1 }),
  plug: phys({ color: '#f2a128', roughness: 0.38, clearcoat: 0.5 }),
};
const add = (parent, geometry, material, shadow = true) => {
  const mesh = new T.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = shadow; parent.add(mesh); return mesh;
};
const print = (parent, s, w, h, lit = false) => {
  const m = lit ? new T.MeshBasicMaterial({ map: s.texture }) : std({ map: s.texture, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), m); mesh.receiveShadow = !lit; parent.add(mesh); return mesh;
};

/** One line of the list, as a white plate. Everyday words on the front, the real setting on the back. */
function slat(parent, plain, real) {
  const g = new T.Group(), skin = phys({ color: '#f4f6f7', roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 }); parent.add(g);
  add(g, plate(7.0, 2.76, 0.5, { r: 0.24, bevel: 0.07 }).translate(0, 0, 0.25), skin);
  const a = sheet(6.8, 2.6, 130, plain), b = sheet(6.8, 2.6, 130, real);
  print(g, a, 6.8, 2.6).position.z = 0.255;
  const under = print(g, b, 6.8, 2.6); under.position.z = -0.255; under.rotation.x = Math.PI;
  return { g, skin, tag: (t, place) => { a.redraw(t, place); b.redraw(t); }, slot: 0, y: 0, lift: 0 };
}

export function createRouter() {
  const root = new T.Group(), body = new T.Group(); body.position.y = MID; root.add(body);
  // ---- The case ----
  add(body, plate(WIDE, HIGH, 0.34, { r: 0.5, bevel: 0.1, segs: 12, holes: [rrect(new T.Path(), LIST.w, LIST.h, 0.3, LIST.x, LIST.y)] }), mats.enamel).position.z = FACE;
  add(body, plate(WIDE - 0.14, HIGH - 0.14, DEEP - 0.66, { r: 0.46, bevel: 0.02, segs: 12 }), mats.frame).position.z = FACE - 0.34;
  add(body, plate(LIST.w + 0.1, LIST.h + 0.1, 0.06, { r: 0.28, bevel: 0.01 }).translate(LIST.x, LIST.y, 0), mats.well).position.z = FACE - 0.29;
  const back = new T.Group(); back.rotation.y = Math.PI; body.add(back);
  add(back, plate(WIDE, HIGH, 0.34, { r: 0.5, bevel: 0.1, segs: 12 }), mats.enamel).position.z = FACE;
  const feet = add(root, merge([-2.9, 2.9].map((x) => plate(1.4, 0.56, 2.6, { r: 0.18, bevel: 0.06 }).translate(x, 0.3, 1.3))), mats.frame);
  print(body, sheet(5.2, 0.86, 140, name('Office router')), 5.2, 0.86).position.set(-1.6, 3.28, FACE + 0.004);
  add(body, merge([2.6, 3.1, 3.6].map((x) => new T.TorusGeometry(0.15, 0.045, 10, 24).translate(x, 3.28, FACE + 0.02))), mats.steel);
  add(body, merge([[-4.3, 3.8], [4.3, 3.8], [-4.3, -3.84], [4.3, -3.84]].map(([x, y]) => rod(0.1, 0.06, x, y, FACE + 0.005, 20))), mats.steel);

  // ---- The list and the channel where the ball runs ----
  const list = new T.Group(); list.position.z = FACE - 0.02; body.add(list);
  add(list, plate(0.96, 5.9, 0.08, { r: 0.46, bevel: 0.02, segs: 10 }).translate(GROOVE, LIST.y, -0.2), mats.dark);
  add(list, merge([-0.44, 0.44].map((x) => new T.CapsuleGeometry(0.05, 5.1, 4, 10).translate(GROOVE + x, LIST.y, -0.1))), mats.steel);
  const slats = {
    let: slat(list, line('1', ['Let staff open', 'everything'], 0.68), line('38', ['permit tcp 10.0.10.0', '0.0.0.255 any'], 0.54)),
    keep: slat(list, line('2', ['Keep staff off', 'the main server'], 0.68), line('39', ['deny tcp 10.0.10.0 0.0.0.255', 'host 10.0.20.10 eq 3389'], 0.54)),
  };
  for (const s of Object.values(slats)) s.g.position.x = 0.62;
  const core = std({ color: '#ffd27a', emissive: '#ffa21f', emissiveIntensity: 1.5, roughness: 0.3 }), ball = add(list, new T.SphereGeometry(0.36, 32, 24), core, false);
  const halo = new T.Mesh(new T.PlaneGeometry(3.2, 3.2), new T.MeshBasicMaterial({ map: sheet(1, 1, 64, glow).texture, blending: T.AdditiveBlending, transparent: true, depthWrite: false, color: '#c87a10' }));
  halo.position.z = 0.42; ball.add(halo); ball.position.set(GROOVE, TOP, 0.18);
  const touch = new T.Mesh(new T.PlaneGeometry(LIST.w, LIST.h), new T.MeshBasicMaterial({ visible: false })); touch.position.set(0, LIST.y, 0.4); list.add(touch);

  // ---- The back: every line of the settings file ----
  const AREA = { w: 8.6, h: 6.0, y: -0.72 }, MOST = 80, m4 = new T.Matrix4(), q = new T.Quaternion(), c = new T.Color();
  const place = (i, n) => { const rows = Math.ceil(n / 2), pitch = AREA.h / rows; return [i < rows ? 0.06 : AREA.w / 2 + 0.06, ((i % rows) + 0.5) * pitch, pitch]; };
  add(back, plate(AREA.w + 0.2, AREA.h + 0.24, 0.06, { r: 0.2, bevel: 0.015 }).translate(0, AREA.y, 0.03), mats.well).position.z = FACE;
  const strips = new T.InstancedMesh(new T.PlaneGeometry(1, 1), std({ color: '#fff', roughness: 0.6 }), MOST); strips.receiveShadow = true; back.add(strips);
  const text = sheet(AREA.w, AREA.h, 205, file(place)); print(back, text, AREA.w, AREA.h).position.set(0, AREA.y, FACE + 0.08);
  add(back, plate(4.3, 1.22, 0.12, { r: 0.12, bevel: 0.035 }).translate(2.1, 3.14, 0.06), mats.frame).position.z = FACE;
  const readout = sheet(4.06, 1.0, 180, screen); print(back, readout, 4.06, 1.0, true).position.set(2.1, 3.14, FACE + 0.066);
  print(back, sheet(3.9, 0.8, 140, name('Settings')), 3.9, 0.8).position.set(-2.3, 3.14, FACE + 0.004);
  let shown = null, seen = '';
  /** Shows a file with the first `n` lines read. `bad` holds the numbers of the lines with a problem. */
  function settings(lines, bad, n) {
    n = Math.floor(n);
    if (shown !== lines) { shown = lines; text.redraw(lines); seen = ''; }
    const key = `${n}/${bad.size}`; if (key === seen) return; seen = key;
    for (let i = 0; i < MOST; i++) {
      if (i >= lines.length) { strips.setMatrixAt(i, m4.makeScale(0, 0, 0)); continue; }
      const [x, y, pitch] = place(i, lines.length);
      m4.compose(new T.Vector3(x + 2.05 - AREA.w / 2, AREA.y + AREA.h / 2 - y, FACE + 0.07), q, new T.Vector3(4.14, pitch * 0.86, 1)); strips.setMatrixAt(i, m4);
      strips.setColorAt(i, c.set(i >= n ? '#8d8a84' : bad.has(i + 1) ? '#ff6a45' : '#f3f5f6'));
    }
    strips.instanceMatrix.needsUpdate = true; strips.instanceColor.needsUpdate = true;
  }
  const under = new T.Mesh(new T.PlaneGeometry(13.6, 7).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: sheet(4, 4, 32, shade).texture, transparent: true, depthWrite: false, opacity: 0.6 }));
  under.position.y = 0.01; under.renderOrder = -40; root.add(under);

  // ---- The main server ----
  const server = new T.Group(); root.add(server);
  add(server, plate(5.0, 5.6, 0.3, { r: 0.4, bevel: 0.08, segs: 10 }), mats.enamel).position.set(0, 3.5, 0.9);
  add(server, plate(4.86, 5.46, 1.6, { r: 0.36, bevel: 0.02, segs: 10 }), mats.frame).position.set(0, 3.5, 0.6);
  add(server, merge([-1.4, 1.4].map((x) => plate(1.0, 0.72, 2.1, { r: 0.16, bevel: 0.05 }).translate(x, 0.4, 1.1))), mats.frame);
  print(server, sheet(4.1, 0.74, 140, name('Main server')), 4.1, 0.74).position.set(-0.14, 5.56, 0.904);
  add(server, plate(4.4, 2.1, 0.12, { r: 0.13, bevel: 0.035 }), mats.frame).position.set(0, 3.86, 0.96);
  const answer = sheet(4.14, 1.84, 160, screen); print(server, answer, 4.14, 1.84, true).position.set(0, 3.86, 0.966);
  add(server, merge([0, 1, 2].map((i) => plate(2.3, 0.2, 0.04, { r: 0.09, bevel: 0.01 }).translate(0.85, 2.3 - i * 0.38, 0.02))), mats.dark, false).position.z = 0.9;
  add(server, new T.TorusGeometry(0.28, 0.06, 10, 28), mats.steel).position.set(-1.6, 1.9, 0.91);
  const cable = createCable({ color: '#f2a128', radius: 0.15, glow: new T.Color('#fff2d8'), ref: [0, 0, 1], segments: 90 });
  const plug = add(server, merge([new T.CylinderGeometry(0.24, 0.24, 0.6, 22).rotateX(Math.PI / 2).translate(0, 0, 0.3), new T.CylinderGeometry(0.15, 0.22, 0.28, 20).rotateX(Math.PI / 2).translate(0, 0, 0.72)]), mats.plug);
  plug.position.set(-1.6, 1.9, 0.92); root.add(cable.mesh);

  return {
    root, body, feet, under, server, slats, ball, halo, core, touch, cable, settings, readout: readout.redraw, answer: answer.redraw,
    /** Puts the router at x and the server at `sx`, with the cable between them. */
    stand(x, sx) {
      body.position.x = feet.position.x = under.position.x = x; server.position.x = sx;
      const p = cable.points, a = x + WIDE / 2 - 0.1, b = sx - 1.6, set = (i, ...v) => p[i].set(...v);
      set(0, a, 1.3, 0); set(1, a + 0.45, 1.2, 0.4); set(2, a + 0.6, 0.5, 1.3); set(3, a + 0.8, 0.17, 2.4); set(4, (a + b) / 2 + 0.4, 0.17, 3.1); set(5, b - 0.1, 0.55, 3.0); set(6, b, 1.7, 2.3); set(7, b, 1.9, 1.7);
    },
  };
}
