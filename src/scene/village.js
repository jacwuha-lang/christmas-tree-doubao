import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight, makePoints } from './environment.js';
import { GOLD_MAT } from './treeAndDecor.js';

export function buildVillageAndAtmosphere({ scene, IS_MOBILE }) {
const villageGlow = { pos: [], size: [], col: [] };
const villageGroup = new THREE.Group();

function makeHouse(w, h, d, bodyColor, opts = {}) {
  const g = new THREE.Group();
  const winLocal = [];
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.92, metalness: 0 })
  );
  body.position.y = h / 2;
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);

  // 木构架（北欧 falu-red 木屋的黑褐色梁）
  if (opts.timber !== false) {
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.95 });
    for (const sgn of [-1, 1]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(w * 0.045, h, w * 0.045), trimMat);
      corner.position.set(sgn * w * 0.49, h / 2, d / 2 + 0.002);
      g.add(corner);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w * 1.01, h * 0.05, d * 0.02), trimMat);
    beam.position.set(0, h * 0.62, d / 2 + 0.004);
    g.add(beam);
  }

  const rh = Math.min(w * 0.48, h * 0.88);
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 - 0.10, 0);
  shape.lineTo(w / 2 + 0.10, 0);
  shape.lineTo(0, rh);
  shape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: d + 0.20, bevelEnabled: false });
  roofGeo.translate(0, 0, -(d + 0.20) / 2);
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xeaf2fe, roughness: 0.95 });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = h;
  roof.castShadow = true;
  g.add(roof);
  // 檐口阴影线
  const eave = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, 0.035, d * 1.05), new THREE.MeshStandardMaterial({ color: 0x55677d, roughness: 0.8 }));
  eave.position.y = h - 0.01;
  g.add(eave);

  const winMat = new THREE.MeshBasicMaterial({ color: 0xffc073, toneMapped: false });
  const rows = opts.rows || 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < 2; c++) {
      const wx = (c - 0.5) * w * 0.40, wy = h * (0.40 + r * 0.30);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.17, h * 0.22), winMat);
      win.position.set(wx, wy, d / 2 + 0.014);
      g.add(win);
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.205, h * 0.255),
        new THREE.MeshStandardMaterial({ color: 0xf2ede0, roughness: 0.8 }));
      frame.position.set(wx, wy, d / 2 + 0.008);
      g.add(frame);
      winLocal.push([wx, wy, d / 2 + 0.10]);
    }
  }
  // 侧窗
  for (const sgn of [-1, 1]) {
    const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(d * 0.20, h * 0.20), winMat);
    sideWin.rotation.y = sgn * Math.PI / 2;
    sideWin.position.set(sgn * (w / 2 + 0.012), h * 0.52, 0);
    g.add(sideWin);
    winLocal.push([sgn * (w / 2 + 0.09), h * 0.52, 0]);
  }

  // 门
  const door = new THREE.Mesh(new THREE.BoxGeometry(w * 0.17, h * 0.44, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x4a3226, roughness: 0.9 }));
  door.position.set(w * 0.22, h * 0.22, d / 2 + 0.016);
  g.add(door);

  if (opts.chimney !== false) {
    const ch = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.11, rh * 0.80, w * 0.11),
      new THREE.MeshStandardMaterial({ color: 0x5f4034, roughness: 0.95 })
    );
    ch.position.set(w * 0.23, h + rh * 0.52, -d * 0.16);
    ch.castShadow = true;
    g.add(ch);
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.15, 0.05, w * 0.15),
      new THREE.MeshStandardMaterial({ color: 0xeaf2fe, roughness: 0.95 })
    );
    cap.position.set(w * 0.23, h + rh * 0.90, -d * 0.16);
    g.add(cap);
  }
  g.userData.winLocal = winLocal;
  return g;
}

