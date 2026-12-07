/* ================= MediaPipe AI 21点手指骨架引擎 + 纯前端兜底 ================= */
export const HAND_AI = {
  state: 'idle', // idle | loading | ready | failed
  landmarker: null,
  lastTs: -1,
  err: '',
  async ensure() {
    if (this.state === 'ready') return this.landmarker;
    if (this.state === 'loading') return null;
    this.state = 'loading';
    const SOURCES = [
      {
        mod: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
        wasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
      },
      {
        mod: 'https://unpkg.com/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
        wasm: 'https://unpkg.com/@mediapipe/tasks-vision@0.10.14/wasm',
      },
      {
        mod: 'https://registry.npmmirror.com/@mediapipe/tasks-vision/0.10.14/files/vision_bundle.mjs',
        wasm: 'https://registry.npmmirror.com/@mediapipe/tasks-vision/0.10.14/files/wasm',
      },
    ];
    const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

    for (const src of SOURCES) {
      try {
        const visionMod = await import(/* @vite-ignore */ src.mod);
        const FilesetResolver = visionMod.FilesetResolver || (visionMod.default && visionMod.default.FilesetResolver);
        const HandLandmarker = visionMod.HandLandmarker || (visionMod.default && visionMod.default.HandLandmarker);
        if (!FilesetResolver || !HandLandmarker) continue;
        const fileset = await FilesetResolver.forVisionTasks(src.wasm);
        for (const delegate of ['GPU', 'CPU']) {
          try {
            this.landmarker = await HandLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: MODEL_URL, delegate },
              runningMode: 'VIDEO',
              numHands: 1,
              minHandDetectionConfidence: 0.32,
              minHandPresenceConfidence: 0.32,
              minTrackingConfidence: 0.32,
            });
            this.state = 'ready';
            console.log('[gest] MediaPipe HandLandmarker ready via', delegate, src.mod);
            return this.landmarker;
          } catch (eDeg) {
            console.warn('[gest] HandLandmarker delegate failed:', delegate, eDeg);
          }
        }
      } catch (eSrc) {
        this.err = (eSrc && eSrc.message) || String(eSrc);
        console.warn('[gest] MediaPipe source failed:', src.mod, eSrc);
      }
    }
    this.state = 'failed';
    console.warn('[gest] MediaPipe unavailable, using pure-JS fallback:', this.err);
    return null;
  },
};

// 将 MediaPipe 原始视频归一化坐标精确映射到 object-fit: cover 的叠层画布坐标（竖屏/横屏手机均严丝合缝）
export function mapVideoToOverlay(nx, ny, vw, vh, ow, oh, mirrored) {
  const scale = Math.max(ow / Math.max(1, vw), oh / Math.max(1, vh));
  const dispW = vw * scale, dispH = vh * scale;
  const offX = (ow - dispW) * 0.5, offY = (oh - dispH) * 0.5;
  const vx = mirrored ? (1 - nx) : nx;
  return { x: (vx * dispW + offX) / Math.max(1, ow), y: (ny * dispH + offY) / Math.max(1, oh) };
}

