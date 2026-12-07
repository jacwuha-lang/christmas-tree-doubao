import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { contactShadow } from './treeAndDecor.js';

export function createLifeBuilders() {
  // 程序化表面质感贴图（针织毛线 / 动物绒毛 / 手搓雪粒），一次生成全局复用
  const makeBumpTex = (kind) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, 128, 128);
    if (kind === 'knit') {
      for (let y = 0; y < 128; y += 8) {
        for (let px = 0; px < 128; px += 8) {
          x.strokeStyle = 'rgba(235,235,235,0.42)'; x.lineWidth = 1.6;
          x.beginPath(); x.moveTo(px + 1, y + 2); x.lineTo(px + 4, y + 6); x.lineTo(px + 7, y + 2); x.stroke();
        }
      }
    } else if (kind === 'fur') {
      for (let i = 0; i < 900; i++) {
        const px = Math.random() * 128, py = Math.random() * 128;
        const v = 90 + ((Math.random() * 130) | 0);
        x.strokeStyle = `rgba(${v},${v},${v},0.35)`; x.lineWidth = 1;
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + 1 + Math.random() * 2, py + 5 + Math.random() * 7); x.stroke();
      }
    } else {
      for (let i = 0; i < 1600; i++) {
        const v = 88 + ((Math.random() * 155) | 0);
        x.fillStyle = `rgba(${v},${v},${v},0.42)`;
        const s = 1 + Math.random() * 2.2;
        x.fillRect(Math.random() * 128, Math.random() * 128, s, s);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(kind === 'knit' ? 3 : 2, kind === 'knit' ? 3 : 2);
    return t;
  };
  const knitBumpTex = makeBumpTex('knit');
  const furBumpTex = makeBumpTex('fur');
  const packedSnowBumpTex = makeBumpTex('snow');

  const M = (hex, rough, extra) => new THREE.MeshStandardMaterial(
    Object.assign({ color: hex, roughness: rough === undefined ? 0.88 : rough }, extra || {})
  );
  const bootMat = M(0x232934, 0.85);
  const soleMat = M(0x14171d, 0.95);
  const furTrimMat = M(0xefeae2, 0.94, { bumpMap: furBumpTex, bumpScale: 0.02 });
  const pantsMat = M(0x2a364c, 0.90, { bumpMap: knitBumpTex, bumpScale: 0.01 });
  const gloveMat = M(0x9b5a3c, 0.86, { bumpMap: knitBumpTex, bumpScale: 0.015 });
  const skinMat = M(0xf0c9ad, 0.78);
  const cheekMat = M(0xe88b84, 0.82);
  const hairMat = M(0x4b3322, 0.9);
  const eyeMat = M(0x141820, 0.26);
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const snowMat = M(0xf6faff, 0.74, { bumpMap: packedSnowBumpTex, bumpScale: 0.022, envMapIntensity: 1.05 });
  const coalMat = M(0x181e26, 0.78);
  const stickMat = M(0x4c3625, 0.94, { bumpMap: furBumpTex, bumpScale: 0.02 });
  const carrotMat = M(0xe67f26, 0.64, { bumpMap: knitBumpTex, bumpScale: 0.012 });
  const woodMat = M(0x6d472c, 0.9);
  const brassMat = M(0xd8b16a, 0.35, { metalness: 0.78 });

  // 手搓不规则雪球几何（告别塑料正圆球感）
  const packedSnowGeo = (r, seed) => {
    const geo = new THREE.SphereGeometry(r, 24, 18);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const n = 1 + 0.032 * Math.sin(px * 19 + seed) * Math.cos(py * 17 - seed)
                  + 0.022 * Math.sin(pz * 23 + py * 13 + seed * 1.7);
      pos.setXYZ(i, px * n, py * n, pz * n);
    }
    geo.computeVertexNormals();
    return geo;
  };

  /* ---------- 二轮写实冬装小孩（绗缝派克棉服+毛领连帽+针织质感+流苏围巾+表情眉眼+双层雪地靴） ---------- */
  const makePerson = (coatHex, hatHex, scarfHex, scarfStripeHex) => {
    const g = new THREE.Group();
    const coatMat = M(coatHex, 0.82, { bumpMap: knitBumpTex, bumpScale: 0.016 });
    const hatMat = M(hatHex, 0.86, { bumpMap: knitBumpTex, bumpScale: 0.022 });
    const scarfMat = M(scarfHex, 0.88, { bumpMap: knitBumpTex, bumpScale: 0.022 });
    const stripeMat = M(scarfStripeHex || 0xf4efe4, 0.88, { bumpMap: knitBumpTex, bumpScale: 0.018 });
    const beltMat = M(0x3a281d, 0.82);

    g.add(contactShadow(0.58, 0.58, 0.48, 0.008));

    // 双腿 + 双层防滑雪地靴（厚橡胶底 + 绒毛靴口）
    const legs = [];
    for (const s of [-1, 1]) {
      const lg = new THREE.Group();
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.037, 0.13, 5, 10), pantsMat);
      thigh.position.y = -0.068; thigh.castShadow = true; lg.add(thigh);
      const furCuff = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.015, 7, 14), furTrimMat);
      furCuff.rotation.x = Math.PI / 2; furCuff.position.y = -0.122; lg.add(furCuff);
      const boot = new THREE.Mesh(new RoundedBoxGeometry(0.078, 0.056, 0.118, 3, 0.018), bootMat);
      boot.position.set(0, -0.152, 0.018); boot.castShadow = true; lg.add(boot);
      const sole = new THREE.Mesh(new RoundedBoxGeometry(0.082, 0.016, 0.124, 2, 0.005), soleMat);
      sole.position.set(0, -0.180, 0.018); lg.add(sole);
      lg.position.set(s * 0.056, 0.205, 0);
      g.add(lg); legs.push(lg);
    }

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.21;
    g.add(torsoG);

    // 雕塑感派克棉服（LatheGeometry 收腰微喇轮廓 + 绗缝束腰 + 脑后毛领连帽）
    const coatProf = [
      new THREE.Vector2(0.148, 0.0),
      new THREE.Vector2(0.142, 0.07),
      new THREE.Vector2(0.122, 0.15),
      new THREE.Vector2(0.118, 0.23),
      new THREE.Vector2(0.104, 0.30),
      new THREE.Vector2(0.082, 0.34),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(coatProf, 18), coatMat);
    body.castShadow = true; body.receiveShadow = true; torsoG.add(body);
    const hemFur = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.019, 8, 20), furTrimMat);
    hemFur.rotation.x = Math.PI / 2; hemFur.position.y = 0.005; torsoG.add(hemFur);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.011, 6, 18), beltMat);
    belt.rotation.x = Math.PI / 2; belt.position.y = 0.152; torsoG.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.024, 0.012), brassMat);
    buckle.position.set(0, 0.152, 0.126); torsoG.add(buckle);
    // 脑后自然垂落的毛边连帽
    const hoodBack = new THREE.Mesh(new THREE.SphereGeometry(0.086, 12, 10), coatMat);
    hoodBack.scale.set(1.1, 0.72, 0.75); hoodBack.position.set(0, 0.305, -0.088); torsoG.add(hoodBack);
    const hoodFur = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 7, 14), furTrimMat);
    hoodFur.rotation.x = 0.85; hoodFur.position.set(0, 0.315, -0.095); torsoG.add(hoodFur);
    // 门襟 + 木质牛角扣
    for (let bi = 0; bi < 3; bi++) {
      const toggle = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.019, 3, 6), woodMat);
      toggle.rotation.z = Math.PI / 2;
      toggle.position.set(0, 0.075 + bi * 0.085, 0.132 - bi * 0.011);
      torsoG.add(toggle);
    }

    // 针织围巾 + 流苏须尾
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.029, 8, 18), scarfMat);
    collar.rotation.x = Math.PI / 2; collar.position.y = 0.334; torsoG.add(collar);
    const scarfTail = new THREE.Group();
    scarfTail.position.set(0.048, 0.315, 0.080);
    const st1 = new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.13, 0.022, 2, 0.008), scarfMat);
    st1.position.y = -0.065; scarfTail.add(st1);
    const stStripe = new THREE.Mesh(new RoundedBoxGeometry(0.058, 0.022, 0.024, 2, 0.005), stripeMat);
    stStripe.position.y = -0.10; scarfTail.add(stStripe);
    const scarfTip = new THREE.Group();
    scarfTip.position.y = -0.125;
    const st2 = new THREE.Mesh(new RoundedBoxGeometry(0.052, 0.082, 0.018, 2, 0.006), scarfMat);
    st2.position.y = -0.041; scarfTip.add(st2);
    for (let fi = -2; fi <= 2; fi++) {
      const fr = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0024, 0.032, 5), stripeMat);
      fr.position.set(fi * 0.011, -0.096, 0); scarfTip.add(fr);
    }
    scarfTail.add(scarfTip);
    torsoG.add(scarfTail);

    const arms = {};
    let heldBall = null;
    for (const pair of [['L', -1], ['R', 1]]) {
      const key = pair[0], sgn = pair[1];
      const arm = new THREE.Group();
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.033, 0.105, 5, 10), coatMat);
      upper.position.y = -0.056; upper.castShadow = true; arm.add(upper);
      const fore = new THREE.Group();
      fore.position.y = -0.115;
      const fm = new THREE.Mesh(new THREE.CapsuleGeometry(0.029, 0.088, 5, 10), coatMat);
      fm.position.y = -0.045; fm.castShadow = true; fore.add(fm);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.010, 6, 12), furTrimMat);
      cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.085; fore.add(cuff);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), gloveMat);
      hand.position.y = -0.106; fore.add(hand);
      const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.016, 7, 6), gloveMat);
      thumb.position.set(-sgn * 0.024, -0.098, 0.014); fore.add(thumb);
      if (key === 'R') {
        heldBall = new THREE.Mesh(packedSnowGeo(0.045, 7.1), snowMat);
        heldBall.position.set(0, -0.135, 0.025);
        heldBall.visible = false;
        fore.add(heldBall);
      }
      arm.add(fore);
      arm.position.set(sgn * 0.114, 0.275, 0);
      arm.rotation.z = sgn * 0.19;
      torsoG.add(arm);
      arms[key] = { arm, fore };
    }

    // 头部 + 柔和五官（眉/双高光眼/微笑弧/腮红/碎发）+ 针织条纹毛线帽
    const headG = new THREE.Group();
    headG.position.y = 0.418;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.097, 20, 16), skinMat);
    head.scale.set(1, 1.05, 0.96); head.castShadow = true; headG.add(head);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), skinMat);
    nose.position.set(0, -0.005, 0.094); headG.add(nose);
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.020, 0.0036, 6, 12, Math.PI * 0.8), M(0x9e534a, 0.7));
    smile.rotation.z = Math.PI * 1.1; smile.position.set(0, -0.022, 0.086); headG.add(smile);
    for (const s of [-1, 1]) {
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0035, 0.018, 3, 5), hairMat);
      brow.rotation.z = Math.PI / 2 - s * 0.14; brow.position.set(s * 0.034, 0.030, 0.085); headG.add(brow);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 10, 8), eyeMat);
      eye.position.set(s * 0.034, 0.012, 0.085); headG.add(eye);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 6, 5), glintMat);
      gl.position.set(s * 0.034 + 0.003, 0.016, 0.094); headG.add(gl);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 6), cheekMat);
      cheek.scale.set(1.15, 0.68, 0.45); cheek.position.set(s * 0.053, -0.014, 0.075); headG.add(cheek);
      const hairTuft = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), hairMat);
      hairTuft.scale.set(0.8, 1.1, 0.9); hairTuft.position.set(s * 0.086, 0.005, 0.01); headG.add(hairTuft);
    }
    const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.104, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hatMat);
    beanie.position.y = 0.030; beanie.castShadow = true; headG.add(beanie);
    const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.100, 0.013, 6, 18), stripeMat);
    hatBand.rotation.x = Math.PI / 2; hatBand.position.y = 0.055; headG.add(hatBand);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.022, 8, 18), hatMat);
    brim.rotation.x = Math.PI / 2; brim.position.y = 0.026; headG.add(brim);
    const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), furTrimMat);
    pompom.position.y = 0.135; headG.add(pompom);
    torsoG.add(headG);

    g.userData.parts = {
      torsoG, body, headG, legs, scarfTail, scarfTip, pompom, heldBall,
      armL: arms.L.arm, armR: arms.R.arm, foreL: arms.L.fore, foreR: arms.R.fore,
    };
    g.scale.setScalar(1.38);
    return g;
  };

  /* ---------- 二轮写实雪人（手搓颗粒雪球、自然曲枝手臂、多面煤块、带绿蒂胡萝卜鼻、针织流苏围巾、积雪礼帽与冬青叶） ---------- */
  const makeSnowman = (opts = {}) => {
    const g = new THREE.Group();
    g.add(contactShadow(0.98, 0.98, 0.45, 0.008));
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.40, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), snowMat);
    mound.scale.set(1.12, 0.25, 1.12); mound.receiveShadow = true; g.add(mound);

    const tiers = opts.unfinished
      ? [[0.32, 0.27, 0.92, 1.1], [0.225, 0.72, 0.95, 2.7]]
      : [[0.32, 0.27, 0.92, 1.1], [0.228, 0.73, 0.95, 2.7], [0.158, 1.055, 0.98, 4.3]];
    for (const [r, y, sy, sd] of tiers) {
      const b = new THREE.Mesh(packedSnowGeo(r, sd), snowMat);
      b.scale.set(1, sy, 1); b.position.y = y; b.castShadow = true; b.receiveShadow = true; g.add(b);
    }
    // 多面粗糙煤球纽扣
    const pebbleGeo = new THREE.DodecahedronGeometry(0.021, 0);
    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(pebbleGeo, coalMat);
      btn.rotation.set(i * 0.9, i * 1.4, 0.4);
      btn.position.set(0, 0.82 - i * 0.115, 0.218 - i * 0.018); g.add(btn);
    }
    // 自然弯曲分叉树枝手臂
    for (const s of [-1, 1]) {
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.19, 0.80, 0.0),
        new THREE.Vector3(s * 0.34, 0.86, 0.03),
        new THREE.Vector3(s * 0.48, 0.96, 0.01),
        new THREE.Vector3(s * 0.56, 1.03, 0.04),
      ]);
      const armM = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 12, 0.013, 6, false), stickMat);
      armM.castShadow = true; g.add(armM);
      const fork1 = new THREE.CatmullRomCurve3([armCurve.getPoint(0.68), new THREE.Vector3(s * 0.54, 1.08, 0.02)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(fork1, 6, 0.0075, 5, false), stickMat));
      const fork2 = new THREE.CatmullRomCurve3([armCurve.getPoint(0.75), new THREE.Vector3(s * 0.57, 0.92, -0.04)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(fork2, 6, 0.0068, 5, false), stickMat));
    }

    let scarfTail = null;
    if (!opts.unfinished) {
      const eyeCoal = new THREE.DodecahedronGeometry(0.020, 0);
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(eyeCoal, coalMat);
        eye.rotation.set(0.4, s * 0.6, 0.2);
        eye.position.set(s * 0.056, 1.105, 0.138); g.add(eye);
        const gl = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 6, 5), glintMat);
        gl.position.set(s * 0.056 + 0.005, 1.111, 0.155); g.add(gl);
        const ch = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), cheekMat);
        ch.scale.set(1.1, 0.65, 0.4); ch.position.set(s * 0.076, 1.058, 0.124); g.add(ch);
      }
      const smCoal = new THREE.DodecahedronGeometry(0.0115, 0);
      for (let i = -2; i <= 2; i++) {
        const sm = new THREE.Mesh(smCoal, coalMat);
        const a = i * 0.22;
        sm.position.set(Math.sin(a) * 0.074, 1.018 + i * i * 0.004, 0.143 - Math.abs(i) * 0.008);
        g.add(sm);
      }
      // 带纹理胡萝卜鼻 + 绿色蒂头
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.029, 0.165, 12), carrotMat);
      nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.058, 0.220); nose.castShadow = true; g.add(nose);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.012, 0.016, 6), M(0x3a6e38, 0.8));
      stem.rotation.x = Math.PI / 2; stem.position.set(0, 1.058, 0.142); g.add(stem);

      // 针织条纹围巾 + 流苏须尾
      const sCol = opts.scarfHex || 0xa63434;
      const smScarfMat = M(sCol, 0.88, { bumpMap: knitBumpTex, bumpScale: 0.022 });
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.037, 9, 20), smScarfMat);
      scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.945; g.add(scarf);
      scarfTail = new THREE.Group();
      scarfTail.position.set(0.09, 0.925, 0.115);
      const st = new THREE.Mesh(new RoundedBoxGeometry(0.070, 0.23, 0.024, 2, 0.008), smScarfMat);
      st.position.y = -0.11; scarfTail.add(st);
      const st2 = new THREE.Mesh(new RoundedBoxGeometry(0.072, 0.032, 0.026, 2, 0.005), furTrimMat);
      st2.position.y = -0.17; scarfTail.add(st2);
      for (let fi = -2; fi <= 2; fi++) {
        const fr = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0028, 0.038, 5), furTrimMat);
        fr.position.set(fi * 0.013, -0.242, 0); scarfTail.add(fr);
      }
      g.add(scarfTail);

      // 毛毡礼帽 + 帽檐积雪 + 红丝带 + 冬青绿叶与红果
      const hatG = new THREE.Group();
      hatG.position.y = 1.18; hatG.rotation.z = -0.07;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.022, 20), coalMat);
      hatG.add(brim);
      const brimSnow = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.015, 6, 18), snowMat);
      brimSnow.rotation.x = Math.PI / 2; brimSnow.position.y = 0.014; hatG.add(brimSnow);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.126, 0.142, 0.205, 20), coalMat);
      crown.position.y = 0.106; crown.castShadow = true; hatG.add(crown);
      const topSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.125, 0.018, 16), snowMat);
      topSnow.position.y = 0.212; hatG.add(topSnow);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.144, 0.145, 0.044, 20), M(0xb43232, 0.68));
      band.position.y = 0.034; hatG.add(band);
      const leafMat = M(0x285c36, 0.72);
      for (const ls of [-1, 1]) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.055, 5), leafMat);
        leaf.scale.set(1, 1, 0.35); leaf.rotation.z = ls * 1.15;
        leaf.position.set(0.095 + ls * 0.025, 0.046, 0.106); hatG.add(leaf);
      }
      for (const dx of [-0.016, 0, 0.016]) {
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), M(0xd62828, 0.35));
        berry.position.set(0.095 + dx * 0.6, 0.044 + Math.abs(dx) * 0.4, 0.112); hatG.add(berry);
      }
      g.add(hatG);
    }
    g.userData.parts = { scarfTail };
    g.scale.setScalar(1.18);
    return g;
  };

  /* ---------- 雪堡掩体 + 备用雪球堆 ---------- */
  const makeSnowFort = () => {
    const g = new THREE.Group();
    const blockCount = 7;
    for (let i = 0; i < blockCount; i++) {
      const a = ((i / (blockCount - 1)) - 0.5) * 1.45;
      const r = 0.78;
      const blk = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.26, 0.22, 2, 0.055), snowMat);
      blk.position.set(Math.sin(a) * r, 0.12 + (i % 2) * 0.02, Math.cos(a) * r - r);
      blk.rotation.y = a; blk.castShadow = true; blk.receiveShadow = true; g.add(blk);
      if (i > 0 && i < blockCount - 1) {
        const top = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.22, 0.20, 2, 0.055), snowMat);
        top.position.set(Math.sin(a) * r, 0.34 + (i % 2) * 0.02, Math.cos(a) * r - r);
        top.rotation.y = a + 0.06; top.castShadow = true; g.add(top);
      }
    }
    // 掩体后方的备用雪球金字塔
    const pilePos = [[-0.12, 0.05, -0.32], [0, 0.05, -0.32], [0.12, 0.05, -0.32], [-0.06, 0.05, -0.22], [0.06, 0.05, -0.22], [0, 0.14, -0.28]];
    for (const p of pilePos) {
      const sb = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), snowMat);
      sb.position.set(p[0], p[1], p[2]); sb.castShadow = true; g.add(sb);
    }
    g.add(contactShadow(1.6, 0.9, 0.38, 0.008));
    return g;
  };

  /* ---------- 北欧经典木雪橇 ---------- */
  const makeSled = () => {
    const g = new THREE.Group();
    const redWood = M(0x8f332c, 0.85);
    for (const s of [-1, 1]) {
      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.92), woodMat);
      runner.position.set(s * 0.20, 0.03, 0); runner.castShadow = true; g.add(runner);
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 6, 12, Math.PI * 0.95), woodMat);
      curl.position.set(s * 0.20, 0.10, 0.46); curl.rotation.y = Math.PI / 2; g.add(curl);
      for (const dz of [-0.26, 0.22]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.13, 0.028), woodMat);
        post.position.set(s * 0.19, 0.10, dz); g.add(post);
      }
    }
    for (let i = -2; i <= 2; i++) {
      const slat = new THREE.Mesh(new RoundedBoxGeometry(0.065, 0.022, 0.84, 2, 0.006), i % 2 === 0 ? redWood : woodMat);
      slat.position.set(i * 0.088, 0.175, -0.02); slat.castShadow = true; g.add(slat);
    }
    g.add(contactShadow(0.75, 1.15, 0.42, 0.007));
    return g;
  };

  /* ---------- 木桩暖光提灯（照亮堆雪人和打雪仗区域，让人物立体有暖意） ---------- */
  const makeLantern = (withLight = true) => {
    const g = new THREE.Group();
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.34, 10), woodMat);
    stump.position.y = 0.17; stump.castShadow = true; stump.receiveShadow = true; g.add(stump);
    const snowCap = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.03, 10), snowMat);
    snowCap.position.y = 0.345; g.add(snowCap);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.035, 8), brassMat);
    base.position.y = 0.375; g.add(base);
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.068, 0.19, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd28c, toneMapped: false })
    );
    glass.position.y = 0.48; g.add(glass);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.09, 8), brassMat);
    roof.position.y = 0.61; g.add(roof);
    if (withLight) {
      const pl = new THREE.PointLight(0xffb866, 2.2, 6.2, 1.8);
      pl.position.set(0, 0.58, 0);
      g.add(pl);
    }
    g.add(contactShadow(0.6, 0.6, 0.42, 0.008));
    return g;
  };

  /* ---------- 二轮写实驯鹿（毛皮质感、肩隆与后臀解剖轮廓、小鹿斑点、鼻孔与眼圈、分蹄、曲枝鹿角） ---------- */
  const makeDeer = (hex, opts = {}) => {
    const g = new THREE.Group();
    const isFawn = !!opts.fawn;
    const coatHex = hex || 0x7c5e48;
    const m = M(coatHex, 0.86, { bumpMap: furBumpTex, bumpScale: 0.018 });
    const darkCoat = M(new THREE.Color(coatHex).multiplyScalar(0.68).getHex(), 0.88, { bumpMap: furBumpTex, bumpScale: 0.015 });
    const bellyMat = M(0xe2d8c8, 0.92, { bumpMap: furBumpTex, bumpScale: 0.014 });
    const ruffMat = M(0xeee6d8, 0.94, { bumpMap: furBumpTex, bumpScale: 0.022 });
    const snoutMat = M(0xcabca8, 0.86);
    const noseMat = M(0x161414, 0.22, { clearcoat: 0.6 });
    const hoofMat = M(0x1d1713, 0.55);
    const antlerMat = M(0xa8906c, 0.74, { bumpMap: furBumpTex, bumpScale: 0.01 });
    const innerEarMat = M(0xdabaa6, 0.88);
    const spotMat = M(0xf0e8da, 0.92);

    g.add(contactShadow(1.28, 0.80, 0.45, 0.008));

    const bodyG = new THREE.Group();
    bodyG.position.y = 0.66;
    g.add(bodyG);

    // 胸腔 + 肩隆(withers) + 腰腹 + 饱满后臀
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.168, 18, 14), m);
    chest.scale.set(1.20, 1.08, 0.86); chest.position.set(0.145, 0.015, 0); chest.castShadow = true; bodyG.add(chest);
    const withers = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), darkCoat);
    withers.scale.set(1.25, 0.85, 0.75); withers.position.set(0.13, 0.115, 0); bodyG.add(withers);
    const midTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.138, 0.30, 6, 16), m);
    midTorso.rotation.z = Math.PI / 2; midTorso.scale.set(1.0, 1.0, 0.86); midTorso.position.set(-0.04, 0.0, 0); midTorso.castShadow = true; bodyG.add(midTorso);
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.166, 18, 14), m);
    haunch.scale.set(1.18, 1.05, 0.88); haunch.position.set(-0.22, 0.015, 0); haunch.castShadow = true; bodyG.add(haunch);
    // 浅色冬毛肚皮 + 白色臀斑 + 胸前厚实绒领
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.106, 0.30, 4, 12), bellyMat);
    belly.rotation.z = Math.PI / 2; belly.position.set(-0.02, -0.068, 0); bodyG.add(belly);
    const rumpPatch = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 10), ruffMat);
    rumpPatch.scale.set(0.75, 1.06, 0.88); rumpPatch.position.set(-0.325, 0.015, 0); bodyG.add(rumpPatch);
    const mane = new THREE.Mesh(new THREE.SphereGeometry(0.142, 16, 12), ruffMat);
    mane.scale.set(0.96, 1.18, 0.84); mane.position.set(0.245, 0.032, 0); bodyG.add(mane);
    if (isFawn) {
      // 小驯鹿背侧自然梅花白斑
      const fSpots = [[-0.08, 0.08, 0.10], [0.02, 0.09, 0.105], [-0.16, 0.07, 0.10], [-0.04, 0.06, 0.115], [-0.12, 0.04, 0.11]];
      for (const s of [-1, 1]) {
        for (const sp of fSpots) {
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.019, 7, 6), spotMat);
          dot.scale.set(1.2, 0.8, 0.35);
          dot.position.set(sp[0], sp[1], s * sp[2]); bodyG.add(dot);
        }
      }
    }

    const neckG = new THREE.Group();
    neckG.position.set(0.25, 0.085, 0);
    bodyG.add(neckG);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.106, 0.35, 14), m);
    neck.position.set(0.075, 0.148, 0); neck.rotation.z = -0.46; neck.castShadow = true; neckG.add(neck);
    const throatMane = new THREE.Mesh(new THREE.ConeGeometry(0.076, 0.25, 12), ruffMat);
    throatMane.position.set(0.108, 0.092, 0); throatMane.rotation.z = 2.65; neckG.add(throatMane);

    const headG = new THREE.Group();
    headG.position.set(0.155, 0.288, 0);
    neckG.add(headG);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), m);
    cranium.scale.set(1.20, 0.96, 0.86); cranium.castShadow = true; headG.add(cranium);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.056, 0.16, 14), snoutMat);
    snout.rotation.z = Math.PI / 2 + 0.18; snout.position.set(0.118, -0.028, 0); snout.castShadow = true; headG.add(snout);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.029, 12, 10), noseMat);
    nose.scale.set(0.92, 0.78, 0.96); nose.position.set(0.195, -0.042, 0); headG.add(nose);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.024, 0.042), snoutMat);
    jaw.position.set(0.095, -0.054, 0); jaw.rotation.z = -0.15; headG.add(jaw);

    const ears = [];
    for (const s of [-1, 1]) {
      // 鼻孔与深色眼圈 + 润泽鹿眼
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 6, 5), coalMat);
      nostril.position.set(0.212, -0.040, s * 0.014); headG.add(nostril);
      const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(0.0155, 0.0032, 6, 12), darkCoat);
      eyeRing.rotation.y = Math.PI / 2; eyeRing.position.set(0.042, 0.018, s * 0.057); headG.add(eyeRing);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), eyeMat);
      eye.position.set(0.042, 0.018, s * 0.056); headG.add(eye);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.0046, 6, 5), glintMat);
      gl.position.set(0.048, 0.023, s * 0.067); headG.add(gl);

      const earG = new THREE.Group();
      earG.position.set(-0.028, 0.054, s * 0.048);
      const earOut = new THREE.Mesh(new THREE.ConeGeometry(0.027, 0.11, 10), m);
      earOut.scale.set(0.65, 1, 1); earOut.position.y = 0.050; earOut.castShadow = true; earG.add(earOut);
      const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.078, 8), innerEarMat);
      earIn.scale.set(0.5, 1, 1); earIn.position.set(0.008, 0.046, 0); earG.add(earIn);
      earG.rotation.z = 0.36; earG.rotation.x = s * 0.48;
      headG.add(earG);
      ears.push(earG);

      if (!isFawn) {
        const beamCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.0, 0.06, s * 0.032),
          new THREE.Vector3(-0.048, 0.17, s * 0.088),
          new THREE.Vector3(-0.025, 0.30, s * 0.148),
          new THREE.Vector3(0.068, 0.39, s * 0.138),
          new THREE.Vector3(0.142, 0.45, s * 0.095),
        ]);
        headG.add(new THREE.Mesh(new THREE.TubeGeometry(beamCurve, 16, 0.0108, 7, false), antlerMat));
        const browCurve = new THREE.CatmullRomCurve3([
          beamCurve.getPoint(0.24),
          new THREE.Vector3(0.068, 0.19, s * 0.088),
          new THREE.Vector3(0.142, 0.215, s * 0.055),
        ]);
        headG.add(new THREE.Mesh(new THREE.TubeGeometry(browCurve, 8, 0.0072, 6, false), antlerMat));
        const midCurve = new THREE.CatmullRomCurve3([
          beamCurve.getPoint(0.55),
          new THREE.Vector3(0.038, 0.355, s * 0.180),
          new THREE.Vector3(0.090, 0.425, s * 0.200),
        ]);
        headG.add(new THREE.Mesh(new THREE.TubeGeometry(midCurve, 8, 0.0068, 6, false), antlerMat));
        const topCurve = new THREE.CatmullRomCurve3([
          beamCurve.getPoint(0.76),
          new THREE.Vector3(0.078, 0.47, s * 0.148),
        ]);
        headG.add(new THREE.Mesh(new THREE.TubeGeometry(topCurve, 6, 0.0058, 5, false), antlerMat));
      }
    }

    const legSpecs = [
      { x: -0.24, z: -0.095, front: false },
      { x: 0.20, z: -0.092, front: true },
      { x: -0.24, z: 0.095, front: false },
      { x: 0.20, z: 0.092, front: true },
    ];
    const legs = [];
    for (const sp of legSpecs) {
      const hip = new THREE.Group();
      hip.position.set(sp.x, -0.02, sp.z);
      const upperLen = sp.front ? 0.29 : 0.31;
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(sp.front ? 0.033 : 0.042, upperLen * 0.72, 5, 10), m);
      upper.position.y = -upperLen * 0.5; upper.castShadow = true; hip.add(upper);

      const knee = new THREE.Group();
      knee.position.y = -upperLen;
      const lowerLen = sp.front ? 0.31 : 0.30;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, lowerLen, 8), darkCoat);
      lower.position.y = -lowerLen * 0.5; lower.castShadow = true; knee.add(lower);
      const fetlock = new THREE.Mesh(new THREE.SphereGeometry(0.020, 7, 6), darkCoat);
      fetlock.position.y = -lowerLen + 0.02; knee.add(fetlock);
      // 偶蹄（左右分趾）
      for (const hs of [-1, 1]) {
        const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.014, 0.048, 7), hoofMat);
        toe.position.set(0.010, -lowerLen - 0.018, hs * 0.009); knee.add(toe);
      }
      hip.add(knee);
      bodyG.add(hip);
      legs.push({ hip, knee, front: sp.front });
    }

    const tailG = new THREE.Group();
    tailG.position.set(-0.355, 0.052, 0);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.145, 10), ruffMat);
    tail.rotation.z = Math.PI / 2 - 0.55; tail.position.set(-0.046, -0.02, 0); tailG.add(tail);
    bodyG.add(tailG);

    g.userData.parts = { bodyG, neckG, headG, legs, ears, tail: tailG };
    g.scale.setScalar(isFawn ? 0.88 : 1.24);
    return g;
  };

  /* ---------- 二轮写实北欧赤狐（毛皮质感、黑泪纹、蓬松白耳毛、Lathe 渐粗蓬松三段大尾） ---------- */
  const makeFox = () => {
    const g = new THREE.Group();
    const furMat = M(0xc85d2d, 0.84, { bumpMap: furBumpTex, bumpScale: 0.018 });
    const backMat = M(0xa6441e, 0.86, { bumpMap: furBumpTex, bumpScale: 0.018 });
    const whiteMat = M(0xf5f7fc, 0.90, { bumpMap: furBumpTex, bumpScale: 0.015 });
    const sockMat = M(0x221c1a, 0.86);
    const noseMat = M(0x141212, 0.22, { clearcoat: 0.65 });
    const amberEye = M(0x24160a, 0.18);

    g.add(contactShadow(0.88, 0.52, 0.42, 0.008));

    const bodyG = new THREE.Group();
    bodyG.position.y = 0.295;
    g.add(bodyG);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.080, 0.27, 6, 14), furMat);
    torso.rotation.z = Math.PI / 2; torso.scale.set(1.0, 1.0, 0.86); torso.castShadow = true; bodyG.add(torso);
    const spineFur = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.24, 5, 10), backMat);
    spineFur.rotation.z = Math.PI / 2; spineFur.position.set(-0.01, 0.038, 0); bodyG.add(spineFur);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), whiteMat);
    chest.scale.set(0.96, 1.10, 0.86); chest.position.set(0.138, -0.014, 0); bodyG.add(chest);
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.22, 4, 10), whiteMat);
    belly.rotation.z = Math.PI / 2; belly.position.set(0.0, -0.042, 0); bodyG.add(belly);

    const headG = new THREE.Group();
    headG.position.set(0.20, 0.078, 0);
    bodyG.add(headG);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.077, 16, 12), furMat);
    skull.scale.set(1.14, 0.92, 0.94); skull.castShadow = true; headG.add(skull);
    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 8), whiteMat);
      cheek.scale.set(1.0, 0.72, 0.74); cheek.position.set(0.024, -0.024, s * 0.044); headG.add(cheek);
      // 标志性黑色泪纹
      const tear = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.038, 3, 5), sockMat);
      tear.rotation.z = 1.25; tear.position.set(0.065, 0.002, s * 0.038); headG.add(tear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 10, 8), amberEye);
      eye.position.set(0.052, 0.016, s * 0.042); headG.add(eye);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 6, 5), glintMat);
      gl.position.set(0.058, 0.020, s * 0.051); headG.add(gl);
    }
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.041, 0.140, 12), furMat);
    snout.rotation.z = -Math.PI / 2 - 0.06; snout.position.set(0.106, -0.014, 0); snout.castShadow = true; headG.add(snout);
    const lowerJaw = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.098, 10), whiteMat);
    lowerJaw.rotation.z = -Math.PI / 2 + 0.04; lowerJaw.position.set(0.096, -0.032, 0); headG.add(lowerJaw);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 10, 8), noseMat);
    nose.position.set(0.176, -0.016, 0); headG.add(nose);

    const ears = [];
    for (const s of [-1, 1]) {
      const earG = new THREE.Group();
      earG.position.set(-0.01, 0.058, s * 0.042);
      const earMain = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.112, 10), furMat);
      earMain.scale.set(0.7, 1, 1); earMain.position.y = 0.052; earMain.castShadow = true; earG.add(earMain);
      const earTip = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.052, 8), sockMat);
      earTip.scale.set(0.72, 1, 1); earTip.position.y = 0.088; earG.add(earTip);
      const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.070, 8), whiteMat);
      earIn.scale.set(0.45, 1, 1); earIn.position.set(0.010, 0.044, 0); earG.add(earIn);
      earG.rotation.x = s * 0.16; earG.rotation.z = -0.10;
      headG.add(earG);
      ears.push(earG);
    }

    const legSpecs = [
      { x: -0.145, z: -0.056, front: false },
      { x: 0.125, z: -0.052, front: true },
      { x: -0.145, z: 0.056, front: false },
      { x: 0.125, z: 0.052, front: true },
    ];
    const legs = [];
    for (const sp of legSpecs) {
      const hip = new THREE.Group();
      hip.position.set(sp.x, -0.025, sp.z);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.10, 5, 8), furMat);
      upper.position.y = -0.065; upper.castShadow = true; hip.add(upper);

      const knee = new THREE.Group();
      knee.position.y = -0.13;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.013, 0.125, 8), sockMat);
      lower.position.y = -0.062; lower.castShadow = true; knee.add(lower);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), sockMat);
      paw.scale.set(1.35, 0.65, 0.96); paw.position.set(0.013, -0.128, 0); knee.add(paw);

      hip.add(knee);
      bodyG.add(hip);
      legs.push({ hip, knee, front: sp.front });
    }

    // LatheGeometry 渐粗蓬松三段狐尾
    const tail1 = new THREE.Group();
    tail1.position.set(-0.175, 0.01, 0);
    const tProf1 = [new THREE.Vector2(0.032, 0), new THREE.Vector2(0.054, 0.08), new THREE.Vector2(0.062, 0.15)];
    const tGeo1 = new THREE.LatheGeometry(tProf1, 12);
    tGeo1.rotateZ(Math.PI / 2);
    const tSeg1 = new THREE.Mesh(tGeo1, furMat); tSeg1.castShadow = true; tail1.add(tSeg1);

    const tail2 = new THREE.Group();
    tail2.position.x = -0.145;
    const tProf2 = [new THREE.Vector2(0.060, 0), new THREE.Vector2(0.066, 0.08), new THREE.Vector2(0.054, 0.15)];
    const tGeo2 = new THREE.LatheGeometry(tProf2, 12);
    tGeo2.rotateZ(Math.PI / 2);
    const tSeg2 = new THREE.Mesh(tGeo2, furMat); tSeg2.castShadow = true; tail2.add(tSeg2);

    const tail3 = new THREE.Group();
    tail3.position.x = -0.145;
    const tProf3 = [new THREE.Vector2(0.052, 0), new THREE.Vector2(0.044, 0.05), new THREE.Vector2(0.022, 0.11), new THREE.Vector2(0.002, 0.15)];
    const tGeo3 = new THREE.LatheGeometry(tProf3, 12);
    tGeo3.rotateZ(Math.PI / 2);
    const tTip = new THREE.Mesh(tGeo3, whiteMat); tTip.castShadow = true; tail3.add(tTip);
    tail2.add(tail3);
    tail1.add(tail2);
    bodyG.add(tail1);

    g.userData.parts = { bodyG, headG, legs, ears, tail1, tail2, tail3 };
    g.scale.setScalar(1.22);
    return g;
  };

  /* ---------- 二轮写实北极雪兔（毛皮质感、纤细胡须、拱背线条、勺形凹耳、宽大雪鞋后掌） ---------- */
  const makeRabbit = () => {
    const g = new THREE.Group();
    const furMat = M(0xf4f7fc, 0.86, { bumpMap: furBumpTex, bumpScale: 0.015 });
    const warmWhite = M(0xe6ecf6, 0.90, { bumpMap: furBumpTex, bumpScale: 0.015 });
    const pinkMat = M(0xe8a8ad, 0.80);
    const tipMat = M(0x282b34, 0.88);
    const whiskMat = M(0xd8e2f0, 0.5);

    g.add(contactShadow(0.44, 0.44, 0.34, 0.008));

    const bodyG = new THREE.Group();
    bodyG.position.y = 0.115;
    g.add(bodyG);

    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.094, 18, 14), furMat);
    haunch.scale.set(1.18, 1.0, 0.92); haunch.position.set(-0.025, 0.002, 0); haunch.castShadow = true; bodyG.add(haunch);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.074, 16, 12), furMat);
    chest.scale.set(1.06, 0.96, 0.86); chest.position.set(0.058, 0.020, 0); chest.castShadow = true; bodyG.add(chest);

    const hindLegs = [], frontLegs = [];
    for (const s of [-1, 1]) {
      const hG = new THREE.Group();
      hG.position.set(-0.032, -0.015, s * 0.070);
      const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 10), warmWhite);
      thigh.scale.set(1.24, 0.94, 0.62); thigh.castShadow = true; hG.add(thigh);
      const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.084, 5, 8), furMat);
      foot.rotation.z = Math.PI / 2; foot.scale.set(1, 1, 1.25); foot.position.set(0.038, -0.076, 0); hG.add(foot);
      bodyG.add(hG);
      hindLegs.push(hG);

      const fG = new THREE.Group();
      fG.position.set(0.082, -0.01, s * 0.042);
      const paw = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.056, 4, 8), furMat);
      paw.position.y = -0.042; paw.rotation.z = 0.15; fG.add(paw);
      bodyG.add(fG);
      frontLegs.push(fG);
    }

    const headG = new THREE.Group();
    headG.position.set(0.095, 0.090, 0);
    bodyG.add(headG);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.063, 16, 12), furMat);
    skull.scale.set(1.15, 0.96, 0.92); skull.castShadow = true; headG.add(skull);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), furMat);
    cheek.scale.set(1.0, 0.82, 1.10); cheek.position.set(0.035, -0.014, 0); headG.add(cheek);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 8, 6), pinkMat);
    nose.position.set(0.074, -0.008, 0); headG.add(nose);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 10, 8), eyeMat);
      eye.position.set(0.034, 0.014, s * 0.049); headG.add(eye);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 6, 5), glintMat);
      gl.position.set(0.039, 0.018, s * 0.057); headG.add(gl);
      // 纤细兔须
      for (const ang of [-0.14, 0.12]) {
        const wMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0006, 0.052, 4), whiskMat);
        wMesh.rotation.x = Math.PI / 2; wMesh.rotation.z = s * (0.28 + ang);
        wMesh.position.set(0.056, -0.012 + ang * 0.02, s * 0.044); headG.add(wMesh);
      }
    }

    const ears = [];
    for (const s of [-1, 1]) {
      const earG = new THREE.Group();
      earG.position.set(-0.012, 0.046, s * 0.026);
      const earOut = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.112, 5, 10), furMat);
      earOut.scale.set(0.55, 1, 1.0); earOut.position.y = 0.065; earOut.castShadow = true; earG.add(earOut);
      const earIn = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.078, 4, 8), pinkMat);
      earIn.scale.set(0.35, 1, 0.85); earIn.position.set(0.007, 0.058, 0); earG.add(earIn);
      const earTip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), tipMat);
      earTip.scale.set(0.7, 1.1, 0.9); earTip.position.y = 0.125; earG.add(earTip);
      earG.rotation.z = 0.28; earG.rotation.x = s * 0.18;
      headG.add(earG);
      ears.push(earG);
    }

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), furMat);
    tail.position.set(-0.128, 0.014, 0); bodyG.add(tail);

    g.userData.parts = { bodyG, headG, hindLegs, frontLegs, ears, nose, tail };
    g.scale.setScalar(1.26);
    return g;
  };

  /* ---------- 二轮写实静栖雪鸮（羽毛质感、同心面盘、暗色眼眶金瞳、钩状猛禽喙、叠层翼羽与尾羽、雪桩利爪） ---------- */
  const makeOwl = () => {
    const g = new THREE.Group();
    const whiteMat = M(0xf3f7fc, 0.88, { bumpMap: furBumpTex, bumpScale: 0.016 });
    const fleckMat = M(0x475264, 0.90, { bumpMap: furBumpTex, bumpScale: 0.018 });
    const rimMat = M(0x1e222b, 0.65);
    const goldEye = new THREE.MeshBasicMaterial({ color: 0xffc84a });
    const beakMat = M(0x201e1c, 0.42);

    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.62, 12), woodMat);
    stump.position.y = 0.31; stump.castShadow = true; stump.receiveShadow = true; g.add(stump);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.028, 12), snowMat);
    cap.position.y = 0.625; g.add(cap);
    g.add(contactShadow(0.46, 0.46, 0.38, 0.008));

    const owlG = new THREE.Group();
    owlG.position.y = 0.64;
    g.add(owlG);

    // 丰满羽胸 + 扇形尾羽 + 抓握木桩的羽爪
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 14), whiteMat);
    body.scale.set(0.94, 1.40, 0.88); body.position.y = 0.148; body.castShadow = true; owlG.add(body);
    const tailFan = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.024), fleckMat);
    tailFan.position.set(-0.088, 0.04, 0); tailFan.rotation.z = -0.35; owlG.add(tailFan);
    for (const s of [-1, 1]) {
      const talon = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), whiteMat);
      talon.scale.set(1.25, 0.7, 0.95); talon.position.set(0.032, 0.012, s * 0.042); owlG.add(talon);
    }

    // 叠层收拢双翼
    const wings = [];
    for (const s of [-1, 1]) {
      const wG = new THREE.Group();
      wG.position.set(0, 0.215, s * 0.090);
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10), fleckMat);
      wing.scale.set(0.76, 1.48, 0.32); wing.position.y = -0.082; wing.castShadow = true; wG.add(wing);
      const covert = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), whiteMat);
      covert.scale.set(0.75, 0.95, 0.36); covert.position.set(0.012, -0.025, s * 0.008); wG.add(covert);
      owlG.add(wG);
      wings.push(wG);
    }

    // 头部 + 标志性雪鸮白色面盘 + 钩状喙 + 黑眼眶金瞳
    const headG = new THREE.Group();
    headG.position.y = 0.315;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.087, 16, 14), whiteMat);
    head.scale.set(1.0, 0.92, 1.06); head.castShadow = true; headG.add(head);
    const faceDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.022, 16), whiteMat);
    faceDisc.rotation.z = Math.PI / 2; faceDisc.position.set(0.068, 0.005, 0); headG.add(faceDisc);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.046, 8), beakMat);
    beak.rotation.z = -Math.PI / 2 - 0.38; beak.position.set(0.092, -0.012, 0); headG.add(beak);
    for (const s of [-1, 1]) {
      const lid = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.004, 6, 12), rimMat);
      lid.rotation.y = Math.PI / 2; lid.position.set(0.076, 0.014, s * 0.036); headG.add(lid);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), goldEye);
      iris.position.set(0.072, 0.014, s * 0.036); headG.add(iris);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.010, 8, 6), eyeMat);
      pupil.position.set(0.086, 0.014, s * 0.038); headG.add(pupil);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 6, 5), glintMat);
      gl.position.set(0.093, 0.019, s * 0.041); headG.add(gl);
    }
    owlG.add(headG);

    g.userData.parts = { headG, wings };
    g.scale.setScalar(1.15);
    return g;
  };

  return { M, snowMat, makePerson, makeSnowman, makeSnowFort, makeSled, makeLantern, makeDeer, makeFox, makeRabbit, makeOwl };
}