function buildVillage() {
  const HS = 1.85;
  const cols = [0x8f4a3c, 0xc8b79a, 0x7d5a45, 0x9a5b45, 0xb99b76, 0x7a4638, 0xa8825f, 0x8a5a45];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v3 = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const col = new THREE.Color();

  const addGlow = (obj, locals, size, c) => {
    obj.updateMatrixWorld(true);
    const wp = new THREE.Vector3();
    for (const wl of locals) {
      wp.set(wl[0], wl[1], wl[2]).applyMatrix4(obj.matrixWorld);
      villageGlow.pos.push(wp.x, wp.y, wp.z);
      villageGlow.size.push(size + Math.random() * 0.4);
      villageGlow.col.push(c[0], c[1], c[2]);
    }
  };

  /* ---------- 木屋：绕一整圈，全部面向圆心 ---------- */
  const HOUSE_N = 13;
  const driftGeo = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const driftMat = new THREE.MeshStandardMaterial({ color: 0xe9f1fb, roughness: 0.95 });
  for (let i = 0; i < HOUSE_N; i++) {
    const a = (i / HOUSE_N) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
    const d = 23.5 + Math.random() * 13;
    const w = 1.8 + Math.random() * 0.75;
    const hh = 1.05 + Math.random() * 0.5;
    const dd = 1.3 + Math.random() * 0.45;
    const house = makeHouse(w, hh, dd, cols[i % cols.length], { rows: Math.random() < 0.42 ? 2 : 1 });
    house.position.set(Math.sin(a) * d, -0.05, Math.cos(a) * d);
    house.rotation.y = a + Math.PI + (Math.random() - 0.5) * 0.32;
    house.scale.setScalar(HS);
    villageGroup.add(house);
    addGlow(house, house.userData.winLocal, 0.9, [1, 0.70, 0.38]);

    const rr = w * HS * 0.85;
    const inR = d - dd * HS * 0.8;
    const drift = new THREE.Mesh(driftGeo, driftMat);
    drift.position.set(Math.sin(a) * inR, -0.06, Math.cos(a) * inR);
    drift.scale.set(rr, rr * 0.20, rr * 0.62);
    villageGroup.add(drift);
  }

  /* ---------- 教堂 ---------- */
  {
    const ca = Math.PI * 1.13, cd = 33;
    const church = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.0, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xd6cdb8, roughness: 0.93 })
    );
    body.position.y = 1.0; body.castShadow = true;
    church.add(body);
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 3.1, 0.95),
      new THREE.MeshStandardMaterial({ color: 0xcfc6b0, roughness: 0.93 })
    );
    tower.position.set(0, 1.55, 1.5); tower.castShadow = true;
    church.add(tower);
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(0.72, 1.9, 4),
      new THREE.MeshStandardMaterial({ color: 0x3f4d5c, roughness: 0.6, metalness: 0.4 })
    );
    spire.position.set(0, 3.95, 1.5); spire.rotation.y = Math.PI / 4; spire.castShadow = true;
    church.add(spire);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.05), GOLD_MAT);
    crossV.position.set(0, 5.08, 1.5); church.add(crossV);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.05), GOLD_MAT);
    crossH.position.set(0, 5.12, 1.5); church.add(crossH);
    const winMat = new THREE.MeshBasicMaterial({ color: 0xffc98a, toneMapped: false });
    for (const dx of [-0.42, 0.42]) {
      const w1 = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.7), winMat);
      w1.position.set(dx, 1.5, 1.12); church.add(w1);
    }
    const tw = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.34), winMat);
    tw.position.set(0, 2.5, 1.99); church.add(tw);
    church.position.set(Math.sin(ca) * cd, -0.05, Math.cos(ca) * cd);
    church.rotation.y = ca + Math.PI;
    church.scale.setScalar(1.7);
    villageGroup.add(church);
    addGlow(church, [[-0.42, 1.5, 1.12], [0.42, 1.5, 1.12], [0, 2.5, 1.99]], 1.15, [1, 0.74, 0.42]);
  }

  /* ---------- 积雪冷杉几何：单几何体 + 顶点色雪渐变（无白绿分层） ---------- */
  function firGeo(seed, tiers = 4) {
    const geos = [];
    for (let k = 0; k < tiers; k++) {
      const t = k / (tiers - 1);
      const rad = 0.36 * (1 - t * 0.66) * (0.92 + 0.12 * Math.sin(seed * 5.3 + k * 1.7));
      const hgt = 0.34 * (1 - t * 0.12);
      const y = 0.04 + t * 0.66;
      const g = new THREE.ConeGeometry(rad, hgt, 9, 2, true);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
        const a = Math.atan2(pz, px);
        const w = 1 + 0.15 * Math.sin(a * 3 + seed * 2.7 + k) + 0.07 * Math.sin(a * 5 - seed);
        const rr = Math.hypot(px, pz) / Math.max(rad, 1e-4);
        p.setXYZ(i, px * w, py - 0.22 * rr * rr * hgt, pz * w);
      }
      g.translate(0, y + hgt / 2, 0);
      geos.push(g);
    }
    const geo = mergeGeometries(geos, false);
    geo.computeVertexNormals();
    const pos = geo.attributes.position, cnt = pos.count;
    const colors = new Float32Array(cnt * 3);
    const cDeep = new THREE.Color(0x142a3c), cGreen = new THREE.Color(0x2e5068), cSnow = new THREE.Color(0xf4f9ff);
    const tmp = new THREE.Color();
    for (let i = 0; i < cnt; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const hy = THREE.MathUtils.clamp(y, 0, 1);
      const nz = 0.5 + 0.5 * Math.sin(a * 4.3 + seed * 3.1) * Math.sin(y * 20.0 + seed * 5.7);
      let sn = THREE.MathUtils.smoothstep(hy, 0.30, 0.95) * 0.88 + nz * 0.34 * (0.28 + hy * 0.95);
      sn = THREE.MathUtils.clamp(sn, 0, 1);
      tmp.copy(cDeep).lerp(cGreen, 0.30 + 0.70 * nz * (1 - hy * 0.35));
      tmp.lerp(cSnow, Math.pow(sn, 1.4));
      // 积雪自发光：夜间背光面也要看得出是雪
      const boost = 0.88 + sn * 1.25;
      tmp.multiplyScalar(boost);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }
  const firMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });

  /* ---------- 中景积雪冷杉：整圈分布（2 个 draw call） ---------- */
  const PINE_N = 26;
  const pineGeos = [firGeo(1.3), firGeo(4.6)];
  const pineIMs = pineGeos.map((g) => new THREE.InstancedMesh(g, firMat, PINE_N));
  for (let i = 0; i < PINE_N; i++) {
    const a = (i / PINE_N) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
    const d = 18.5 + Math.random() * 15;
    const px = Math.sin(a) * d, pz = Math.cos(a) * d;
    const hh = 2.6 + Math.random() * 3.0;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.283);
    col.setHex(0xdfeaff).multiplyScalar(0.86 + Math.random() * 0.24);
    const k = i % 2;
    m4.compose(v3.set(px, -0.05, pz), q, sc.set(hh * 1.05, hh, hh * 1.05));
    pineIMs[k].setMatrixAt(i, m4);
    pineIMs[k].setColorAt(i, col);
  }
  for (const im of pineIMs) { im.frustumCulled = false; villageGroup.add(im); }

  /* ---------- 路灯：环形小路 ---------- */
  const LS = 2.1;
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e2836, roughness: 0.7, metalness: 0.5 });
  const LAMP_N = 12;
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false });
  const lampParts = [
    { geo: new THREE.CylinderGeometry(0.022, 0.032, 1.5, 8), off: [0, 0.75, 0], mat: poleMat },
    { geo: new THREE.BoxGeometry(0.20, 0.035, 0.035), off: [0.09, 1.49, 0], mat: poleMat },
    { geo: new THREE.SphereGeometry(0.055, 12, 10), off: [0.17, 1.46, 0], mat: lampHeadMat },
    { geo: new THREE.ConeGeometry(0.085, 0.11, 6), off: [0.17, 1.53, 0], mat: poleMat },
  ];
  for (const part of lampParts) {
    const im = new THREE.InstancedMesh(part.geo, part.mat, LAMP_N);
    for (let i = 0; i < LAMP_N; i++) {
      const a = (i / LAMP_N) * Math.PI * 2 + 0.26;
      const d = 15.4 + (i % 2) * 0.6;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a + Math.PI / 2);
      const local = new THREE.Vector3(part.off[0], part.off[1], part.off[2]).applyQuaternion(q).multiplyScalar(LS);
      m4.compose(v3.set(Math.sin(a) * d + local.x, local.y, Math.cos(a) * d + local.z), q, sc.setScalar(LS));
      im.setMatrixAt(i, m4);
    }
    im.frustumCulled = false;
    villageGroup.add(im);
  }
  for (let i = 0; i < LAMP_N; i++) {
    const a = (i / LAMP_N) * Math.PI * 2 + 0.26;
    const d = 15.4 + (i % 2) * 0.6;
    const qx = a + Math.PI / 2;
    const local = new THREE.Vector3(0.17, 1.46, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), qx).multiplyScalar(LS);
    villageGlow.pos.push(Math.sin(a) * d + local.x, local.y, Math.cos(a) * d + local.z);
    villageGlow.size.push(1.0);
    villageGlow.col.push(1, 0.76, 0.42);
  }

  /* ---------- 栅栏：围成一圈 ---------- */
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x4a3627, roughness: 0.95 });
  const FENCE_N = 46, FR = 17.6;
  const postIm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.075, 0.62, 0.075), fenceMat, FENCE_N);
  const railIm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.06, 0.05), fenceMat, FENCE_N * 2);
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  for (let i = 0; i < FENCE_N; i++) {
    const a0 = (i / FENCE_N) * Math.PI * 2;
    const a1 = ((i + 1) / FENCE_N) * Math.PI * 2;
    p0.set(Math.sin(a0) * FR, 0, Math.cos(a0) * FR);
    p1.set(Math.sin(a1) * FR, 0, Math.cos(a1) * FR);
    m4.compose(v3.set(p0.x, 0.31, p0.z), new THREE.Quaternion(), sc.set(1, 1, 1));
    postIm.setMatrixAt(i, m4);
    const mx = (p0.x + p1.x) * 0.5, mz = (p0.z + p1.z) * 0.5;
    const dx = p1.x - p0.x, dz = p1.z - p0.z;
    const len = Math.hypot(dx, dz);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-dz, dx));
    m4.compose(v3.set(mx, 0.47, mz), q, sc.set(len, 1, 1));
    railIm.setMatrixAt(i * 2, m4);
    m4.compose(v3.set(mx, 0.23, mz), q, sc.set(len, 1, 1));
    railIm.setMatrixAt(i * 2 + 1, m4);
  }
  postIm.frustumCulled = false; railIm.frustumCulled = false;
  villageGroup.add(postIm); villageGroup.add(railIm);

  /* ---------- 远景雪山：连续山脊地形带（尖顶 + 沟壑 + 雪线，雾霾烘进顶点色） ---------- */
  const FOG_C = new THREE.Color(0x31506b);
  function mulberry(seed) {
    let t = seed >>> 0;
    return () => {
      t = (t + 0x6D2B79F5) >>> 0;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 一圈“山脊带”：角向用 ridged 多正弦叠出尖脊与不规则峰距，径向从山脚抬到脊线再落回
  function ridgeGeo(o) {
    const rnd = mulberry(o.seed);
    const NA = o.segA, NR = o.segR;
    const waves = o.waves.map((v) => ({ f: v[0], w: v[1], p: rnd() * 6.2832 }));
    const H = new Float32Array(NA);
    let hmax = 0.0001;
    for (let ia = 0; ia < NA; ia++) {
      const th = (ia / NA) * Math.PI * 2;
      let acc = 0, wsum = 0;
      for (let k = 0; k < waves.length; k++) {
        const wv = waves[k];
        const sv = Math.abs(Math.sin(wv.f * th * 0.5 + wv.p));
        const r = 1 - Math.pow(sv, 0.72);            // 脊：尖顶、圆谷
        acc += wv.w * Math.pow(r, 1.6);
        wsum += wv.w;
      }
      H[ia] = acc / wsum;
      if (H[ia] > hmax) hmax = H[ia];
    }
    for (let ia = 0; ia < NA; ia++) {
      H[ia] = o.hMin + Math.pow(H[ia] / hmax, 1.35) * (o.hMax - o.hMin);
    }
    const pos = [], col = [], idx = [];
    const cRock = new THREE.Color(0x16223a), cMid = new THREE.Color(0x3a5072), cSnow = new THREE.Color(0xf3f8ff);
    const tmp = new THREE.Color();
    for (let ia = 0; ia <= NA; ia++) {
      const th = (ia / NA) * Math.PI * 2;
      const crest = H[ia % NA];
      for (let ir = 0; ir <= NR; ir++) {
        const t = ir / NR;
        const prof = Math.pow(Math.sin(Math.PI * t), 1.1);
        const gully = 1
          + 0.13 * Math.sin(th * 31 + t * 13 + o.seed)
          + 0.07 * Math.sin(th * 67 - t * 21)
          + 0.045 * Math.sin(th * 113 + t * 37)          // 山脊上的支脊/冲沟
          + 0.025 * Math.sin(th * 191 - t * 61);
        const bump = (Math.sin(th * 79 + t * 57) * 0.42 + Math.sin(th * 157 - t * 103) * 0.19) * prof;
        const y = crest * prof * gully + bump - 0.6;
        const rr = o.R0 + (o.R1 - o.R0) * t
          + Math.sin(th * 23 + t * 7) * 1.6 * prof
          + Math.sin(th * 59 - t * 9) * 0.7 * prof;
        pos.push(Math.sin(th) * rr, y, Math.cos(th) * rr);

        const alt = THREE.MathUtils.clamp((y + 0.6) / o.hMax, 0, 1);
        tmp.copy(cRock).lerp(cMid, Math.pow(alt, 0.75));
        const sl = o.snowLine + 0.06 * Math.sin(th * 9 + o.seed * 0.7) + 0.03 * Math.sin(th * 23 + 2.1) + 0.02 * Math.sin(th * 51);
        if (alt > sl) {
          const k = Math.min(1, Math.pow((alt - sl) / 0.26, 0.8));
          tmp.lerp(cSnow, k * (0.80 + 0.16 * Math.sin(th * 41 + t * 11)));
        }
        tmp.multiplyScalar(0.94 + alt * 0.22);
        tmp.lerp(FOG_C, o.haze);
        col.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let ia = 0; ia < NA; ia++) {
      for (let ir = 0; ir < NR; ir++) {
        const a0 = ia * (NR + 1) + ir, a1 = a0 + 1;
        const b0 = (ia + 1) * (NR + 1) + ir, b1 = b0 + 1;
        idx.push(a0, b0, a1, a1, b0, b1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // 法线整体朝向球心（面向观众的山坡才会被月光照亮）
    const nrm = g.getAttribute('normal');
    let inward = 0;
    for (let i = 0; i < nrm.count; i += 7) {
      const px = pos[i * 3], pz = pos[i * 3 + 2];
      if (nrm.getX(i) * px + nrm.getZ(i) * pz < 0) inward++;
    }
    if (inward < nrm.count / 14) {
      for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
      nrm.needsUpdate = true;
    }
    return g;
  }

  const mtnMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 0, fog: false,
    side: THREE.FrontSide, flatShading: false,
  });
  villageGroup.add(new THREE.Mesh(ridgeGeo({
    seed: 11, R0: 60, R1: 98, hMin: 6.2, hMax: 14.5, snowLine: 0.60, haze: 0.32,
    waves: [[14, 1.0], [26, 0.55], [44, 0.30], [70, 0.15]], segA: 420, segR: 22,
  }), mtnMat));
  villageGroup.add(new THREE.Mesh(ridgeGeo({
    seed: 53, R0: 92, R1: 128, hMin: 10, hMax: 21, snowLine: 0.52, haze: 0.46,
    waves: [[11, 1.0], [19, 0.62], [33, 0.34], [57, 0.18]], segA: 400, segR: 20,
  }), mtnMat));
  villageGroup.add(new THREE.Mesh(ridgeGeo({
    seed: 91, R0: 120, R1: 166, hMin: 16, hMax: 32, snowLine: 0.46, haze: 0.60,
    waves: [[9, 1.0], [16, 0.6], [29, 0.32], [49, 0.16]], segA: 380, segR: 18,
  }), mtnMat));

  /* ---------- 远景针叶林：单几何积雪冷杉（3 个 draw call） ---------- */
  const FAR_N = 260;
  const farGeos = [firGeo(0.4, 4), firGeo(2.9, 4), firGeo(5.7, 5)];
  const farIMs = farGeos.map((g) => new THREE.InstancedMesh(g, firMat, FAR_N));
  for (let i = 0; i < FAR_N; i++) {
    const a = (i / FAR_N) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
    const d = 23 + Math.pow(Math.random(), 0.62) * 31;
    const hh = 2.0 + Math.pow(Math.random(), 0.8) * 5.2;
    const px = Math.sin(a) * d, pz = Math.cos(a) * d;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.283);
    col.setHex(0xcfdffa).multiplyScalar(0.80 + Math.random() * 0.26);
    const k = i % 3;
    m4.compose(v3.set(px, -0.05, pz), q, sc.set(hh * (0.92 + Math.random() * 0.22), hh, hh * (0.92 + Math.random() * 0.22)));
    farIMs[k].setMatrixAt(i, m4);
    farIMs[k].setColorAt(i, col);
  }
  for (const im of farIMs) { im.frustumCulled = false; villageGroup.add(im); }

  scene.add(villageGroup);
  return villageGroup;
}
buildVillage();

// 窗火柔光
{
  const gp = villageGlow.pos, gs = villageGlow.size, gc = villageGlow.col;
  if (gp.length) scene.add(makePoints(gp, gs, gc, { soft: 3.2, opacity: 0.5 }));
}

/* ================= 村落烟囱炊烟与路灯体积光锥 ================= */
const chimneySmoke = (() => {
  const puffs = [];
  const N = IS_MOBILE ? 36 : 78;
  const pos = new Float32Array(N * 3);
  const sz = new Float32Array(N);
  const col = new Float32Array(N * 3);
  // 从村落木屋位置采样若干烟囱口
  const sources = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.18;
    const d = 24.5 + (i % 3) * 3.8;
    sources.push({ x: Math.sin(a) * d, y: 3.4 + (i % 2) * 0.7, z: Math.cos(a) * d });
  }
  for (let i = 0; i < N; i++) {
    const s = sources[i % sources.length];
    const age = Math.random();
    puffs.push({ s, age, sp: 0.11 + Math.random() * 0.06, drift: Math.random() * 6.28 });
    pos[i * 3] = s.x; pos[i * 3 + 1] = s.y + age * 4.2; pos[i * 3 + 2] = s.z;
    sz[i] = 0.45 + age * 1.1;
    col[i * 3] = 0.78; col[i * 3 + 1] = 0.84; col[i * 3 + 2] = 0.94;
  }
  const pts = makePoints(pos, sz, col, { soft: 2.6, opacity: 0.24 });
  pts.userData.puffs = puffs;
  scene.add(pts);
  return pts;
})();

// 路灯下的暖色光锥与雪地光斑
(function buildLampCones() {
  const coneGeo = new THREE.ConeGeometry(1.45, 3.05, 16, 1, true);
  coneGeo.translate(0, -1.525, 0);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffc87a, transparent: true, opacity: 0.065,
    depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const poolGeo = new THREE.CircleGeometry(1.65, 20);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    color: 0xffc472, transparent: true, opacity: 0.11,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const LAMP_N = 12, LS = 2.1;
  for (let i = 0; i < LAMP_N; i++) {
    const a = (i / LAMP_N) * Math.PI * 2 + 0.26;
    const d = 15.4 + (i % 2) * 0.6;
    const qx = a + Math.PI / 2;
    const local = new THREE.Vector3(0.17, 1.46, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), qx).multiplyScalar(LS);
    const lx = Math.sin(a) * d + local.x, lz = Math.cos(a) * d + local.z;
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(lx, local.y, lz);
    villageGroup.add(cone);
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.set(lx, groundHeight(lx, lz) + 0.025, lz);
    villageGroup.add(pool);
  }
})();

  return { villageGroup, chimneySmoke };
}