// 基于 MediaPipe 真实 21 关节点进行旋转无关、比例无关的手指伸直与动作识别
export function classifyMediaPipeHand(rawLm, vw, vh, ow, oh, mirrored) {
  const P = rawLm.map((p) => ({ x: p.x * vw, y: p.y * vh }));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const palmLen = Math.max(8, dist(P[0], P[9]));

  const isFingerExt = (mcpI, pipI, dipI, tipI) => {
    const dTip = dist(P[tipI], P[0]);
    const dPip = dist(P[pipI], P[0]);
    const dMcpTip = dist(P[tipI], P[mcpI]);
    const v1x = P[mcpI].x - P[pipI].x, v1y = P[mcpI].y - P[pipI].y;
    const v2x = P[tipI].x - P[pipI].x, v2y = P[tipI].y - P[pipI].y;
    const l1 = Math.hypot(v1x, v1y) || 1, l2 = Math.hypot(v2x, v2y) || 1;
    const cosAng = (v1x * v2x + v1y * v2y) / (l1 * l2); // 越接近 -1 越直
    return dTip > dPip * 1.10 && dMcpTip > palmLen * 0.48 && cosAng < -0.20;
  };

  // 拇指单独用 4->17 与 2->17 距离比 + 4->5 展开度判断
  const thumbExt = dist(P[4], P[17]) > dist(P[2], P[17]) * 1.16 && dist(P[4], P[5]) > palmLen * 0.36;
  const idxExt = isFingerExt(5, 6, 7, 8);
  // 食指实时伸直度指标：用于画画收拳时提前检测“食指刚开始下弯”，立刻冻结落笔
  const idxStraight = dist(P[8], P[5]) / palmLen;
  const iv1x = P[5].x - P[6].x, iv1y = P[5].y - P[6].y;
  const iv2x = P[8].x - P[6].x, iv2y = P[8].y - P[6].y;
  const idxCos = -((iv1x * iv2x + iv1y * iv2y) / ((Math.hypot(iv1x, iv1y) || 1) * (Math.hypot(iv2x, iv2y) || 1))); // 1=完全笔直, 越小越弯曲
  const midExt = isFingerExt(9, 10, 11, 12);
  // 中指宽松判定：避免做 ✌ 剪刀手时中指微弯被误判为单食指画画
  const midSoftExt = dist(P[12], P[0]) > dist(P[10], P[0]) * 1.04 && dist(P[12], P[9]) > palmLen * 0.40;
  const rngExt = isFingerExt(13, 14, 15, 16);
  const pnkExt = isFingerExt(17, 18, 19, 20);
  const ext = [thumbExt ? 1 : 0, idxExt ? 1 : 0, (midExt || (idxExt && midSoftExt && !rngExt && !pnkExt)) ? 1 : 0, rngExt ? 1 : 0, pnkExt ? 1 : 0];
  const fourUp = ext[1] + ext[2] + ext[3] + ext[4];
  const extCount = ext[0] + fourUp;
  // 拇指尖(4)与食指尖(8)的归一化间距（拉开拉近 / 合并拉远）
  const pinchDist = dist(P[4], P[8]) / palmLen;

  let label = 'palm';
  if (fourUp === 0) {
    label = 'fist';
  } else if (ext[1] && ext[2] && !ext[3] && !ext[4]) {
    // ✌ 剪刀手最高优先级（食指+中指，无论拇指收放）-> 切换视角画面
    label = 'scissors';
  } else if (ext[0] && ext[1] && !ext[2] && !ext[3] && !ext[4]) {
    // 🤏 拇指+食指 -> 拉开/合并缩放镜头
    label = 'zoom';
  } else if (ext[1] && !ext[2] && !ext[3] && !ext[4]) {
    // ☝ 仅伸出食指（拇指收拢、中指收拢）-> 空中画挂饰
    label = 'point';
  } else if (extCount >= 3) {
    label = 'palm';
  } else {
    label = 'point';
  }

  const lm = rawLm.map((p) => mapVideoToOverlay(p.x, p.y, vw, vh, ow, oh, mirrored));
  const palmIds = [0, 5, 9, 13, 17];
  let cx = 0, cy = 0;
  for (const id of palmIds) { cx += lm[id].x; cy += lm[id].y; }
  cx /= palmIds.length; cy /= palmIds.length;
  let minX = 1, maxX = 0, minY = 1, maxY = 0;
  for (const pt of lm) {
    if (pt.x < minX) minX = pt.x; if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y; if (pt.y > maxY) maxY = pt.y;
  }
  const palmR = Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y) * 0.52;
  const areaR = Math.max(0.02, (maxX - minX) * (maxY - minY));
  return {
    n: 999, areaR, cx, cy, palmR, pinchDist, idxStraight, idxCos,
    fingers: extCount, prom: 2.0, label, ext, lm,
    tip: lm[8], ai: true,
  };
}


/* ---- 21关键点手指骨架提取 + 基于骨架的动作识别（纯前端零依赖） ---- */
function gSkin(r, g, b) {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  if (y < 24) return 0;
  const cb = -0.168736 * r - 0.331264 * g + 0.5 * b + 128;
  const cr = 0.5 * r - 0.418688 * g - 0.081312 * b + 128;
  if (cb < 68 || cb > 142 || cr < 124 || cr > 186) return 0;
  if (r < 34 || r < b - 2) return 0;
  return 1;
}

