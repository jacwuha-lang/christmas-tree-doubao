import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight, makePoints } from './environment.js';

const UP = new THREE.Vector3(0, 1, 0);
export const GOLD_MAT = new THREE.MeshPhysicalMaterial({ color: 0xe6c07a, metalness: 1.0, roughness: 0.22, envMapIntensity: 1.6 });
export const SILVER_MAT = new THREE.MeshPhysicalMaterial({ color: 0xdfe7f3, metalness: 1.0, roughness: 0.16, envMapIntensity: 1.8 });

const CONTACT_TEX = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.88)');
  g.addColorStop(0.42, 'rgba(0,0,0,0.44)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
export function contactShadow(w, d, opacity = 0.5, y = 0.006) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: CONTACT_TEX, transparent: true, opacity, depthWrite: false, color: 0x081426 })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}


export const TREE = { base: 0.50, top: 3.98, h: 3.46, rBase: 1.80, rTop: 0.05 };
export function silhouette(y) {
  const t = THREE.MathUtils.clamp((y - TREE.base) / TREE.h, 0, 1);
  return Math.pow(1 - t, 0.82) * TREE.rBase + TREE.rTop;
}
// 已挂载物体的占位表：新挂饰不能和已有球/礼盒重叠

export function createTreeAndDecor({ renderer, IS_MOBILE, NEEDLE_SCALE }) {
const spots = [];
function spotFree(x, y, z, r) {
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    const dx = s.x - x, dy = s.y - y, dz = s.z - z;
    if (dx * dx + dy * dy + dz * dz < Math.pow(s.r + r + 0.015, 2)) return false;
  }
  return true;
}
function spotAdd(x, y, z, r) { spots.push({ x, y, z, r }); }

// 细线（吊绳）：从 a 拉到 b
const ROPE_MAT = new THREE.MeshStandardMaterial({ color: 0xc9a86a, roughness: 0.6, metalness: 0.5 });
function ropeBetween(a, b, rad = 0.0021) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.001, dir.length());
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 4), ROPE_MAT);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/* ================= 松树 ================= */
const NEEDLE_GEO = new THREE.ConeGeometry(1, 1, 3, 1, true);
NEEDLE_GEO.translate(0, 0.5, 0);
const NEEDLE_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff, roughness: 0.64, metalness: 0,
  flatShading: true, emissive: 0x02100a, emissiveIntensity: 0.55,
});
const SNOW_GEO = new THREE.IcosahedronGeometry(1, 1);
const SNOW_ON_TREE_MAT = new THREE.MeshStandardMaterial({ color: 0xdae6f6, roughness: 0.96, metalness: 0, envMapIntensity: 0.55 });
const TWIG_GEO = new THREE.CylinderGeometry(1, 0.72, 1, 5, 1, true);
const TWIG_MAT = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.94, metalness: 0 });

// 每根枝条的枝梢位置（树本地坐标），挂饰直接挂在枝头上，既不会陷进树里也不会悬空
const BRANCH_TIPS = [];
const _q = new THREE.Quaternion();
const _m4 = new THREE.Matrix4();
const _v3 = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _v3scale = new THREE.Vector3();
const _q2 = new THREE.Quaternion();
const _YAXIS = new THREE.Vector3(0, 1, 0);
// 扁平挂饰（雪花/蝴蝶结）需要始终正面对着镜头
const faceCamNodes = [];
const _col = new THREE.Color();
const _euler = new THREE.Euler();
let NEEDLE_TOTAL = 0;

class InstanceData {
  constructor() { this.mat = []; this.col = []; }
  needle(pos, dir, len, thick, r, g, b) {
    NEEDLE_TOTAL++;
    _q.setFromUnitVectors(UP, dir);
    _m4.compose(pos, _q, _v3scale.set(thick, len, thick));
    const e = _m4.elements;
    for (let i = 0; i < 16; i++) this.mat.push(e[i]);
    this.col.push(r, g, b);
  }
  blob(pos, sx, sy, sz) {
    _q.setFromEuler(_euler.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28));
    _m4.compose(pos, _q, _v3scale.set(sx, sy, sz));
    const e = _m4.elements;
    for (let i = 0; i < 16; i++) this.mat.push(e[i]);
    this.col.push(1, 1, 1);
  }
  twig(a, b, radius) {
    const mid = _v3.copy(a).add(b).multiplyScalar(0.5);
    const dir = _v3b.copy(b).sub(a);
    const len = dir.length();
    _q.setFromUnitVectors(UP, dir.normalize());
    _m4.compose(mid, _q, new THREE.Vector3(radius, len, radius));
    const e = _m4.elements;
    for (let i = 0; i < 16; i++) this.mat.push(e[i]);
  }
  build(geo, mat, name) {
    const n = this.mat.length / 16;
    if (!n) return null;
    const im = new THREE.InstancedMesh(geo, mat, n);
    im.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(this.mat), 16);
    if (this.col.length) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.col), 3);
    im.frustumCulled = false;
    im.name = name;
    return im;
  }
}

