import * as THREE from 'three';
import { groundHeight } from './environment.js';
import { createLifeBuilders } from './lifeModels.js';

export function createLifeScene({ scene }) {
const lifeGroup = new THREE.Group();
const lifeAnims = [];
const snowBallList = [];
const snowPuffs = []; // 动态雪花飞溅 / 滚雪粉尘 / 寒气白雾粒子池
let VIEW_PRESETS = [];

function spawnSnowPuff(pos, count = 8, kind = 'splat') {
  const geo = new THREE.SphereGeometry(kind === 'breath' ? 0.026 : 0.024, 6, 5);
  for (let i = 0; i < count; i++) {
    if (snowPuffs.length > 90) break;
    const mat = new THREE.MeshBasicMaterial({
      color: kind === 'breath' ? 0xddeaff : 0xf7fbff,
      transparent: true,
      opacity: kind === 'breath' ? 0.42 : 0.92,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    if (kind === 'splat') {
      m.position.x += (Math.random() - 0.5) * 0.08;
      m.position.y += (Math.random() - 0.5) * 0.08;
      m.position.z += (Math.random() - 0.5) * 0.08;
    }
    lifeGroup.add(m);
    const vel = kind === 'breath'
      ? new THREE.Vector3((Math.random() - 0.5) * 0.14, 0.24 + Math.random() * 0.14, (Math.random() - 0.5) * 0.14)
      : kind === 'dust'
        ? new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.22 + Math.random() * 0.25, (Math.random() - 0.5) * 0.45)
        : new THREE.Vector3((Math.random() - 0.5) * 1.45, 0.45 + Math.random() * 0.95, (Math.random() - 0.5) * 1.45);
    const maxLife = kind === 'breath' ? 1.15 : kind === 'dust' ? 0.55 : 0.72;
    snowPuffs.push({ mesh: m, vel, life: maxLife, max: maxLife, kind });
  }
}

  const { M, snowMat, makePerson, makeSnowman, makeSnowFort, makeSled, makeLantern, makeDeer, makeFox, makeRabbit, makeOwl } = createLifeBuilders();
  /* ---------- 布置：把堆雪人和打雪仗拉近到清晰中景（dist = 7.4~9.4），告别过度景深模糊 ---------- */
  const placeXY = (obj, x, z, faceAng, scaleMul) => {
    obj.position.set(x, groundHeight(x, z) + 0.012, z);
    if (faceAng !== undefined) obj.rotation.y = faceAng;
    if (scaleMul) obj.scale.multiplyScalar(scaleMul);
    lifeGroup.add(obj);
    return obj;
  };
  const place = (obj, ang, dist, faceAng, scaleMul) => {
    const x = Math.sin(ang) * dist, z = Math.cos(ang) * dist;
    return placeXY(obj, x, z, faceAng === undefined ? ang + Math.PI : faceAng, scaleMul);
  };
  const reg = (obj, type, extra) => {
    const e = Object.assign({ obj, type, phase: Math.random() * 6.283, baseY: obj.position.y, baseX: obj.position.x, baseZ: obj.position.z, breathCd: 1.5 + Math.random() * 3 }, extra || {});
    lifeAnims.push(e);
    return e;
  };

  // === 场景 1：堆雪人乐园（右前中景，距离树约 7.6m，清晰可见！） ===
  const smCenter = new THREE.Vector3(5.6, 0, 4.9);
  const smMain = placeXY(makeSnowman({ scarfHex: 0xb23232 }), smCenter.x, smCenter.z, -0.78);
  reg(smMain, 'snowman');
  // 旁边的木桩暖光提灯 + 木雪橇
  placeXY(makeLantern(true), smCenter.x - 1.15, smCenter.z + 0.72, 0.3);
  placeXY(makeSled(), smCenter.x + 1.35, smCenter.z - 0.65, 0.55);

  // 小孩 A：俯身滚一个越来越大的雪球往雪人旁边推（带滚动雪球与雪粉尘）
  const rollBall = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), snowMat);
  rollBall.castShadow = true; rollBall.receiveShadow = true;
  lifeGroup.add(rollBall);
  const kidRoll = placeXY(makePerson(0xa63434, 0x2f5d4a, 0xe8d9b5, 0xa63434), smCenter.x + 1.25, smCenter.z + 0.95, -2.25);
  reg(kidRoll, 'roll', {
    rollBall,
    from: new THREE.Vector3(smCenter.x + 1.75, 0, smCenter.z + 1.35),
    to: new THREE.Vector3(smCenter.x + 0.72, 0, smCenter.z + 0.45),
    dustCd: 0,
  });

  // 小孩 B：紧挨雪人，伸出双手拍打修整雪人肚子和围巾
  const kidPat = placeXY(makePerson(0x2f5d4a, 0xd8a848, 0xc8463e, 0xf2ede0), smCenter.x - 0.62, smCenter.z + 0.42, 0.95);
  reg(kidPat, 'pat');

  // 小孩 C：在雪人另一侧开心蹦跳拍手欢呼
  const kidCheer = placeXY(makePerson(0x3a5b8c, 0xa63434, 0xe8d9b5, 0x3a5b8c), smCenter.x + 0.25, smCenter.z - 0.85, 0.15);
  reg(kidCheer, 'cheer');

  // === 场景 2：2v2 双向打雪仗（左前中景，距离树约 8.2m，双向抛投 + 掩体 + 闪避 + 雪花炸裂！） ===
  const sfCenter = new THREE.Vector3(-5.9, 0, 5.1);
  // 两个相对的雪堡掩体 + 一盏暖灯
  const fortA = placeXY(makeSnowFort(), sfCenter.x - 1.35, sfCenter.z + 0.45, 1.35);
  const fortB = placeXY(makeSnowFort(), sfCenter.x + 1.35, sfCenter.z - 0.45, -1.79);
  placeXY(makeLantern(true), sfCenter.x + 0.05, sfCenter.z + 1.35, 0.1);

  // 蓝队（左侧掩体后）：主投手 kidF1 + 蹲下搓雪球/闪避队友 kidF2
  const kidF1 = placeXY(makePerson(0x35588c, 0xe0bd68, 0xe2d6be, 0x35588c), sfCenter.x - 1.75, sfCenter.z + 0.55, 1.35);
  const kidF2 = placeXY(makePerson(0xb67a32, 0x2f5d4a, 0xd9cbb0, 0xa63434), sfCenter.x - 1.50, sfCenter.z - 0.35, 1.15);
  // 绿红队（右侧掩体后）：反击投手 kidF3 + 举手格挡/欢呼队友 kidF4
  const kidF3 = placeXY(makePerson(0x2f634c, 0xa83838, 0xe6dac0, 0x2f634c), sfCenter.x + 1.75, sfCenter.z - 0.55, -1.79);
  const kidF4 = placeXY(makePerson(0x9a3b48, 0x35588c, 0xf0e4ca, 0x9a3b48), sfCenter.x + 1.45, sfCenter.z + 0.40, -1.95);

  const fightRate = 0.44;
  reg(kidF1, 'duelThrow', { phase: 0.0, rate: fightRate });
  reg(kidF3, 'duelThrow', { phase: 0.5, rate: fightRate });
  reg(kidF2, 'duelDodge', { phase: 0.5, rate: fightRate });
  reg(kidF4, 'duelDodge', { phase: 0.0, rate: fightRate });

  // 双向飞行的雪球（含拖尾与命中炸裂雪雾）
  {
    const ballMat = M(0xfaffff, 0.65);
    const ballGeo = new THREE.SphereGeometry(0.068, 12, 10);
    const pairs = [
      { fromObj: kidF1, toObj: kidF4, phase: 0.0, arc: 0.85 },
      { fromObj: kidF3, toObj: kidF2, phase: 0.5, arc: 0.90 },
      { fromObj: kidF1, toObj: kidF3, phase: 0.25, arc: 0.68 },
      { fromObj: kidF3, toObj: kidF1, phase: 0.75, arc: 0.72 },
    ];
    for (const pr of pairs) {
      const b = new THREE.Mesh(ballGeo, ballMat);
      b.castShadow = true;
      lifeGroup.add(b);
      snowBallList.push({
        mesh: b,
        from: new THREE.Vector3(pr.fromObj.position.x, pr.fromObj.position.y + 0.78, pr.fromObj.position.z),
        to: new THREE.Vector3(pr.toObj.position.x, pr.toObj.position.y + 0.68, pr.toObj.position.z),
        phase: pr.phase,
        arc: pr.arc,
        rate: fightRate,
        splatted: false,
      });
    }
  }

  // === 场景 3：北欧林间动物空地（清晰中景 + 真实路径漫步、觅食、小跑与跳跃） ===
  const aniCenter = new THREE.Vector3(1.8, 0, -7.8);
  placeXY(makeLantern(true), aniCenter.x + 1.9, aniCenter.z + 1.1, 0.2);

  // 雄驯鹿：在林间空地缓缓巡游、停步低头觅雪、抬头警觉环顾
  const stag = placeXY(makeDeer(0x7a5c46), aniCenter.x - 0.8, aniCenter.z, 0.2);
  reg(stag, 'deer', {
    cx: aniCenter.x - 0.8, cz: aniCenter.z, rx: 1.55, rz: 1.05,
    walkAngle: 0.2, state: 'walk', stateT: 0, stateDur: 7.0, speed: 0.42,
    gaitPhase: 0, dustCd: 0, lookYaw: 0,
  });
  // 小驯鹿：紧随附近悠闲漫步与低头嗅雪
  const fawn = placeXY(makeDeer(0x94755a, { fawn: true }), aniCenter.x + 1.0, aniCenter.z - 0.9, -0.6);
  reg(fawn, 'deer', {
    cx: aniCenter.x + 1.0, cz: aniCenter.z - 0.9, rx: 1.15, rz: 0.85,
    walkAngle: 2.3, state: 'graze', stateT: 0, stateDur: 5.5, speed: 0.48,
    gaitPhase: 1.8, dustCd: 0, lookYaw: 0,
  });
  // 另一侧外围补充一头漫步雄鹿
  const stagFar = place(makeDeer(0x886a50), 4.25, 10.2, 0.5);
  reg(stagFar, 'deer', {
    cx: stagFar.position.x, cz: stagFar.position.z, rx: 1.35, rz: 0.95,
    walkAngle: 1.1, state: 'walk', stateT: 0, stateDur: 6.5, speed: 0.38,
    gaitPhase: 3.1, dustCd: 0, lookYaw: 0,
  });

  // 北欧赤狐：在空地边缘轻盈小跑、警觉蹲守歪头观望、偶尔跃起扑雪
  const fox = placeXY(makeFox(), aniCenter.x - 2.35, aniCenter.z + 1.35, 0.4);
  reg(fox, 'fox', {
    cx: aniCenter.x - 2.35, cz: aniCenter.z + 1.35, rx: 1.25, rz: 0.82,
    walkAngle: 0.4, state: 'trot', stateT: 0, stateDur: 5.2, speed: 0.88,
    gaitPhase: 0, dustCd: 0,
  });

  // 3 只北极雪兔：真实向前连跳位移 + 落地扬雪 + 坐起耸鼻动耳
  const rabSpecs = [
    { x: aniCenter.x + 0.55, z: aniCenter.z + 1.35, r: 0.72, ang: 0.2 },
    { x: aniCenter.x + 1.35, z: aniCenter.z + 0.55, r: 0.65, ang: 2.4 },
    { x: -3.2, z: -7.6, r: 0.80, ang: 1.2 },
  ];
  for (const rs of rabSpecs) {
    const rb = placeXY(makeRabbit(), rs.x, rs.z, rs.ang);
    reg(rb, 'hop', {
      cx: rs.x, cz: rs.z, r: rs.r,
      walkAngle: rs.ang, state: 'rest', stateT: 0, stateDur: 2.2 + Math.random() * 2.2,
      hopCount: 0, hopT: 0, hopFrom: new THREE.Vector3(rs.x, 0, rs.z), hopTo: new THREE.Vector3(rs.x, 0, rs.z),
    });
  }

  // 栖息木桩上的雪鸮 + 林间静谧雪人
  reg(placeXY(makeOwl(), aniCenter.x + 2.55, aniCenter.z - 0.25, 2.2), 'owl');
  reg(place(makeSnowman({ scarfHex: 0x2f5d4a }), 3.25, 11.2, 3.25 + Math.PI + 0.25), 'snowman');

  // 视角漫游预设（供底部「👀 视角」按钮一键切换欣赏细节）
  VIEW_PRESETS = [
    { name: '圣诞树', override: null },
    {
      name: '堆雪人',
      override: {
        pos: new THREE.Vector3(smCenter.x + 2.55, 1.95, smCenter.z + 4.15),
        look: new THREE.Vector3(smCenter.x + 0.15, 0.92, smCenter.z + 0.1),
      },
    },
    {
      name: '打雪仗',
      override: {
        pos: new THREE.Vector3(sfCenter.x - 0.35, 2.15, sfCenter.z + 4.95),
        look: new THREE.Vector3(sfCenter.x, 0.85, sfCenter.z),
      },
    },
    {
      name: '森林动物',
      override: {
        pos: new THREE.Vector3(aniCenter.x + 0.4, 2.05, aniCenter.z - 5.2),
        look: new THREE.Vector3(aniCenter.x - 0.2, 0.72, aniCenter.z + 0.2),
      },
    },
  ];

  scene.add(lifeGroup);
