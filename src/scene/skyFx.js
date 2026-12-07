import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function createSkyFx({ scene, camera, orbit }) {
function streakTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, 'rgba(190,215,255,0)');
  g.addColorStop(0.5, 'rgba(200,222,255,0.08)');
  g.addColorStop(0.85, 'rgba(232,242,255,0.62)');
  g.addColorStop(0.97, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 32);
  return new THREE.CanvasTexture(c);
}
const shootStar = new THREE.Sprite(new THREE.SpriteMaterial({
  map: streakTexture(), transparent: true, blending: THREE.AdditiveBlending,
  depthWrite: false, toneMapped: false, opacity: 0,
}));
shootStar.scale.set(11, 0.30, 1);
shootStar.visible = false;
scene.add(shootStar);

function buildSanta() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xa62f2c, roughness: 0.8, emissive: 0x3a0d0c, emissiveIntensity: 0.9 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f5fb, roughness: 0.8, emissive: 0x2a1c10, emissiveIntensity: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a20, roughness: 0.9 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a462c, roughness: 0.85, emissive: 0x1a1008, emissiveIntensity: 0.8 });
  const fur = new THREE.MeshStandardMaterial({ color: 0x7a6250, roughness: 0.95, emissive: 0x1d1712, emissiveIntensity: 0.9 });

  // 雪橇
  const sled = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.30, 0.46, 3, 0.09), red);
  sled.position.set(0.1, 0.02, 0); g.add(sled);
  const rim = new THREE.Mesh(new RoundedBoxGeometry(1.20, 0.06, 0.50, 2, 0.03), wood);
  rim.position.set(0.1, 0.18, 0); g.add(rim);
  const back = new THREE.Mesh(new RoundedBoxGeometry(0.10, 0.44, 0.46, 2, 0.05), red);
  back.position.set(-0.47, 0.22, 0); g.add(back);
  for (const sgn of [-1, 1]) {
    const runner = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.05, 0.05), dark);
    runner.position.set(0.08, -0.19, sgn * 0.20); g.add(runner);
    const curl = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.026, 6, 10, Math.PI * 1.1), dark);
    curl.position.set(0.70, -0.11, sgn * 0.20);
    curl.rotation.y = Math.PI / 2; curl.rotation.z = 0.4; g.add(curl);
  }

  // 圣诞老人
  const santa = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.18, 4, 8), red);
  torso.position.y = 0.26; santa.add(torso);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.07, 10), dark);
  belt.position.y = 0.19; santa.add(belt);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), white);
  head.position.y = 0.45; santa.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.16, 8), red);
  hat.position.y = 0.54; hat.rotation.z = -0.25; santa.add(hat);
  const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 6), white);
  pompom.position.set(-0.09, 0.60, 0); santa.add(pompom);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.16, 3, 6), red);
  arm.position.set(0.13, 0.30, 0); arm.rotation.z = 1.2; santa.add(arm);
  santa.position.set(-0.22, 0.18, 0);
  g.add(santa);

  // 驯鹿
  for (let i = 0; i < 3; i++) {
    const d = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.30, 4, 8), fur);
    body.rotation.z = Math.PI / 2; d.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.20, 6), fur);
    neck.position.set(0.18, 0.10, 0); neck.rotation.z = -0.6; d.add(neck);
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.10, 3, 6), fur);
    head.rotation.z = Math.PI / 2 - 1.0; head.position.set(0.27, 0.18, 0); d.add(head);
    for (const sgn of [-1, 1]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.010, 0.17, 4), wood);
      ant.position.set(0.25, 0.30, sgn * 0.035); ant.rotation.z = -0.2; ant.rotation.x = sgn * 0.45; d.add(ant);
      const ant2 = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.10, 4), wood);
      ant2.position.set(0.29, 0.36, sgn * 0.08); ant2.rotation.z = 0.6; ant2.rotation.x = sgn * 0.7; d.add(ant2);
    }
    for (const dx of [-0.13, 0.13]) for (const dz of [-0.055, 0.055]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, 0.30, 5), fur);
      leg.position.set(dx, -0.22, dz); leg.rotation.x = dz > 0 ? 0.35 : -0.35; d.add(leg);
    }
    d.position.set(0.95 + i * 0.62, 0.10, 0);
    g.add(d);
  }
  // 缰绳
  const rein = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.012, 0.012), wood);
  rein.position.set(1.55, 0.20, 0); g.add(rein);

  // 雪橇后的暖光（径向渐变，不用长条纹理）
  const glowTex = (() => {
    const cc = document.createElement('canvas');
    cc.width = 128; cc.height = 128;
    const gx = cc.getContext('2d');
    const rg = gx.createRadialGradient(64, 64, 2, 64, 64, 62);
    rg.addColorStop(0, 'rgba(255,226,178,0.95)');
    rg.addColorStop(0.35, 'rgba(255,190,120,0.42)');
    rg.addColorStop(1, 'rgba(255,170,90,0)');
    gx.fillStyle = rg; gx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cc);
  })();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffd9a0, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.5,
  }));
  glow.scale.set(2.2, 2.2, 1);
  glow.position.set(-0.5, 0.1, 0);
  g.add(glow);

  g.scale.setScalar(1.35);
  return g;
}
const santaRig = buildSanta();
santaRig.visible = false;
scene.add(santaRig);