function needlesAlongCurve(curve, count, lenMin, lenMax, out, hueBase) {
  const steps = Math.max(6, Math.round(count / 3));
  const p = new THREE.Vector3(), tan = new THREE.Vector3();
  const aAxis = new THREE.Vector3(), bAxis = new THREE.Vector3(), dir = new THREE.Vector3();
  for (let i = 0; i < steps; i++) {
    const s = (i + 0.5) / steps;
    curve.getPointAt(s, p);
    curve.getTangentAt(s, tan).normalize();
    aAxis.copy(Math.abs(tan.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).cross(tan).normalize();
    bAxis.crossVectors(tan, aAxis).normalize();
    const perStep = Math.max(1, Math.round(count / steps));
    for (let k = 0; k < perStep; k++) {
      const az = Math.random() * Math.PI * 2;
      const phi = 0.42 + Math.random() * 0.62;
      dir.copy(tan).multiplyScalar(Math.cos(phi))
        .addScaledVector(aAxis, Math.cos(az) * Math.sin(phi))
        .addScaledVector(bAxis, Math.sin(az) * Math.sin(phi));
      dir.y -= 0.34;
      dir.normalize();
      const len = lenMin + Math.random() * (lenMax - lenMin);
      const lit = THREE.MathUtils.clamp(s * 0.9 + (hueBase - 0.5) * 0.25, 0, 1);
      _col.setHSL(0.338 + Math.random() * 0.032, 0.38 + Math.random() * 0.16, 0.062 + lit * 0.105 + Math.random() * 0.022);
      out.needle(
        _v3.set(p.x + (Math.random() - 0.5) * 0.012, p.y + (Math.random() - 0.5) * 0.012, p.z + (Math.random() - 0.5) * 0.012),
        dir, len, 0.0036 + Math.random() * 0.0016, _col.r, _col.g, _col.b
      );
    }
  }
}

function buildFir() {
  const tree = new THREE.Group();
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.01, 1.2, 0.01),
    new THREE.Vector3(-0.01, 2.6, 0), new THREE.Vector3(0.005, 3.9, 0),
  ]);
  const trunk = new THREE.Mesh(
    new THREE.TubeGeometry(trunkCurve, 40, 0.072, 14, false),
    new THREE.MeshStandardMaterial({ color: 0x33241a, roughness: 0.96, metalness: 0 })
  );
  trunk.castShadow = true; trunk.receiveShadow = true;
  tree.add(trunk);
  const buttress = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.17, 0.45, 14),
    new THREE.MeshStandardMaterial({ color: 0x2e2117, roughness: 0.96 })
  );
  buttress.position.y = 0.2; buttress.castShadow = true;
  tree.add(buttress);

  const WHORLS = IS_MOBILE ? 20 : 26;
  const branchRecords = [];
  for (let wi = 0; wi < WHORLS; wi++) {
    const t = wi / (WHORLS - 1);
    const y = TREE.base + Math.pow(t, 0.92) * TREE.h;
    const rMax = silhouette(y);
    const perWhorl = Math.round(THREE.MathUtils.lerp(11, 5, t) + Math.random() * 1.4);
    const phase = wi * 2.39996;
    for (let bi = 0; bi < perWhorl; bi++) {
      const ang = phase + (bi / perWhorl) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const len = rMax * (0.78 + Math.random() * 0.30) * (0.92 + Math.random() * 0.16);
      if (len < 0.09) continue;
      branchRecords.push({ y, ang, len, t });
    }
  }

  for (let wi = 0; wi < WHORLS; wi++) {
    const whorl = new THREE.Group();
    whorl.position.y = TREE.base + Math.pow(wi / (WHORLS - 1), 0.92) * TREE.h;
    whorl.userData.phase = Math.random() * Math.PI * 2;
    whorl.userData.amp = 0.0035 + Math.random() * 0.004;
    tree.add(whorl);

    const needles = new InstanceData();
    const twigs = new InstanceData();
    const snowClumps = new InstanceData();
    const my = branchRecords.filter(b => b.y === whorl.position.y);

    for (const br of my) {
      const dir = new THREE.Vector3(Math.cos(br.ang), 0, Math.sin(br.ang));
      const attach = new THREE.Vector3(0, 0, 0);
      const tilt = -0.16 + br.t * 0.40;
      const p1 = attach.clone().addScaledVector(dir, br.len * 0.34).add(new THREE.Vector3(0, tilt * br.len * 0.34, 0));
      const p2 = attach.clone().addScaledVector(dir, br.len * 0.70).add(new THREE.Vector3(0, tilt * br.len * 0.70 - br.len * 0.075, 0));
      const p3 = attach.clone().addScaledVector(dir, br.len * 1.0).add(new THREE.Vector3(0, tilt * br.len - br.len * 0.02, 0));
      const curve = new THREE.CatmullRomCurve3([attach.clone(), p1, p2, p3]);
      const N = 14;
      for (let i = 0; i < N; i++) {
        twigs.twig(curve.getPointAt(i / N), curve.getPointAt((i + 1) / N), THREE.MathUtils.lerp(0.020, 0.004, i / N));
      }
      needlesAlongCurve(curve, Math.round((210 + br.len * 540) * NEEDLE_SCALE), 0.05, 0.098, needles, br.t);

      const clumps = 1 + Math.round(br.len * 1.4);
      for (let c = 0; c < clumps; c++) {
        const u = 0.12 + Math.random() * 0.84;
        const cp = curve.getPointAt(u);
        const ssize = (0.006 + Math.random() * 0.005) * (1 - u * 0.3);
        snowClumps.blob(_v3.set(cp.x + (Math.random() - 0.5) * 0.05, cp.y + 0.010 + Math.random() * 0.010, cp.z + (Math.random() - 0.5) * 0.05),
          ssize * 2.2, ssize * 0.22, ssize * 2.0);
      }

      const subCount = 3 + Math.round(br.len * 2.2);
      for (let s = 0; s < subCount; s++) {
        const u = 0.24 + (s / Math.max(1, subCount - 1)) * 0.72;
        const base = curve.getPointAt(u);
        const tan = curve.getTangentAt(u).normalize();
        const side = new THREE.Vector3().crossVectors(tan, UP).normalize();
        if (side.lengthSq() < 0.01) continue;
        const sgn = s % 2 === 0 ? 1 : -1;
        const sdir = tan.clone().multiplyScalar(0.45).addScaledVector(side, sgn * 0.86)
          .add(new THREE.Vector3(0, -0.14 + Math.random() * 0.2, 0)).normalize();
        const slen = br.len * (0.24 + Math.random() * 0.22) * (1 - u * 0.35);
        const q1 = base.clone().addScaledVector(sdir, slen * 0.5).add(new THREE.Vector3(0, -slen * 0.10, 0));
        const q2 = base.clone().addScaledVector(sdir, slen).add(new THREE.Vector3(0, -slen * 0.06, 0));
        const scurve = new THREE.CatmullRomCurve3([base, q1, q2]);
        for (let i = 0; i < 6; i++) {
          twigs.twig(scurve.getPointAt(i / 6), scurve.getPointAt((i + 1) / 6), THREE.MathUtils.lerp(0.008, 0.002, i / 6));
        }
        needlesAlongCurve(scurve, Math.round((100 + slen * 560) * NEEDLE_SCALE), 0.045, 0.088, needles, br.t * 1.1);
        if (Math.random() < 0.45) {
          const cp = scurve.getPointAt(0.4 + Math.random() * 0.5);
          const ss = 0.006 + Math.random() * 0.006;
          snowClumps.blob(_v3.set(cp.x, cp.y + 0.009, cp.z), ss * 2.1, ss * 0.20, ss * 1.8);
        }
      }

      const tip = curve.getPointAt(1);
      BRANCH_TIPS.push({ x: tip.x, y: whorl.position.y + tip.y, z: tip.z, ang: br.ang, len: br.len });
      const tipDir = curve.getTangentAt(1).normalize();
      for (let k = 0; k < 14; k++) {
        const d = tipDir.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.2) * 0.4, (Math.random() - 0.5) * 0.5)).normalize();
        _col.setHSL(0.33, 0.45, 0.11 + Math.random() * 0.09);
        needles.needle(tip.clone(), d, 0.055 + Math.random() * 0.04, 0.004, _col.r, _col.g, _col.b);
      }
    }

    const needleMesh = needles.build(NEEDLE_GEO, NEEDLE_MAT, 'needles');
    const twigMesh = twigs.build(TWIG_GEO, TWIG_MAT, 'twigs');
    const snowMesh = snowClumps.build(SNOW_GEO, SNOW_ON_TREE_MAT, 'snowOnTree');
    if (needleMesh) whorl.add(needleMesh);
    if (twigMesh) { twigMesh.castShadow = true; whorl.add(twigMesh); }
    if (snowMesh) whorl.add(snowMesh);
  }
  return tree;
}