/* ---------- 生活细节的高表现力动态更新 ---------- */
const _tmpPuffPos = new THREE.Vector3();
function updateLife(t, dt = 0.016) {
  for (let i = 0; i < lifeAnims.length; i++) {
    const e = lifeAnims[i], o = e.obj, p = o.userData.parts || {}, ph = e.phase;

    // 围巾随风自然飘动
    if (p.scarfTail) {
      p.scarfTail.rotation.z = 0.12 + Math.sin(t * 2.4 + ph) * 0.14;
      p.scarfTail.rotation.x = Math.cos(t * 1.9 + ph) * 0.12;
      if (p.scarfTip) p.scarfTip.rotation.z = Math.sin(t * 3.1 + ph - 0.6) * 0.18;
    }

    // 寒夜呼气白雾（小孩和驯鹿周期性哈气）
    if ((e.type === 'pat' || e.type === 'cheer' || e.type === 'duelThrow' || e.type === 'deer') && p.headG) {
      e.breathCd -= dt;
      if (e.breathCd <= 0) {
        e.breathCd = 3.2 + Math.random() * 2.8;
        p.headG.getWorldPosition(_tmpPuffPos);
        _tmpPuffPos.y -= 0.03;
        spawnSnowPuff(_tmpPuffPos, 2, 'breath');
      }
    }

    if (e.type === 'snowman') {
      o.rotation.z = Math.sin(t * 0.7 + ph) * 0.012;
    } else if (e.type === 'roll') {
      // 俯身推着不断变大的雪球沿弧线前行再折返
      const cyc = (t * 0.22 + ph) % 1;
      const ping = cyc < 0.75 ? cyc / 0.75 : 1 - (cyc - 0.75) / 0.25;
      const smooth = ping * ping * (3 - 2 * ping);
      const bx = THREE.MathUtils.lerp(e.from.x, e.to.x, smooth);
      const bz = THREE.MathUtils.lerp(e.from.z, e.to.z, smooth);
      const dirX = e.to.x - e.from.x, dirZ = e.to.z - e.from.z;
      const dLen = Math.hypot(dirX, dirZ) || 1;
      const nx = dirX / dLen, nz = dirZ / dLen;
      const ballR = 0.16 + smooth * 0.12;
      e.rollBall.scale.setScalar(ballR / 0.22);
      e.rollBall.position.set(bx, groundHeight(bx, bz) + ballR, bz);
      e.rollBall.rotation.x += dt * (cyc < 0.75 ? 2.6 : -1.8);
      // 小孩紧跟在雪球后面推
      const kx = bx - nx * (ballR + 0.34), kz = bz - nz * (ballR + 0.34);
      o.position.set(kx, groundHeight(kx, kz) + 0.012, kz);
      o.rotation.y = Math.atan2(nx, nz);
      const step = Math.sin(t * 4.6 + ph);
      if (p.torsoG) p.torsoG.rotation.x = 0.38 + Math.abs(step) * 0.08;
      if (p.armL) p.armL.rotation.x = -1.05 + step * 0.12;
      if (p.armR) p.armR.rotation.x = -1.05 - step * 0.12;
      if (p.foreL) p.foreL.rotation.x = -0.35;
      if (p.foreR) p.foreR.rotation.x = -0.35;
      if (p.legs) { p.legs[0].rotation.x = step * 0.38; p.legs[1].rotation.x = -step * 0.38; }
      if (p.headG) p.headG.rotation.x = 0.22;
      e.dustCd = (e.dustCd || 0) - dt;
      if (e.dustCd <= 0 && cyc < 0.75) {
        e.dustCd = 0.28;
        spawnSnowPuff(new THREE.Vector3(bx, groundHeight(bx, bz) + 0.06, bz), 2, 'dust');
      }
    } else if (e.type === 'pat') {
      // 双手轮流拍打雪人并微微俯仰
      const c = Math.sin(t * 2.8 + ph);
      if (p.torsoG) { p.torsoG.rotation.x = 0.14 + Math.sin(t * 1.4 + ph) * 0.08; p.torsoG.rotation.y = Math.sin(t * 0.9 + ph) * 0.16; }
      if (p.armL) p.armL.rotation.x = -1.05 + c * 0.28;
      if (p.armR) p.armR.rotation.x = -1.05 - c * 0.28;
      if (p.foreL) p.foreL.rotation.x = -0.45 - Math.max(0, c) * 0.3;
      if (p.foreR) p.foreR.rotation.x = -0.45 - Math.max(0, -c) * 0.3;
      if (p.headG) { p.headG.rotation.x = -0.08 + Math.sin(t * 1.4 + ph) * 0.06; p.headG.rotation.y = Math.sin(t * 1.1 + ph) * 0.18; }
    } else if (e.type === 'cheer') {
      // 开心蹦跳 + 双手挥舞欢呼
      const hop = Math.pow(Math.max(0, Math.sin(t * 3.2 + ph)), 1.6);
      o.position.y = e.baseY + hop * 0.14;
      if (p.torsoG) p.torsoG.rotation.z = Math.sin(t * 3.2 + ph) * 0.08;
      if (p.armL) { p.armL.rotation.x = -2.35 - hop * 0.35; p.armL.rotation.z = -0.35 - Math.sin(t * 6.4 + ph) * 0.22; }
      if (p.armR) { p.armR.rotation.x = -2.35 - hop * 0.35; p.armR.rotation.z = 0.35 + Math.sin(t * 6.4 + ph) * 0.22; }
      if (p.legs) { p.legs[0].rotation.x = hop * 0.25; p.legs[1].rotation.x = -hop * 0.18; }
      if (p.headG) p.headG.rotation.y = Math.sin(t * 1.6 + ph) * 0.24;
    } else if (e.type === 'duelThrow') {
      // 四阶段打雪仗动作：0~0.34 蹲下搓雪球 -> 0.34~0.56 起身蓄力后拉 -> 0.56~0.70 扭身大力投掷 -> 0.70~1.00 收势观察
      const cyc = (t * e.rate + ph) % 1;
      if (cyc < 0.34) {
        const k = Math.sin((cyc / 0.34) * Math.PI);
        o.position.y = e.baseY - k * 0.16;
        if (p.torsoG) { p.torsoG.rotation.x = k * 0.55; p.torsoG.rotation.y = 0; }
        if (p.armL) p.armL.rotation.x = -0.65 - k * 0.55;
        if (p.armR) p.armR.rotation.x = -0.65 - k * 0.55;
        if (p.foreL) p.foreL.rotation.x = -0.45;
        if (p.foreR) p.foreR.rotation.x = -0.45;
        if (p.legs) { p.legs[0].rotation.x = -k * 0.35; p.legs[1].rotation.x = -k * 0.35; }
        if (p.heldBall) p.heldBall.visible = cyc > 0.18;
      } else if (cyc < 0.56) {
        const k = (cyc - 0.34) / 0.22;
        o.position.y = e.baseY;
        if (p.torsoG) { p.torsoG.rotation.x = -0.10 * k; p.torsoG.rotation.y = -0.45 * k; }
        if (p.armR) p.armR.rotation.x = -0.4 - k * 2.25;
        if (p.foreR) p.foreR.rotation.x = -0.65 * k;
        if (p.armL) p.armL.rotation.x = -0.75 * k;
        if (p.legs) { p.legs[0].rotation.x = 0.18 * k; p.legs[1].rotation.x = -0.18 * k; }
        if (p.heldBall) p.heldBall.visible = true;
      } else if (cyc < 0.70) {
        const k = (cyc - 0.56) / 0.14;
        o.position.y = e.baseY + Math.sin(k * Math.PI) * 0.04;
        if (p.torsoG) { p.torsoG.rotation.x = -0.10 + k * 0.42; p.torsoG.rotation.y = -0.45 + k * 0.92; }
        if (p.armR) p.armR.rotation.x = -2.65 + k * 3.15;
        if (p.foreR) p.foreR.rotation.x = -0.65 * (1 - k);
        if (p.armL) p.armL.rotation.x = -0.75 + k * 1.15;
        if (p.heldBall) p.heldBall.visible = k < 0.35;
      } else {
        const k = (cyc - 0.70) / 0.30;
        o.position.y = e.baseY;
        if (p.torsoG) { p.torsoG.rotation.x = 0.32 * (1 - k); p.torsoG.rotation.y = 0.47 * (1 - k); }
        if (p.armR) p.armR.rotation.x = 0.50 * (1 - k);
        if (p.armL) p.armL.rotation.x = 0.40 * (1 - k);
        if (p.legs) { p.legs[0].rotation.x = 0; p.legs[1].rotation.x = 0; }
        if (p.heldBall) p.heldBall.visible = false;
      }
      if (p.headG) p.headG.rotation.y = Math.sin(t * 0.9 + ph) * 0.14;
    } else if (e.type === 'duelDodge') {
      // 配合对面投掷周期动态闪避下蹲 + 举臂格挡 + 兴奋起跳反嘲
      const cyc = (t * e.rate + ph) % 1;
      const incoming = cyc > 0.58 && cyc < 0.94 ? Math.sin(((cyc - 0.58) / 0.36) * Math.PI) : 0;
      o.position.y = e.baseY - incoming * 0.18 + (cyc < 0.25 ? Math.sin((cyc / 0.25) * Math.PI) * 0.06 : 0);
      if (p.torsoG) {
        p.torsoG.rotation.x = incoming * 0.42;
        p.torsoG.rotation.z = incoming * 0.24 * (i % 2 ? 1 : -1);
      }
      if (p.armL) p.armL.rotation.x = -0.5 - incoming * 1.55;
      if (p.armR) p.armR.rotation.x = -0.5 - incoming * 1.55;
      if (p.foreL) p.foreL.rotation.x = -0.3 - incoming * 0.75;
      if (p.foreR) p.foreR.rotation.x = -0.3 - incoming * 0.75;
      if (p.headG) p.headG.rotation.x = incoming * 0.25;
    } else if (e.type === 'deer') {
      // 写实驯鹿状态机：walk（四拍步态真实位移） -> graze（低头嗅雪觅食） -> alert（抬头警觉环顾）
      e.stateT += dt;
      if (e.stateT >= e.stateDur) {
        e.stateT = 0;
        if (e.state === 'walk') {
          e.state = Math.random() < 0.65 ? 'graze' : 'alert';
          e.stateDur = 4.2 + Math.random() * 3.5;
          e.lookYaw = (Math.random() - 0.5) * 0.9;
        } else if (e.state === 'graze') {
          e.state = Math.random() < 0.6 ? 'walk' : 'alert';
          e.stateDur = e.state === 'walk' ? 6.0 + Math.random() * 4.0 : 3.0 + Math.random() * 2.0;
          e.lookYaw = (Math.random() - 0.5) * 0.95;
        } else {
          e.state = 'walk';
          e.stateDur = 6.5 + Math.random() * 4.5;
        }
      }
      const isWalk = e.state === 'walk';
      const isGraze = e.state === 'graze';
      if (isWalk) {
        e.walkAngle += dt * e.speed * 0.34;
        const nx = e.cx + Math.cos(e.walkAngle) * e.rx;
        const nz = e.cz + Math.sin(e.walkAngle) * e.rz;
        const vx = -Math.sin(e.walkAngle) * e.rx;
        const vz = Math.cos(e.walkAngle) * e.rz;
        o.position.x = nx;
        o.position.z = nz;
        const targetYaw = Math.atan2(-vz, vx);
        let dyaw = targetYaw - o.rotation.y;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        o.rotation.y += dyaw * Math.min(1, dt * 4.5);
        e.gaitPhase += dt * 3.1;
        e.dustCd = (e.dustCd || 0) - dt;
        if (e.dustCd <= 0) {
          e.dustCd = 0.75;
          spawnSnowPuff(new THREE.Vector3(nx, groundHeight(nx, nz) + 0.04, nz), 1, 'dust');
        }
      }
      const gy = groundHeight(o.position.x, o.position.z) + 0.012;
      const walkAmp = isWalk ? 1 : 0;
      // 四拍步态相位：LH(0), LF(0.25), RH(0.5), RF(0.75) + 膝/飞节真实弯曲抬蹄
      const phases = [0, 0.25, 0.5, 0.75];
      if (p.legs) {
        for (let li = 0; li < p.legs.length; li++) {
          const lg = p.legs[li];
          const phL = e.gaitPhase + phases[li] * Math.PI * 2;
          const sw = Math.sin(phL);
          const lift = Math.max(0, Math.cos(phL));
          const targetHip = isWalk ? sw * 0.36 : (li % 2 ? 0.05 : -0.05);
          const targetKnee = isWalk
            ? (lg.front ? -lift * 0.58 : lift * 0.52)
            : (lg.front ? -0.04 : 0.10);
          lg.hip.rotation.z = THREE.MathUtils.lerp(lg.hip.rotation.z, targetHip, Math.min(1, dt * 8));
          lg.knee.rotation.z = THREE.MathUtils.lerp(lg.knee.rotation.z, targetKnee, Math.min(1, dt * 8));
        }
      }
      o.position.y = gy + (isWalk ? Math.abs(Math.sin(e.gaitPhase * 2)) * 0.022 : 0);
      if (p.bodyG) {
        p.bodyG.rotation.z = THREE.MathUtils.lerp(p.bodyG.rotation.z, isGraze ? -0.08 : (isWalk ? Math.sin(e.gaitPhase) * 0.025 : 0), Math.min(1, dt * 4));
        p.bodyG.position.y = 0.66 + Math.sin(t * 1.4 + ph) * 0.005;
      }
      if (p.neckG) {
        const tgtNeck = isGraze ? -1.05 + Math.sin(t * 2.4 + ph) * 0.08 : (isWalk ? -0.08 + Math.sin(e.gaitPhase * 2) * 0.05 : 0.14);
        p.neckG.rotation.z = THREE.MathUtils.lerp(p.neckG.rotation.z, tgtNeck, Math.min(1, dt * 3.5));
      }
      if (p.headG) {
        const tgtHeadZ = isGraze ? 0.25 + Math.sin(t * 4.2 + ph) * 0.10 : (isWalk ? 0.04 : -0.06);
        const tgtHeadY = isGraze ? Math.sin(t * 1.2 + ph) * 0.24 : (e.state === 'alert' ? e.lookYaw + Math.sin(t * 0.8 + ph) * 0.18 : Math.sin(t * 0.5 + ph) * 0.15);
        p.headG.rotation.z = THREE.MathUtils.lerp(p.headG.rotation.z, tgtHeadZ, Math.min(1, dt * 4.5));
        p.headG.rotation.y = THREE.MathUtils.lerp(p.headG.rotation.y, tgtHeadY, Math.min(1, dt * 3.5));
      }
      if (p.ears && p.ears.length === 2) {
        p.ears[0].rotation.z = 0.36 + Math.sin(t * 2.7 + ph) * 0.12;
        p.ears[1].rotation.z = 0.36 + Math.cos(t * 3.3 + ph * 1.3) * 0.14;
      }
      if (p.tail) p.tail.rotation.y = Math.sin(t * 2.6 + ph) * 0.28 * (0.4 + walkAmp * 0.6);
    } else if (e.type === 'fox') {
      // 写实赤狐状态机：trot（轻盈对角小跑） -> watch（警觉停步歪头观望） -> pounce（俏皮纵跃扑雪）
      e.stateT += dt;
      if (e.stateT >= e.stateDur) {
        e.stateT = 0;
        if (e.state === 'trot') {
          e.state = Math.random() < 0.72 ? 'watch' : 'pounce';
          e.stateDur = e.state === 'watch' ? 3.2 + Math.random() * 2.6 : 1.05;
        } else if (e.state === 'watch') {
          e.state = Math.random() < 0.35 ? 'pounce' : 'trot';
          e.stateDur = e.state === 'pounce' ? 1.05 : 4.8 + Math.random() * 3.2;
        } else {
          e.state = 'trot';
          e.stateDur = 4.6 + Math.random() * 3.0;
        }
      }
      const isTrot = e.state === 'trot';
      const isPounce = e.state === 'pounce';
      if (isTrot) {
        e.walkAngle += dt * e.speed * 0.58;
        const nx = e.cx + Math.cos(e.walkAngle) * e.rx;
        const nz = e.cz + Math.sin(e.walkAngle) * e.rz;
        const vx = -Math.sin(e.walkAngle) * e.rx;
        const vz = Math.cos(e.walkAngle) * e.rz;
        o.position.x = nx; o.position.z = nz;
        const targetYaw = Math.atan2(-vz, vx);
        let dyaw = targetYaw - o.rotation.y;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        o.rotation.y += dyaw * Math.min(1, dt * 6.5);
        e.gaitPhase += dt * 6.8;
      }
      const gy = groundHeight(o.position.x, o.position.z) + 0.012;
      let jumpY = 0, bodyPitch = 0;
      if (isPounce) {
        const u = THREE.MathUtils.clamp(e.stateT / e.stateDur, 0, 1);
        if (u < 0.25) {
          const c = u / 0.25;
          jumpY = -c * 0.045; bodyPitch = -c * 0.25;
        } else if (u < 0.80) {
          const a = (u - 0.25) / 0.55;
          jumpY = Math.sin(a * Math.PI) * 0.28;
          bodyPitch = Math.cos(a * Math.PI) * 0.38;
        } else {
          if (e.dustCd <= 0) {
            e.dustCd = 0.8;
            spawnSnowPuff(new THREE.Vector3(o.position.x, gy + 0.05, o.position.z), 4, 'dust');
          }
        }
      } else {
        e.dustCd = Math.max(0, (e.dustCd || 0) - dt);
      }
      o.position.y = gy + jumpY + (isTrot ? Math.abs(Math.sin(e.gaitPhase)) * 0.025 : 0);
      if (p.bodyG) p.bodyG.rotation.z = THREE.MathUtils.lerp(p.bodyG.rotation.z, bodyPitch, Math.min(1, dt * 10));
      // 对角小跑步态：LH+RF 同相，LF+RH 反相
      const fPh = [0, Math.PI, Math.PI, 0];
      if (p.legs) {
        for (let li = 0; li < p.legs.length; li++) {
          const lg = p.legs[li];
          const phL = e.gaitPhase + fPh[li];
          const sw = Math.sin(phL);
          const lift = Math.max(0, Math.cos(phL));
          const tgtHip = isPounce ? (lg.front ? 0.55 : -0.55) : (isTrot ? sw * 0.48 : 0);
          const tgtKnee = isPounce ? -0.35 : (isTrot ? (lg.front ? -lift * 0.72 : lift * 0.62) : 0);
          lg.hip.rotation.z = THREE.MathUtils.lerp(lg.hip.rotation.z, tgtHip, Math.min(1, dt * 12));
          lg.knee.rotation.z = THREE.MathUtils.lerp(lg.knee.rotation.z, tgtKnee, Math.min(1, dt * 12));
        }
      }
      if (p.headG) {
        const curiousTilt = e.state === 'watch' ? Math.sin(t * 1.4 + ph) * 0.24 : 0;
        const lookY = e.state === 'watch' ? Math.sin(t * 1.1 + ph) * 0.55 : Math.sin(t * 0.9 + ph) * 0.14;
        p.headG.rotation.y = THREE.MathUtils.lerp(p.headG.rotation.y, lookY, Math.min(1, dt * 5));
        p.headG.rotation.x = THREE.MathUtils.lerp(p.headG.rotation.x, curiousTilt, Math.min(1, dt * 5));
      }
      if (p.ears && p.ears.length === 2) {
        p.ears[0].rotation.z = -0.10 + Math.sin(t * 4.5 + ph) * 0.12;
        p.ears[1].rotation.z = -0.10 + Math.cos(t * 3.9 + ph) * 0.12;
      }
      // 三段蓬松大尾 S 形行波摆动
      if (p.tail1) {
        const wv = isTrot ? 3.8 : 1.9;
        p.tail1.rotation.y = Math.sin(t * wv + ph) * 0.26;
        p.tail1.rotation.z = isTrot ? -0.05 : -0.22;
        if (p.tail2) p.tail2.rotation.y = Math.sin(t * wv + ph - 0.85) * 0.30;
        if (p.tail3) p.tail3.rotation.y = Math.sin(t * wv + ph - 1.70) * 0.34;
      }
    } else if (e.type === 'hop') {
      // 写实北极雪兔：真实向前连跳位移 + 落地扬雪 + 坐姿耸鼻动耳
      e.stateT += dt;
      if (e.state === 'rest') {
        if (e.stateT >= e.stateDur) {
          e.state = 'jump';
          e.stateT = 0;
          e.hopCount = 2 + ((Math.random() * 2) | 0);
          e.hopT = 0;
          e.hopFrom.set(o.position.x, 0, o.position.z);
          e.walkAngle += 0.55 + Math.random() * 0.55;
          e.hopTo.set(e.cx + Math.cos(e.walkAngle) * e.r, 0, e.cz + Math.sin(e.walkAngle) * e.r);
        }
        const gy = groundHeight(o.position.x, o.position.z) + 0.012;
        o.position.y = gy;
        if (p.bodyG) p.bodyG.rotation.z = THREE.MathUtils.lerp(p.bodyG.rotation.z, 0.12, Math.min(1, dt * 8));
        if (p.headG) {
          p.headG.rotation.y = Math.sin(t * 1.1 + ph) * 0.38;
          p.headG.rotation.z = Math.sin(t * 2.2 + ph) * 0.08;
        }
        if (p.nose) p.nose.position.y = -0.008 + Math.sin(t * 14 + ph) * 0.004;
        if (p.ears && p.ears.length === 2) {
          p.ears[0].rotation.z = 0.22 + Math.sin(t * 2.6 + ph) * 0.16;
          p.ears[1].rotation.z = 0.22 + Math.cos(t * 3.1 + ph) * 0.16;
        }
        if (p.hindLegs) p.hindLegs.forEach((h) => { h.rotation.z = THREE.MathUtils.lerp(h.rotation.z, 0, Math.min(1, dt * 10)); });
        if (p.frontLegs) p.frontLegs.forEach((f) => { f.rotation.z = THREE.MathUtils.lerp(f.rotation.z, 0, Math.min(1, dt * 10)); });
      } else {
        const hopDur = 0.56;
        e.hopT += dt;
        const u = Math.min(1, e.hopT / hopDur);
        const dx = e.hopTo.x - e.hopFrom.x, dz = e.hopTo.z - e.hopFrom.z;
        o.rotation.y = Math.atan2(-dz, dx);
        const nx = THREE.MathUtils.lerp(e.hopFrom.x, e.hopTo.x, u);
        const nz = THREE.MathUtils.lerp(e.hopFrom.z, e.hopTo.z, u);
        const gy = groundHeight(nx, nz) + 0.012;
        const arc = Math.sin(u * Math.PI);
        o.position.set(nx, gy + arc * 0.21, nz);
        if (p.bodyG) p.bodyG.rotation.z = Math.cos(u * Math.PI) * 0.42;
        if (p.hindLegs) p.hindLegs.forEach((h) => { h.rotation.z = -arc * 0.82; });
        if (p.frontLegs) p.frontLegs.forEach((f) => { f.rotation.z = arc * 0.65; });
        if (p.ears && p.ears.length === 2) {
          p.ears[0].rotation.z = 0.28 + arc * 0.55;
          p.ears[1].rotation.z = 0.28 + arc * 0.55;
        }
        if (u >= 1) {
          spawnSnowPuff(new THREE.Vector3(nx, gy + 0.03, nz), 2, 'dust');
          e.hopCount--;
          if (e.hopCount > 0) {
            e.hopT = 0;
            e.hopFrom.set(nx, 0, nz);
            e.walkAngle += 0.5 + Math.random() * 0.55;
            e.hopTo.set(e.cx + Math.cos(e.walkAngle) * e.r, 0, e.cz + Math.sin(e.walkAngle) * e.r);
          } else {
            e.state = 'rest';
            e.stateT = 0;
            e.stateDur = 2.0 + Math.random() * 2.8;
          }
        }
      }
      if (p.tail) p.tail.rotation.z = Math.sin(t * 3.5 + ph) * 0.16;
    } else if (e.type === 'owl') {
      // 雪鸮缓缓转动头部 110° 观察夜空，偶尔轻轻抖动双翼
      if (p.headG) {
        p.headG.rotation.y = Math.sin(t * 0.42 + ph) * 1.05;
        p.headG.rotation.z = Math.sin(t * 0.85 + ph) * 0.10;
      }
      if (p.wings && p.wings.length === 2) {
        const rustle = Math.pow(Math.max(0, Math.sin(t * 0.55 + ph)), 14) * Math.sin(t * 16) * 0.22;
        p.wings[0].rotation.x = -rustle;
        p.wings[1].rotation.x = rustle;
      }
    }
  }

  // 双向雪球抛物线飞行 + 命中炸裂雪花粒子
  for (let i = 0; i < snowBallList.length; i++) {
    const b = snowBallList[i];
    const cyc = (t * b.rate + b.phase) % 1;
    // 在投掷出手点 (0.60) 到命中点 (0.94) 之间飞行
    if (cyc >= 0.60 && cyc <= 0.94) {
      const e = (cyc - 0.60) / 0.34;
      b.mesh.visible = true;
      b.mesh.position.lerpVectors(b.from, b.to, e);
      b.mesh.position.y += Math.sin(Math.PI * e) * b.arc;
      b.mesh.rotation.x += dt * 10;
      b.mesh.rotation.z += dt * 7;
      b.splatted = false;
    } else {
      if (!b.splatted && cyc > 0.94) {
        b.splatted = true;
        spawnSnowPuff(b.to, 9, 'splat');
      }
      b.mesh.visible = false;
    }
  }

  // 更新动态雪雾 / 雪花飞溅粒子池
  for (let i = snowPuffs.length - 1; i >= 0; i--) {
    const sp = snowPuffs[i];
    sp.life -= dt;
    if (sp.life <= 0) {
      lifeGroup.remove(sp.mesh);
      sp.mesh.material.dispose();
      snowPuffs.splice(i, 1);
      continue;
    }
    const ratio = sp.life / sp.max;
    sp.mesh.position.addScaledVector(sp.vel, dt);
    if (sp.kind === 'breath') {
      sp.mesh.scale.setScalar(1 + (1 - ratio) * 2.1);
      sp.mesh.material.opacity = ratio * 0.36;
    } else {
      sp.vel.y -= 3.2 * dt;
      sp.mesh.scale.setScalar(0.5 + ratio * 0.85);
      sp.mesh.material.opacity = ratio * 0.9;
    }
  }
}

  return { lifeGroup, VIEW_PRESETS, spawnSnowPuff, updateLife };
}
