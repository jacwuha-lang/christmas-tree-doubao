import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { Audio2 } from './audio/audioEngine.js';
import { classifyStroke } from './utils/strokeClassifier.js';
import { makePoints, setupEnvironment } from './scene/environment.js';
import { TREE, silhouette, createTreeAndDecor } from './scene/treeAndDecor.js';
import { buildVillageAndAtmosphere } from './scene/village.js';
import { createLifeScene } from './scene/lifeScene.js';
import { createSkyFx } from './scene/skyFx.js';
import { setupPad } from './interaction/pad.js';
import { createGestureController } from './interaction/gestureController.js';
import { createPhoneLink } from './interaction/phoneLink.js';
import { runPhoneCamOnly } from './interaction/phoneCamOnly.js';

const CAM_ONLY_ROOM = new URLSearchParams(location.search).get('camonly');
if (CAM_ONLY_ROOM) {
  window.__CAM_ONLY_MODE = true;
  runPhoneCamOnly(CAM_ONLY_ROOM);
} else {
  bootMainScene();
}

function bootMainScene() {
const IS_MOBILE = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
const DPR = Math.min(window.devicePixelRatio, IS_MOBILE ? 1.75 : 2);
const NEEDLE_SCALE = IS_MOBILE ? 0.45 : 1;
const USE_DOF = true;
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v3b = new THREE.Vector3();
const _YAXIS = new THREE.Vector3(0, 1, 0);

/* ================= 渲染器 ================= */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(DPR);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 2.30, 9.15);
camera.lookAt(0, 2.0, 0);

const { auroraUniforms, stars, snow, snowSpeed, snowSway, SNOW_N } = setupEnvironment({ scene, renderer, IS_MOBILE });
const { treeGroup, fir, spots, PRE_SPOTS, faceCamNodes, fairyGlowUniforms, magicMotes, getNeedleTotal, mountPoint, ropeBetween, makeRandomOrnament } = createTreeAndDecor({ renderer, IS_MOBILE, NEEDLE_SCALE });
scene.add(treeGroup);
const NEEDLE_TOTAL = getNeedleTotal();
const { chimneySmoke } = buildVillageAndAtmosphere({ scene, IS_MOBILE });
const { VIEW_PRESETS, updateLife } = createLifeScene({ scene });
/* ================= 灯光 ================= */
scene.add(new THREE.HemisphereLight(0x8ea9d8, 0xc8d8ef, 0.34));

const moon = new THREE.DirectionalLight(0xb9d0ff, 1.12);
moon.position.set(-5.5, 8.5, 5.5);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
moon.shadow.camera.near = 1;
moon.shadow.camera.far = 30;
moon.shadow.camera.left = -7;
moon.shadow.camera.right = 7;
moon.shadow.camera.top = 8;
moon.shadow.camera.bottom = -3;
moon.shadow.bias = -0.0012;
moon.shadow.normalBias = 0.02;
scene.add(moon);

const warmA = new THREE.PointLight(0xffad5c, 0.46, 5.6, 2);
warmA.position.set(0, 1.90, 1.35);
scene.add(warmA);

const warmC = new THREE.PointLight(0xff9c52, 0.34, 4.2, 2);
warmC.position.set(1.5, 1.30, 2.15);
scene.add(warmC);

const bounce = new THREE.PointLight(0xa8c8ff, 0.9, 7, 2);
bounce.position.set(1.6, 0.4, 3.4);
scene.add(bounce);

const giftLight = new THREE.PointLight(0xffc98f, 1.75, 5.4, 2);
const canopyGlow = new THREE.PointLight(0xffb066, 0.55, 3.4, 2.2);
canopyGlow.position.set(0, 2.05, 0.35);
scene.add(canopyGlow);
giftLight.position.set(0.4, 0.95, 3.2);
scene.add(giftLight);

const fill = new THREE.DirectionalLight(0xc6daf8, 0.42);
fill.position.set(2.4, 3.2, 7.5);

// 暖光/补光挂在 rig 上，随镜头方位一起转，保证 360° 看树都是亮的
const lightRig = new THREE.Group();
lightRig.add(warmA, warmC, bounce, giftLight, canopyGlow, fill);
scene.add(lightRig);

scene.fog = new THREE.FogExp2(0x31506b, 0.0165);