// 2-Pass Chamfer 距离变换：在最大手部连通域内精确寻找最大内切圆（真实掌心 & 掌半径）
function computePalmCenter(blobMask, b, W, H) {
  const dt = new Float32Array(W * H);
  const INF = 1e6;
  for (let i = 0; i < W * H; i++) dt[i] = blobMask[i] ? INF : 0;
  for (let y = 1; y < H - 1; y++) {
    const row = y * W;
    for (let x = 1; x < W - 1; x++) {
      const i = row + x;
      if (!blobMask[i]) continue;
      let v = dt[i];
      const a = dt[i - 1] + 1, c = dt[i - W] + 1, d = dt[i - W - 1] + 1.414, e = dt[i - W + 1] + 1.414;
      if (a < v) v = a; if (c < v) v = c; if (d < v) v = d; if (e < v) v = e;
      dt[i] = v;
    }
  }
  let bestR = 0, bestX = b.cx, bestY = b.cy;
  for (let y = H - 2; y >= 1; y--) {
    const row = y * W;
    for (let x = W - 2; x >= 1; x--) {
      const i = row + x;
      if (!blobMask[i]) continue;
      let v = dt[i];
      const a = dt[i + 1] + 1, c = dt[i + W] + 1, d = dt[i + W + 1] + 1.414, e = dt[i + W - 1] + 1.414;
      if (a < v) v = a; if (c < v) v = c; if (d < v) v = d; if (e < v) v = e;
      dt[i] = v;
      if (v > bestR) { bestR = v; bestX = x; bestY = y; }
    }
  }
  return { px: bestX, py: bestY, palmR: Math.max(5, bestR) };
}

// 沿着手指中心线追踪真实骨节（MCP -> PIP -> DIP -> TIP）
function traceFingerJoint(blobMask, W, H, mx, my, tx, ty, frac, searchR) {
  const bx = mx + (tx - mx) * frac;
  const by = my + (ty - my) * frac;
  const dx = tx - mx, dy = ty - my;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  let sx = 0, sy = 0, cnt = 0;
  for (let s = -searchR; s <= searchR; s += 1) {
    const qx = Math.round(bx + nx * s), qy = Math.round(by + ny * s);
    if (qx >= 0 && qx < W && qy >= 0 && qy < H && blobMask[qy * W + qx]) {
      sx += qx; sy += qy; cnt++;
    }
  }
  return cnt ? { x: sx / cnt, y: sy / cnt } : { x: bx, y: by };
}

