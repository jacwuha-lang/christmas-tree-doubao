/* ================= 手机端纯摄像头模式（?camonly=<roomId>）：只调用摄像头，不渲染 3D 画面 ================= */
export function runPhoneCamOnly(CAM_ONLY_ROOM) {
  document.title = '手机手势镜头 · 北欧圣诞夜';
  ['scene', 'vignette', 'hintBadge', 'zoomDock', 'toolbar', 'camWrap', 'phoneCard', 'padWrap'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  const hd = document.querySelector('header');
  if (hd) hd.style.display = 'none';

  const ui = document.getElementById('phoneCamOnlyUI');
  const pill = document.getElementById('mobStatusPill');
  const vid = document.getElementById('mobCamVideo');
  const stage = document.getElementById('mobStage');
  const curtain = document.getElementById('mobDimCurtain');
  ui.classList.add('on');

  // 创建“点击开启摄像头/重连”覆盖按钮（应对 iOS Safari / 微信内置浏览器拦截自动开镜头）
  let tapBtn = document.getElementById('mobTapStart');
  if (!tapBtn && stage) {
    tapBtn = document.createElement('button');
    tapBtn.id = 'mobTapStart';
    tapBtn.type = 'button';
    tapBtn.textContent = '📷 点击开启摄像头';
    Object.assign(tapBtn.style, {
      position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)',
      zIndex: '5', padding: '13px 22px', borderRadius: '999px',
      border: '1px solid rgba(240,207,146,.7)', background: 'rgba(10,18,34,.88)',
      color: '#f6e7c6', fontSize: '14px', fontWeight: '600', cursor: 'pointer',
      boxShadow: '0 10px 30px rgba(0,0,0,.6)', display: 'none',
    });
    stage.appendChild(tapBtn);
  }

  const sid = 's-' + Math.random().toString(36).slice(2, 9);
  let facing = 'user';
  let stream = null, pc = null, dc = null, pollTimer = null, bc = null;
  let relayTimer = null, relayFallbackTimer = null, relayBusy = false, usingRelay = false;
  let relayCv = null, relayCtx = null;
  let lastIdx = 0, closed = false, remoteReady = false;
  let pendingIce = [], localIceBuf = [], offerSent = false;

  const setStatus = (txt, ok) => {
    pill.textContent = txt;
    pill.classList.toggle('ok', !!ok);
  };

  const sendSig = async (msg) => {
    const payload = Object.assign({ from: 'phone', sid }, msg);
    if (bc) try { bc.postMessage(payload); } catch (e) {}
    try {
      await fetch('/api/signal?room=' + encodeURIComponent(CAM_ONLY_ROOM) + '&role=phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (e) {}
  };

  const getCamWithFallback = async (f) => {
    const tries = [
      { video: { facingMode: { ideal: f }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
      { video: { facingMode: f }, audio: false },
      { video: true, audio: false },
    ];
    let lastErr = null;
    for (const constraints of tries) {
      try {
        return await Promise.race([
          navigator.mediaDevices.getUserMedia(constraints),
          new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('摄像头响应超时'), { name: 'TimeoutError' })), 8000)),
        ]);
      } catch (e) {
        lastErr = e;
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) throw e;
      }
    }
    throw lastErr || new Error('无法获取摄像头');
  };

  const openCam = async (f) => {
    facing = f || facing;
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    setStatus('正在打开摄像头…', false);
    if (tapBtn) tapBtn.style.display = 'none';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus('当前浏览器不支持摄像头 · 请用 Safari / Chrome 打开', false);
      return null;
    }
    try {
      stream = await getCamWithFallback(facing);
      vid.muted = true;
      vid.playsInline = true;
      vid.setAttribute('playsinline', '');
      vid.setAttribute('webkit-playsinline', '');
      vid.srcObject = stream;
      vid.style.transform = facing === 'user' ? 'scaleX(-1)' : 'none';
      // 绝不阻塞在 await vid.play() 上（iOS Safari 后台/扫码打开时 play() 可能永不 resolve）
      vid.play().catch(() => {});
      if (pc) {
        const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
        const track = stream.getVideoTracks()[0];
        if (sender && track) sender.replaceTrack(track).catch(() => {});
      }
      if (dc && dc.readyState === 'open') {
        dc.send(JSON.stringify({ type: 'facing', facing }));
      } else if (usingRelay) {
        sendSig({ type: 'facing', facing });
      }
      return stream;
    } catch (e) {
      const name = (e && e.name) || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setStatus('请允许摄像头权限后点击画面按钮重试', false);
      } else {
        setStatus('未能自动开镜头（' + (name || '需手动触发') + '），请点下方按钮', false);
      }
      if (tapBtn) { tapBtn.textContent = '📷 点击开启摄像头'; tapBtn.style.display = 'block'; }
      return null;
    }
  };

  // 局域网 HTTPS 帧中继兜底：当 WebRTC 被 VPN / mDNS / 路由器拦截时自动接管，确保 100% 连通
  const startRelayFallback = async () => {
    if (closed || usingRelay) return;
    if (pc && pc.connectionState === 'connected') return;
    usingRelay = true;
    clearTimeout(relayFallbackTimer);
    try { if (pc) pc.close(); } catch (e) {}
    pc = null; dc = null;
    if (!relayCv) {
      relayCv = document.createElement('canvas');
      relayCv.width = 320; relayCv.height = 240;
      relayCtx = relayCv.getContext('2d');
    }
    await sendSig({ type: 'relay_start', facing });
    setStatus('● 已连接电脑（局域网极速通道）', true);

    clearInterval(relayTimer);
    relayTimer = setInterval(() => {
      if (closed || relayBusy || !vid || vid.readyState < 2 || !vid.videoWidth) return;
      relayBusy = true;
      const vw = vid.videoWidth, vh = vid.videoHeight;
      const targetW = vw >= vh ? 320 : 240;
      const targetH = vw >= vh ? 240 : 320;
      if (relayCv.width !== targetW || relayCv.height !== targetH) {
        relayCv.width = targetW; relayCv.height = targetH;
      }
      relayCtx.drawImage(vid, 0, 0, targetW, targetH);
      relayCv.toBlob(async (blob) => {
        try {
          if (blob && !closed) {
            await fetch('/api/frame?room=' + encodeURIComponent(CAM_ONLY_ROOM), {
              method: 'POST',
              headers: { 'Content-Type': 'image/jpeg' },
              body: blob,
            });
          }
        } catch (e) {}
        relayBusy = false;
      }, 'image/jpeg', 0.58);
    }, 55);
  };

  const stopTransport = () => {
    clearInterval(pollTimer); pollTimer = null;
    clearInterval(relayTimer); relayTimer = null;
    clearTimeout(relayFallbackTimer); relayFallbackTimer = null;
    usingRelay = false;
    try { if (pc) pc.close(); } catch (e) {}
    try { if (bc) bc.close(); } catch (e) {}
    pc = null; dc = null; bc = null;
  };

  const disconnect = (silent) => {
    if (closed) return;
    closed = true;
    try { if (dc && dc.readyState === 'open') dc.send(JSON.stringify({ type: 'bye', sid })); } catch (e) {}
    sendSig({ type: 'bye' });
    stopTransport();
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    vid.srcObject = null;
    if (!silent) {
      setStatus('已断开连接 · 可点击重新连接', false);
      if (tapBtn) { tapBtn.textContent = '🔄 重新连接电脑'; tapBtn.style.display = 'block'; }
    }
  };

  const handleSig = async (msg) => {
    if (!msg || closed) return;
    if (msg.type === 'flip') {
      openCam(facing === 'user' ? 'environment' : 'user');
      return;
    }
    if (msg.type === 'bye') {
      // 只响应针对当前会话的断开指令，避免历史残留 bye 误杀新连接
      if (!msg.sid || msg.sid === sid) disconnect(false);
      return;
    }
    if (!pc || usingRelay) return;
    if (msg.type === 'answer' && msg.sdp) {
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        remoteReady = true;
        for (const c of pendingIce) {
          await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
        pendingIce = [];
      } catch (e) {}
    } else if (msg.type === 'candidate' && msg.candidate) {
      if (remoteReady) {
        await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
      } else {
        pendingIce.push(msg.candidate);
      }
    }
  };

  const connect = async () => {
    closed = false;
    stopTransport();
    remoteReady = false;
    pendingIce = [];
    localIceBuf = [];
    offerSent = false;

    const st = stream || (await openCam(facing));
    if (!st) return;

    setStatus('摄像头已就绪 · 正在连接电脑…', false);
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel('xmas_cam_' + CAM_ONLY_ROOM);
      bc.onmessage = (e) => { if (e.data && e.data.from === 'host') handleSig(e.data); };
    }

    // 开始轮询电脑端信令（从当前消息开始，避免处理过期的历史 bye）
    pollTimer = setInterval(async () => {
      try {
        const res = await fetch('/api/signal?room=' + encodeURIComponent(CAM_ONLY_ROOM) + '&role=phone&since=' + lastIdx, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.messages)) {
          for (const m of data.messages) await handleSig(m);
          lastIdx = data.next || lastIdx;
        }
      } catch (e) {}
    }, 300);

    try {
      pc = new RTCPeerConnection({});
      st.getTracks().forEach((tr) => pc.addTrack(tr, st));
      dc = pc.createDataChannel('ctrl');
      dc.onopen = () => {
        clearTimeout(relayFallbackTimer);
        dc.send(JSON.stringify({ type: 'hello', facing, sid }));
        setStatus('● 已连接电脑 · 仅传输摄像头', true);
      };
      dc.onmessage = (e2) => {
        try { handleSig(JSON.parse(e2.data)); } catch (err) {}
      };
      dc.onclose = () => {
        if (!closed && !usingRelay) startRelayFallback();
      };
      pc.onicecandidate = (e2) => {
        if (!e2.candidate) return;
        if (offerSent) sendSig({ type: 'candidate', candidate: e2.candidate });
        else localIceBuf.push(e2.candidate);
      };
      pc.onconnectionstatechange = () => {
        if (!pc || usingRelay) return;
        if (pc.connectionState === 'connected') {
          clearTimeout(relayFallbackTimer);
          setStatus('● 已连接电脑 · 仅传输摄像头', true);
        } else if (pc.connectionState === 'failed') {
          startRelayFallback();
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSig({ type: 'offer', sdp: pc.localDescription, facing });
      offerSent = true;
      for (const c of localIceBuf) await sendSig({ type: 'candidate', candidate: c });
      localIceBuf = [];

      // 若 4.5 秒内 WebRTC 仍未打通（常见于 VPN / mDNS / 路由器隔离），自动无缝切换局域网帧通道
      relayFallbackTimer = setTimeout(() => {
        if (!closed && (!pc || pc.connectionState !== 'connected')) {
          startRelayFallback();
        }
      }, 4500);
    } catch (e) {
      startRelayFallback();
    }
  };

  if (tapBtn) {
    tapBtn.addEventListener('click', () => {
      vid.play().catch(() => {});
      connect();
    });
  }
  // 留名 + 写圣诞祝福卡并挂上圣诞树
  const wishBtn = document.getElementById('mobWishBtn');
  const wishModal = document.getElementById('mobWishModal');
  const wishClose = document.getElementById('wishClose');
  const wishName = document.getElementById('wishName');
  const wishText = document.getElementById('wishText');
  const wishSend = document.getElementById('wishSend');
  const wishTip = document.getElementById('wishTip');
  let wishTheme = 'gold';
  try {
    const savedName = localStorage.getItem('xmas_wish_name');
    if (savedName && wishName) wishName.value = savedName;
  } catch (e) {}
  if (wishBtn && wishModal) {
    wishBtn.addEventListener('click', () => {
      if (wishTip) wishTip.textContent = '';
      wishModal.classList.add('on');
    });
  }
  if (wishClose && wishModal) {
    wishClose.addEventListener('click', () => wishModal.classList.remove('on'));
  }
  if (wishModal) {
    wishModal.addEventListener('click', (e) => {
      if (e.target === wishModal) wishModal.classList.remove('on');
    });
  }
  document.querySelectorAll('.wish-presets .wp').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (wishText) wishText.value = btn.dataset.t || '';
    });
  });
  document.querySelectorAll('#wishThemes .wt').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#wishThemes .wt').forEach((b) => b.classList.remove('on'));
      btn.classList.add('on');
      wishTheme = btn.dataset.th || 'gold';
    });
  });
  if (wishSend) {
    wishSend.addEventListener('click', async () => {
      const name = (wishName ? wishName.value : '').trim().slice(0, 12);
      const text = (wishText ? wishText.value : '').trim().slice(0, 48);
      if (!text) {
        if (wishTip) wishTip.textContent = '先写一句圣诞祝福吧 ✨';
        return;
      }
      try { if (name) localStorage.setItem('xmas_wish_name', name); } catch (e) {}
      const payload = { type: 'wish', name, text, theme: wishTheme };
      if (dc && dc.readyState === 'open') {
        dc.send(JSON.stringify(payload));
      } else {
        await sendSig(payload);
      }
      if (wishTip) wishTip.textContent = '✨ 祝福卡已飞向圣诞树！';
      if (wishText) wishText.value = '';
      setTimeout(() => { if (wishModal) wishModal.classList.remove('on'); }, 900);
    });
  }

  document.getElementById('mobFlip').addEventListener('click', () => {
    openCam(facing === 'user' ? 'environment' : 'user');
  });
  document.getElementById('mobDim').addEventListener('click', () => curtain.classList.add('on'));
  curtain.addEventListener('click', () => curtain.classList.remove('on'));
  document.getElementById('mobDisconnect').addEventListener('click', () => disconnect(false));
  window.addEventListener('pagehide', () => disconnect(true));

  connect();
}