const skyFX = {
  shootT: -1, shootDur: 1.05, shootNext: 9 + Math.random() * 12,
  shootFrom: new THREE.Vector3(), shootDir: new THREE.Vector3(), shootLen: 34,
  santaT: -1, santaDur: 9.5, santaNext: 45 + Math.random() * 50, santaA0: 0, santaR: 0, santaAlt: 0,
};
const _sp1 = new THREE.Vector3(), _sp2 = new THREE.Vector3();

function spawnShootingStar() {
  const D = 38;
  const nx = -0.60 + Math.random() * 1.2;
  const ny = 0.38 + Math.random() * 0.46;
  const sgn = Math.random() < 0.5 ? -1 : 1;
  _sp1.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
  skyFX.shootFrom.copy(camera.position).addScaledVector(_sp1, D);
  _sp2.set(nx + sgn * (0.85 + Math.random() * 0.6), ny - (0.28 + Math.random() * 0.26), 0.5)
    .unproject(camera).sub(camera.position).normalize();
  skyFX.shootDir.copy(_sp2);
  skyFX.shootLen = D * (0.60 + Math.random() * 0.35);
  skyFX.shootT = 0;
  shootStar.visible = true;
}

function spawnSanta() {
  // 偏向当前镜头朝向的半圆范围内出现，保证有较大概率被看到
  skyFX.santaA0 = orbit.yaw + Math.PI + (Math.random() - 0.5) * 1.5;
  skyFX.santaDir = Math.random() < 0.5 ? 1 : -1;
  skyFX.santaR = 40 + Math.random() * 11;
  skyFX.santaAlt = 9.5 + Math.random() * 4.0;
  skyFX.santaT = 0;
  santaRig.visible = true;
}

function updateSkyFX(dt) {
  // 流星
  if (skyFX.shootT >= 0 || skyFX.freezeShoot != null) {
    if (skyFX.freezeShoot == null) skyFX.shootT += dt;
    const p = skyFX.freezeShoot != null ? skyFX.freezeShoot : skyFX.shootT / skyFX.shootDur;
    if (p >= 1) {
      skyFX.shootT = -1;
      shootStar.visible = false;
      skyFX.shootNext = 18 + Math.random() * 26;
    } else {
      shootStar.visible = true;
      shootStar.position.copy(skyFX.shootFrom).addScaledVector(skyFX.shootDir, p * skyFX.shootLen);
      shootStar.material.opacity = Math.sin(Math.PI * p) * 0.95;
      _sp1.copy(shootStar.position).project(camera);
      _sp2.copy(shootStar.position).addScaledVector(skyFX.shootDir, 1).project(camera);
      shootStar.material.rotation = Math.atan2(_sp2.y - _sp1.y, _sp2.x - _sp1.x);
    }
  } else if ((skyFX.shootNext -= dt) <= 0) {
    spawnShootingStar();
  }

  // 圣诞老人的雪橇
  if (skyFX.santaT >= 0 || skyFX.freezeSanta != null) {
    if (skyFX.freezeSanta == null) skyFX.santaT += dt;
    const p = skyFX.freezeSanta != null ? skyFX.freezeSanta : skyFX.santaT / skyFX.santaDur;
    if (p >= 1) {
      skyFX.santaT = -1;
      santaRig.visible = false;
      skyFX.santaNext = 55 + Math.random() * 70;
    } else {
      const a = skyFX.santaA0 + p * 1.45 * (skyFX.santaDir || 1);
      const R = skyFX.santaR;
      santaRig.visible = true;
      santaRig.position.set(Math.sin(a) * R, skyFX.santaAlt + Math.sin(p * Math.PI * 6.2) * 0.55, Math.cos(a) * R);
      santaRig.rotation.y = a + ((skyFX.santaDir || 1) > 0 ? 0 : Math.PI);
      santaRig.rotation.z = Math.sin(p * Math.PI * 3.1) * 0.05;
      const fade = Math.min(1, Math.min(p, 1 - p) * 6);
      santaRig.traverse((o) => { if (o.isSprite) o.material.opacity = 0.5 * fade; });
    }
  } else if ((skyFX.santaNext -= dt) <= 0) {
    spawnSanta();
  }
}

  return { skyFX, spawnShootingStar, spawnSanta, updateSkyFX };
}
