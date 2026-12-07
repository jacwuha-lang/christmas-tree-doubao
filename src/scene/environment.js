import * as THREE from 'three';

let _renderer = null;
export function setEnvRenderer(r) { _renderer = r; }

export function groundHeight(x, z) {
  const yy = -z;
  const d = Math.sqrt(x * x + z * z);
  let h = Math.sin(x * 0.32) * Math.cos(yy * 0.27) * 0.055
        + Math.sin(x * 1.1 + 2.0) * Math.cos(yy * 0.9) * 0.018
        + Math.sin(x * 2.6 - 1.1) * Math.cos(yy * 2.3 + 0.4) * 0.008;
  h += Math.exp(-Math.pow(d / 2.5, 2)) * 0.10;
  h -= Math.exp(-Math.pow((d - 12) / 7, 2)) * 0.12;
  return h;
}

export function makePoints(positions, sizes, colors, opts = {}) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uPR: { value: (_renderer ? _renderer.getPixelRatio() : Math.min(window.devicePixelRatio || 1, 2)) },
      uSoft: { value: opts.soft ?? 2.2 },
      uOpacity: { value: opts.opacity ?? 1 },
    },
    vertexShader: `
      attribute float aSize; attribute vec3 aColor;
      varying vec3 vColor; uniform float uPR;
      void main(){
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPR * (420.0 / max(0.001, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vColor; uniform float uSoft; uniform float uOpacity;
      void main(){
        float r = length(gl_PointCoord - vec2(0.5));
        float a = smoothstep(0.5, 0.0, r);
        a = pow(max(a, 0.0001), uSoft) * step(0.001, a);
        if (!(a >= 0.004)) discard;
        gl_FragColor = vec4(vColor, clamp(a * uOpacity, 0.0, 1.0));
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  return new THREE.Points(geo, mat);
}


export function setupEnvironment({ scene, renderer, IS_MOBILE }) {
  _renderer = renderer;
function buildEnvTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.00, '#0c1e3c');
  g.addColorStop(0.40, '#1b3a63');
  g.addColorStop(0.58, '#28527f');
  g.addColorStop(0.64, '#3d6a9c');
  g.addColorStop(0.72, '#1a2f47');
  g.addColorStop(1.00, '#070d18');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  // 地平线暖光带（远处小镇灯火）
  const hg = x.createLinearGradient(0, 300, 0, 400);
  hg.addColorStop(0, 'rgba(255,178,96,0)');
  hg.addColorStop(0.55, 'rgba(255,186,112,.55)');
  hg.addColorStop(1, 'rgba(255,150,70,0)');
  x.fillStyle = hg; x.fillRect(0, 300, 1024, 100);
  // 锐利高光点（给金属球清晰反射）
  const spots = [
    [148, 352, 26, '#fff3d6', 1.0], [612, 336, 20, '#ffffff', 1.0],
    [880, 300, 30, '#ffe2b0', .95], [430, 240, 14, '#dfefff', .9],
    [760, 404, 22, '#ffd49a', .9], [96, 200, 12, '#cfe2ff', .8],
  ];
  for (const [px, py, r, col, al] of spots) {
    const rg = x.createRadialGradient(px, py, 0, px, py, r);
    rg.addColorStop(0, col); rg.addColorStop(0.35, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalAlpha = al; x.fillStyle = rg; x.fillRect(px - r, py - r, r * 2, r * 2); x.globalAlpha = 1;
  }
  // 大范围柔光
  const blobs = [[300, 430, 120, 'rgba(255,196,130,.55)'], [700, 450, 140, 'rgba(255,180,110,.45)'], [520, 120, 200, 'rgba(120,168,235,.28)']];
  for (const [px, py, r, col] of blobs) {
    const rg = x.createRadialGradient(px, py, 0, px, py, r);
    rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg; x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  for (let i = 0; i < 300; i++) {
    x.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.55})`;
    x.fillRect(Math.random() * 1024, Math.random() * 250, 1.3, 1.3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
const envRT = pmrem.fromEquirectangular(buildEnvTexture());
scene.environment = envRT.texture;
scene.environmentIntensity = 1.0;
pmrem.dispose();

/* ================= 天空 ================= */
function buildSky() {
  const geo = new THREE.SphereGeometry(90, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color('#040919') },
      mid: { value: new THREE.Color('#0c254d') },
      bot: { value: new THREE.Color('#1c426e') },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      void main(){
        float h = normalize(vP).y;
        vec3 c = mix(bot, mid, smoothstep(-0.20, 0.28, h));
        c = mix(c, top, smoothstep(0.20, 0.95, h));
        c += vec3(0.05,0.09,0.16) * smoothstep(0.16, -0.06, h) * 0.5;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  return new THREE.Mesh(geo, mat);
}
scene.add(buildSky());

/* ================= 北欧极光（Aurora Borealis）与明月 ================= */
const auroraUniforms = { uTime: { value: 0 } };
function buildAurora() {
  const g = new THREE.Group();
  const makeRibbon = (radius, yBase, height, arcStart, arcLen, seed) => {
    const segU = 96, segV = 12;
    const geo = new THREE.PlaneGeometry(1, 1, segU, segV);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5; // 0..1
      const v = pos.getY(i) + 0.5; // 0..1
      const ang = arcStart + u * arcLen;
      const r = radius + Math.sin(u * Math.PI * 3.0 + seed) * 5.5 + Math.cos(u * Math.PI * 5.0 - seed) * 2.4;
      const x = Math.sin(ang) * r;
      const z = Math.cos(ang) * r;
      const y = yBase + v * height + Math.sin(u * Math.PI * 2.0 + seed) * 2.2;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: auroraUniforms.uTime, uSeed: { value: seed } },
      vertexShader: `
        uniform float uTime; uniform float uSeed;
        varying vec2 vUv;
        void main(){
          vUv = uv;
          vec3 p = position;
          float wave = sin(uv.x * 10.0 + uTime * 0.35 + uSeed) * 1.4
                     + cos(uv.x * 19.0 - uTime * 0.25 + uSeed * 1.7) * 0.65;
          p.x += wave * (0.3 + uv.y * 0.7);
          p.z += cos(uv.x * 8.0 + uTime * 0.28 + uSeed) * 1.2 * (0.3 + uv.y * 0.7);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime; uniform float uSeed;
        varying vec2 vUv;
        void main(){
          float edgeX = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
          float edgeY = smoothstep(0.0, 0.22, vUv.y) * pow(max(1.0 - vUv.y, 0.0001), 1.45);
          float rays = 0.52 + 0.48 * sin(vUv.x * 38.0 + uTime * 0.65 + uSeed)
                     * (0.65 + 0.35 * sin(vUv.x * 74.0 - uTime * 1.1 + uSeed * 2.0));
          float shimmer = 0.72 + 0.28 * sin(vUv.x * 14.0 - uTime * 0.45 + vUv.y * 3.0);
          vec3 cLow = vec3(0.18, 0.92, 0.68);
          vec3 cMid = vec3(0.22, 0.72, 0.98);
          vec3 cTop = vec3(0.56, 0.34, 0.92);
          vec3 col = mix(cLow, cMid, smoothstep(0.12, 0.55, vUv.y));
          col = mix(col, cTop, smoothstep(0.52, 0.95, vUv.y));
          float a = clamp(edgeX * edgeY * rays * shimmer * 0.30, 0.0, 1.0);
          if (!(a >= 0.002)) discard;
          gl_FragColor = vec4(col, a);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, fog: false,
    });
    return new THREE.Mesh(geo, mat);
  };
  g.add(makeRibbon(62, 14.5, 13.5, Math.PI * 0.55, Math.PI * 1.15, 0.4));
  g.add(makeRibbon(54, 17.0, 11.5, Math.PI * 0.95, Math.PI * 1.10, 2.9));
  g.add(makeRibbon(66, 15.5, 12.0, -Math.PI * 0.35, Math.PI * 0.95, 5.1));
  return g;
}
scene.add(buildAurora());

function buildMoon() {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  // 外晕
  const halo = x.createRadialGradient(128, 128, 18, 128, 128, 126);
  halo.addColorStop(0.0, 'rgba(255,250,236,1)');
  halo.addColorStop(0.16, 'rgba(246,244,230,0.95)');
  halo.addColorStop(0.24, 'rgba(190,218,255,0.42)');
  halo.addColorStop(0.52, 'rgba(130,175,240,0.12)');
  halo.addColorStop(1.0, 'rgba(90,140,220,0)');
  x.fillStyle = halo; x.fillRect(0, 0, 256, 256);
  // 柔和月海纹理
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = 'rgba(175,190,215,0.18)';
  x.beginPath(); x.arc(118, 120, 13, 0, 6.283); x.fill();
  x.beginPath(); x.arc(138, 134, 9, 0, 6.283); x.fill();
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false, toneMapped: false, opacity: 0.92,
  }));
  sp.scale.set(13.5, 13.5, 1);
  sp.position.set(-28, 23, -48);
  g.add(sp);
  return g;
}
scene.add(buildMoon());

function buildStars() {
  const group = new THREE.Group();
  const make = (count, size, spread, color, opacity) => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.random() * Math.PI * 0.46 + 0.03;
      const r = spread * (0.85 + Math.random() * 0.3);
      pos[i * 3] = Math.cos(th) * Math.cos(ph) * r;
      pos[i * 3 + 1] = Math.sin(ph) * r;
      pos[i * 3 + 2] = Math.sin(th) * Math.cos(ph) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color, size, transparent: true, opacity, depthWrite: false,
      sizeAttenuation: true, blending: THREE.AdditiveBlending, fog: false,
    });
    return new THREE.Points(geo, mat);
  };
  const s1 = make(680, 0.13, 62, 0xe4eeff, 0.92);
  const s2 = make(260, 0.28, 58, 0x9fc2ff, 0.58);
  const s3 = make(150, 0.22, 60, 0xffe4b8, 0.65);
  group.add(s1, s2, s3);
  group.userData.twinkle = [s1, s2, s3];
  return group;
}
const stars = buildStars();
scene.add(stars);

/* ================= 飘雪 ================= */
const SNOW_N = IS_MOBILE ? 800 : 2200;
const snowPos = new Float32Array(SNOW_N * 3);
const snowSize = new Float32Array(SNOW_N);
const snowCol = new Float32Array(SNOW_N * 3);
const snowSpeed = new Float32Array(SNOW_N);
const snowSway = new Float32Array(SNOW_N);
for (let i = 0; i < SNOW_N; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 26;
  snowPos[i * 3 + 1] = Math.random() * 10;
  snowPos[i * 3 + 2] = (Math.random() - 0.5) * 22;
  snowSize[i] = 0.022 + Math.random() * 0.055;
  snowSpeed[i] = 0.18 + Math.random() * 0.5;
  snowSway[i] = Math.random() * Math.PI * 2;
  const c = 0.82 + Math.random() * 0.18;
  snowCol[i * 3] = c; snowCol[i * 3 + 1] = c; snowCol[i * 3 + 2] = 1;
}
const snow = makePoints(snowPos, snowSize, snowCol, { soft: 1.7, opacity: 0.8 });
scene.add(snow);

/* ================= 雪地闪光 ================= */
{
  const n = 340, p = [], sz = [], c = [];
  for (let i = 0; i < n; i++) {
    const r = 1.4 + Math.random() * 9.5;
    const a = Math.random() * Math.PI * 2;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    p.push(x, groundHeight(x, z) + 0.014, z);
    sz.push(0.028 + Math.random() * 0.032);
    const w = 0.85 + Math.random() * 0.15;
    c.push(1.0 * w, 0.97 * w, 0.9 * w);
  }
  scene.add(makePoints(p, sz, c, { soft: 1.5, opacity: 0.55 }));
}

/* ================= 背景虚化光斑 ================= */
{
  const n = 80, p = [], s = [], c = [];
  for (let i = 0; i < n; i++) {
    p.push((Math.random() - 0.5) * 30, Math.random() * 3.4 - 0.3, -15 - Math.random() * 12);
    s.push(0.6 + Math.random() * 1.9);
    const col = new THREE.Color(Math.random() > 0.3 ? 0xffbe72 : 0x86b0ff);
    c.push(col.r, col.g, col.b);
  }
  scene.add(makePoints(p, s, c, { soft: 3.4, opacity: 0.34 }));
}

/* ================= 雪地 ================= */
function snowGroundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d');
  x.fillStyle = '#eef4fd'; x.fillRect(0, 0, 1024, 1024);
  // 风吹雪的拉长雪垄
  for (let i = 0; i < 560; i++) {
    const px = Math.random() * 1024, py = Math.random() * 1024;
    const r = 26 + Math.random() * 150;
    x.save();
    x.translate(px, py);
    x.rotate(Math.random() * Math.PI);
    x.scale(1, 0.28 + Math.random() * 0.5);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
    const white = Math.random() > 0.42;
    g.addColorStop(0, white ? 'rgba(255,255,255,.42)' : 'rgba(166,193,228,.26)');
    g.addColorStop(0.6, white ? 'rgba(255,255,255,.12)' : 'rgba(166,193,228,.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2);
    x.restore();
  }
  // 细雪粒
  for (let i = 0; i < 5200; i++) {
    x.fillStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.5})`;
    const s = 1 + Math.random() * 1.6;
    x.fillRect(Math.random() * 1024, Math.random() * 1024, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 5);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

// 雪面法线贴图：多倍频噪声求出坡度，产生柔和的受光起伏
function snowNormalTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  const img = x.createImageData(S, S);
  const hash = (i, j) => {
    const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const vnoise = (u, v, L) => {
    const x0 = Math.floor(u * L), y0 = Math.floor(v * L);
    const fx = smooth(u * L - x0), fy = smooth(v * L - y0);
    const g = (i, j) => hash(((i % L) + L) % L, ((j % L) + L) % L);
    const a = g(x0, y0), b = g(x0 + 1, y0), cc = g(x0, y0 + 1), d = g(x0 + 1, y0 + 1);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy;
  };
  const H = new Float32Array(S * S);
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const u = i / S, v = j / S;
      H[j * S + i] = vnoise(u, v, 6) * 0.55 + vnoise(u, v, 14) * 0.30 + vnoise(u, v, 34) * 0.15;
    }
  }
  const strength = 5.2;
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const i0 = (i - 1 + S) % S, i1 = (i + 1) % S, j0 = (j - 1 + S) % S, j1 = (j + 1) % S;
      const dx = (H[j * S + i1] - H[j * S + i0]) * strength;
      const dy = (H[j1 * S + i] - H[j0 * S + i]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const o = (j * S + i) * 4;
      img.data[o] = (-dx / len * 0.5 + 0.5) * 255;
      img.data[o + 1] = (-dy / len * 0.5 + 0.5) * 255;
      img.data[o + 2] = (1 / len * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(11, 11);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

// 细颗粒凹凸：让雪面在近处有无数小起伏，而不是一张平贴图
function snowDetailTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#808080'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const v = 96 + Math.floor(Math.random() * 120);
    x.fillStyle = `rgba(${v},${v},${v},${0.3 + Math.random() * 0.5})`;
    const s = 0.8 + Math.random() * 2.2;
    x.fillRect(Math.random() * 512, Math.random() * 512, s, s);
  }
  for (let i = 0; i < 240; i++) {
    const px = Math.random() * 512, py = Math.random() * 512, r = 18 + Math.random() * 80;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const light = Math.random() > 0.5;
    g.addColorStop(0, light ? 'rgba(206,206,206,.22)' : 'rgba(74,74,74,.20)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(22, 22);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}


function buildGround() {
  const geo = new THREE.PlaneGeometry(170, 170, 280, 280);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    pos.setZ(i, groundHeight(x, -y));
  }
  geo.computeVertexNormals();

  // 顶点色：大尺度亮暗起伏 + 树下的暖光反射（参考图里雪地是有明暗层次的）
  const cnt = pos.count;
  const cols = new Float32Array(cnt * 3);
  const cOut = new THREE.Color();
  const cWarm = new THREE.Color(1.30, 1.06, 0.80);
  const cCool = new THREE.Color();
  for (let i = 0; i < cnt; i++) {
    const x = pos.getX(i), y0 = pos.getY(i), h = pos.getZ(i);
    const d = Math.hypot(x, y0);
    let n = Math.sin(x * 0.37 + 1.1) * Math.cos(y0 * 0.32 - 0.7)
          + 0.62 * Math.sin(x * 0.83 - 2.0) * Math.cos(y0 * 0.96 + 1.4)
          + 0.40 * Math.sin(x * 2.15 + 0.3) * Math.cos(y0 * 1.75 - 1.2)
          + 0.22 * Math.sin((x + y0) * 3.4 + 0.6);
    n = THREE.MathUtils.clamp(n / 2.24, -1, 1);
    const lit = THREE.MathUtils.clamp(0.5 + n * 0.62 + h * 3.0, 0, 1);
    const bright = 0.92 + lit * 0.40;
    cOut.setRGB(bright, bright * 1.005, bright * 1.02);
    cCool.setRGB(bright * 0.87, bright * 0.945, bright * 1.05);
    cOut.lerp(cCool, (1 - lit) * 0.6);
    const warm = Math.exp(-Math.pow(Math.max(0, d - 1.30) / 2.45, 2)) * 0.85;
    if (warm > 0.002) cOut.lerp(cWarm, warm);
    cols[i * 3] = cOut.r; cols[i * 3 + 1] = cOut.g; cols[i * 3 + 2] = cOut.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

  const tex = snowGroundTexture();
  const detail = snowDetailTexture();
  const nrm = snowNormalTexture();
  const mat = new THREE.MeshStandardMaterial({
    map: tex, color: 0xffffff, vertexColors: true,
    roughness: 0.55, metalness: 0,
    bumpMap: detail, bumpScale: 0.35,
    normalMap: nrm, normalScale: new THREE.Vector2(0.55, 0.55),
    envMapIntensity: 0.9,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = -0.02;
  m.receiveShadow = true;
  return m;
}
scene.add(buildGround());

// 雪堆：把地面从“一块平板”变成有起伏的雪原
(function snowDrifts() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xeaf2fd, roughness: 0.74, metalness: 0, envMapIntensity: 0.8 });
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const N = 54;
  const im = new THREE.InstancedMesh(geo, mat, N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 2.7 + Math.pow(Math.random(), 0.75) * 10.5;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    const s = 0.32 + Math.random() * 1.05;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.283);
    v.set(x, groundHeight(x, z) - s * 0.17, z);
    sc.set(s, s * (0.10 + Math.random() * 0.07), s * (0.62 + Math.random() * 0.5));
    im.setMatrixAt(i, m4.compose(v, q, sc));
  }
  im.receiveShadow = true;
  im.frustumCulled = false;
  scene.add(im);
})();

// 雪面闪片：参考图里那种一粒粒的反光
(function snowSparkle() {
  const N = IS_MOBILE ? 300 : 640;
  const geo = new THREE.OctahedronGeometry(0.013, 0);
  const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const im = new THREE.InstancedMesh(geo, mat, N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 1.25 + Math.pow(Math.random(), 0.6) * 12.5;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    const k = 0.75 + Math.random() * 1.15;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.283);
    v.set(x, groundHeight(x, z) + 0.008, z);
    sc.set(k, k * 0.5, k);
    im.setMatrixAt(i, m4.compose(v, q, sc));
    const b = 1.05 + Math.random() * 1.25;
    col.setRGB(b * (Math.random() < 0.22 ? 1.02 : 0.9), b * 0.97, b * 0.9);
    im.setColorAt(i, col);
  }
  im.frustumCulled = false;
  scene.add(im);
})();

  return { auroraUniforms, stars, snow, snowSpeed, snowSway, SNOW_N };
}