export function analyzeFrame(data, W, H) {
  const N = W * H;
  const m = new Uint8Array(N);
  for (let i = 0, p = 0; i < N; i++, p += 4) m[i] = gSkin(data[p], data[p + 1], data[p + 2]);
  const c2 = new Uint8Array(N);
  for (let y = 1; y < H - 1; y++) {
    const r0 = y * W;
    for (let x = 1; x < W - 1; x++) {
      const i = r0 + x;
      let sc = m[i - W - 1] + m[i - W] + m[i - W + 1] + m[i - 1] + m[i] + m[i + 1] + m[i + W - 1] + m[i + W] + m[i + W + 1];
      if (sc >= 5) c2[i] = 1;
    }
  }
  const blobs = [];
  const st = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    if (!c2[i]) continue;
    let sp = 0; st[sp++] = i; c2[i] = 0;
    const px = [];
    let sx = 0, sy = 0, maxY = 0;
    while (sp) {
      const q = st[--sp];
      const qx = q % W, qy = (q - qx) / W;
      px.push(q); sx += qx; sy += qy;
      if (qy > maxY) maxY = qy;
      if (qx > 0 && c2[q - 1]) { c2[q - 1] = 0; st[sp++] = q - 1; }
      if (qx < W - 1 && c2[q + 1]) { c2[q + 1] = 0; st[sp++] = q + 1; }
      if (qy > 0 && c2[q - W]) { c2[q - W] = 0; st[sp++] = q - W; }
      if (qy < H - 1 && c2[q + W]) { c2[q + W] = 0; st[sp++] = q + W; }
    }
    if (px.length >= N * 0.010) blobs.push({ px, n: px.length, cx: sx / px.length, cy: sy / px.length, maxY });
  }
  if (!blobs.length) return { n: 0, label: '', fingers: 0, prom: 0, areaR: 0, cx: 0, cy: 0, tip: null, lm: null, ext: [0, 0, 0, 0, 0] };
  blobs.sort((a, b) => b.n - a.n);
  const b0 = blobs[0];

  // 重建最大手部连通域掩膜 + 距离变换求真实掌心
  const blobMask = new Uint8Array(N);
  for (let k = 0; k < b0.px.length; k++) blobMask[b0.px[k]] = 1;
  const { px, py, palmR } = computePalmCenter(blobMask, b0, W, H);

  // 72 扇区径向轮廓扫描（以真实掌心为极点）
  const B = 72;
  const prof = new Float32Array(B), cnt = new Float32Array(B);
  const tipX = new Float32Array(B), tipY = new Float32Array(B);
  for (let k = 0; k < b0.px.length; k++) {
    const q = b0.px[k];
    const x = q % W, y = (q - x) / W;
    const dx = x - px, dy = y - py;
    let a = Math.atan2(dy, dx);
    if (a < 0) a += Math.PI * 2;
    let bi = (a / (Math.PI * 2) * B) | 0;
    if (bi >= B) bi = B - 1;
    cnt[bi]++;
    const r = Math.hypot(dx, dy);
    if (r > prof[bi]) { prof[bi] = r; tipX[bi] = x; tipY[bi] = y; }
  }
  for (let i = 0; i < B; i++) if (!cnt[i]) prof[i] = (prof[(i + B - 1) % B] + prof[(i + 1) % B]) * 0.5;
  const sm = new Float32Array(B);
  for (let i = 0; i < B; i++) sm[i] = (prof[(i + B - 1) % B] + prof[i] * 2.2 + prof[(i + 1) % B]) * 0.238;

  // 寻找所有显著指尖峰值（过滤底部手腕扇区）
  const rawPeaks = [];
  const SPAN = 11;
  for (let i = 0; i < B; i++) {
    const p0 = sm[(i + B - 1) % B], p1 = sm[i], p2 = sm[(i + 1) % B];
    if (!(p1 >= p0 && p1 > p2)) continue;
    // 排除正下方手腕方向（ang ≈ +PI/2 ± 38° => bin 约 10..26）
    const ang = (i / B) * Math.PI * 2;
    const dyDir = Math.sin(ang);
    if (dyDir > 0.78 && (py + Math.sin(ang) * p1) > H - 5) continue;
    if (p1 < palmR * 1.46) continue;
    let minL = p1, minR = p1;
    for (let k = 1; k <= SPAN; k++) { const v = sm[(i - k + B) % B]; if (v < minL) minL = v; else if (v > p1) break; }
    for (let k = 1; k <= SPAN; k++) { const v = sm[(i + k) % B]; if (v < minR) minR = v; else if (v > p1) break; }
    const prom = p1 - Math.max(minL, minR);
    if (prom > palmR * 0.26) rawPeaks.push({ i, ang, r: p1, prom, x: tipX[i], y: tipY[i] });
  }
  rawPeaks.sort((a, b) => b.r - a.r);
  const tips = [];
  for (const pk of rawPeaks) {
    let dup = false;
    for (const q of tips) {
      const d = Math.abs(pk.i - q.i);
      if (Math.min(d, B - d) < 5) { dup = true; break; }
    }
    if (!dup) tips.push(pk);
    if (tips.length >= 5) break;
  }

  // 计算手掌向上主轴 (ux, uy) 与手腕节点 lm[0]
  let ux = 0, uy = -1;
  if (tips.length) {
    let sx = 0, sy = 0;
    for (const tp of tips) { sx += Math.cos(tp.ang); sy += Math.sin(tp.ang); }
    const l = Math.hypot(sx, sy);
    if (l > 0.25) { ux = sx / l; uy = sy / l; }
  }
  const axisAng = Math.atan2(uy, ux);
  const wx = Math.max(2, Math.min(W - 3, px - ux * palmR * 1.18));
  const wy = Math.max(2, Math.min(H - 3, py - uy * palmR * 1.18));

  // 把检测到的真实指尖按相对主轴的符号角从小到大排序，映射到 5 根解剖手指槽位 [拇指, 食指, 中指, 无名指, 小指]
  const normAng = (a) => {
    let d = a - axisAng;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  tips.forEach((tp) => { tp.rel = normAng(tp.ang); });
  tips.sort((a, b) => a.rel - b.rel);

  const slotTips = [null, null, null, null, null];
  const tn = tips.length;
  if (tn === 5) {
    for (let i = 0; i < 5; i++) slotTips[i] = tips[i];
  } else if (tn === 4) {
    const hasThumb = Math.abs(tips[0].rel) > 0.62;
    const base = hasThumb ? 0 : 1;
    for (let i = 0; i < 4; i++) slotTips[base + i] = tips[i];
  } else if (tn === 3) {
    const hasThumb = Math.abs(tips[0].rel) > 0.65;
    const slots = hasThumb ? [0, 1, 2] : [1, 2, 3];
    for (let i = 0; i < 3; i++) slotTips[slots[i]] = tips[i];
  } else if (tn === 2) {
    const spread = Math.abs(tips[1].rel - tips[0].rel);
    const slots = spread > 0.85 ? [0, 1] : [1, 2];
    slotTips[slots[0]] = tips[0];
    slotTips[slots[1]] = tips[1];
  } else if (tn === 1) {
    slotTips[1] = tips[0];
  }

  // 构建完整 21 点手部骨架（归一化到 0..1）
  const lm = new Array(21);
  lm[0] = { x: wx / W, y: wy / H };
  const ext = [0, 0, 0, 0, 0];
  const baseAngles = [-0.92, -0.34, 0.0, 0.30, 0.60];
  const mcpScale = [0.76, 0.94, 0.98, 0.94, 0.86];

  for (let f = 0; f < 5; f++) {
    const baseIdx = 1 + f * 4;
    const tp = slotTips[f];
    if (tp) {
      ext[f] = 1;
      const fang = tp.ang;
      const mx = px + Math.cos(fang) * palmR * mcpScale[f];
      const my = py + Math.sin(fang) * palmR * mcpScale[f];
      const pip = traceFingerJoint(blobMask, W, H, mx, my, tp.x, tp.y, 0.42, Math.max(3, Math.round(palmR * 0.25)));
      const dip = traceFingerJoint(blobMask, W, H, mx, my, tp.x, tp.y, 0.72, Math.max(2, Math.round(palmR * 0.20)));
      lm[baseIdx] = { x: mx / W, y: my / H };
      lm[baseIdx + 1] = { x: pip.x / W, y: pip.y / H };
      lm[baseIdx + 2] = { x: dip.x / W, y: dip.y / H };
      lm[baseIdx + 3] = { x: tp.x / W, y: tp.y / H };
    } else {
      // 未伸直的手指自然蜷曲在掌缘，保持完整 21 点骨架结构
      const fa = axisAng + baseAngles[f];
      const mx = px + Math.cos(fa) * palmR * mcpScale[f];
      const my = py + Math.sin(fa) * palmR * mcpScale[f];
      const pipX = px + Math.cos(fa) * palmR * (mcpScale[f] + 0.14);
      const pipY = py + Math.sin(fa) * palmR * (mcpScale[f] + 0.14);
      const dipX = px + Math.cos(fa) * palmR * (mcpScale[f] - 0.06);
      const dipY = py + Math.sin(fa) * palmR * (mcpScale[f] - 0.06);
      const tipCurX = px + Math.cos(fa) * palmR * (mcpScale[f] - 0.24);
      const tipCurY = py + Math.sin(fa) * palmR * (mcpScale[f] - 0.24);
      lm[baseIdx] = { x: mx / W, y: my / H };
      lm[baseIdx + 1] = { x: pipX / W, y: pipY / H };
      lm[baseIdx + 2] = { x: dipX / W, y: dipY / H };
      lm[baseIdx + 3] = { x: tipCurX / W, y: tipCurY / H };
    }
  }

  // 根据 21 点手指骨架伸直状态识别手势动作
  const extCount = ext[0] + ext[1] + ext[2] + ext[3] + ext[4];
  let label = 'palm';
  if (extCount === 0) label = 'fist';
  else if (extCount === 1 && ext[1]) label = 'point';
  else if (extCount === 2) label = 'pinch';
  else label = 'palm';

  const maxR = tips.length ? tips[0].r : palmR;
  return {
    n: b0.n, areaR: b0.n / N, cx: px / W, cy: py / H, palmR: palmR / W,
    fingers: extCount, prom: maxR / Math.max(1, palmR), label, ext, lm,
    tip: lm[8],
  };
}