function bauble(color, radius, mat) {
  const g = new THREE.Group();
  const m = mat || new THREE.MeshPhysicalMaterial({
    color, metalness: 0.95, roughness: 0.1 + Math.random() * 0.08,
    emissive: new THREE.Color(color).multiplyScalar(0.12),
    envMapIntensity: 4.6, clearcoat: 1.0, clearcoatRoughness: 0.08,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 28), m);
  ball.castShadow = true;
  g.add(ball);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.27, radius * 0.2, 14), GOLD_MAT);
  cap.position.y = radius * 0.96;
  g.add(cap);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.15, radius * 0.03, 8, 18), GOLD_MAT);
  ring.position.y = radius * 1.12;
  g.add(ring);
  return g;
}

function snowflakeOrnament(scale = 1, color = 0xf4f8ff) {
  const parts = [];
  const arm = 0.075 * scale;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const main = new THREE.BoxGeometry(0.009 * scale, arm, 0.006 * scale);
    main.translate(0, arm / 2, 0); main.rotateZ(a); parts.push(main);
    for (const sgn of [-1, 1]) {
      const tw = new THREE.BoxGeometry(0.0055 * scale, arm * 0.42, 0.005 * scale);
      tw.translate(0, arm * 0.21, 0); tw.rotateZ(sgn * 0.75); tw.translate(0, arm * 0.52, 0); tw.rotateZ(a);
      parts.push(tw);
    }
  }
  const hub = new THREE.CylinderGeometry(0.012 * scale, 0.012 * scale, 0.012 * scale, 8);
  hub.rotateX(Math.PI / 2); parts.push(hub);
  const geo = mergeGeometries(parts, false);
  const mat = new THREE.MeshPhysicalMaterial({
    color, metalness: 0.55, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.2,
    emissive: 0x7fa6ff, emissiveIntensity: 0.42, envMapIntensity: 1.3,
  });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat));
  return g;
}

function ribbonBow(scale = 1, color = 0xe8dcc0) {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.34, metalness: 0.2, clearcoat: 0.65, clearcoatRoughness: 0.28,
    sheen: 1, sheenColor: new THREE.Color(0xfff2d8), sheenRoughness: 0.35,
    side: THREE.DoubleSide, envMapIntensity: 1.5,
  });
  const L = 0.082 * scale, H = 0.052 * scale, tubeR = 0.0105 * scale;
  for (const sgn of [-1, 1]) {
    const pts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(sgn * L * 0.42, H * 0.92, 0.012 * scale),
      new THREE.Vector3(sgn * L * 0.96, H * 0.20, 0),
      new THREE.Vector3(sgn * L * 0.60, -H * 0.62, 0.008 * scale),
      new THREE.Vector3(sgn * L * 0.14, -H * 0.10, 0),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.55);
    const loop = new THREE.Mesh(new THREE.TubeGeometry(curve, 26, tubeR, 8, false), mat);
    loop.scale.z = 0.34; loop.castShadow = true;
    g.add(loop);

    const tailShape = new THREE.Shape();
    const tw = 0.024 * scale, tl = 0.115 * scale;
    tailShape.moveTo(-tw, 0); tailShape.lineTo(tw, 0);
    tailShape.lineTo(tw * 0.92, -tl); tailShape.lineTo(0, -tl * 0.78); tailShape.lineTo(-tw * 0.92, -tl);
    tailShape.closePath();
    const tail = new THREE.Mesh(
      new THREE.ExtrudeGeometry(tailShape, { depth: 0.004 * scale, bevelEnabled: false, curveSegments: 2 }), mat
    );
    tail.position.set(sgn * 0.012 * scale, -0.006 * scale, 0);
    tail.rotation.z = sgn * 0.22; tail.rotation.y = sgn * 0.18;
    tail.castShadow = true;
    g.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.TorusGeometry(0.016 * scale, 0.0075 * scale, 8, 16), mat);
  knot.scale.set(1.0, 1.15, 0.7); knot.rotation.y = Math.PI / 2; knot.castShadow = true;
  g.add(knot);
  return g;
}

const fairyGlowUniforms = { uTime: { value: 0 } };
let magicMotes = null;

function candyCaneOrnament(scale = 1, stripeHex = '#b93232') {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#faf6f0'; x.fillRect(0, 0, 64, 128);
  x.fillStyle = stripeHex;
  for (let i = -64; i < 192; i += 24) {
    x.beginPath();
    x.moveTo(0, i); x.lineTo(64, i + 32); x.lineTo(64, i + 45); x.lineTo(0, i + 13);
    x.closePath(); x.fill();
  }
  x.fillStyle = 'rgba(218,180,110,0.45)';
  for (let i = -50; i < 192; i += 24) {
    x.beginPath();
    x.moveTo(0, i); x.lineTo(64, i + 32); x.lineTo(64, i + 34); x.lineTo(0, i + 2);
    x.closePath(); x.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3.2);
  const pts = [
    new THREE.Vector3(0, -0.115 * scale, 0),
    new THREE.Vector3(0, 0.025 * scale, 0),
    new THREE.Vector3(0.014 * scale, 0.062 * scale, 0),
    new THREE.Vector3(0.044 * scale, 0.064 * scale, 0),
    new THREE.Vector3(0.056 * scale, 0.032 * scale, 0),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const caneMat = new THREE.MeshPhysicalMaterial({
    map: tex, roughness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.08, envMapIntensity: 1.9,
  });
  const rad = 0.011 * scale;
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 26, rad, 10, false), caneMat);
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  for (const ep of [pts[0], pts[pts.length - 1]]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(rad, 8, 6), caneMat);
    cap.position.copy(ep); g.add(cap);
  }
  const bow = ribbonBow(0.36 * scale, stripeHex === '#b93232' ? 0x2f6b4f : 0xc83a3a);
  bow.position.set(0.002 * scale, 0.004 * scale, rad * 0.9);
  g.add(bow);
  return g;
}

