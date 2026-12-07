/* ================= 笔迹识别（彩球 / 礼盒 / 雪花 / 蝴蝶结 / 拐杖糖 / 透明冰晶吊坠） ================= */
function resamplePath(pts, n) {
  const out = [];
  let total = 0;
  const seg = [0];
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    seg.push(total);
  }
  if (total < 1) return out;
  for (let k = 0; k < n; k++) {
    const target = (k / (n - 1)) * total;
    let i = 1;
    while (i < seg.length - 1 && seg[i] < target) i++;
    const t = (target - seg[i - 1]) / Math.max(1e-6, seg[i] - seg[i - 1]);
    out.push({
      x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t,
      y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t,
    });
  }
  return out;
}

function smoothPath(pts) {
  const out = pts.map((p) => ({ x: p.x, y: p.y }));
  for (let pass = 0; pass < 1; pass++) {
    const src = out.map((p) => ({ x: p.x, y: p.y }));
    for (let i = 1; i < src.length - 1; i++) {
      out[i].x = (src[i - 1].x + src[i].x * 2 + src[i + 1].x) / 4;
      out[i].y = (src[i - 1].y + src[i].y * 2 + src[i + 1].y) / 4;
    }
  }
  return out;
}

function countCorners(pts, win = 3) {
  const n = pts.length;
  const ang = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const a = pts[(i - win + n) % n], b = pts[i], c = pts[(i + win) % n];
    const ax = b.x - a.x, ay = b.y - a.y;
    const bx = c.x - b.x, by = c.y - b.y;
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (la < 1e-3 || lb < 1e-3) continue;
    ang[i] = Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
  }
  const nz = ang.filter((v) => v > 0.001).sort((a, b) => a - b);
  const med = nz.length ? nz[Math.floor(nz.length / 2)] : 0;
  const TH = Math.max(0.5, med * 2.0);              // 相对曲率峰值：直边为 0，拐角远高于中位数
  const MIN_GAP = Math.max(5, Math.round(n * 0.085));
  const peaks = [];
  for (let i = 0; i < n; i++) {
    if (ang[i] < TH) continue;
    let isPeak = true;
    for (let k = -3; k <= 3; k++) {
      if (k === 0) continue;
      const j = (i + k + n) % n;
      if (ang[j] > ang[i]) { isPeak = false; break; }
    }
    if (isPeak) peaks.push(i);
  }
  let corners = 0, last = -1e9;
  for (const i of peaks) {
    let gap = i - last;
    if (gap < 0) gap += n;
    if (gap >= MIN_GAP) { corners++; last = i; }
  }
  if (corners >= 2 && peaks.length) {
    let wrap = peaks[0] - last;
    if (wrap < 0) wrap += n;
    if (wrap < MIN_GAP) corners--;
  }
  return corners;
}

function countCrossings(pts) {
  const n = pts.length;
  let count = 0;
  const segInt = (a, b, c, d) => {
    const r1 = (b.x - a.x) * (b.y - a.y), r2 = (d.x - c.x) * (d.y - c.y);
    const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
    if (Math.abs(den) < 1e-9) return false;
    const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den;
    const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den;
    return t > 0.04 && t < 0.96 && u > 0.04 && u < 0.96;
  };
  for (let i = 0; i < n - 1; i++) {
    for (let j = i + 3; j < n - 1; j++) {
      if (i === 0 && j >= n - 3) continue;
      if (segInt(pts[i], pts[i + 1], pts[j], pts[j + 1])) count++;
    }
  }
  return count;
}

function lobeSplit(pts) {
  const sorted = pts.slice().sort((a, b) => a.x - b.x);
  const n = sorted.length;
  const band = Math.max(2, Math.floor(n / 3));
  const range = (arr) => {
    if (!arr.length) return 0;
    const ys = arr.map((p) => p.y);
    return Math.max(...ys) - Math.min(...ys);
  };
  const left = range(sorted.slice(0, band));
  const mid = range(sorted.slice(band, n - band));
  const right = range(sorted.slice(n - band));
  return { left, mid, right };
}

/**
 * 把一笔涂鸦识别成挂饰类型：ball / gift / snow / bow
 * 判断依据：闭合度、拐角数、自交、双瓣（∞ 形）
 */