/* ================= 后处理 ================= */
const rt = new THREE.WebGLRenderTarget(
  Math.max(2, Math.floor(window.innerWidth * DPR)),
  Math.max(2, Math.floor(window.innerHeight * DPR)),
  { type: THREE.HalfFloatType, samples: IS_MOBILE ? 0 : 4 }
);
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(DPR);
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));

// 景深：把粒子（雪、光晕、火花）排除在深度图之外，否则它们的深度斑点会让画面逐帧抖动
const noDepthObjs = [];
scene.traverse((o) => { if (o.isPoints) noDepthObjs.push(o); });

class DOFPass extends BokehPass {
  constructor(sc, cam, params, exclude) {
    super(sc, cam, params);
    this.exclude = exclude || [];
  }
  render(renderer, writeBuffer, readBuffer) {
    const hidden = [];
    for (const o of this.exclude) {
      if (o && o.visible) { o.visible = false; hidden.push(o); }
    }
    this.scene.overrideMaterial = this.materialDepth;
    renderer.getClearColor(this._oldClearColor);
    const oldClearAlpha = renderer.getClearAlpha();
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setClearColor(0xffffff);
    renderer.setClearAlpha(1.0);
    renderer.setRenderTarget(this.renderTargetDepth);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    for (const o of hidden) o.visible = true;
    this.uniforms['tColor'].value = readBuffer.texture;
    this.uniforms['nearClip'].value = this.camera.near;
    this.uniforms['farClip'].value = this.camera.far;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      this.fsQuad.render(renderer);
    } else {
      renderer.setRenderTarget(writeBuffer);
      renderer.clear();
      this.fsQuad.render(renderer);
    }
    this.scene.overrideMaterial = null;
    renderer.setClearColor(this._oldClearColor);
    renderer.setClearAlpha(oldClearAlpha);
    renderer.autoClear = oldAutoClear;
  }
}

const bokeh = new DOFPass(scene, camera, {
  focus: 8.6, aperture: IS_MOBILE ? 0.00018 : 0.00026, maxblur: IS_MOBILE ? 0.0055 : 0.0075,
}, noDepthObjs);
bokeh.uniforms.aspect.value = window.innerWidth / window.innerHeight;
let dofOn = USE_DOF;
try { if (new URLSearchParams(location.search).has('nodof')) dofOn = false; } catch (e) {}
if (dofOn) composer.addPass(bokeh);

const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  IS_MOBILE ? 0.26 : 0.34, 0.48, 1.18
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ================= 相机 ================= */
const cam = {
  dist: 9.15, distTarget: 9.15,
  height: 2.30, heightTarget: 2.30,
  pos: new THREE.Vector3(0, 2.30, 9.15),
  look: new THREE.Vector3(0, 2.0, 0),
};
let camOverride = null;
let viewOverride = null;
let viewIdx = 0;
function resetViewPreset() {
  if (!viewOverride) return;
  viewIdx = 0;
  viewOverride = null;
  const bv = document.getElementById('btnView');
  if (bv) { bv.textContent = '👀 视角：圣诞树'; bv.classList.remove('active'); }
}
// 相机环绕角：拖拽/自转都是“镜头绕树走”，这样背景小镇也会跟着一起转
const orbit = { yaw: 0 };

// 便于分享特写视角：?z=3.4&a=0.6
try {
  const qp = new URLSearchParams(location.search);
  if (qp.has('z')) {
    const z = parseFloat(qp.get('z'));
    if (isFinite(z)) { cam.dist = cam.distTarget = THREE.MathUtils.clamp(z, 2.9, 14.5); cam.pos.z = cam.dist; }
  }
  if (qp.has('a')) {
    const a = parseFloat(qp.get('a'));
    if (isFinite(a)) {
      orbit.yaw = a;
      cam.pos.set(Math.sin(a) * cam.dist, cam.height, Math.cos(a) * cam.dist);
    }
  }
} catch (e) {}

function defaultCam() {
  const sy = Math.sin(orbit.yaw), cy = Math.cos(orbit.yaw);
  return {
    pos: new THREE.Vector3(sy * cam.distTarget, cam.heightTarget, cy * cam.distTarget),
    look: new THREE.Vector3(0, 2.0, 0),
  };
}

function setZoom(delta) {
  resetViewPreset();
  cam.distTarget = THREE.MathUtils.clamp(cam.distTarget + delta, 2.9, 14.5);
  Audio2.sfxZoom(delta > 0);
}

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  setZoom(Math.sign(e.deltaY) * Math.min(1.2, Math.abs(e.deltaY) * 0.0016));
}, { passive: false });

