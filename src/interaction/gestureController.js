import * as THREE from 'three';
import { classifyStroke, SHAPE_LABEL } from '../utils/strokeClassifier.js';
import { HAND_AI, classifyMediaPipeHand, analyzeFrame } from './handAi.js';

export function createGestureController({ Audio2, orbit, setZoom, spawnOrnament, cycleViewPreset, getPhoneLink }) {
const GEST = {
  W: 160, H: 120,
  on: false, isPhone: false, facing: 'user', stream: null, timer: null, busy: false, drawMode: false, tx: 0.5, ty: 0.5,
  video: null, overlay: null, octx: null, cv: null, cx: null,
  label: '', cand: '', stableN: 0, fingers: 0, prom: 0, areaR: 0, skel: null,
  hx: 0.5, hy: 0.5, hpx: 0.5, hpy: 0.5, lost: 99, hold: false,
  fistCd: 0, drawing: false, drawFrom: null, lastPt: null,
  lastT: 0, frames: 0, fpsT: 0, fps: 0, last: null, tipText: '',

  init() {
    this.video = document.getElementById('camVideo');
    this.overlay = document.getElementById('camOverlay');
    this.octx = this.overlay.getContext('2d');
    this.cv = document.createElement('canvas');
    this.cv.width = this.W; this.cv.height = this.H;
    this.cx = this.cv.getContext('2d', { willReadFrequently: true });

    document.getElementById('camOff').addEventListener('click', () => {
      if (getPhoneLink().connected) getPhoneLink().disconnect();
      else this.stop(true);
    });
    document.getElementById('camFlip').addEventListener('click', () => {
      if (getPhoneLink().connected) getPhoneLink().flipPhoneCam();
      else this.start(this.facing === 'user' ? 'environment' : 'user');
    });
    document.getElementById('btnCam').addEventListener('click', () => {
      Audio2.ensure(); Audio2.sfxClick && Audio2.sfxClick();
      if (getPhoneLink().connected) { getPhoneLink().disconnect(); return; }
      if (this.on) this.stop(true); else this.start(this.facing);
    });
    const mAuto = document.getElementById('modeAuto');
    const mDraw = document.getElementById('modeDraw');
    const setMode = (d) => {
      this.drawMode = d;
      mAuto.classList.toggle('on', !d);
      mDraw.classList.toggle('on', d);
      document.getElementById('ggAuto').style.display = d ? 'none' : 'flex';
      document.getElementById('ggDraw').style.display = d ? 'flex' : 'none';
      this.endDraw();
      Audio2.sfxClick && Audio2.sfxClick();
    };
    this.setMode = setMode;
    mAuto.addEventListener('click', () => setMode(false));
    mDraw.addEventListener('click', () => setMode(true));

    document.getElementById('btnPhone').addEventListener('click', () => {
      Audio2.ensure(); Audio2.sfxClick && Audio2.sfxClick();
      HAND_AI.ensure(); // 点开扫码卡片时提前预热加载 AI 手部骨架模型
      getPhoneLink().openCard();
    });
    document.getElementById('phoneClose').addEventListener('click', () => {
      document.getElementById('phoneCard').classList.remove('on');
    });
    const cp = document.getElementById('phoneCopy');
    cp.addEventListener('click', async () => {
      if (cp.dataset.mode === 'retry') {
        cp.textContent = '检测中…';
        await getPhoneLink().refreshServer(false);
        return;
      }
      const url = getPhoneLink().buildUrl();
      try { await navigator.clipboard.writeText(url); cp.textContent = '已复制 ✓'; }
      catch (e) {
        const ta = document.createElement('textarea');
        ta.value = url; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); cp.textContent = '已复制 ✓'; } catch (e2) { cp.textContent = '复制失败'; }
        document.body.removeChild(ta);
      }
      setTimeout(() => { cp.textContent = '复制连接链接'; }, 1600);
    });
    window.addEventListener('resize', () => this.fitOverlay());
  },

  fitOverlay() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.overlay.clientWidth || 260, h = this.overlay.clientHeight || 195;
    this.overlay.width = Math.round(w * dpr);
    this.overlay.height = Math.round(h * dpr);
    this.octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.last) this.paintOverlay(this.last);
  },

  attachRemoteStream(stream, facing) {
    this.teardown();
    this.isPhone = true;
    this.relayRoom = '';
    this.facing = facing || 'user';
    this.stream = stream;
    this.video.srcObject = stream;
    this.video.muted = true;
    this.video.style.transform = this.facing === 'user' ? 'scaleX(-1)' : 'none';
    const tryPlay = () => { this.video.play().catch(() => {}); };
    this.video.onloadedmetadata = tryPlay;
    this.video.oncanplay = tryPlay;
    tryPlay();
    this.on = true;
    this.lost = 99; this.label = ''; this.cand = ''; this.stableN = 0; this.skel = null;
    document.getElementById('camTip').classList.remove('on');
    document.getElementById('camState').textContent = HAND_AI.state === 'ready' ? 'AI 骨架就绪' : '加载 AI 骨架…';
    document.getElementById('camBadge').textContent = HAND_AI.state === 'ready' ? '把手放进手机画面…' : '正在加载 AI 手部骨架模型…';
    HAND_AI.ensure();
    this.fitOverlay();
    setTimeout(() => this.fitOverlay(), 80);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.step(), 38);
  },

  attachRelay(room, facing) {
    this.teardown();
    this.isPhone = true;
    this.relayRoom = room;
    this.relaySeq = 0;
    this.relayFetching = false;
    this.facing = facing || 'user';
    if (!this.relayCv) {
      this.relayCv = document.createElement('canvas');
      this.relayCv.width = 320; this.relayCv.height = 240;
      this.relayCtx = this.relayCv.getContext('2d');
    }
    this.relayReady = false;
    this.on = true;
    this.lost = 99; this.label = ''; this.cand = ''; this.stableN = 0; this.skel = null;
    document.getElementById('camTip').classList.remove('on');
    document.getElementById('camState').textContent = HAND_AI.state === 'ready' ? 'AI 骨架(局域网)' : '加载 AI 骨架…';
    document.getElementById('camBadge').textContent = '等待手机帧画面…';
    HAND_AI.ensure();
    this.fitOverlay();
    setTimeout(() => this.fitOverlay(), 80);
    clearInterval(this.relayPullTimer);
    this.relayPullTimer = setInterval(async () => {
      if (!this.on || !this.relayRoom || this.relayFetching || document.hidden) return;
      this.relayFetching = true;
      try {
        const res = await fetch('/api/frame?room=' + encodeURIComponent(this.relayRoom) + '&after=' + this.relaySeq, { cache: 'no-store' });
        if (res.status === 200) {
          const seq = parseInt(res.headers.get('X-Frame-Seq') || '0', 10);
          const blob = await res.blob();
          const bmp = await createImageBitmap(blob);
          if (this.relayCv.width !== bmp.width || this.relayCv.height !== bmp.height) {
            this.relayCv.width = bmp.width; this.relayCv.height = bmp.height;
          }
          this.relayCtx.drawImage(bmp, 0, 0);
          bmp.close();
          if (seq) this.relaySeq = seq;
          this.relayReady = true;
        }
      } catch (e) {}
      this.relayFetching = false;
    }, 45);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.step(), 36);
  },

  async start(facing) {
    this.isPhone = false;
    this.facing = facing || this.facing;
    const wrap = document.getElementById('camWrap');
    wrap.classList.add('on');
    document.getElementById('btnCam').classList.add('active');
    const state = document.getElementById('camState');
    const tip = document.getElementById('camTip');
    tip.classList.remove('on');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.fail('这个浏览器不支持摄像头，换 Chrome / Safari 试试');
      return;
    }
    state.textContent = '连接中…';
    HAND_AI.ensure();
    this.teardown();
    try {
      const st = await Promise.race([
        navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: this.facing,
            width: { ideal: 640 }, height: { ideal: 480 },
            frameRate: { ideal: 24, max: 30 },
          },
          audio: false,
        }),
        new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), 9000)),
      ]);
      this.stream = st;
      this.video.srcObject = st;
      this.video.muted = true;
      this.video.style.transform = this.facing === 'user' ? 'scaleX(-1)' : 'none';
      await this.video.play().catch(() => {});
      this.on = true;
      this.lost = 99; this.label = ''; this.cand = ''; this.stableN = 0; this.skel = null;
      this.fitOverlay();
      setTimeout(() => this.fitOverlay(), 60);
      state.textContent = HAND_AI.state === 'ready' ? 'AI 骨架识别中' : '加载 AI 骨架…';
      document.getElementById('camBadge').textContent = HAND_AI.state === 'ready' ? '把手放进画面…' : '正在加载 AI 手部骨架模型…';
      clearInterval(this.timer);
      this.timer = setInterval(() => this.step(), 38);
    } catch (e) {
      this.fail(this.msgOf(e));
    }
  },

  msgOf(e) {
    const n = (e && e.name) || '';
    if (n === 'NotAllowedError' || n === 'SecurityError') return '摄像头权限被拒绝 · 点地址栏的摄像头图标允许后重试';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return '没找到摄像头 · Mac mini 可点「📱 手机」连接手机镜头';
    if (n === 'NotReadableError') return '摄像头被别的程序占用了，关掉再试';
    if (n === 'TimeoutError') return '摄像头没有响应 · 看一下 系统设置 › 隐私与安全性 › 摄像头';
    if (location.protocol === 'file:') return '本地文件方式打开了，摄像头可能被拦；用局域网地址打开更稳';
    return '开镜头失败：' + (n || (e && e.message) || 'unknown');
  },

  fail(msg) {
    this.on = false;
    document.getElementById('camState').textContent = '未连接';
    const tip = document.getElementById('camTip');
    tip.textContent = msg;
    tip.classList.add('on');
    document.getElementById('camBadge').textContent = '未连接';
  },

  teardown() {
    clearInterval(this.timer); this.timer = null;
    clearInterval(this.relayPullTimer); this.relayPullTimer = null;
    this.relayRoom = '';
    this.relayReady = false;
    this.busy = false;
    if (this.stream) {
      if (!this.isPhone) this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.onloadedmetadata = null;
      this.video.oncanplay = null;
      this.video.srcObject = null;
    }
  },

  stop(hide) {
    if (this.fakeTimer) { clearInterval(this.fakeTimer); this.fakeTimer = null; }
    if (this.fakeCv) {
      try { this.fakeCv.getContext('2d').clearRect(0, 0, this.fakeCv.width, this.fakeCv.height); } catch (e) {}
      this.fakeCv = null;
    }
    this.teardown();
    this.on = false;
    this.isPhone = false;
    this.label = ''; this.hold = false; this.skel = null; this.endDraw();
    this.octx && this.octx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    document.getElementById('camState').textContent = '未开启';
    document.getElementById('camBadge').textContent = '等待手势…';
    document.getElementById('btnCam').classList.remove('active');
    if (hide) document.getElementById('camWrap').classList.remove('on');
  },

  badge(txt) {
    if (txt === this.tipText) return;
    this.tipText = txt;
    const b = document.getElementById('camBadge');
    if (b) b.textContent = txt;
  },

  step() {
    if (!this.on || document.hidden || this.busy) return;
    this.busy = true;
    try {
      const W = this.W, H = this.H;
      let r = null;

      if (this.fakeCv) {
        this.cx.drawImage(this.fakeCv, 0, 0, W, H);
        const img = this.cx.getImageData(0, 0, W, H);
        r = analyzeFrame(img.data, W, H);
      } else {
        const useRelay = !!this.relayRoom;
        const src = useRelay ? this.relayCv : this.video;
        const vw = useRelay ? (src ? src.width : 0) : (src ? src.videoWidth : 0);
        const vh = useRelay ? (src ? src.height : 0) : (src ? src.videoHeight : 0);
        if (useRelay ? (!this.relayReady || !vw || !vh) : (!src || src.readyState < 2 || !vw || !vh)) {
          this.badge('等待手机视频帧…');
          return;
        }
        if (!useRelay && src.paused) src.play().catch(() => {});

        // 优先使用 MediaPipe 神经网络 21 点手部骨架识别（兼容 WebRTC 视频与局域网帧中继画布）
        if (HAND_AI.state === 'ready' && HAND_AI.landmarker) {
          let ts = Math.round(performance.now());
          if (ts <= HAND_AI.lastTs) ts = HAND_AI.lastTs + 1;
          HAND_AI.lastTs = ts;
          const res = HAND_AI.landmarker.detectForVideo(src, ts);
          const hands = res && res.landmarks;
          if (hands && hands.length > 0 && hands[0].length === 21) {
            const ow = this.overlay.clientWidth || 260, oh = this.overlay.clientHeight || 195;
            r = classifyMediaPipeHand(hands[0], vw, vh, ow, oh, this.facing === 'user');
          } else {
            r = { n: 0, label: '', fingers: 0, prom: 0, areaR: 0, cx: 0, cy: 0, tip: null, lm: null, ext: [0, 0, 0, 0, 0], ai: true };
          }
        } else {
          const targetAR = W / H, videoAR = vw / vh;
          let sx = 0, sy = 0, sw = vw, sh = vh;
          if (videoAR > targetAR) { sw = vh * targetAR; sx = (vw - sw) * 0.5; }
          else { sh = vw / targetAR; sy = (vh - sh) * 0.5; }
          if (this.facing === 'user') this.cx.setTransform(-1, 0, 0, 1, W, 0);
          else this.cx.setTransform(1, 0, 0, 1, 0, 0);
          this.cx.drawImage(src, sx, sy, sw, sh, 0, 0, W, H);
          this.cx.setTransform(1, 0, 0, 1, 0, 0);
          const img = this.cx.getImageData(0, 0, W, H);
          r = analyzeFrame(img.data, W, H);
        }
      }

      if (!this.logged) { this.logged = true; console.log('[gest] first frame', r.ai ? 'AI' : 'JS', 'n', r.n, 'fingers', r.fingers); }
      this.last = r;
      this.feed(r);
      this.paintOverlay(r);
      this.countFps();
    } catch (e) {
      console.warn('[gest] step error:', e);
    } finally {
      this.busy = false;
    }
  },

  countFps() {
    const now = performance.now();
    this.frames++;
    if (!this.fpsT) this.fpsT = now;
    if (now - this.fpsT > 1000) {
      this.fps = Math.round(this.frames * 1000 / (now - this.fpsT));
      this.frames = 0; this.fpsT = now;
      const st = document.getElementById('camState');
      if (st && this.on) {
        const tag = HAND_AI.state === 'ready' ? 'AI 骨架' : (HAND_AI.state === 'loading' ? '加载 AI…' : '基础骨架');
        st.textContent = tag + ' · ' + this.fps + 'fps';
      }
    }
  },

  // 整体路径整理：裁剪起笔抖动 + 自动回滚收拳时食指下弯的尾段 + 3轮高斯平滑
  buildCleanTrail(rawPts, curlCutMs = 0) {
    if (!rawPts || rawPts.length < 6) return [];
    const trimStart = rawPts.length > 14 ? 2 : 1;
    const minKeep = Math.max(8, Math.floor(rawPts.length * 0.62));
    let endIdx = rawPts.length;
    // 1) 回滚收拳前最后 curlCutMs 毫秒内录到的食指下弯过渡点
    if (curlCutMs > 0 && rawPts.length > minKeep) {
      const lastT = rawPts[rawPts.length - 1].t || 0;
      while (endIdx > minKeep && (lastT - (rawPts[endIdx - 1].t || 0)) < curlCutMs) {
        endIdx--;
      }
    }
    // 2) 剔除末尾食指已明显开始弯曲的点（idxS 跌破峰值 84% 或指节余弦 < 0.50）
    const peakS = this.drawPeakIdxS || 0;
    while (endIdx > minKeep) {
      const pt = rawPts[endIdx - 1];
      const bending = (peakS > 0 && typeof pt.idxS === 'number' && pt.idxS < peakS * 0.84)
        || (typeof pt.idxC === 'number' && pt.idxC < 0.50);
      if (bending) endIdx--; else break;
    }
    // 3) 常规收尾去 2 个过渡点
    if (endIdx - trimStart > 14 && curlCutMs === 0) endIdx -= 2;
    let pts = rawPts.slice(trimStart, Math.max(trimStart + 6, endIdx)).map((p) => ({ x: p.x, y: p.y }));
    if (pts.length < 6) pts = rawPts.map((p) => ({ x: p.x, y: p.y }));
    for (let pass = 0; pass < 3; pass++) {
      const next = pts.map((p) => ({ x: p.x, y: p.y }));
      for (let i = 1; i < pts.length - 1; i++) {
        next[i].x = pts[i - 1].x * 0.25 + pts[i].x * 0.5 + pts[i + 1].x * 0.25;
        next[i].y = pts[i - 1].y * 0.25 + pts[i].y * 0.5 + pts[i + 1].y * 0.25;
      }
      pts = next;
    }
    return pts;
  },

  refreshTrailPreview(curlCutMs = 0) {
    if (!this.rawTrail || this.rawTrail.length < 8) {
      this.cleanTrail = null;
      this.previewRes = null;
      return;
    }
    const clean = this.buildCleanTrail(this.rawTrail, curlCutMs);
    this.cleanTrail = clean;
    const scaled = clean.map((p) => ({ x: p.x * 260, y: p.y * 195 }));
    this.previewRes = classifyStroke(scaled);
  },

  feed(r) {
    const now = performance.now();
    const dt = Math.min(0.25, Math.max(0.016, (now - (this.lastT || now)) / 1000));
    this.lastT = now;
    if (this.fistCd > 0) this.fistCd -= dt;
    if (this.drawCd > 0) this.drawCd -= dt;
    if (this.viewCd > 0) this.viewCd -= dt;

    if (!r || r.n < 65 || !r.lm) {
      this.lost++;
      if (this.drawing && this.lost > 65) {
        this.cancelDraw();
        this.badge('手离开画面较久 · 已取消当前路径');
      }
      if (this.lost > 8) {
        this.label = ''; this.cand = ''; this.stableN = 0; this.hold = false; this.skel = null;
        this.pointHold = 0; this.confirmHold = 0; this.cancelHold = 0; this.scissorsHold = 0; this.prevPinchDist = null;
        if (!this.drawing) {
          this.badge(HAND_AI.state === 'loading' ? '正在加载 AI 手部骨架模型…' : '伸出手即可识别（已隐藏真人画面）');
        }
      }
      return;
    }

    // 21 点骨架高响应平滑（降低延迟，食指尖几乎零滞后跟随）
    if (!this.skel || this.lost > 4) {
      this.skel = r.lm.map((pt) => ({ x: pt.x, y: pt.y }));
      this.tx = r.lm[8].x; this.ty = r.lm[8].y;
    } else {
      const a = r.ai ? 0.78 : 0.60;
      for (let i = 0; i < 21; i++) {
        this.skel[i].x += (r.lm[i].x - this.skel[i].x) * a;
        this.skel[i].y += (r.lm[i].y - this.skel[i].y) * a;
      }
    }
    this.lost = 0;
    this.areaR = r.areaR;
    this.hpx = this.hx; this.hpy = this.hy;
    this.hx += (r.cx - this.hx) * 0.52;
    this.hy += (r.cy - this.hy) * 0.52;
    this.curPinchDist = typeof r.pinchDist === 'number' ? r.pinchDist : null;

    // 食指尖高速追踪（0.84 响应系数，大幅消除拖尾延迟）
    this.tx += (this.skel[8].x - this.tx) * 0.84;
    this.ty += (this.skel[8].y - this.ty) * 0.84;

    if (r.label === this.cand) this.stableN++; else { this.cand = r.label; this.stableN = 0; }
    // 剪刀手 2 帧即生效，其他手势 3 帧防抖
    const needFrames = r.label === 'scissors' ? 2 : 3;
    if (this.stableN >= needFrames) this.label = r.label;
    this.fingers = r.fingers; this.prom = r.prom;
    this.hold = true;

    if (!r.ai && this.areaR > 0.62) { this.badge('离镜头太近 · 请稍微往后收一点'); return; }
    if (this.drawMode) { this.drawModeTick(dt); return; }
    this.act(dt);
  },

  handleDrawingSession(dt, L) {
    // 若刚误起笔（点数 < 14）且用户立刻摆出剪刀手 ✌，自动取消误起笔并切视角！
    const ptCount = this.rawTrail ? this.rawTrail.length : 0;
    if (L === 'scissors' && ptCount < 14 && !this.drawMode) {
      this.cancelDraw();
      this.act(dt);
      return;
    }

    this.drawIdleBuf = (this.drawIdleBuf || 0) + dt;
    this.scissorsHold = 0;
    this.prevPinchDist = null;

    // 实时检测“食指开始下弯收拳”或当前原始帧已离开单食指：立刻冻结落笔，绝不录进向下收拳的尾钩！
    const r = this.last;
    const rawIsPoint = !!(r && r.label === 'point');
    const idxS = (r && typeof r.idxStraight === 'number') ? r.idxStraight : 1;
    const idxC = (r && typeof r.idxCos === 'number') ? r.idxCos : 1;
    const isCurling = this.drawPeakIdxS > 0 && (idxS < this.drawPeakIdxS * 0.80 || idxC < 0.48);

    if ((!rawIsPoint || isCurling) && ptCount >= 8) {
      if (!this.fistCurlFrozen) {
        this.fistCurlFrozen = true;
        // 若尚未停笔锁定，说明用户是边画边直接收拳：立刻回滚最后 280ms 下弯尾段并锁定预览
        if (!this.trailLocked) {
          this.trailDirty = false;
          this.refreshTrailPreview(280);
          this.trailLocked = true;
        }
      }
    }

    // 停笔超过 0.24 秒：锁定当前完整平滑轨迹与形状预览，后续收拳绝不再污染形状
    if (this.drawIdleBuf >= 0.24 && ptCount >= 8 && this.trailDirty && !this.trailLocked) {
      this.trailDirty = false;
      this.refreshTrailPreview(0);
      this.trailLocked = true;
    }

    if (L === 'fist') {
      this.cancelHold = 0;
      if (ptCount < 10) {
        this.confirmHold = 0;
        this.badge('☝ 路径太短 · 请继续用食指画完整形状');
        return;
      }
      if (!this.trailLocked) {
        this.trailDirty = false;
        this.refreshTrailPreview(280);
        this.trailLocked = true;
      }
      const pName = this.previewRes ? SHAPE_LABEL[this.previewRes.type] : null;
      this.confirmHold = (this.confirmHold || 0) + dt;
      const pct = Math.min(100, Math.round((this.confirmHold / 1.0) * 100));
      this.badge(pName
        ? `✊ 已锁定「${pName}」· 保持握拳挂树 ${pct}%`
        : `✊ 未认出形状 · 张掌重画或伸食指补画 (${pct}%)`);
      if (this.confirmHold >= 1.0) {
        this.confirmHold = 0;
        this.drawIdleBuf = 0;
        this.drawCd = 0.85;
        this.endDraw();
      }
      return;
    }
    if (L === 'palm' && this.fingers >= 4) {
      this.confirmHold = 0;
      this.cancelHold = (this.cancelHold || 0) + dt;
      const pct = Math.min(100, Math.round((this.cancelHold / 0.65) * 100));
      this.badge('✋ 保持张掌清空重画… ' + pct + '%');
      if (this.cancelHold >= 0.65) {
        this.cancelHold = 0;
        this.drawIdleBuf = 0;
        this.drawCd = 0.55;
        this.cancelDraw();
        this.badge('已清空当前路径');
      }
      return;
    }
    this.confirmHold = Math.max(0, (this.confirmHold || 0) - dt * 2.8);
    this.cancelHold = Math.max(0, (this.cancelHold || 0) - dt * 2.8);

    // 只有原始帧确实是“完全伸直的单食指”才继续记录路径；一旦开始弯指收拳立刻停笔保护
    if (rawIsPoint && !isCurling && (L === 'point' || this.drawMode)) {
      // 若已停笔锁定，只有明显重新移动食指（>0.028）才解锁补画，防止微抖破坏锁定预览
      if (this.trailLocked) {
        const moved = this.lastPt ? Math.hypot(this.tx - this.lastPt.x, this.ty - this.lastPt.y) : 1;
        if (moved > 0.028) {
          this.trailLocked = false;
          this.fistCurlFrozen = false;
          this.drawTick();
        }
      } else {
        this.fistCurlFrozen = false;
        this.drawTick();
      }
      const pName = this.previewRes ? `（已锁定：${SHAPE_LABEL[this.previewRes.type]}）` : '';
      this.badge(this.trailLocked
        ? `✨ ${pName || '轨迹已锁定'} · 握拳挂树 / 张掌重画`
        : '☝ 捕捉路径中' + pName + ' · 画完停顿或直接握拳');
    } else {
      const pName = this.previewRes ? `已锁定「${SHAPE_LABEL[this.previewRes.type]}」· ` : '';
      this.badge('🔒 ' + pName + '收拳保护中 · 握拳挂树 / 张掌重画');
    }
  },

  drawModeTick(dt) {
    const L = this.label || this.cand;
    if (this.drawing) {
      this.handleDrawingSession(dt, L);
      return;
    }
    if (this.drawCd > 0) { this.badge('松开手即可开始下一笔…'); return; }
    if (L === 'point') {
      this.pointHold = (this.pointHold || 0) + dt;
      if (this.pointHold >= 0.24) {
        this.pointHold = 0;
        this.drawTick();
        this.badge('☝ 捕捉路径中 · 画完握拳确认');
      } else {
        this.badge('☝ 准备捕捉路径…');
      }
    } else {
      this.pointHold = 0;
      this.badge('☝ 伸出食指捕捉路径 · 握拳确认挂树');
    }
  },

  act(dt) {
    const L = this.label || this.cand;
    if (this.drawing) {
      this.handleDrawingSession(dt, L);
      return;
    }
    this.confirmHold = 0;
    this.cancelHold = 0;

    // 1. 优先响应 ✌ 剪刀手（切换视角画面），防止被食指画画抢占
    if (L === 'scissors') {
      this.pointHold = 0;
      this.prevPinchDist = null;
      if (this.viewCd > 0) {
        this.badge('✌ 已切换视角 · 稍候可再次切换');
        return;
      }
      this.scissorsHold = (this.scissorsHold || 0) + dt;
      const pct = Math.min(100, Math.round((this.scissorsHold / 0.40) * 100));
      this.badge('✌ 剪刀手切换画面… ' + pct + '%');
      if (this.scissorsHold >= 0.40) {
        this.scissorsHold = 0;
        this.viewCd = 1.35;
        const name = (typeof cycleViewPreset === 'function') ? cycleViewPreset() : '';
        if (name && window.__padApi) window.__padApi.toast('✌ 切换视角：' + name, true);
        this.badge('✌ 已切换至：' + (name || '下一视角'));
      }
      return;
    }
    this.scissorsHold = Math.max(0, (this.scissorsHold || 0) - dt * 3);

    // 2. 🤏 拇指+食指拉开/合并缩放
    if (L === 'zoom') {
      this.pointHold = 0;
      const d = this.curPinchDist;
      if (d != null) {
        if (this.prevPinchDist != null) {
          const dp = d - this.prevPinchDist;
          if (Math.abs(dp) > 0.008) {
            setZoom(THREE.MathUtils.clamp(-dp * 9.0, -0.65, 0.65));
          }
        }
        this.prevPinchDist = this.prevPinchDist == null ? d : (this.prevPinchDist * 0.55 + d * 0.45);
      }
      this.badge('🤏 拇指+食指拉开拉近 / 合并拉远');
      return;
    }
    this.prevPinchDist = null;

    // 3. ☝ 仅伸出食指保持 0.42s 蓄力起笔（避免举起剪刀手途中误入画画）
    if (L === 'point') {
      if (this.drawCd > 0) { this.badge('☝ 稍等片刻即可画下一笔…'); return; }
      this.pointHold = (this.pointHold || 0) + dt;
      const pct = Math.min(100, Math.round((this.pointHold / 0.42) * 100));
      if (this.pointHold >= 0.42) {
        this.pointHold = 0;
        this.drawTick();
        this.badge('☝ 捕捉路径中 · 画完握拳确认');
      } else {
        this.badge('☝ 食指蓄力起笔… ' + pct + '%');
      }
      return;
    }
    this.pointHold = 0;

    // 4. ✋ 张开手掌左右移动转树
    if (L === 'palm') {
      const dx = this.hx - 0.5;
      if (Math.abs(dx) > 0.075) {
        const s = (Math.abs(dx) - 0.075) * Math.sign(dx);
        orbit.yaw -= s * 3.1 * dt;
      }
      this.badge('✋ 张开手掌 · 左右移动转树');
      this.hold = true;
      return;
    }
    if (L === 'fist') {
      this.badge('✊ 握拳待机 · 伸食指蓄力可画挂饰');
      return;
    }
  },

  drawTick() {
    // 纯路径捕捉模式：带时间戳与食指伸直度记录到 rawTrail，收拳下弯时可精准回滚剔除尾钩
    const nx = Math.max(0.03, Math.min(0.97, this.tx));
    const ny = Math.max(0.03, Math.min(0.97, this.ty));
    const now = performance.now();
    const r = this.last;
    const idxS = (r && typeof r.idxStraight === 'number') ? r.idxStraight : 1;
    const idxC = (r && typeof r.idxCos === 'number') ? r.idxCos : 1;
    if (!this.drawing) {
      this.drawing = true;
      this.confirmHold = 0;
      this.cancelHold = 0;
      this.drawIdleBuf = 0;
      this.trailLocked = false;
      this.fistCurlFrozen = false;
      this.drawPeakIdxS = idxS;
      this.rawTrail = [{ x: nx, y: ny, t: now, idxS, idxC }];
      this.cleanTrail = null;
      this.previewRes = null;
      this.trailDirty = true;
      this.lastPt = { x: nx, y: ny };
      return;
    }
    if (idxS > (this.drawPeakIdxS || 0)) this.drawPeakIdxS = idxS;
    else this.drawPeakIdxS = (this.drawPeakIdxS || idxS) * 0.96 + idxS * 0.04;
    if (Math.hypot(nx - this.lastPt.x, ny - this.lastPt.y) < 0.011) return;
    this.drawIdleBuf = 0;
    this.lastPt = { x: nx, y: ny };
    this.rawTrail.push({ x: nx, y: ny, t: now, idxS, idxC });
    this.trailDirty = true;
  },

  endDraw() {
    if (!this.drawing) return;
    if (!this.trailLocked) this.refreshTrailPreview(280);
    const res = this.previewRes;
    this.drawing = false;
    this.drawFrom = null;
    this.confirmHold = 0;
    this.cancelHold = 0;
    this.drawIdleBuf = 0;
    this.trailLocked = false;
    this.fistCurlFrozen = false;
    this.drawPeakIdxS = 0;
    this.rawTrail = null;
    this.cleanTrail = null;
    this.previewRes = null;
    this.trailDirty = false;
    const api = window.__padApi;
    if (!res) {
      if (api) api.toast('没认出来：画圆 / 方 / 六边形 / ∞ / J拐杖 / ▽冰晶', false);
      this.badge('未认出形状 · 请重新绘制');
      return;
    }
    spawnOrnament(res.type, null);
    if (api) api.toast('识别：' + SHAPE_LABEL[res.type] + '　挂上去…', true);
    Audio2.sfxRecognize && Audio2.sfxRecognize();
    this.badge('✨ 已挂上：' + SHAPE_LABEL[res.type]);
  },

  cancelDraw() {
    if (!this.drawing) return;
    this.drawing = false;
    this.drawFrom = null;
    this.confirmHold = 0;
    this.cancelHold = 0;
    this.drawIdleBuf = 0;
    this.trailLocked = false;
    this.fistCurlFrozen = false;
    this.drawPeakIdxS = 0;
    this.rawTrail = null;
    this.cleanTrail = null;
    this.previewRes = null;
    this.trailDirty = false;
    if (window.__padApi && window.__padApi.cancel) window.__padApi.cancel();
  },

  paintOverlay(r) {
    const c = this.octx;
    if (!c) return;
    if (!this.overlay.width) this.fitOverlay();
    const w = this.overlay.clientWidth, h = this.overlay.clientHeight;
    c.clearRect(0, 0, w, h);

    // 暗夜手部雷达底纹（完全隐藏摄像头真人画面，只呈现手部骨架与笔迹）
    c.save();
    c.strokeStyle = 'rgba(150,185,235,0.08)';
    c.lineWidth = 1;
    const step = 28;
    for (let gx = step; gx < w; gx += step) {
      c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, h); c.stroke();
    }
    for (let gy = step; gy < h; gy += step) {
      c.beginPath(); c.moveTo(0, gy); c.lineTo(w, gy); c.stroke();
    }
    c.strokeStyle = 'rgba(240,207,146,0.14)';
    c.beginPath();
    c.moveTo(w * 0.5 - 8, h * 0.5); c.lineTo(w * 0.5 + 8, h * 0.5);
    c.moveTo(w * 0.5, h * 0.5 - 8); c.lineTo(w * 0.5, h * 0.5 + 8);
    c.stroke();
    c.restore();

    if (this.fakeCv) {
      try { c.drawImage(this.fakeCv, 0, 0, w, h); } catch (e) {}
    }

    // 1) 实时捕捉中的原始路径（柔和青色虚线）；2) 整理完成的完整平滑轨迹（璀璨金色实线）
    if (this.rawTrail && this.rawTrail.length > 1) {
      c.save();
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.strokeStyle = 'rgba(124,232,255,0.52)';
      c.lineWidth = 2.0;
      c.setLineDash([4, 4]);
      c.beginPath();
      for (let i = 0; i < this.rawTrail.length; i++) {
        const px = this.rawTrail[i].x * w, py = this.rawTrail[i].y * h;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
      c.setLineDash([]);
      c.restore();
    }
    if (this.cleanTrail && this.cleanTrail.length > 1) {
      c.save();
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.strokeStyle = '#ffd9a0'; c.lineWidth = 3.8;
      c.shadowColor = '#ffd9a0'; c.shadowBlur = 14;
      c.beginPath();
      for (let i = 0; i < this.cleanTrail.length; i++) {
        const px = this.cleanTrail[i].x * w, py = this.cleanTrail[i].y * h;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
      c.restore();
    }

    const lm = this.skel;
    if (!r || r.n < 65 || !lm) return;

    // 1. 绘制手掌多边形（腕 0 -> 食指根 5 -> 中指根 9 -> 无名指根 13 -> 小指根 17）
    const palmIdx = [0, 5, 9, 13, 17];
    c.save();
    c.beginPath();
    for (let i = 0; i < palmIdx.length; i++) {
      const p = lm[palmIdx[i]];
      if (i === 0) c.moveTo(p.x * w, p.y * h); else c.lineTo(p.x * w, p.y * h);
    }
    c.closePath();
    c.fillStyle = 'rgba(240,207,146,0.16)';
    c.fill();
    c.strokeStyle = 'rgba(240,207,146,0.68)';
    c.lineWidth = 1.6;
    c.stroke();

    // 2. 绘制 5 根手指的 21 关节骨架连线
    const chains = [
      { idx: [0, 1, 2, 3, 4], col: '#ffd98a' },   // 拇指
      { idx: [0, 5, 6, 7, 8], col: '#7ce8ff' },   // 食指
      { idx: [0, 9, 10, 11, 12], col: '#72f2b4' },// 中指
      { idx: [0, 13, 14, 15, 16], col: '#c8a6ff' },// 无名指
      { idx: [0, 17, 18, 19, 20], col: '#ff9eb5' },// 小指
    ];
    const ext = r.ext || [0, 0, 0, 0, 0];
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let f = 0; f < 5; f++) {
      const ch = chains[f];
      const isUp = !!ext[f];
      c.strokeStyle = isUp ? ch.col : 'rgba(200,215,240,0.34)';
      c.lineWidth = isUp ? 2.6 : 1.5;
      c.shadowColor = isUp ? ch.col : 'transparent';
      c.shadowBlur = isUp ? 8 : 0;
      c.beginPath();
      for (let k = 0; k < ch.idx.length; k++) {
        const pt = lm[ch.idx[k]];
        if (k === 0) c.moveTo(pt.x * w, pt.y * h); else c.lineTo(pt.x * w, pt.y * h);
      }
      c.stroke();
    }
    c.shadowBlur = 0;

    // 3. 绘制 21 个关节点
    for (let i = 0; i < 21; i++) {
      const pt = lm[i];
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      const fi = i === 0 ? -1 : ((i - 1) / 4) | 0;
      const isUp = fi >= 0 && !!ext[fi];
      const rad = isTip ? (isUp ? 4.4 : 2.6) : (i === 0 ? 3.8 : 2.4);
      c.beginPath();
      c.arc(pt.x * w, pt.y * h, rad, 0, Math.PI * 2);
      c.fillStyle = isTip && isUp ? '#ffffff' : (fi >= 0 && isUp ? chains[fi].col : 'rgba(220,232,250,0.55)');
      c.fill();
      if (isTip && isUp) {
        c.strokeStyle = chains[fi].col;
        c.lineWidth = 1.6;
        c.stroke();
      }
    }

    // 4. 拇指+食指缩放弹性连线 / 食指画笔光标 / 蓄力进度环（起笔、握拳确认、张掌取消、剪刀手切视角）
    const curL = this.label || this.cand;
    if (!this.drawing && curL === 'zoom' && lm[4] && lm[8]) {
      const x1 = lm[4].x * w, y1 = lm[4].y * h, x2 = lm[8].x * w, y2 = lm[8].y * h;
      c.beginPath();
      c.setLineDash([4, 3]);
      c.moveTo(x1, y1); c.lineTo(x2, y2);
      c.strokeStyle = '#ffd98a';
      c.lineWidth = 2.4;
      c.stroke();
      c.setLineDash([]);
    }
    if (this.drawing && lm[8]) {
      const bx = lm[8].x * w, by = lm[8].y * h;
      c.beginPath();
      c.arc(bx, by, 7.5, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(124,232,255,0.92)';
      c.lineWidth = 2;
      c.stroke();
    }
    if (!this.drawing && this.pointHold > 0.06 && lm[8]) {
      const prog = Math.min(1, this.pointHold / 0.42);
      c.beginPath();
      c.arc(lm[8].x * w, lm[8].y * h, 14, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
      c.strokeStyle = '#7ce8ff';
      c.lineWidth = 2.8;
      c.stroke();
    }
    if (this.confirmHold > 0.04 || this.cancelHold > 0.04 || this.scissorsHold > 0.04) {
      let prog = 0, col = '#ffd98a';
      if (this.confirmHold >= this.cancelHold && this.confirmHold >= this.scissorsHold) {
        prog = Math.min(1, this.confirmHold / 1.05); col = '#ffd98a';
      } else if (this.cancelHold >= this.scissorsHold) {
        prog = Math.min(1, this.cancelHold / 0.65); col = '#7ce8ff';
      } else {
        prog = Math.min(1, this.scissorsHold / 0.40); col = '#72f2b4';
      }
      const px = r.cx * w, py = r.cy * h, rad = 25;
      c.beginPath();
      c.arc(px, py, rad, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(255,255,255,0.16)';
      c.lineWidth = 3.5;
      c.stroke();
      c.beginPath();
      c.arc(px, py, rad, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
      c.strokeStyle = col;
      c.lineWidth = 3.8;
      c.stroke();
    }
    c.restore();
  },

  /* 合成手画面：既是自检，也可以当演示 */
  paintHand(c, cx, cy, rot, sc, fingers) {
    const F = [
      { bx: -11, by: 0, ang: -1.05, len: 13, r: 3.5 },
      { bx: -6.5, by: -11, ang: -0.26, len: 18, r: 3.0 },
      { bx: 0, by: -12.5, ang: -0.02, len: 20, r: 3.1 },
      { bx: 6.5, by: -11, ang: 0.22, len: 18, r: 3.0 },
      { bx: 11.5, by: -6, ang: 0.55, len: 13, r: 2.9 },
    ];
    const sets = { 0: [], 1: [1], 2: [1, 2], 3: [1, 2, 3], 4: [1, 2, 3, 4], 5: [0, 1, 2, 3, 4] };
    const ext = new Set(sets[fingers] || []);
    c.save();
    c.translate(cx, cy); c.rotate(rot); c.scale(sc, sc);
    c.fillStyle = '#e8b795';
    c.beginPath(); c.ellipse(0, 3, 11.5, 13.5, 0, 0, Math.PI * 2); c.fill();
    c.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const f = F[i];
      const on = ext.has(i);
      const len = on ? f.len : 2.6;
      const bx = on ? f.bx : f.bx * 0.72, by = on ? f.by : f.by * 0.72;
      c.strokeStyle = '#e8b795'; c.lineWidth = (on ? f.r : f.r * 0.95) * 2;
      c.beginPath(); c.moveTo(bx, by);
      c.lineTo(bx + Math.cos(f.ang) * len, by + Math.sin(f.ang) * len);
      c.stroke();
    }
    c.restore();
  },

  async startFake(kind, forceDraw, stopAfter, maxFrames) {
    this.fakeStop = !!stopAfter; this.fakeN = 0; this.fakeMax = maxFrames | 0;
    document.getElementById('camWrap').classList.add('on');
    document.getElementById('btnCam').classList.add('active');
    if (!this.fakeCv) {
      this.fakeCv = document.createElement('canvas');
      this.fakeCv.width = 320; this.fakeCv.height = 240;
      this.fakeCtx = this.fakeCv.getContext('2d');
    }
    this.kind = kind;
    this.on = true;
    document.getElementById('camState').textContent = '合成手骨架 · ' + kind;
    this.fitOverlay();
    setTimeout(() => this.fitOverlay(), 60);
    if (forceDraw && this.setMode) this.setMode(true);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.step(), 70);
    const loop = () => {
      const t = performance.now() / 1000;
      const c = this.fakeCtx, cv = this.fakeCv;
      c.fillStyle = '#0b1930'; c.fillRect(0, 0, cv.width, cv.height);
      c.fillStyle = 'rgba(40,70,110,.45)'; c.fillRect(0, 96, cv.width, 44);
      let cx = cv.width / 2 + Math.sin(t * 0.6) * 26, cy = 150 + Math.sin(t * 0.9) * 6;
      if (kind === 'circle') {
        cx = cv.width / 2 + Math.cos(t * 0.9) * 34;
        cy = 140 + Math.sin(t * 0.9) * 26;
      }
      this.paintHand(c, cx, cy, Math.sin(t * 0.4) * 0.2, 3.1, kind === 'circle' ? 1 : kind);
      if (this.fakeStop && ++this.fakeN >= (this.fakeMax || 70)) {
        clearInterval(this.fakeTimer); this.fakeTimer = null;
        clearInterval(this.timer); this.timer = null;
      }
    };
    loop();
    clearInterval(this.fakeTimer);
    this.fakeTimer = setInterval(loop, 50);
    console.log('[gest] fake hand', kind, forceDraw ? 'draw' : '');
  },

  /* 无摄像头时自检手势动作链路 */
  simulate(l) {
    const api = window.__padApi;
    if (l === 'fist') {
      spawnOrnament('gift', null);
      if (api) api.toast('模拟握拳 → 礼盒', true);
    } else if (l === 'palm') {
      orbit.yaw -= 0.75;
    } else if (l === 'pinch') {
      setZoom(-1.6);
    } else if (l === 'point') {
      if (!api) return;
      const w = api.w(), h = api.h();
      api.begin(w * 0.5 + 30, h * 0.5);
      for (let i = 1; i <= 44; i++) {
        const a = (i / 44) * Math.PI * 2;
        api.move(w * 0.5 + 30 + Math.cos(a) * 30, h * 0.5 + Math.sin(a) * 27);
      }
      api.end();
    }
  },
};

/* ---- 合成手自检：不同指头数 / 旋转 / 缩放的识别率 ---- */
function gestSelfTest() {
  const W = GEST.W, H = GEST.H;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true });
  const K = W / 96;
  const F = [
    { bx: -11, by: 0, ang: -1.05, len: 13, r: 3.5 },
    { bx: -6.5, by: -11, ang: -0.26, len: 18, r: 3.0 },
    { bx: 0, by: -12.5, ang: -0.02, len: 20, r: 3.1 },
    { bx: 6.5, by: -11, ang: 0.22, len: 18, r: 3.0 },
    { bx: 11.5, by: -6, ang: 0.55, len: 13, r: 2.9 },
  ];
  const sets = { 0: [], 1: [1], 2: [1, 2], 3: [1, 2, 3], 4: [1, 2, 3, 4], 5: [0, 1, 2, 3, 4] };
  const want = (f) => (f === 0 ? 'fist' : f === 2 ? 'pinch' : 'palm');
  const rows = [];
  for (const k in sets) {
    for (const rot of [0, 0.8, -0.6, 2.4]) {
      for (const sc of [1, 0.72]) {
        c.fillStyle = '#0b1930'; c.fillRect(0, 0, W, H);
        c.save();
        c.translate(W / 2, H / 2 + 4); c.rotate(rot); c.scale(sc * K, sc * K);
        c.fillStyle = '#e3b391';
        c.beginPath(); c.ellipse(0, 3, 11.5, 13.5, 0, 0, Math.PI * 2); c.fill();
        c.lineCap = 'round';
        const ext = new Set(sets[k]);
        for (let i = 0; i < 5; i++) {
          const f = F[i];
          const on = ext.has(i);
          const len = on ? f.len : 2.6;
          const bx = on ? f.bx : f.bx * 0.72, by = on ? f.by : f.by * 0.72;
          c.strokeStyle = '#e3b391'; c.lineWidth = (on ? f.r : f.r * 0.95) * 2;
          c.beginPath(); c.moveTo(bx, by);
          c.lineTo(bx + Math.cos(f.ang) * len, by + Math.sin(f.ang) * len);
          c.stroke();
        }
        c.restore();
        const d = c.getImageData(0, 0, W, H).data;
        const r = analyzeFrame(d, W, H);
        rows.push({ want: +k, rot: rot.toFixed(1), sc, got: r.label, ok: r.label === want(+k), prom: +r.prom.toFixed(2) });
      }
    }
  }
  const hit = rows.filter((r) => r.ok).length;
  console.log('[gtest] accuracy', hit + '/' + rows.length);
  rows.filter((r) => !r.ok).forEach((r) => console.log('[gtest] miss want', r.want, 'rot', r.rot, 'sc', r.sc, '=>', r.got, 'prom', r.prom));
  GEST.selftestRows = rows;
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'd' && GEST.setMode) { GEST.setMode(!GEST.drawMode); document.getElementById('camWrap').classList.add('on'); }
  if (k === 'h') GEST.simulate('fist');
  if (k === '=' || k === '+') GEST.simulate('pinch');
});
window.__gest = GEST;
window.__analyze = analyzeFrame;

GEST.init();
if (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) GEST.facing = 'user';

  return GEST;
}