export function classifyStroke(rawPts) {
  if (!rawPts || rawPts.length < 6) return null;
  const pts = smoothPath(resamplePath(rawPts, 84));
  if (pts.length < 20) return null;

  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, per = 0;
  for (let i = 0; i < pts.length; i++) {
    minX = Math.min(minX, pts[i].x); maxX = Math.max(maxX, pts[i].x);
    minY = Math.min(minY, pts[i].y); maxY = Math.max(maxY, pts[i].y);
    if (i) per += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  const w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
  const diag = Math.hypot(w, h);
  const aspect = w / h;
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  area = Math.abs(area) / 2;
  const circularity = (4 * Math.PI * area) / Math.max(1, per * per);
  const gap = Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) / diag;
  const corners = countCorners(pts);
  const crossings = countCrossings(pts);
  const lobes = lobeSplit(pts);
  const twoLobes = lobes.mid < Math.min(lobes.left, lobes.right) * 0.62 && aspect > 1.25;
  const closed = gap < 0.24;

  // 评估开放笔画的局部弯曲度（区分拐杖糖 J/钩 vs 冰晶 V/尖锥）
  const segTurn = (i0, i1) => {
    let sum = 0;
    for (let i = Math.max(2, i0); i < Math.min(pts.length - 2, i1); i += 2) {
      const a = pts[i - 2], b = pts[i], c = pts[i + 2];
      const ax = b.x - a.x, ay = b.y - a.y, bx = c.x - b.x, by = c.y - b.y;
      if (Math.hypot(ax, ay) > 0.5 && Math.hypot(bx, by) > 0.5) {
        sum += Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
      }
    }
    return sum;
  };
  const third = Math.floor(pts.length * 0.40);
  const turnStart = segTurn(2, third);
  const turnEnd = segTurn(pts.length - third, pts.length - 2);
  const turnMid = segTurn(Math.floor(pts.length * 0.30), Math.floor(pts.length * 0.70));
  const hookTurn = Math.max(turnStart, turnEnd);
  const straightOther = Math.min(turnStart, turnEnd);

  const info = { corners, crossings, gap: +gap.toFixed(2), aspect: +aspect.toFixed(2), circ: +circularity.toFixed(2), hook: +hookTurn.toFixed(2) };

  // 1. ∞ / 横 8 -> 蝴蝶结
  if ((crossings >= 1 && aspect > 1.12) || (twoLobes && aspect > 1.35) || (circularity < 0.28 && aspect > 1.2 && closed)) {
    return { type: 'bow', info };
  }
  // 2. 闭合图形：圆(彩球) / 倒三角或细长菱形(冰晶) / 方(礼盒) / 多边形(雪花)
  if (closed) {
    if (corners <= 1) return { type: 'ball', info };
    if (corners === 3 || (corners === 4 && aspect < 0.66)) return { type: 'icicle', info };
    if (corners <= 4) {
      if (circularity > 0.90 && corners <= 2) return { type: 'ball', info };
      return { type: 'gift', info };
    }
    if (corners <= 14) return { type: 'snow', info };
    return { type: 'ball', info };
  }
  // 3. 半闭合图形（画得快留了小缺口）
  if (gap < 0.42) {
    if (corners <= 1) return { type: 'ball', info };
    if (corners === 3 || (corners === 4 && aspect < 0.66)) return { type: 'icicle', info };
    if (corners <= 5) return { type: 'gift', info };
    if (corners <= 12) return { type: 'snow', info };
  }
  // 4. 开放图形：一端弯钩一端较直（J / ʃ / 拐杖形）-> 拐杖糖；V / ∧ 折角或竖直尖锥 -> 透明冰晶吊坠
  if (gap >= 0.42) {
    if (hookTurn >= 1.25 && hookTurn > straightOther * 1.45 && aspect < 1.15) {
      return { type: 'cane', info };
    }
    if ((turnMid >= 1.15 && corners >= 1 && corners <= 2) || aspect < 0.42) {
      return { type: 'icicle', info };
    }
    if (hookTurn >= 1.10 && aspect < 1.0) {
      return { type: 'cane', info };
    }
  }
  return null;
}

export const SHAPE_LABEL = { ball: '彩球', gift: '礼盒', snow: '雪花', bow: '蝴蝶结', cane: '拐杖糖', icicle: '冰晶吊坠' };