document.getElementById('zoomIn').addEventListener('click', () => { Audio2.ensure(); setZoom(-1.1); });
document.getElementById('zoomOut').addEventListener('click', () => { Audio2.ensure(); setZoom(1.1); });

/* ================= 拖拽 / 双指 / 点击树梢撒星光 ================= */
const input = { dragging: false, lastX: 0, vel: 0, auto: true, pointers: new Map(), pinchDist: 0, downX: 0, downY: 0, downT: 0 };
const _tapRay = new THREE.Raycaster();
const _tapNdc = new THREE.Vector2();
const _tapPlane = new THREE.Plane();
const _tapHit = new THREE.Vector3();

function triggerTapSparkle(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  _tapNdc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  _tapRay.setFromCamera(_tapNdc, camera);
  const camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  _tapPlane.setFromNormalAndCoplanarPoint(camDir.negate(), new THREE.Vector3(0, 2.1, 0));
  if (_tapRay.ray.intersectPlane(_tapPlane, _tapHit)) {
    const rHoriz = Math.hypot(_tapHit.x, _tapHit.z);
    if (_tapHit.y >= TREE.base - 0.1 && _tapHit.y <= TREE.top + 0.55 && rHoriz <= silhouette(_tapHit.y) + 0.65) {
      sparkleBurst(_tapHit, Math.random() < 0.55 ? '#ffe4a8' : '#b4dcff');
      if (Audio2.ready) {
        const notes = [880, 987.77, 1046.5, 1174.66, 1318.5, 1567.98];
        Audio2.bell(Audio2.ctx.currentTime, notes[(Math.random() * notes.length) | 0], 1.0, 0.075);
      }
    }
  }
}