function icicleOrnament(scale = 1) {
  const g = new THREE.Group();
  // 多节水波棱面冰柱轮廓（LatheGeometry 做出天然冰凌垂坠感）
  const prof = [
    new THREE.Vector2(0.0004 * scale, -0.165 * scale),
    new THREE.Vector2(0.0048 * scale, -0.125 * scale),
    new THREE.Vector2(0.0085 * scale, -0.092 * scale),
    new THREE.Vector2(0.0072 * scale, -0.072 * scale),
    new THREE.Vector2(0.0135 * scale, -0.042 * scale),
    new THREE.Vector2(0.0115 * scale, -0.022 * scale),
    new THREE.Vector2(0.0175 * scale, -0.006 * scale),
    new THREE.Vector2(0.0080 * scale, 0.006 * scale),
    new THREE.Vector2(0.0004 * scale, 0.010 * scale),
  ];
  const geo = new THREE.LatheGeometry(prof, 7);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f4ff, metalness: 0.05, roughness: 0.05,
    transmission: 0.72, ior: 1.48, thickness: 0.08,
    clearcoat: 1.0, clearcoatRoughness: 0.04,
    emissive: 0x8cc6ff, emissiveIntensity: 0.34,
    transparent: true, opacity: 0.88, envMapIntensity: 3.2,
  });
  const body = new THREE.Mesh(geo, mat);
  body.castShadow = false;
  g.add(body);
  // 顶部八面体水晶钻冠 + 银色挂环
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.015 * scale, 0), mat);
  gem.scale.set(1, 1.35, 1); gem.position.y = 0.008 * scale; g.add(gem);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.007 * scale, 0.009 * scale, 0.010 * scale, 8), SILVER_MAT);
  cap.position.y = 0.022 * scale; g.add(cap);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0075 * scale, 0.0018 * scale, 6, 14), SILVER_MAT);
  ring.position.y = 0.030 * scale; g.add(ring);
  return g;
}

