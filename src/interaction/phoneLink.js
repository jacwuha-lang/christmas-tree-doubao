import { makeQrSvg } from '../utils/qr.js';

export function createPhoneLink({ getGest, onWish }) {
const PHONE_LINK = {
  room: '', pc: null, dc: null, bc: null, pollTimer: null, lastIdx: 0, connected: false,
  phoneUrl: '', phoneBaseUrl: '', hasServer: false, gotOffer: false,
  offerWatch: null, iceWatch: null, discWatch: null,
  activeSid: '', remoteReady: false, pendingIce: [], usingRelay: false,

  async ensurePhoneBase() {
    try {
      const res = await fetch('/api/info', { cache: 'no-store' });
      if (res.ok) {
        const info = await res.json();
        if (info && info.phone_base_url) {
          this.phoneBaseUrl = info.phone_base_url;
          this.hasServer = true;
          return this.phoneBaseUrl;
        }
      }
    } catch (e) {}
    this.hasServer = false;
    return '';
  },

  buildUrl() {
    if (!this.room) this.room = 'xmas-' + Math.random().toString(36).slice(2, 8);
    const base = this.phoneBaseUrl || location.href.split('?')[0].split('#')[0];
    this.phoneUrl = base + '?camonly=' + encodeURIComponent(this.room);
    return this.phoneUrl;
  },

  setStatus(txt, ok) {
    const st = document.getElementById('phoneStatus');
    if (st) { st.textContent = txt; st.classList.toggle('ok', !!ok); }
  },

  async sendSig(msg) {
    const payload = Object.assign({ from: 'host', sid: this.activeSid }, msg);
    if (this.bc) try { this.bc.postMessage(payload); } catch (e) {}
    try {
      await fetch('/api/signal?room=' + encodeURIComponent(this.room) + '&role=host', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (e) {}
  },

  async openCard() {
    const card = document.getElementById('phoneCard');
    if (card.classList.contains('on')) { card.classList.remove('on'); return; }
    card.classList.add('on');
    await this.refreshServer(true);
  },

  async refreshServer(first) {
    const base = await this.ensurePhoneBase();
    const hint = document.getElementById('phoneHint');
    const btn = document.getElementById('phoneCopy');
    if (!base) {
      this.stopSignalingOnly();
      const qr = document.getElementById('phoneQR');
      if (qr) qr.innerHTML = '<div class="qr-off"><b>这台设备没有连接服务</b><span>线上页面是纯静态的，手机摄像头需要经由本机服务打开本页</span></div>';
      this.setStatus('未连接：缺少本机局域网服务', false);
      if (hint) {
        hint.classList.add('on');
        hint.innerHTML = '① 在本项目目录双击 <b>启动手机镜头.command</b>（或终端执行 <code>python3 serve_cam.py</code>）<br>'
          + '② 电脑浏览器改用 <code>http://localhost:8080/christmas-tree-canvas.html</code> 打开本页<br>'
          + '③ 再点一次 <b>📱 手机</b> 扫码；手机首次打开需点「高级 → 继续前往」信任本机证书';
      }
      if (btn) { btn.textContent = '重新检测'; btn.dataset.mode = 'retry'; }
      return;
    }
    if (hint) { hint.classList.remove('on'); hint.innerHTML = ''; }
    if (btn) { btn.textContent = '复制连接链接'; btn.dataset.mode = ''; }
    const url = this.buildUrl();
    const qrBox = document.getElementById('phoneQR');
    if (qrBox) qrBox.innerHTML = makeQrSvg(url);
    if (this.connected) {
      this.setStatus('● 手机摄像头已连接（仅推流镜头）', true);
      return;
    }
    if (!this.pollTimer) this.startHost();
    else this.setStatus('等待手机扫码开启摄像头…', false);
    if (first) this.armWatchdog();
  },

  armWatchdog() {
    clearTimeout(this.offerWatch);
    clearTimeout(this.iceWatch);
    this.gotOffer = false;
    this.offerWatch = setTimeout(() => {
      if (!this.connected && !this.gotOffer) {
        this.setStatus('还没收到手机画面 · 确认手机已扫码并允许摄像头', false);
      }
    }, 15000);
  },

  showNeedServer() { this.refreshServer(true); },

  async startHost() {
    this.stopSignalingOnly();
    this.lastIdx = 0;
    this.setStatus(location.protocol === 'file:' ? '提示：需通过局域网 HTTP/HTTPS 地址打开后扫码' : '等待手机扫码开启摄像头…', false);
    if ('BroadcastChannel' in window) {
      this.bc = new BroadcastChannel('xmas_cam_' + this.room);
      this.bc.onmessage = (e) => { if (e.data && e.data.from === 'phone') this.handleSig(e.data); };
    }
    this.pollTimer = setInterval(async () => {
      try {
        const res = await fetch('/api/signal?room=' + encodeURIComponent(this.room) + '&role=host&since=' + this.lastIdx, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.messages)) {
          for (const m of data.messages) await this.handleSig(m);
          this.lastIdx = data.next || this.lastIdx;
        }
      } catch (e) {}
    }, 300);
  },

  async handleSig(msg) {
    if (!msg) return;
    if (msg.type === 'relay_start') {
      // 手机端自动切到局域网帧通道：直接接管，无需依赖 WebRTC ICE
      this.activeSid = msg.sid || this.activeSid;
      this.usingRelay = true;
      this.gotOffer = true;
      clearTimeout(this.offerWatch);
      clearTimeout(this.iceWatch);
      clearTimeout(this.discWatch);
      if (this.pc) { try { this.pc.close(); } catch (e) {} this.pc = null; }
      this.dc = null;
      this.onConnectedRelay(msg.facing || 'user');
      return;
    }
    if (msg.type === 'wish') {
      if (onWish) onWish(msg);
      return;
    }
    if (msg.type === 'facing' && this.usingRelay) {
      const v = document.getElementById('camVideo');
      if (v) v.style.transform = msg.facing === 'user' ? 'scaleX(-1)' : 'none';
      getGest().facing = msg.facing;
      return;
    }
    if (msg.type === 'offer' && msg.sdp) {
      this.activeSid = msg.sid || '';
      this.usingRelay = false;
      this.gotOffer = true;
      this.remoteReady = false;
      this.pendingIce = [];
      clearTimeout(this.offerWatch);
      clearTimeout(this.iceWatch);
      clearTimeout(this.discWatch);
      this.iceWatch = setTimeout(() => {
        if (!this.connected) this.setStatus('正在切换局域网通道接收手机画面…', false);
      }, 6000);
      if (this.pc) try { this.pc.close(); } catch (e) {}
      this.pc = new RTCPeerConnection({});
      this.pc.ondatachannel = (ev) => {
        this.dc = ev.channel;
        this.dc.onmessage = (e2) => {
          try {
            const d = JSON.parse(e2.data);
            if (d.type === 'wish') {
              if (onWish) onWish(d);
            } else if (d.type === 'facing') {
              const v = document.getElementById('camVideo');
              if (v) v.style.transform = d.facing === 'user' ? 'scaleX(-1)' : 'none';
              getGest().facing = d.facing;
            } else if (d.type === 'bye' && (!d.sid || d.sid === this.activeSid)) {
              this.disconnect();
            }
          } catch (err) {}
        };
      };
      this.pc.ontrack = (ev) => {
        const stream = (ev.streams && ev.streams[0]) || new MediaStream([ev.track]);
        this.onConnected(stream, msg.facing || 'user');
      };
      this.pc.onicecandidate = (e2) => {
        if (e2.candidate) this.sendSig({ type: 'candidate', candidate: e2.candidate });
      };
      this.pc.onconnectionstatechange = () => {
        if (!this.pc || this.usingRelay) return;
        const st = this.pc.connectionState;
        if (st === 'connected') {
          clearTimeout(this.discWatch);
        } else if (st === 'disconnected') {
          clearTimeout(this.discWatch);
          this.discWatch = setTimeout(() => {
            if (this.connected && !this.usingRelay && this.pc && this.pc.connectionState !== 'connected') {
              this.disconnect();
            }
          }, 4000);
        } else if (st === 'failed' || st === 'closed') {
          if (this.connected && !this.usingRelay) this.disconnect();
        }
      };
      await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      this.remoteReady = true;
      for (const c of this.pendingIce) {
        await this.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
      this.pendingIce = [];
      const ans = await this.pc.createAnswer();
      await this.pc.setLocalDescription(ans);
      await this.sendSig({ type: 'answer', sdp: this.pc.localDescription });
    } else if (msg.type === 'candidate' && msg.candidate) {
      if (this.pc && this.remoteReady) {
        await this.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
      } else {
        this.pendingIce.push(msg.candidate);
      }
    } else if (msg.type === 'bye') {
      if (this.connected && (!msg.sid || !this.activeSid || msg.sid === this.activeSid)) {
        this.disconnect();
      }
    }
  },

  _applyConnectedUI() {
    clearTimeout(this.offerWatch);
    clearTimeout(this.iceWatch);
    clearTimeout(this.discWatch);
    this.connected = true;
    document.getElementById('phoneCard').classList.remove('on');
    document.body.classList.add('phone-connected');
    const wrap = document.getElementById('camWrap');
    wrap.classList.add('on', 'phone-src');
    const title = document.getElementById('camTitle');
    if (title) title.innerHTML = '<i class="live-dot"></i>📱 手机镜头';
    const btnPhone = document.getElementById('btnPhone');
    if (btnPhone) { btnPhone.classList.add('active'); btnPhone.textContent = '📱 已连手机'; }
    const btnOff = document.getElementById('camOff');
    if (btnOff) btnOff.textContent = '断开手机';
  },

  onConnected(stream, facing) {
    this._applyConnectedUI();
    getGest().attachRemoteStream(stream, facing);
    if (window.__padApi) window.__padApi.toast('📱 手机摄像头已连接 · 手势窗口已停靠右侧', true);
  },

  onConnectedRelay(facing) {
    this._applyConnectedUI();
    getGest().attachRelay(this.room, facing);
    if (window.__padApi) window.__padApi.toast('📱 手机已通过局域网通道连接', true);
  },

  flipPhoneCam() {
    if (this.dc && this.dc.readyState === 'open') {
      this.dc.send(JSON.stringify({ type: 'flip' }));
    } else {
      this.sendSig({ type: 'flip' });
    }
  },

  stopSignalingOnly() {
    clearInterval(this.pollTimer); this.pollTimer = null;
    if (this.bc) { try { this.bc.close(); } catch (e) {} this.bc = null; }
  },

  disconnect() {
    clearTimeout(this.offerWatch);
    clearTimeout(this.iceWatch);
    clearTimeout(this.discWatch);
    const wasConn = this.connected;
    this.connected = false;
    this.usingRelay = false;
    try { if (this.dc && this.dc.readyState === 'open') this.dc.send(JSON.stringify({ type: 'bye', sid: this.activeSid })); } catch (e) {}
    this.sendSig({ type: 'bye' });
    this.stopSignalingOnly();
    if (this.pc) { try { this.pc.close(); } catch (e) {} this.pc = null; }
    this.dc = null;
    this.remoteReady = false;
    this.pendingIce = [];
    document.body.classList.remove('phone-connected');
    const wrap = document.getElementById('camWrap');
    wrap.classList.remove('phone-src');
    const title = document.getElementById('camTitle');
    if (title) title.innerHTML = '<i class="live-dot"></i>✋ 手势镜头';
    const btnPhone = document.getElementById('btnPhone');
    if (btnPhone) { btnPhone.classList.remove('active'); btnPhone.textContent = '📱 手机'; }
    const btnOff = document.getElementById('camOff');
    if (btnOff) btnOff.textContent = '关闭';
    if (wasConn) {
      getGest().stop(true);
      if (window.__padApi) window.__padApi.toast('手机已断开 · 画板已恢复', false);
    }
  },
};

  return PHONE_LINK;
}