canvas.addEventListener('pointerdown', (e) => {
  Audio2.ensure();
  input.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (input.pointers.size === 1) {
    input.dragging = true; input.lastX = e.clientX; input.vel = 0;
    input.downX = e.clientX; input.downY = e.clientY; input.downT = performance.now();
  } else if (input.pointers.size === 2) {
    input.dragging = false;
    const [a, b] = [...input.pointers.values()];
    input.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (!input.pointers.has(e.pointerId)) return;
  input.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (input.pointers.size === 2) {
    const [a, b] = [...input.pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (input.pinchDist > 0) setZoom((input.pinchDist - d) * 0.012);
    input.pinchDist = d;
    return;
  }
  if (!input.dragging || seq) return;
  const dx = e.clientX - input.lastX;
  if (Math.abs(e.clientX - input.downX) > 6) resetViewPreset();
  input.lastX = e.clientX;
  input.vel = -dx * 0.006;
  orbit.yaw += input.vel;
});

const endDrag = (e) => {
  if (e.type === 'pointerup' && input.pointers.size === 1 && !seq) {
    const dist = Math.hypot(e.clientX - input.downX, e.clientY - input.downY);
    if (dist < 6 && performance.now() - input.downT < 280) {
      triggerTapSparkle(e.clientX, e.clientY);
    }
  }
  input.pointers.delete(e.pointerId);
  if (input.pointers.size === 0) input.dragging = false;
  if (input.pointers.size < 2) input.pinchDist = 0;
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('pointerleave', endDrag);

const { skyFX, spawnShootingStar, spawnSanta, updateSkyFX } = createSkyFx({ scene, camera, orbit });
/* ================= 火花 ================= */
const bursts = [];
function sparkleBurst(worldPos, colorHex) {
  const n = 22;
  const p = [], s = [], c = [];
  const col = new THREE.Color(colorHex || '#ffe6b0');
  for (let i = 0; i < n; i++) {
    p.push(worldPos.x, worldPos.y, worldPos.z);
    s.push(0.09 + Math.random() * 0.16);
    c.push(col.r, col.g, col.b);
  }
  const pts = makePoints(p, s, c, { soft: 2.2, opacity: 1 });
  scene.add(pts);
  if (typeof noDepthObjs !== 'undefined') noDepthObjs.push(pts);
  const vel = [];
  for (let i = 0; i < n; i++) {
    vel.push(new THREE.Vector3((Math.random() - 0.5) * 1.6, Math.random() * 1.5 + 0.3, (Math.random() - 0.5) * 1.6));
  }
  bursts.push({ pts, vel, life: 1.1, max: 1.1 });
}

/* ================= 挂上树序列 ================= */
const userOrnaments = [];
const seqQueue = [];
let seq = null;

function spawnOrnament(type, colorHex) {
  const orn = makeRandomOrnament(type, colorHex);
  const box = new THREE.Box3().setFromObject(orn);
  const hw = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 0.5 || 0.08;
  const cy = (box.max.y + box.min.y) * 0.5;
  const mount = mountPoint(hw, cy);
  const holder = new THREE.Group();
  holder.position.copy(mount);
  holder.visible = false;

  // 挂绳：从挂饰顶部斜拉进枝叶里，像真的挂在枝头
  holder.add(ropeBetween(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.085, 0)));
  if (orn.userData.faceCam) { orn.userData.owner = holder; faceCamNodes.push(orn); }
  holder.add(orn);

  holder.userData.sway = { phase: Math.random() * 6.28, speed: 0.7 + Math.random() * 0.7, amp: 0.025 + Math.random() * 0.035 };
  holder.userData.mount = mount.clone();
  treeGroup.add(holder);
  userOrnaments.push(holder);

  seqQueue.push(holder);
  if (!seq) beginNextSeq();
}

function beginNextSeq() {
  const holder = seqQueue.shift();
  if (!holder) { seq = null; return; }
  const mount = holder.userData.mount;
  const r = Math.max(0.25, Math.hypot(mount.x, mount.z));
  const rotFrom = treeGroup.rotation.y;
  const camYaw = orbit.yaw;
  let rotTo = camYaw - Math.atan2(mount.x, mount.z);
  while (rotTo - rotFrom > Math.PI) rotTo -= Math.PI * 2;
  while (rotTo - rotFrom < -Math.PI) rotTo += Math.PI * 2;

  const sy = Math.sin(camYaw), cyw = Math.cos(camYaw);
  const world = new THREE.Vector3(sy * r, mount.y, cyw * r);
  holder.visible = false;
  holder.position.set(mount.x, mount.y + 0.90, mount.z);
  holder.scale.setScalar(0.42);
  holder.rotation.z = 0;

  seq = { holder, mount, r, world, rotFrom, rotTo, t: 0, attached: false, dropped: false };
  const dd = r + 2.85;
  camOverride = {
    pos: new THREE.Vector3(sy * dd, mount.y + 0.12, cyw * dd),
    look: world.clone(),
  };
  input.auto = false;
}

function updateSeq(dt) {
  if (!seq) return;
  seq.t += dt;
  const T1 = 0.90, T2 = 0.72, T3 = 0.50, T4 = 0.95;
  const h = seq.holder;
  const easeIO = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

  if (seq.t < T1) {
    const p = easeIO(THREE.MathUtils.clamp(seq.t / T1, 0, 1));
    treeGroup.rotation.y = THREE.MathUtils.lerp(seq.rotFrom, seq.rotTo, p);
    h.visible = false;
  } else if (seq.t < T1 + T2) {
    if (!seq.dropped) {
      seq.dropped = true;
      h.visible = true;
      h.position.set(seq.mount.x, seq.mount.y + 0.90, seq.mount.z);
    }
    const p = (seq.t - T1) / T2;
    const e = 1 - Math.pow(1 - p, 2.6);
    h.position.y = seq.mount.y + 0.90 * (1 - e);
    h.scale.setScalar(0.42 + 0.58 * e);
    h.rotation.z = Math.sin(e * Math.PI * 2.2) * 0.14 * (1 - e);
    if (!seq.attached && p > 0.88) {
      seq.attached = true;
      Audio2.sfxAttach();
      sparkleBurst(seq.world, '#ffe3aa');
    }
  } else if (seq.t < T1 + T2 + T3) {
    h.position.copy(seq.mount);
    h.scale.setScalar(1);
    h.rotation.z = 0;
  } else if (seq.t < T1 + T2 + T3 + T4) {
    h.position.copy(seq.mount);
    h.scale.setScalar(1);
    camOverride = null;
  } else {
    h.position.copy(seq.mount);
    h.scale.setScalar(1);
    camOverride = null;
    seq = null;
    input.auto = true;
    if (seqQueue.length) setTimeout(beginNextSeq, 160);
  }
}

/* ================= UI ================= */
document.getElementById('btnClear').addEventListener('click', () => {
  Audio2.ensure(); Audio2.sfxClick();
  userOrnaments.forEach((o) => treeGroup.remove(o));
  userOrnaments.length = 0;
  for (let i = faceCamNodes.length - 1; i >= 0; i--) {
    const n = faceCamNodes[i];
    if (n.userData.owner) faceCamNodes.splice(i, 1);
  }
  spots.length = 0;
  for (const p of PRE_SPOTS) spots.push(p);
});
const btnSpin = document.getElementById('btnSpin');
btnSpin.addEventListener('click', () => {
  Audio2.ensure(); Audio2.sfxClick();
  input.auto = !input.auto;
  btnSpin.textContent = input.auto ? '暂停环绕' : '继续环绕';
});
const btnMusic = document.getElementById('btnMusic');
btnMusic.addEventListener('click', () => {
  Audio2.ensure();
  Audio2.musicOn = !Audio2.musicOn;
  btnMusic.textContent = Audio2.musicOn ? '🔊 音乐' : '🔇 静音';
  if (Audio2.musicOn) { Audio2.musicTimer = null; Audio2.startMusic(); } else Audio2.stopMusic();
});
const btnView = document.getElementById('btnView');
function cycleViewPreset() {
  if (!VIEW_PRESETS.length) return '';
  viewIdx = (viewIdx + 1) % VIEW_PRESETS.length;
  const preset = VIEW_PRESETS[viewIdx];
  viewOverride = preset.override;
  if (btnView) {
    btnView.textContent = '👀 视角：' + preset.name;
    btnView.classList.toggle('active', viewIdx > 0);
  }
  Audio2.ensure(); Audio2.sfxClick();
  return preset.name;
}
if (btnView) {
  btnView.addEventListener('click', () => cycleViewPreset());
}

let GEST = null;
const PHONE_LINK = createPhoneLink({
  getGest: () => GEST,
  onWish: (wish) => {
    Audio2.ensure();
    spawnOrnament('wish', wish);
    Audio2.sfxRecognize && Audio2.sfxRecognize();
    const fromTxt = wish && wish.name ? `来自「${wish.name}」的祝福卡` : '圣诞祝福卡';
    if (window.__padApi) window.__padApi.toast(`✉️ 收到${fromTxt} · 正在挂上圣诞树…`, true);
  },
});
GEST = createGestureController({
  Audio2, orbit, setZoom, spawnOrnament, cycleViewPreset,
  getPhoneLink: () => PHONE_LINK,
});

/* ================= 循环 ================= */
let SEQ_SLOW = 1;
try {
  const sp = new URLSearchParams(location.search);
  if (sp.has('slow')) {
    const v = parseFloat(sp.get('slow'));
    if (isFinite(v) && v > 0) SEQ_SLOW = v;
  }
} catch (e) {}
const clock = new THREE.Clock();
let frames = 0, fpsTime = 0, degraded = false;

function damp(cur, target, lambda, dt) {
  return THREE.MathUtils.lerp(cur, target, 1 - Math.exp(-lambda * dt));
}

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (input.auto && !input.dragging && !seq && !GEST.hold && !viewOverride) orbit.yaw += dt * 0.055;
  if (!input.dragging && !seq && !viewOverride) {
    input.vel *= 0.94;
    if (Math.abs(input.vel) > 0.0004) orbit.yaw += input.vel;
  }

  for (const child of fir.children) {
    if (child.userData.amp) child.rotation.z = Math.sin(t * 0.7 + child.userData.phase) * child.userData.amp;
  }
  for (const o of treeGroup.children) {
    const s = o.userData.sway;
    if (s && !(seq && seq.holder === o)) {
      o.rotation.z = Math.sin(t * s.speed + s.phase) * s.amp;
      o.rotation.x = Math.cos(t * s.speed * 0.8 + s.phase) * s.amp * 0.6;
    }
  }

  // 极光、彩灯闪烁与树冠暖光呼吸
  auroraUniforms.uTime.value = t;
  fairyGlowUniforms.uTime.value = t;
  canopyGlow.intensity = 0.55 + Math.sin(t * 1.9) * 0.12;

  // 环绕圣诞树的魔法金粉/冰晶微粒漂浮
  if (magicMotes && magicMotes.userData.meta) {
    const mp = magicMotes.geometry.attributes.position.array;
    const meta = magicMotes.userData.meta;
    for (let i = 0; i < meta.length; i++) {
      const m = meta[i];
      const ang = m.a + t * m.sp;
      const rad = m.r + Math.sin(t * 0.8 + m.ph) * 0.08;
      mp[i * 3] = Math.sin(ang) * rad;
      mp[i * 3 + 1] = m.y + Math.sin(t * 1.1 + m.ph) * 0.14;
      mp[i * 3 + 2] = Math.cos(ang) * rad;
    }
    magicMotes.geometry.attributes.position.needsUpdate = true;
  }

  // 村落烟囱炊烟袅袅上升
  if (chimneySmoke && chimneySmoke.userData.puffs) {
    const cp = chimneySmoke.geometry.attributes.position.array;
    const puffs = chimneySmoke.userData.puffs;
    for (let i = 0; i < puffs.length; i++) {
      const pf = puffs[i];
      pf.age = (pf.age + dt * pf.sp) % 1;
      cp[i * 3] = pf.s.x + Math.sin(t * 0.6 + pf.drift + pf.age * 4) * (0.25 + pf.age * 0.8);
      cp[i * 3 + 1] = pf.s.y + pf.age * 4.5;
      cp[i * 3 + 2] = pf.s.z + Math.cos(t * 0.5 + pf.drift + pf.age * 3) * (0.2 + pf.age * 0.6);
    }
    chimneySmoke.geometry.attributes.position.needsUpdate = true;
  }

  updateSeq(dt * SEQ_SLOW);
  updateLife(t, dt);

  const target = camOverride || viewOverride || defaultCam();
  const lambda = camOverride ? 5.5 : (viewOverride ? 4.2 : 3.4);
  cam.pos.x = damp(cam.pos.x, target.pos.x, lambda, dt);
  cam.pos.y = damp(cam.pos.y, target.pos.y, lambda, dt);
  cam.pos.z = damp(cam.pos.z, target.pos.z, lambda, dt);
  cam.look.x = damp(cam.look.x, target.look.x, lambda, dt);
  cam.look.y = damp(cam.look.y, target.look.y, lambda, dt);
  cam.look.z = damp(cam.look.z, target.look.z, lambda, dt);

  camera.position.copy(cam.pos);
  camera.position.y += Math.sin(t * 0.35) * ((camOverride || viewOverride) ? 0.004 : 0.012);
  camera.lookAt(cam.look);

  lightRig.rotation.y = orbit.yaw;
  updateSkyFX(dt);

  if (dofOn) bokeh.uniforms.focus.value = cam.pos.distanceTo(cam.look) - 0.55;

  // 雪花 / 蝴蝶结这类扁平挂饰始终正面朝向镜头（只取 yaw，不影响垂坠摆动）
  for (let i = 0; i < faceCamNodes.length; i++) {
    const n = faceCamNodes[i];
    n.getWorldPosition(_v3b);
    const yaw = Math.atan2(cam.pos.x - _v3b.x, cam.pos.z - _v3b.z);
    n.parent.getWorldQuaternion(_q).invert();
    _q2.setFromAxisAngle(_YAXIS, yaw);
    n.quaternion.copy(_q).multiply(_q2);
  }

  const sp = snow.geometry.attributes.position.array;
  for (let i = 0; i < SNOW_N; i++) {
    const i3 = i * 3;
    sp[i3 + 1] -= snowSpeed[i] * dt;
    sp[i3] += Math.sin(t * 0.55 + snowSway[i]) * dt * 0.09;
    if (sp[i3 + 1] < -0.2) {
      sp[i3 + 1] = 10;
      sp[i3] = (Math.random() - 0.5) * 26;
      sp[i3 + 2] = (Math.random() - 0.5) * 22;
    }
  }
  snow.geometry.attributes.position.needsUpdate = true;

  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.life -= dt;
    const arr = b.pts.geometry.attributes.position.array;
    for (let k = 0; k < b.vel.length; k++) {
      arr[k * 3] += b.vel[k].x * dt;
      arr[k * 3 + 1] += b.vel[k].y * dt;
      arr[k * 3 + 2] += b.vel[k].z * dt;
      b.vel[k].y -= 1.2 * dt;
      b.vel[k].multiplyScalar(0.985);
    }
    b.pts.geometry.attributes.position.needsUpdate = true;
    b.pts.material.uniforms.uOpacity.value = Math.max(0, b.life / b.max);
    if (b.life <= 0) {
      scene.remove(b.pts);
      const di = noDepthObjs.indexOf(b.pts);
      if (di >= 0) noDepthObjs.splice(di, 1);
      b.pts.geometry.dispose();
      b.pts.material.dispose();
      bursts.splice(i, 1);
    }
  }

  stars.userData.twinkle[0].material.opacity = 0.72 + Math.sin(t * 1.4) * 0.13;
  stars.userData.twinkle[1].material.opacity = 0.42 + Math.sin(t * 0.9 + 1.2) * 0.12;
  if (stars.userData.twinkle[2]) stars.userData.twinkle[2].material.opacity = 0.50 + Math.sin(t * 1.8 + 2.4) * 0.16;

  composer.render();

  frames++; fpsTime += dt;
  if (fpsTime > 2) {
    const fps = frames / fpsTime;
    if (!degraded && fps < 28 && renderer.getPixelRatio() > 1.25) {
      degraded = true;
      renderer.setPixelRatio(1.25);
      composer.setPixelRatio(1.25);
      renderer.setSize(window.innerWidth, window.innerHeight);
      composer.setSize(window.innerWidth, window.innerHeight);
    }
    frames = 0; fpsTime = 0;
  }
  requestAnimationFrame(animate);
}

