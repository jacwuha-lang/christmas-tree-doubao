import { classifyStroke, SHAPE_LABEL } from '../utils/strokeClassifier.js';

export function setupPad({ Audio2, spawnOrnament }) {
  const pad = document.getElementById('pad');
  const ctx = pad.getContext('2d');
  const toast = document.getElementById('toast');
  const gToast = document.getElementById('globalToast');
  let drawing = false, cur = null, toastTimer = null;

  function showToast(text, ok) {
    const useGlobal = document.body.classList.contains('phone-connected') || !toast;
    const el = useGlobal ? gToast : toast;
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('bad', !ok);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toast) toast.classList.remove('show');
      if (gToast) gToast.classList.remove('show');
    }, 1850);
  }

  function fit() {
    const dpr = Math.min(window.devicePixelRatio, 2);
    const r = pad.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    pad.width = Math.max(1, Math.round(r.width * dpr));
    pad.height = Math.max(1, Math.round(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint();
  }
  function paint() {
    ctx.clearRect(0, 0, pad.width, pad.height);
    if (!cur) return;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = cur.color;
    ctx.lineWidth = 5.2;
    ctx.shadowColor = cur.color; ctx.shadowBlur = 12;
    ctx.beginPath();
    cur.pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  const pt = (e) => {
    const r = pad.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function beginStroke(x, y) {
    Audio2.ensure();
    drawing = true;
    cur = { color: '#ffd9a0', pts: [{ x, y }] };
    paint();
  }
  function addStrokePoint(x, y) {
    if (!drawing || !cur) return;
    cur.pts.push({ x, y });
    paint();
  }
  function endStroke() {
    if (!drawing) return;
    drawing = false;
    const pts = cur ? cur.pts.slice() : [];
    cur = null;
    paint();
    if (pts.length < 6) { showToast('画长一点～', false); return; }
    const res = classifyStroke(pts);
    if (!res) {
      showToast('没认出来：画圆 / 方 / 六边形 / ∞ / J拐杖 / ▽冰晶', false);
      return;
    }
    spawnOrnament(res.type, null);
    showToast('识别：' + SHAPE_LABEL[res.type] + '　挂上去…', true);
    Audio2.sfxRecognize && Audio2.sfxRecognize();
  }
  function cancelStroke() {
    if (!drawing && !cur) return;
    drawing = false;
    cur = null;
    paint();
  }
  // 手势模块也走同一支笔（即使画板因手机连接而隐藏，仍使用逻辑尺寸正常识别）
  window.__padApi = {
    begin: beginStroke, move: addStrokePoint, end: endStroke, cancel: cancelStroke,
    toast: showToast,
    w: () => pad.clientWidth || 264,
    h: () => pad.clientHeight || 150,
    mid: () => ({ x: (pad.clientWidth || 264) * 0.5, y: (pad.clientHeight || 150) * 0.5 }),
    pts: () => (cur ? cur.pts : null),
  };
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    pad.setPointerCapture(e.pointerId);
    const q = pt(e); beginStroke(q.x, q.y);
  });
  pad.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    e.stopPropagation();
    const q = pt(e); addStrokePoint(q.x, q.y);
  });
  const finish = (e) => { if (e) e.stopPropagation(); endStroke(); };
  pad.addEventListener('pointerup', finish);
  pad.addEventListener('pointercancel', finish);
  window.addEventListener('resize', fit);
  fit();
}