function buildDecor(tree) {
  // 灯线
  const wirePts = [];
  const STEPS = 460;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const y = TREE.base + 0.05 + t * (TREE.h - 0.12);
    const ang = t * Math.PI * 7.2;
    const r = silhouette(y) * 0.93;
    wirePts.push(new THREE.Vector3(Math.sin(ang) * r, y, Math.cos(ang) * r));
  }
  const wireCurve = new THREE.CatmullRomCurve3(wirePts);
  tree.add(new THREE.Mesh(
    new THREE.TubeGeometry(wireCurve, 620, 0.0013, 5, false),
    new THREE.MeshStandardMaterial({ color: 0x5d5347, roughness: 0.7, metalness: 0.3 })
  ));

  const bulbGeo = new THREE.SphereGeometry(0.017, 12, 10);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd194, toneMapped: false });
  const bulbCount = 136;
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCount);
  const glowPos = [], glowSize = [], glowCol = [], glowPhase = [];
  for (let i = 0; i < bulbCount; i++) {
    const t = i / (bulbCount - 1);
    const p = wireCurve.getPointAt(THREE.MathUtils.clamp(t * 0.985 + 0.004, 0, 1));
    _m4.makeTranslation(p.x, p.y, p.z);
    bulbs.setMatrixAt(i, _m4);
    glowPos.push(p.x, p.y, p.z);
    glowSize.push(0.105 + Math.random() * 0.05);
    glowPhase.push(Math.random() * Math.PI * 2);
    const warm = Math.random() < 0.84;
    const c = warm
      ? new THREE.Color().setHSL(0.085 + Math.random() * 0.025, 0.82, 0.68)
      : new THREE.Color().setHSL(0.56 + Math.random() * 0.04, 0.72, 0.78);
    glowCol.push(c.r, c.g, c.b);
  }
  tree.add(bulbs);
  // 带闪烁呼吸动画的彩灯光晕
  {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(glowPos, 3));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(glowSize, 1));
    geo.setAttribute('aColor', new THREE.Float32BufferAttribute(glowCol, 3));
    geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(glowPhase, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPR: { value: renderer.getPixelRatio() }, uTime: fairyGlowUniforms.uTime },
      vertexShader: `
        attribute float aSize; attribute vec3 aColor; attribute float aPhase;
        varying vec3 vColor; varying float vTw; uniform float uPR; uniform float uTime;
        void main(){
          vColor = aColor;
          vTw = 0.62 + 0.38 * sin(uTime * 2.1 + aPhase) * (0.7 + 0.3 * cos(uTime * 3.7 - aPhase * 1.3));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (0.85 + 0.30 * vTw) * uPR * (420.0 / max(0.001, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vColor; varying float vTw;
        void main(){
          float r = length(gl_PointCoord - vec2(0.5));
          float s = smoothstep(0.5, 0.0, r);
          float a = pow(max(s, 0.0001), 1.85) * step(0.001, s);
          if (!(a >= 0.004)) discard;
          gl_FragColor = vec4(vColor * (0.9 + 0.35 * vTw), clamp(a * 0.82 * vTw, 0.0, 1.0));
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    tree.add(new THREE.Points(geo, mat));
  }

  // 环绕圣诞树的魔法金粉/冰晶微粒
  {
    const mn = IS_MOBILE ? 36 : 72;
    const mp = [], ms = [], mc = [], mMeta = [];
    for (let i = 0; i < mn; i++) {
      const y = TREE.base + Math.random() * (TREE.h + 0.3);
      const r = silhouette(y) + 0.25 + Math.random() * 0.85;
      const a = Math.random() * Math.PI * 2;
      mp.push(Math.sin(a) * r, y, Math.cos(a) * r);
      ms.push(0.045 + Math.random() * 0.055);
      const isGold = Math.random() < 0.65;
      const cc = new THREE.Color(isGold ? 0xffdfa0 : 0x9fd2ff);
      mc.push(cc.r, cc.g, cc.b);
      mMeta.push({ a, r, y, sp: (0.14 + Math.random() * 0.22) * (Math.random() < 0.5 ? 1 : -1), ph: Math.random() * 6.28 });
    }
    magicMotes = makePoints(mp, ms, mc, { soft: 2.1, opacity: 0.72 });
    magicMotes.userData.meta = mMeta;
    tree.add(magicMotes);
  }

  // 彩球
  const palette = [0xe6c07a, 0xf2f6fc, 0x9fb6d8, 0xc9d6e8, 0xb0754a, 0x6d8fbf, 0x9a3f3a];
  const ballCount = IS_MOBILE ? 24 : 38;
  for (let i = 0; i < ballCount; i++) {
    const t = Math.pow(Math.random(), 0.8);
    const radius = THREE.MathUtils.lerp(0.105, 0.062, t) * (0.85 + Math.random() * 0.30);
    const isSilver = i % 3 === 0;
    const b = bauble(isSilver ? 0xdfe7f3 : palette[i % palette.length], radius, isSilver ? SILVER_MAT.clone() : undefined);
    const holder = new THREE.Group();
    holder.position.copy(pickBranchTip(radius * 1.05, -radius * 1.16));
    b.position.y = -radius * 1.16; holder.add(b);
    holder.userData.sway = { phase: Math.random() * 6.28, speed: 0.6 + Math.random() * 0.6, amp: 0.02 + Math.random() * 0.03 };
    tree.add(holder);
  }

  // 雪花
  for (let i = 0; i < 10; i++) {
    const y = TREE.base + 0.5 + Math.random() * (TREE.h - 1.2);
    const ang = (Math.random() - 0.5) * 2.8;
    const r = silhouette(y) * (0.78 + Math.random() * 0.16);
    const flake = snowflakeOrnament(0.9 + Math.random() * 0.5);
    const holder = new THREE.Group();
    holder.position.set(Math.sin(ang) * r, y, Math.cos(ang) * r);
    flake.position.y = -0.14;
    holder.add(flake);
    faceCamNodes.push(flake);
    holder.userData.sway = { phase: Math.random() * 6.28, speed: 0.5 + Math.random() * 0.4, amp: 0.03 };
    tree.add(holder);
  }

  // 拐杖糖与冰晶吊坠
  for (let i = 0; i < (IS_MOBILE ? 5 : 8); i++) {
    const cane = candyCaneOrnament(0.88 + Math.random() * 0.32);
    const holder = new THREE.Group();
    holder.position.copy(pickBranchTip(0.06, -0.08));
    cane.rotation.y = Math.random() * Math.PI * 2;
    holder.add(cane);
    holder.userData.sway = { phase: Math.random() * 6.28, speed: 0.65, amp: 0.025 };
    tree.add(holder);
  }
  for (let i = 0; i < (IS_MOBILE ? 6 : 10); i++) {
    const ic = icicleOrnament(0.85 + Math.random() * 0.45);
    const holder = new THREE.Group();
    holder.position.copy(pickBranchTip(0.04, -0.09));
    holder.add(ic);
    holder.userData.sway = { phase: Math.random() * 6.28, speed: 0.85, amp: 0.02 };
    tree.add(holder);
  }

  // 缎带结
  for (let i = 0; i < 4; i++) {
    const y = TREE.base + 0.45 + Math.random() * (TREE.h - 0.9);
    const ang = Math.random() * Math.PI * 2;
    const r = silhouette(y) * (0.9 + Math.random() * 0.08);
    const bow = ribbonBow(0.78 + Math.random() * 0.32, i % 2 ? 0xe8dcc0 : 0xdccbaa);
    const holder = new THREE.Group();
    holder.position.set(Math.sin(ang) * r, y, Math.cos(ang) * r);
    bow.position.y = -0.02; bow.rotation.x = -0.25;
    const yawNode = new THREE.Group();
    yawNode.add(bow);
    holder.add(yawNode);
    faceCamNodes.push(yawNode);
    tree.add(holder);
  }

  // 精修 3D 多面棱柱伯利恒树顶星（立体菱面主星 + 错位金芒辅星 + 镂空金环 + 水晶镶嵌 + 螺旋金属顶座）
  const starGroup = new THREE.Group();
  starGroup.position.y = TREE.top + 0.30;

  const makeFacetedStarGeo = (points, rOut, rIn, depth) => {
    const verts = [];
    const pushTri = (a, b, c) => { verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); };
    const ring = [];
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? rOut : rIn;
      const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
      ring.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
    }
    const front = [0, 0, depth], back = [0, 0, -depth];
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const p0 = ring[i], p1 = ring[(i + 1) % n];
      pushTri(front, p0, p1);
      pushTri(back, p1, p0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.computeVertexNormals();
    return g;
  };

  const starGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7d27e, metalness: 0.92, roughness: 0.16,
    emissive: 0xffb347, emissiveIntensity: 0.42,
    clearcoat: 1.0, clearcoatRoughness: 0.10, envMapIntensity: 2.8,
  });
  const rayGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6b85c, metalness: 0.94, roughness: 0.22,
    emissive: 0xffa63d, emissiveIntensity: 0.26, envMapIntensity: 2.2,
  });
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: 0xfff8e8, metalness: 0.1, roughness: 0.04,
    clearcoat: 1.0, emissive: 0xffe4a8, emissiveIntensity: 0.85, envMapIntensity: 3.5,
  });

  // 1. 主体 3D 立体切面五角星
  const mainStar = new THREE.Mesh(makeFacetedStarGeo(5, 0.285, 0.105, 0.078), starGoldMat);
  mainStar.castShadow = true;
  starGroup.add(mainStar);

  // 2. 错位 36° 细芒辅星（丰富剪影层次）
  const subStar = new THREE.Mesh(makeFacetedStarGeo(5, 0.205, 0.068, 0.042), rayGoldMat);
  subStar.rotation.z = Math.PI / 5;
  starGroup.add(subStar);

  // 3. 精致双层镂空金环与内嵌 10 颗切面晶钻
  const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.0085, 12, 48), starGoldMat);
  starGroup.add(outerHalo);
  const innerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.006, 10, 36), rayGoldMat);
  starGroup.add(innerHalo);
  const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 1), gemMat);
  coreGem.scale.set(1, 1, 0.72);
  starGroup.add(coreGem);
  for (let i = 0; i < 5; i++) {
    const aOut = (i / 5) * Math.PI * 2 + Math.PI / 2;
    const aIn = aOut + Math.PI / 5;
    for (const zSgn of [-1, 1]) {
      const g1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.013, 0), gemMat);
      g1.position.set(Math.cos(aOut) * 0.155, Math.sin(aOut) * 0.155, zSgn * 0.030);
      starGroup.add(g1);
      const g2 = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 8, 6), gemMat);
      g2.position.set(Math.cos(aIn) * 0.102, Math.sin(aIn) * 0.102, zSgn * 0.022);
      starGroup.add(g2);
    }
  }

  // 4. 螺旋金丝底座（自然套在冷杉树顶枝尖）
  const coilPts = [];
  for (let i = 0; i <= 36; i++) {
    const u = i / 36;
    const ang = u * Math.PI * 6.5;
    const r = THREE.MathUtils.lerp(0.052, 0.018, u);
    coilPts.push(new THREE.Vector3(Math.cos(ang) * r, -0.34 + u * 0.18, Math.sin(ang) * r));
  }
  const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 48, 0.0048, 8, false), rayGoldMat);
  starGroup.add(coil);

  starGroup.userData.sway = { phase: 0.4, speed: 0.55, amp: 0.012 };
  tree.add(starGroup);
  const star = starGroup;

  // 星星的常亮辉光（用 Sprite，任何角度都朝着镜头，不会转到背面就变暗）
  {
    const gc = document.createElement('canvas');
    gc.width = gc.height = 128;
    const gx = gc.getContext('2d');
    const rg = gx.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,246,222,1)');
    rg.addColorStop(0.24, 'rgba(255,206,132,0.72)');
    rg.addColorStop(0.55, 'rgba(255,170,90,0.20)');
    rg.addColorStop(1, 'rgba(255,150,70,0)');
    gx.fillStyle = rg; gx.fillRect(0, 0, 128, 128);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(gc), color: 0xffffff,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      toneMapped: false, opacity: 0.85,
    }));
    sp.scale.set(1.35, 1.35, 1);
    sp.position.copy(star.position);
    tree.add(sp);
  }

  tree.add(makePoints([0, TREE.top + 0.29, 0], [0.30], [1.0, 0.82, 0.55], { soft: 4.6, opacity: 0.05 }));
  const starLight = new THREE.PointLight(0xffc98a, 0.42, 2.6, 2);
  starLight.position.set(0, TREE.top + 0.16, 0.12);
  tree.add(starLight);
}

/* ================= 礼盒 ================= */
function paperTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  if (kind === 'gold') {
    x.fillStyle = '#d8b06a'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 512; i += 12) {
      const g = x.createLinearGradient(i, 0, i + 12, 0);
      g.addColorStop(0, 'rgba(255,235,190,.30)');
      g.addColorStop(0.5, 'rgba(120,85,35,.18)');
      g.addColorStop(1, 'rgba(255,240,205,.26)');
      x.fillStyle = g; x.fillRect(i, 0, 12, 512);
    }
  } else if (kind === 'navy') {
    x.fillStyle = '#1d3358'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 46; i++) {
      const px = Math.random() * 512, py = Math.random() * 512, s = 4 + Math.random() * 7;
      x.fillStyle = 'rgba(232,201,140,.72)';
      x.beginPath();
      for (let k = 0; k < 10; k++) {
        const rr = k % 2 ? s * 0.42 : s;
        const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
        const X = px + Math.cos(a) * rr, Y = py + Math.sin(a) * rr;
        k === 0 ? x.moveTo(X, Y) : x.lineTo(X, Y);
      }
      x.closePath(); x.fill();
    }
  } else if (kind === 'silver') {
    x.fillStyle = '#dfe6f1'; x.fillRect(0, 0, 512, 512);
    for (let i = -512; i < 1024; i += 46) {
      x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 16;
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 512, 512); x.stroke();
      x.strokeStyle = 'rgba(150,168,195,.16)'; x.lineWidth = 5;
      x.beginPath(); x.moveTo(i + 22, 0); x.lineTo(i + 534, 512); x.stroke();
    }
  } else if (kind === 'ivory') {
    x.fillStyle = '#f2ecdd'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      x.fillStyle = 'rgba(203,166,102,.65)';
      x.beginPath(); x.arc(i * 64 + 32 + (j % 2 ? 32 : 0), j * 64 + 32, 5.5, 0, 6.283); x.fill();
    }
  } else if (kind === 'green') {
    x.fillStyle = '#1a3d2c'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
      const px = i * 58 + 20 + (j % 2 ? 29 : 0), py = j * 58 + 20;
      x.strokeStyle = 'rgba(190,164,110,.30)'; x.lineWidth = 1.6;
      x.beginPath(); x.moveTo(px, py - 13); x.lineTo(px + 13, py); x.lineTo(px, py + 13); x.lineTo(px - 13, py); x.closePath(); x.stroke();
    }
  } else {
    x.fillStyle = '#c9996a'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      x.strokeStyle = `rgba(${90 + Math.random() * 70},${60 + Math.random() * 50},35,.16)`;
      x.lineWidth = 1;
      x.beginPath(); x.moveTo(Math.random() * 512, Math.random() * 512);
      x.lineTo(Math.random() * 512, Math.random() * 512); x.stroke();
    }
  }
  for (let i = 0; i < 5200; i++) {
    x.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
    x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const PAPER_KINDS = ['gold', 'navy', 'silver', 'ivory', 'green', 'kraft'];
const paperCache = {};
function getPaper(kind) {
  if (!paperCache[kind]) paperCache[kind] = paperTexture(kind);
  return paperCache[kind];
}
const RIBBON_MATS = {
  gold: new THREE.MeshPhysicalMaterial({ color: 0xf2d294, metalness: 0.55, roughness: 0.3, clearcoat: 0.7, envMapIntensity: 1.8 }),
  silver: new THREE.MeshPhysicalMaterial({ color: 0xf2f6fc, metalness: 0.5, roughness: 0.3, clearcoat: 0.7, envMapIntensity: 1.8 }),
  red: new THREE.MeshPhysicalMaterial({ color: 0xa8443c, metalness: 0.1, roughness: 0.42, sheen: 1, sheenColor: new THREE.Color(0xffb9a8), clearcoat: 0.4 }),
  cream: new THREE.MeshPhysicalMaterial({ color: 0xece0c6, metalness: 0.15, roughness: 0.4, sheen: 1, sheenColor: new THREE.Color(0xfff4dd) }),
  green: new THREE.MeshPhysicalMaterial({ color: 0x2f5d4a, metalness: 0.2, roughness: 0.36, sheen: 1, sheenColor: new THREE.Color(0xa8e0c8) }),
};

function makeGift(w, h, d, paperKind, ribbonKind) {
  const g = new THREE.Group();
  const pm = new THREE.MeshPhysicalMaterial({
    map: getPaper(paperKind),
    metalness: paperKind === 'gold' ? 0.45 : paperKind === 'silver' ? 0.28 : 0.03,
    roughness: paperKind === 'gold' ? 0.42 : 0.66,
    clearcoat: 0.45, clearcoatRoughness: 0.38, envMapIntensity: 1.9,
  });
  const body = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.055), pm);
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);

  const rmat = RIBBON_MATS[ribbonKind] || RIBBON_MATS.gold;
  const rw = Math.min(w, d) * 0.17, th = 0.012, eps = 0.002;
  const bandX = new THREE.Mesh(new RoundedBoxGeometry(w + eps, th, rw, 2, th * 0.4), rmat);
  bandX.position.y = h / 2; g.add(bandX);
  for (const sgn of [-1, 1]) {
    const side = new THREE.Mesh(new RoundedBoxGeometry(rw, h + eps, th, 2, th * 0.4), rmat);
    side.position.z = sgn * (d / 2); g.add(side);
  }
  const bandZ = new THREE.Mesh(new RoundedBoxGeometry(rw, th, d + eps, 2, th * 0.4), rmat);
  bandZ.position.y = h / 2 + th * 0.5; g.add(bandZ);
  for (const sgn of [-1, 1]) {
    const side = new THREE.Mesh(new RoundedBoxGeometry(th, h + eps, rw, 2, th * 0.4), rmat);
    side.position.x = sgn * (w / 2); g.add(side);
  }

  const bow = ribbonBow(Math.min(w, d) * 3.1, rmat.color.clone());
  bow.position.y = h / 2 + 0.028;
  g.add(bow);
  return g;
}

function buildGifts(tree) {
  const configs = [
    { a: -1.75, d: 1.80, w: 0.74, h: 0.44, dd: 0.60, paper: 'gold', ribbon: 'gold' },
    { a: -1.15, d: 2.05, w: 0.56, h: 0.55, dd: 0.55, paper: 'navy', ribbon: 'gold' },
    { a: -0.62, d: 1.92, w: 0.66, h: 0.36, dd: 0.48, paper: 'ivory', ribbon: 'cream' },
    { a: -0.18, d: 2.18, w: 0.60, h: 0.38, dd: 0.50, paper: 'silver', ribbon: 'red' },
    { a: 0.30, d: 1.96, w: 0.76, h: 0.46, dd: 0.62, paper: 'green', ribbon: 'gold' },
    { a: 0.86, d: 1.86, w: 0.48, h: 0.32, dd: 0.44, paper: 'kraft', ribbon: 'cream' },
    { a: 1.34, d: 2.10, w: 0.65, h: 0.50, dd: 0.54, paper: 'gold', ribbon: 'red' },
    { a: 2.05, d: 1.95, w: 0.56, h: 0.34, dd: 0.46, paper: 'navy', ribbon: 'silver' },
    { a: 2.55, d: 1.82, w: 0.44, h: 0.38, dd: 0.40, paper: 'silver', ribbon: 'gold' },
    { a: -2.45, d: 1.88, w: 0.50, h: 0.30, dd: 0.44, paper: 'kraft', ribbon: 'gold' },
  ];
  for (const c of configs) {
    const gift = makeGift(c.w, c.h, c.dd, c.paper, c.ribbon);
    const gx = Math.sin(c.a) * c.d, gz = Math.cos(c.a) * c.d;
    const gy = groundHeight(gx, gz);
    gift.position.set(gx, gy + c.h / 2 + 0.004, gz);
    gift.rotation.y = c.a + (Math.random() - 0.5) * 0.5;
    gift.add(contactShadow(c.w * 2.5, c.dd * 2.5, 0.55, -c.h / 2 - 0.004));
    tree.add(gift);
  }
  const tx = Math.sin(0.86) * 1.86, tz = Math.cos(0.86) * 1.86;
  const top = makeGift(0.36, 0.26, 0.36, 'ivory', 'gold');
  top.position.set(tx, groundHeight(tx, tz) + 0.32 + 0.13 + 0.004, tz);
  top.rotation.y = 1.1;
  top.add(contactShadow(0.5, 0.5, 0.4, -0.13));
  tree.add(top);
}

/* ================= 随机挂饰 ================= */
const BASE_COLORS = ['#f0cf92', '#e9eef7', '#9db4d6', '#1d3a5f', '#a8443c', '#c9a25c', '#dbe4f2', '#8f2f37', '#2f5d4a'];

function jitterColor(hex, hueAmt = 0.05, satAmt = 0.18, litAmt = 0.14) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(
    (hsl.h + (Math.random() - 0.5) * hueAmt + 1) % 1,
    THREE.MathUtils.clamp(hsl.s + (Math.random() - 0.5) * satAmt, 0.06, 1),
    THREE.MathUtils.clamp(hsl.l + (Math.random() - 0.5) * litAmt, 0.08, 0.94)
  );
  return c;
}

function wishCardOrnament(wish = {}) {
  const name = String(wish.name || '').trim().slice(0, 12);
  const text = String(wish.text || '圣诞快乐，平安顺遂 ✨').trim().slice(0, 48);
  const theme = wish.theme || 'gold';
  const THEMES = {
    gold: { bg0: '#fbf4e2', bg1: '#ebd8b2', border: '#c79b4b', ink: '#3b2917', sub: '#8c6230', bow: 0xb63732 },
    red: { bg0: '#9e2b2b', bg1: '#6e191e', border: '#f0cf8e', ink: '#fff5e4', sub: '#f3d299', bow: 0xf0cf8e },
    green: { bg0: '#1f4d3a', bg1: '#123225', border: '#e8c784', ink: '#f7f1e3', sub: '#e8c784', bow: 0xc83e38 },
    ice: { bg0: '#e9f4ff', bg1: '#c8def6', border: '#6c9cd2', ink: '#183254', sub: '#466f9e', bow: 0xdfe8f5 },
  };
  const th = THEMES[theme] || THEMES.gold;

  const c = document.createElement('canvas');
  c.width = 512; c.height = 640;
  const x = c.getContext('2d');
  const grad = x.createLinearGradient(0, 0, 512, 640);
  grad.addColorStop(0, th.bg0);
  grad.addColorStop(1, th.bg1);
  x.fillStyle = grad;
  x.fillRect(0, 0, 512, 640);

  for (let i = 0; i < 1600; i++) {
    x.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
    x.fillRect(Math.random() * 512, Math.random() * 640, 2, 2);
  }
  x.strokeStyle = th.border;
  x.lineWidth = 8;
  x.strokeRect(24, 24, 464, 592);
  x.lineWidth = 2;
  x.strokeRect(38, 38, 436, 564);

  x.fillStyle = th.border;
  x.font = '600 28px -apple-system,"PingFang SC",sans-serif';
  x.textAlign = 'center';
  x.fillText('✦  MERRY CHRISTMAS  ✦', 256, 108);

  x.fillStyle = th.ink;
  x.font = '600 40px "PingFang SC","Noto Sans SC","Kaiti SC",serif';
  const maxW = 376;
  const lines = [];
  let cur = '';
  for (const ch of text) {
    if (ch === '\n') { lines.push(cur); cur = ''; continue; }
    if (x.measureText(cur + ch).width > maxW) {
      lines.push(cur); cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 5);
  const lineH = 60;
  const startY = 300 - ((shown.length - 1) * lineH) * 0.5;
  shown.forEach((ln, i) => x.fillText(ln, 256, startY + i * lineH));

  x.fillStyle = th.sub;
  x.font = '500 30px "PingFang SC","Noto Sans SC",serif';
  x.textAlign = 'right';
  x.fillText(name ? `—— ${name}` : '—— 圣诞夜留念', 432, 545);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const cardW = 0.21, cardH = 0.26, cardD = 0.010;
  const edgeMat = new THREE.MeshPhysicalMaterial({ color: th.border, metalness: 0.72, roughness: 0.32 });
  const frontMat = new THREE.MeshPhysicalMaterial({
    map: tex, roughness: 0.42, metalness: 0.05, clearcoat: 0.35, envMapIntensity: 1.1,
    emissive: new THREE.Color(th.bg0), emissiveIntensity: 0.14,
  });
  const backMat = new THREE.MeshPhysicalMaterial({ color: th.bg1, roughness: 0.65, metalness: 0.08 });
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(cardW, cardH, cardD),
    [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, backMat]
  );
  mesh.castShadow = true;

  const g = new THREE.Group();
  g.add(mesh);
  const eyelet = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.003, 8, 16), GOLD_MAT);
  eyelet.position.set(0, cardH * 0.5 - 0.012, 0);
  g.add(eyelet);
  const bow = ribbonBow(0.46, th.bow);
  bow.position.set(0, cardH * 0.5 + 0.004, 0.008);
  g.add(bow);
  return g;
}

function makeRandomOrnament(type, baseColor) {
  const g = new THREE.Group();
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const base = BASE_COLORS.includes(baseColor) ? baseColor : BASE_COLORS[Math.floor(Math.random() * BASE_COLORS.length)];
  const color = jitterColor(base);

  if (type === 'gift') {
    const w = 0.16 + Math.random() * 0.07;
    const h = 0.13 + Math.random() * 0.06;
    const gift = makeGift(w, h, w * (0.85 + Math.random() * 0.3), pick(PAPER_KINDS), pick(['gold', 'silver', 'red', 'cream', 'green']));
    gift.position.y = -h / 2 - 0.07;
    gift.rotation.y = Math.random() * Math.PI;
    g.add(gift);
  } else if (type === 'snow') {
    const tint = jitterColor('#f4f8ff', 0.04, 0.15, 0.08);
    const flake = snowflakeOrnament(1.1 + Math.random() * 0.9, tint);
    flake.position.y = -0.16;
    flake.rotation.z = Math.random() * Math.PI;
    g.add(flake);
    g.userData.faceCam = true;
  } else if (type === 'bow') {
    const bow = ribbonBow(1.15 + Math.random() * 0.7, color);
    bow.position.y = -0.10;
    bow.rotation.z = (Math.random() - 0.5) * 0.4;
    g.add(bow);
    g.userData.faceCam = true;
  } else if (type === 'cane') {
    const caneColors = ['#b93232', '#267a52', '#c84b68', '#c69334'];
    const cane = candyCaneOrnament(1.25 + Math.random() * 0.45, pick(caneColors));
    cane.position.y = -0.09;
    cane.rotation.z = (Math.random() - 0.5) * 0.28;
    g.add(cane);
    g.userData.faceCam = true;
  } else if (type === 'icicle') {
    const ic = icicleOrnament(1.35 + Math.random() * 0.55);
    ic.position.y = -0.03;
    g.add(ic);
  } else if (type === 'wish') {
    const wish = (baseColor && typeof baseColor === 'object') ? baseColor : { name: '朋友', text: '圣诞快乐 ✨', theme: 'gold' };
    const card = wishCardOrnament(wish);
    card.position.y = -0.15;
    g.add(card);
    g.userData.faceCam = true;
  } else {
    const radius = 0.055 + Math.random() * 0.035;
    const isPearl = Math.random() < 0.28;
    const mat = new THREE.MeshPhysicalMaterial({
      color,
      metalness: isPearl ? 0.35 : 0.95,
      roughness: isPearl ? 0.45 : 0.08 + Math.random() * 0.1,
      emissive: new THREE.Color(color).multiplyScalar(isPearl ? 0.22 : 0.12),
      envMapIntensity: isPearl ? 2.0 : 4.6,
      clearcoat: 1, clearcoatRoughness: 0.1,
    });
    const b = bauble(color, radius, mat);
    if (Math.random() < 0.35) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.99, radius * 0.035, 8, 32), GOLD_MAT);
      band.rotation.x = Math.PI / 2;
      b.add(band);
    }
    b.position.y = -radius * 1.16 - 0.05;
    g.add(b);
  }
  return g;
}

// 挂到一根真实枝梢上：位置永远落在枝叶表面，不会陷进树里，也不会悬空
function pickBranchTip(hw = 0.09, cy = -0.11) {
  const yLo = TREE.base + 0.42, yHi = TREE.top - 0.32;
  const rr = Math.max(0.055, hw * 1.1);
  let fallback = null;
  for (let k = 0; k < 60; k++) {
    const b = BRANCH_TIPS[(Math.random() * BRANCH_TIPS.length) | 0];
    if (!b || b.y < yLo || b.y > yHi) continue;
    const out = Math.hypot(b.x, b.z) || 0.001;
    const push = hw * 0.55;
    const x = b.x + (b.x / out) * push;
    const z = b.z + (b.z / out) * push;
    if (!fallback) fallback = new THREE.Vector3(x, b.y, z);
    if (spotFree(x, b.y + cy, z, rr)) {
      spotAdd(x, b.y + cy, z, rr);
      return new THREE.Vector3(x, b.y, z);
    }
  }
  if (fallback) { spotAdd(fallback.x, fallback.y + cy, fallback.z, rr); return fallback; }
  const y = TREE.base + 1.5, r0 = silhouette(y);
  spotAdd(0, y + cy, r0, rr);
  return new THREE.Vector3(0, y, r0);
}
function mountPoint(hw = 0.1, cy = -0.1) { return pickBranchTip(hw, cy); }

const treeGroup = new THREE.Group();
const fir = buildFir();
treeGroup.add(fir);
buildDecor(treeGroup);
buildGifts(treeGroup);

{
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const cx = c.getContext('2d');
  const rg = cx.createRadialGradient(128, 128, 10, 128, 128, 128);
  rg.addColorStop(0, 'rgba(0,0,0,0.55)');
  rg.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  cx.fillStyle = rg; cx.fillRect(0, 0, 256, 256);
  const aoGeo = new THREE.PlaneGeometry(3.9, 3.9, 30, 30);
  const ap = aoGeo.attributes.position;
  for (let i = 0; i < ap.count; i++) ap.setZ(i, groundHeight(ap.getX(i), -ap.getY(i)) + 0.014);
  aoGeo.computeVertexNormals();
  const ao = new THREE.Mesh(
    aoGeo,
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.52, color: 0x0d1c34 })
  );
  ao.rotation.x = -Math.PI / 2;
  treeGroup.add(ao);
}

  const PRE_SPOTS = spots.slice();
  return { treeGroup, fir, spots, PRE_SPOTS, faceCamNodes, fairyGlowUniforms, magicMotes, getNeedleTotal: () => NEEDLE_TOTAL, pickBranchTip, mountPoint, ropeBetween, makeRandomOrnament };
}