window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.setSize(w, h);
  if (dofOn) bokeh.uniforms.aspect.value = w / h;
});

/* ================= 启动 ================= */
setupPad({ Audio2, spawnOrnament });
window.__spawn = spawnOrnament;
window.__classify = classifyStroke;
try {
  const sq = new URLSearchParams(location.search);
  if (sq.has('shapes')) {
    const J = (amp) => (Math.random() - 0.5) * amp;
    const poly = (verts, per = 24, amp = 1.2) => {
      const out = [];
      for (let i = 0; i < verts.length; i++) {
        const a = verts[i], b = verts[(i + 1) % verts.length];
        for (let k = 0; k < per; k++) {
          const t = k / per;
          out.push({ x: a.x + (b.x - a.x) * t + J(amp), y: a.y + (b.y - a.y) * t + J(amp) });
        }
      }
      return out;
    };
    const circlePath = (r, cx, cy, amp = 2.2, sweep = 1) => Array.from({ length: 130 }, (_, i) => {
      const a = (i / 129) * Math.PI * 2 * sweep;
      const rr = r + J(amp);
      return { x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * 0.94 };
    });
    const square = poly([{ x: 30, y: 30 }, { x: 152, y: 32 }, { x: 150, y: 152 }, { x: 28, y: 150 }]);
    const diamond = poly([{ x: 90, y: 24 }, { x: 156, y: 90 }, { x: 90, y: 156 }, { x: 24, y: 90 }]);
    const tri = poly([{ x: 30, y: 150 }, { x: 90, y: 26 }, { x: 152, y: 150 }]);
    const hex = poly([0, 1, 2, 3, 4, 5].map((i) => ({
      x: 90 + Math.cos(i * Math.PI / 3) * 64, y: 90 + Math.sin(i * Math.PI / 3) * 64,
    })));
    const inf = Array.from({ length: 190 }, (_, i) => {
      const a = (i / 189) * Math.PI * 2;
      return { x: 90 + Math.sin(a) * 80 + J(1.6), y: 90 + Math.sin(a * 2) * 34 + J(1.6) };
    });
    const cases = {
      circle: circlePath(62, 90, 90),
      circleGap: circlePath(62, 90, 90, 2.2, 0.86),
      square, diamond, tri, hex, inf,
    };
    for (const k in cases) {
      const r = classifyStroke(cases[k]);
      console.log('[shape]', k, '=>', r && r.type, JSON.stringify(r && r.info));
    }
  }
} catch (e) { console.log('[shape] err', e.message); }
try {
  const dq = new URLSearchParams(location.search);
  if (dq.has('one')) {
    setTimeout(() => spawnOrnament('ball', '#9db4d6'), 300);
  }
  if (dq.has('peek')) { treeGroup.visible = false; }
  if (dq.has('music')) setTimeout(() => Audio2.ensure(), 200);
  if (dq.has('gtest')) setTimeout(() => gestSelfTest(), 600);
  if (dq.has('camui')) document.getElementById('camWrap').classList.add('on');
  if (dq.has('bigcam')) { const w0 = document.getElementById('camWrap'); w0.style.width = '470px'; w0.classList.add('on'); }
  if (dq.has('phone')) PHONE_LINK.openCard();
  if (dq.has('phoneconnected')) {
    document.body.classList.add('phone-connected');
    const w0 = document.getElementById('camWrap');
    w0.classList.add('on', 'phone-src');
    const ct = document.getElementById('camTitle');
    if (ct) ct.innerHTML = '<i class="live-dot"></i>📱 手机镜头';
    const bp = document.getElementById('btnPhone');
    if (bp) { bp.classList.add('active'); bp.textContent = '📱 已连手机'; }
  }
  const vw = dq.get('view');
  if (vw === 'snowman' && VIEW_PRESETS[1]) {
    viewIdx = 1; viewOverride = VIEW_PRESETS[1].override;
    const bv = document.getElementById('btnView');
    if (bv) { bv.textContent = '👀 视角：堆雪人'; bv.classList.add('active'); }
  } else if (vw === 'snowball' && VIEW_PRESETS[2]) {
    viewIdx = 2; viewOverride = VIEW_PRESETS[2].override;
    const bv = document.getElementById('btnView');
    if (bv) { bv.textContent = '👀 视角：打雪仗'; bv.classList.add('active'); }
  } else if (vw === 'animals' && VIEW_PRESETS[3]) {
    viewIdx = 3; viewOverride = VIEW_PRESETS[3].override;
    const bv = document.getElementById('btnView');
    if (bv) { bv.textContent = '👀 视角：森林动物'; bv.classList.add('active'); }
  }
  if (dq.has('cam')) setTimeout(() => GEST.start('user'), 400);
  if (dq.has('fakehand')) {
    const kh = dq.get('fakehand');
    setTimeout(() => GEST.startFake(kh === '1' ? '1' : kh === '0' ? '0' : kh === '2' ? '2' : kh === 'circle' ? 'circle' : '5', dq.has('fakedraw'), dq.has('fakestop'), parseInt(dq.get('fakeframes') || '0', 10)), 500);
  }
  if (dq.has('gestdraw')) {
    setTimeout(() => {
      GEST.setMode(true);
      let i = 0;
      const id = setInterval(() => {
        i++;
        const a = (i / 30) * Math.PI * 2;
        GEST.tx = 0.5 + Math.cos(a) * 0.15;
        GEST.ty = 0.5 + Math.sin(a) * 0.13;
        GEST.drawTick();
        if (i >= 30) {
          clearInterval(id);
          GEST.label = 'fist';
          GEST.endDraw();
          console.log('[gest] drawtest done');
        }
      }, 33);
    }, 900);
  }
  const gg = dq.get('gest');
  if (gg) setTimeout(() => GEST.simulate(gg), 900);
  const fx = dq.get('fx');
  if (fx === 'shoot') {
    setTimeout(() => { spawnShootingStar(); skyFX.freezeShoot = 0.55; }, 1200);
  }
  if (fx === 'santa2') {
    skyFX.freezeSanta = 0.0; skyFX.santaDir = 1;
    skyFX.santaA0 = Math.PI; skyFX.santaR = 15; skyFX.santaAlt = 7.5;
  }
  if (fx === 'santa') {
    skyFX.freezeSanta = 0.5; skyFX.santaDir = 1;
    skyFX.santaA0 = Math.PI + 0.80 - 0.725;
    skyFX.santaR = 40; skyFX.santaAlt = 10.2;
  }
  if (dq.has('snowtest')) {
    setTimeout(() => { spawnOrnament('snow'); spawnOrnament('bow'); }, 300);
  }
  if (dq.has('demo')) {
    setTimeout(() => spawnOrnament('ball', '#f0cf92'), 400);
    setTimeout(() => spawnOrnament('gift', '#e9eef7'), 3600);
    setTimeout(() => spawnOrnament('bow', '#a8443c'), 7200);
  }
} catch (e) {}
const badge = document.getElementById('hintBadge');
if (badge) {
  badge.innerHTML = '松针 <b>·</b> ' + NEEDLE_TOTAL.toLocaleString('en-US') + ' 根　滚轮缩放看细节　拖拽环视';
  badge.dataset.base = badge.innerHTML;
}
animate();
window.addEventListener('pointerdown', () => Audio2.ensure(), { once: true });
console.log('[scene] needles:', NEEDLE_TOTAL, 'whorls:', fir.children.filter(o => o.isGroup).length);

}
