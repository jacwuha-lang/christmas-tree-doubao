/* ===== 纯前端 ISO QR 码 SVG 生成器（零外部依赖，支持 V1–V7 字节模式 ECC-L） ===== */
export function makeQrSvg(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  // [ver, size, dataCW, ecPerBlock, blocks, alignPositions]
  const SPEC = [
    [1, 21, 19, 7, 1, []],
    [2, 25, 34, 10, 1, [6, 18]],
    [3, 29, 55, 15, 1, [6, 22]],
    [4, 33, 80, 20, 1, [6, 26]],
    [5, 37, 108, 26, 1, [6, 30]],
    [6, 41, 136, 18, 2, [6, 34]],
    [7, 45, 156, 20, 2, [6, 22, 38]],
  ];
  const sp = SPEC.find((s) => bytes.length <= s[2] - 2) || SPEC[SPEC.length - 1];
  const [ver, N, totalData, ecLen, blocks, aligns] = sp;
  const maxB = totalData - 2;
  const payload = bytes.slice(0, maxB);

  // GF(256)
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, v = 1; i < 255; i++) {
    EXP[i] = v; LOG[v] = i;
    v = (v << 1) ^ (v & 0x80 ? 0x11d : 0);
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const gfMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  const rsPoly = (deg) => {
    let p = [1];
    for (let i = 0; i < deg; i++) {
      const q = new Array(p.length + 1).fill(0);
      for (let j = 0; j < p.length; j++) {
        q[j] ^= p[j];
        q[j + 1] ^= gfMul(p[j], EXP[i]);
      }
      p = q;
    }
    return p;
  };
  const rsEncode = (data, deg) => {
    const gen = rsPoly(deg);
    const rem = new Uint8Array(deg);
    for (let i = 0; i < data.length; i++) {
      const f = data[i] ^ rem[0];
      for (let j = 0; j < deg - 1; j++) rem[j] = rem[j + 1];
      rem[deg - 1] = 0;
      if (f) for (let j = 0; j < deg; j++) rem[j] ^= gfMul(gen[j + 1], f);
    }
    return rem;
  };

  // 数据比特流
  const bits = [];
  const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(0b0100, 4); // Byte mode
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);
  for (let i = 0; i < 4 && bits.length < totalData * 8; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const dcw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let k = 0; k < 8; k++) v = (v << 1) | bits[i + k];
    dcw.push(v);
  }
  for (let pad = 0; dcw.length < totalData; pad++) dcw.push(pad % 2 ? 0x11 : 0xec);

  // 分块 RS 纠错并交错
  const bSize = totalData / blocks;
  const dBlocks = [], eBlocks = [];
  for (let b = 0; b < blocks; b++) {
    const sl = dcw.slice(b * bSize, (b + 1) * bSize);
    dBlocks.push(sl);
    eBlocks.push(rsEncode(sl, ecLen));
  }
  const codewords = [];
  for (let i = 0; i < bSize; i++) for (let b = 0; b < blocks; b++) codewords.push(dBlocks[b][i]);
  for (let i = 0; i < ecLen; i++) for (let b = 0; b < blocks; b++) codewords.push(eBlocks[b][i]);

  // 矩阵与功能区
  const mat = Array.from({ length: N }, () => new Int8Array(N)); // 0=unset, 1=white, 2=black
  const func = Array.from({ length: N }, () => new Uint8Array(N));
  const setMod = (r, c, dark, isFunc) => {
    if (r < 0 || r >= N || c < 0 || c >= N) return;
    mat[r][c] = dark ? 2 : 1;
    if (isFunc) func[r][c] = 1;
  };
  const drawFinder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const dark = r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
        (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      setMod(r0 + r, c0 + c, dark, true);
    }
  };
  drawFinder(0, 0); drawFinder(0, N - 7); drawFinder(N - 7, 0);
  for (let i = 8; i < N - 8; i++) { setMod(6, i, i % 2 === 0, true); setMod(i, 6, i % 2 === 0, true); }
  for (const r of aligns) for (const c of aligns) {
    if (func[r][c]) continue;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      setMod(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1, true);
    }
  }
  // 预留格式与版本信息区
  for (let i = 0; i <= 8; i++) {
    if (!func[8][i]) setMod(8, i, false, true);
    if (!func[i][8]) setMod(i, 8, false, true);
  }
  for (let i = 0; i < 8; i++) {
    setMod(8, N - 1 - i, false, true);
    setMod(N - 1 - i, 8, false, true);
  }
  setMod(N - 8, 8, true, true);
  if (ver >= 7) {
    // V7 版本信息 18-bit: 0x07c94
    const vbits = 0x07c94;
    for (let i = 0; i < 18; i++) {
      const bit = (vbits >> i) & 1;
      const r = (i / 3) | 0, c = N - 11 + (i % 3);
      setMod(r, c, bit, true);
      setMod(c, r, bit, true);
    }
  }

  // 放置数据比特 + Mask 0: (r + c) % 2 === 0
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let col = N - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    const upward = (((N - 1 - col) / 2) | 0) % 2 === 0;
    for (let step = 0; step < N; step++) {
      const r = upward ? N - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (func[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        if (((r + c) & 1) === 0) bit ^= 1;
        mat[r][c] = bit ? 2 : 1;
      }
    }
  }

  // 写入格式信息 (ECC-L=01, Mask=000 => 0x77c4)
  const fmt = 0x77c4;
  for (let i = 0; i < 6; i++) setMod(8, i, (fmt >> (14 - i)) & 1, true);
  setMod(8, 7, (fmt >> 8) & 1, true);
  setMod(8, 8, (fmt >> 7) & 1, true);
  setMod(7, 8, (fmt >> 6) & 1, true);
  for (let i = 9; i < 15; i++) setMod(14 - i, 8, (fmt >> (14 - i)) & 1, true);
  for (let i = 0; i < 8; i++) setMod(8, N - 1 - i, (fmt >> i) & 1, true);
  for (let i = 0; i < 7; i++) setMod(N - 1 - i, 8, (fmt >> (14 - i)) & 1, true);

  let d = '';
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (mat[r][c] === 2) d += `M${c} ${r}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${N + 4} ${N + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${N + 4}" height="${N + 4}" fill="#f7f2e7"/><path d="${d}" fill="#0b1930"/></svg>`;
}

