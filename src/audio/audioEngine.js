/* ================= WebAudio 圣诞音乐合成器与交互音效 ================= */
export const Audio2 = {
  ctx: null, ready: false, musicOn: true, musicTimer: null,

  ensure() {
    if (this.ready) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.72;
    this.master.connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 2.6);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = ir;
    this.wet = ctx.createGain(); this.wet.gain.value = 0.34;
    this.reverb.connect(this.wet); this.wet.connect(this.master);
    this.bus = ctx.createGain(); this.bus.gain.value = 0.9;
    this.bus.connect(this.master);
    this.bus.connect(this.reverb);

    const nlen = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, nlen, ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;

    this.ready = true;
    if (this.musicOn) this.startMusic();
  },

  bell(t, freq, dur = 1.6, gain = 0.1) {
    const ctx = this.ctx;
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 2.004;
    const g2 = ctx.createGain(); g2.gain.value = 0.26;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.bus);
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  },

  pad(t, freqs, dur, gain = 0.05) {
    const ctx = this.ctx;
    freqs.forEach((f) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 780; lp.Q.value = 0.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + Math.min(1.4, dur * 0.35));
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(lp); lp.connect(g); g.connect(this.bus);
      o.start(t); o.stop(t + dur + 0.1);
    });
  },

  /* ---------- 圣诞歌单：10 首传统颂歌（公版曲目），合成器循环演奏 ---------- */
  tracks: [
    {
      name: 'Jingle Bells', cn: '铃儿响叮当', bpm: 118, perc: 1, sustain: 1.5, gain: 0.082,
      chords: [['C4', 'E4', 'G4'], ['F4', 'A4', 'C5'], ['G4', 'B4', 'D5'], ['C4', 'E4', 'G4']],
      notes: [
        ['E4', 1], ['E4', 1], ['E4', 2], ['E4', 1], ['E4', 1], ['E4', 2],
        ['E4', 1], ['G4', 1], ['C4', 1], ['D4', 1], ['E4', 4],
        ['F4', 1], ['F4', 1], ['F4', 1], ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1], ['E4', 1],
        ['E4', 1], ['D4', 1], ['D4', 1], ['E4', 1], ['D4', 2], ['G4', 2],
      ],
    },
    {
      name: 'We Wish You a Merry Christmas', cn: '我们祝你圣诞快乐', bpm: 132, perc: 1, sustain: 1.3, gain: 0.078,
      chords: [['C4', 'E4', 'G4'], ['F4', 'A4', 'C5'], ['G4', 'B4', 'D5'], ['C4', 'E4', 'G4']],
      notes: [
        ['C4', 1], ['F4', 1], ['F4', 1], ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 3],
        ['D4', 1], ['G4', 1], ['G4', 1], ['A4', 1], ['G4', 1], ['F4', 1], ['E4', 3],
        ['E4', 1], ['A4', 1], ['A4', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['F4', 3],
        ['D4', 1], ['G4', 1], ['G4', 1], ['A4', 1], ['G4', 1], ['F4', 1], ['E4', 4],
      ],
    },
    {
      name: 'Silent Night', cn: '平安夜', bpm: 66, sustain: 2.4, gain: 0.072, padGain: 0.05,
      chords: [['C4', 'E4', 'G4'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['C4', 'E4', 'G4'], ['F4', 'A4', 'C5'], ['C4', 'E4', 'G4']],
      notes: [
        ['G4', 2], ['A4', 1], ['G4', 1], ['E4', 3],
        ['G4', 2], ['A4', 1], ['G4', 1], ['E4', 3],
        ['D5', 2], ['D5', 1], ['B4', 3],
        ['C5', 2], ['C5', 1], ['G4', 3],
        ['A4', 2], ['A4', 1], ['C5', 1], ['E4', 3],
        ['A4', 2], ['A4', 1], ['C5', 1], ['E4', 3],
        ['D5', 2], ['B4', 1], ['C5', 1], ['E4', 3],
        ['C5', 3], ['G4', 1], ['E4', 4],
      ],
    },
    {
      name: 'Joy to the World', cn: '普世欢腾', bpm: 100, perc: 1, sustain: 1.5, gain: 0.082,
      chords: [['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['F4', 'A4', 'C5'], ['C4', 'E4', 'G4']],
      notes: [
        ['C5', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 1], ['C4', 2],
        ['G4', 1], ['A4', 1], ['B4', 1], ['C5', 2], ['G4', 2],
        ['C5', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 1], ['C4', 2],
        ['F4', 1], ['E4', 1], ['D4', 1], ['C4', 1], ['G3', 2], ['C4', 2],
      ],
    },
    {
      name: 'O Christmas Tree', cn: '圣诞树', bpm: 112, sustain: 1.6, gain: 0.078,
      chords: [['C4', 'E4', 'G4'], ['F4', 'A4', 'C5'], ['G4', 'B4', 'D5'], ['C4', 'E4', 'G4']],
      notes: [
        ['C4', 1], ['C4', 1], ['D4', 1], ['C4', 1], ['F4', 1], ['E4', 2],
        ['C4', 1], ['C4', 1], ['D4', 1], ['C4', 1], ['G4', 1], ['F4', 2],
        ['F4', 1], ['F4', 1], ['E4', 1], ['D4', 1], ['C4', 1], ['D4', 1], ['E4', 1], ['F4', 1], ['D4', 2],
        ['C4', 1], ['C4', 1], ['D4', 1], ['C4', 1], ['F4', 1], ['E4', 2],
        ['C4', 1], ['C4', 1], ['D4', 1], ['C4', 1], ['G4', 1], ['F4', 2], ['E4', 2], ['C4', 2],
      ],
    },
    {
      name: 'Deck the Halls', cn: '装饰大厅', bpm: 124, perc: 1, sustain: 1.2, gain: 0.076,
      chords: [['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['F3', 'A3', 'C4'], ['C4', 'E4', 'G4']],
      notes: [
        ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 1], ['C4', 1], ['D4', 1], ['E4', 1], ['C4', 1],
        ['D4', 1], ['E4', 1], ['F4', 1], ['G4', 1], ['E4', 1], ['F4', 1], ['G4', 2],
        ['G4', 0.5], ['F4', 0.5], ['E4', 0.5], ['D4', 0.5], ['C4', 0.5], ['D4', 0.5], ['E4', 0.5], ['F4', 0.5], ['G4', 2],
        ['C5', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['A4', 1], ['B4', 1], ['C5', 2],
      ],
    },
    {
      name: 'Angels We Have Heard on High', cn: '天使报佳音', bpm: 108, sustain: 1.7, gain: 0.078,
      chords: [['C4', 'E4', 'G4'], ['F4', 'A4', 'C5'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4']],
      notes: [
        ['C4', 1], ['F4', 1], ['F4', 1], ['F4', 1], ['E4', 1], ['F4', 1], ['G4', 2],
        ['C4', 1], ['F4', 1], ['F4', 1], ['F4', 1], ['E4', 1], ['F4', 1], ['G4', 2],
        ['C5', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['A4', 1], ['B4', 1], ['C5', 2],
        ['A4', 1], ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 2], ['C4', 2],
      ],
    },
    {
      name: 'Away in a Manger', cn: '马槽圣婴', bpm: 92, sustain: 1.9, gain: 0.074,
      chords: [['C4', 'E4', 'G4'], ['F4', 'A4', 'C5'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4']],
      notes: [
        ['C4', 1], ['C4', 1], ['F4', 1], ['F4', 1], ['F4', 1], ['E4', 1], ['D4', 2],
        ['D4', 1], ['D4', 1], ['G4', 1], ['G4', 1], ['G4', 1], ['F4', 1], ['E4', 2],
        ['E4', 1], ['E4', 1], ['A4', 1], ['A4', 1], ['A4', 1], ['G4', 1], ['F4', 2],
        ['D4', 1], ['E4', 1], ['F4', 1], ['G4', 1], ['C4', 2], ['C4', 2],
      ],
    },
    {
      name: 'God Rest Ye Merry Gentlemen', cn: '圣诞古调', bpm: 104, sustain: 1.5, gain: 0.078, minor: 1,
      chords: [['A3', 'C4', 'E4'], ['G3', 'B3', 'D4'], ['A3', 'C4', 'E4'], ['E3', 'G3', 'B3']],
      notes: [
        ['A4', 1], ['C5', 1], ['A4', 1], ['D5', 2], ['C5', 1], ['B4', 1], ['A4', 3],
        ['A4', 1], ['C5', 1], ['A4', 1], ['D5', 2], ['C5', 1], ['B4', 1], ['A4', 3],
        ['E5', 1], ['D5', 1], ['C5', 1], ['B4', 1], ['C5', 1], ['A4', 1], ['G4', 2],
        ['A4', 1], ['B4', 1], ['C5', 1], ['A4', 1], ['E4', 2], ['A4', 2],
      ],
    },
    {
      name: 'We Three Kings', cn: '三王来朝', bpm: 100, sustain: 1.8, gain: 0.076, minor: 1,
      chords: [['E4', 'G4', 'B4'], ['A3', 'C4', 'E4'], ['E4', 'G4', 'B4'], ['B3', 'D4', 'F#4']],
      notes: [
        ['E4', 1], ['E4', 1], ['G4', 1], ['E4', 1], ['B4', 2], ['A4', 1], ['G4', 1], ['A4', 2],
        ['E4', 1], ['E4', 1], ['G4', 1], ['E4', 1], ['B4', 2], ['A4', 1], ['G4', 1], ['F#4', 2],
        ['G4', 1], ['G4', 1], ['A4', 1], ['B4', 1], ['C5', 1], ['B4', 1], ['A4', 2],
        ['B4', 1], ['A4', 1], ['G4', 1], ['F#4', 1], ['E4', 4],
      ],
    },
  ],

  nowPlaying(name) {
    console.log('[music] now playing:', name);
    const badge = document.getElementById('hintBadge');
    if (badge && badge.dataset.base) badge.innerHTML = badge.dataset.base + '　♫ <b>' + name + '</b>';
  },

  jingle(t, gain) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 1.6 + Math.random() * 0.2;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 5200 + Math.random() * 900; bp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    src.connect(bp); bp.connect(g); g.connect(this.bus);
    src.start(t); src.stop(t + 0.2);
  },

  startMusic() {
    if (!this.ready || this.musicTimer) return;
    const SEMI = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
    const freq = (name) => {
      const m = /^([A-G]#?)(\d)$/.exec(name);
      if (!m) return 440;
      const midi = SEMI[m[1]] + (parseInt(m[2], 10) + 1) * 12;
      return 440 * Math.pow(2, (midi - 69) / 12);
    };
    const chordFreqs = (names) => names.map(freq);
    const tracks = this.tracks;
    const self = this;
    let si = (this.trackIdx || 0) % tracks.length;
    let ni = 0, beats = 0, chordIdx = 0;
    let nextTime = this.ctx.currentTime + 0.35;
    this.trackIdx = si;

    const tick = () => {
      if (!self.musicOn) return;
      const now = self.ctx.currentTime;
      let guard = 0;
      while (nextTime < now + 0.7 && guard++ < 64) {
        const tr = tracks[si];
        const beat = 60 / tr.bpm;
        if (ni >= tr.notes.length) {
          nextTime += 1.15;               // 曲间留一点空，换下一首
          si = (si + 1) % tracks.length;
          self.trackIdx = si;
          ni = 0; beats = 0; chordIdx = 0;
          continue;
        }
        if (ni === 0 && beats === 0) self.nowPlaying(tr.cn ? tr.cn + ' · ' + tr.name : tr.name);
        const note = tr.notes[ni];
        const dur = Math.max(0.85, note[1] * beat * (tr.sustain || 1.5));
        self.bell(nextTime, freq(note[0]), dur, tr.gain || 0.08);
        if (tr.perc && beats % 2 === 0) self.jingle(nextTime, beats % 4 === 0 ? 0.045 : 0.022);
        if (tr.chords && beats % 8 === 0) {
          self.pad(nextTime, chordFreqs(tr.chords[chordIdx % tr.chords.length]), 8 * beat * 0.95, tr.padGain || 0.042);
          chordIdx++;
        }
        beats += note[1];
        nextTime += note[1] * beat;
        ni++;
      }
    };
    tick();
    this.musicTimer = setInterval(tick, 200);
  },

  stopMusic() {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
  },

  tone(freqStart, freqEnd, dur, gain = 0.12, type = 'sine') {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freqStart, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.bus);
    o.start(t); o.stop(t + dur + 0.03);
  },

  sfxAttach() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.bell(t, 1046.5, 1.2, 0.16);
    this.bell(t + 0.02, 1568, 0.9, 0.08);
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(lp); lp.connect(g); g.connect(this.bus);
    src.start(t); src.stop(t + 0.2);
  },

  sfxZoom(inward) {
    if (!this.ready) return;
    this.tone(inward ? 320 : 520, inward ? 560 : 280, 0.22, 0.035, 'sine');
  },

  sfxClick() {
    if (!this.ready) return;
    this.tone(880, 660, 0.09, 0.05);
  },

  sfxRecognize() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.bell(t, 1318.5, 0.5, 0.05);
    this.bell(t + 0.07, 1760, 0.42, 0.03);
  },
};

