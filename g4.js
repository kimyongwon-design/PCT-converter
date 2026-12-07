/* CCITT Group 4 (T.6) 인코더 + 1비트 TIFF 작성기. 브라우저/Node 공용. */
(function (root) {
  "use strict";

  const WT = ["00110101","000111","0111","1000","1011","1100","1110","1111","10011","10100","00111","01000","001000","000011","110100","110101","101010","101011","0100111","0001100","0001000","0010111","0000011","0000100","0101000","0101011","0010011","0100100","0011000","00000010","00000011","00011010","00011011","00010010","00010011","00010100","00010101","00010110","00010111","00101000","00101001","00101010","00101011","00101100","00101101","00000100","00000101","00001010","00001011","01010010","01010011","01010100","01010101","00100100","00100101","01011000","01011001","01011010","01011011","01001010","01001011","00110010","00110011","00110100"];
  const BT = ["0000110111","010","11","10","011","0011","0010","00011","000101","000100","0000100","0000101","0000111","00000100","00000111","000011000","0000010111","0000011000","0000001000","00001100111","00001101000","00001101100","00000110111","00000101000","00000010111","00000011000","000011001010","000011001011","000011001100","000011001101","000001101000","000001101001","000001101010","000001101011","000011010010","000011010011","000011010100","000011010101","000011010110","000011010111","000001101100","000001101101","000011011010","000011011011","000001010100","000001010101","000001010110","000001010111","000001100100","000001100101","000001010010","000001010011","000000100100","000000110111","000000111000","000000100111","000000101000","000001011000","000001011001","000000101011","000000101100","000001011010","000001100110","000001100111"];
  const WM = ["11011","10010","010111","0110111","00110110","00110111","01100100","01100101","01101000","01100111","011001100","011001101","011010010","011010011","011010100","011010101","011010110","011010111","011011000","011011001","011011010","011011011","010011000","010011001","010011010","011000","010011011"];
  const BM = ["0000001111","000011001000","000011001001","000001011011","000000110011","000000110100","000000110101","0000001101100","0000001101101","0000001001010","0000001001011","0000001001100","0000001001101","0000001110010","0000001110011","0000001110100","0000001110101","0000001110110","0000001110111","0000001010010","0000001010011","0000001010100","0000001010101","0000001011010","0000001011011","0000001100100","0000001100101"];
  const XM = ["00000001000","00000001100","00000001101","000000010010","000000010011","000000010100","000000010101","000000010110","000000010111","000000011100","000000011101","000000011110","000000011111"];

  class BitWriter {
    constructor() { this.buf = new Uint8Array(1 << 16); this.n = 0; this.acc = 0; this.nb = 0; }
    put(code) {
      for (let i = 0; i < code.length; i++) {
        this.acc = (this.acc << 1) | (code.charCodeAt(i) - 48);
        if (++this.nb === 8) this.byte(this.acc), this.acc = 0, this.nb = 0;
      }
    }
    byte(b) {
      if (this.n === this.buf.length) { const nb = new Uint8Array(this.buf.length * 2); nb.set(this.buf); this.buf = nb; }
      this.buf[this.n++] = b;
    }
    finish() {
      if (this.nb) this.byte(this.acc << (8 - this.nb));
      return this.buf.subarray(0, this.n);
    }
  }

  function putRun(bw, len, black) {
    while (len >= 2560) { bw.put(XM[12]); len -= 2560; }
    if (len >= 1792) { const k = ((len / 64) | 0) - 28; bw.put(XM[k]); len -= (1792 + k * 64); }
    else if (len >= 64) { const k = ((len / 64) | 0) - 1; bw.put((black ? BM : WM)[k]); len -= (k + 1) * 64; }
    bw.put((black ? BT : WT)[len]);
  }

  // 다음 색 변화 위치 (a1 이후, 색이 color 와 다른 첫 화소). 없으면 w.
  function nextChange(row, w, start, color) {
    let i = start;
    while (i < w && row[i] === color) i++;
    return i;
  }

  /** pix: Uint8Array(w*h), 1=검정 0=흰색. 반환: G4 압축 바이트 */
  function encodeG4(pix, w, h) {
    const bw = new BitWriter();
    let ref = new Uint8Array(w);       // 기준 줄 (처음엔 전부 흰색)
    for (let y = 0; y < h; y++) {
      const cur = pix.subarray(y * w, (y + 1) * w);
      let a0 = -1, color = 0;
      while (a0 < w) {
        // a1: a0 이후 색이 바뀌는 위치 (a0 자체가 현재 색)
        const a1c = nextChange(cur, w, a0 < 0 ? 0 : a0, color);
        // b1: 기준 줄에서 a0 보다 오른쪽의 색 변화점 중, 변화 후 색이 color 의 반대인 첫 점
        let b1 = a0 + 1;
        // 기준줄에서 위치 b1 이 "변화점"이고 새 색이 !color 일 때까지
        const isChange = (p) => (p === 0 ? ref[0] !== 0 : ref[p] !== ref[p - 1]);
        while (b1 < w && !(ref[b1] === (color ^ 1) && isChange(b1))) b1++;
        if (b1 > w) b1 = w;
        let b2 = b1 < w ? nextChange(ref, w, b1, ref[b1]) : w;
        if (b2 > w) b2 = w;
        if (b2 < a1c) {                         // 패스 모드
          bw.put("0001");
          a0 = b2;
        } else if (Math.abs(a1c - b1) <= 3) {   // 수직 모드
          const d = a1c - b1;
          bw.put(d === 0 ? "1" : d === 1 ? "011" : d === 2 ? "000011" : d === 3 ? "0000011"
            : d === -1 ? "010" : d === -2 ? "000010" : "0000010");
          a0 = a1c; color ^= 1;
        } else {                                // 수평 모드
          const a2 = a1c < w ? nextChange(cur, w, a1c, color ^ 1) : w;
          bw.put("001");
          putRun(bw, a1c - (a0 < 0 ? 0 : a0), color === 1);
          putRun(bw, a2 - a1c, color === 0);
          a0 = a2;
        }
      }
      ref = cur;
    }
    bw.put("000000000001"); bw.put("000000000001");   // EOFB
    return bw.finish();
  }

  /** 300dpi 1비트 G4 TIFF 파일 바이트 생성 */
  function makeTiff(pix, w, h, dpi) {
    const data = encodeG4(pix, w, h);
    const entries = 13, ifdSize = 2 + entries * 12 + 4;
    const dataOff = 8, ifdOff = dataOff + data.length + (data.length & 1);
    const resOff = ifdOff + ifdSize;
    const out = new Uint8Array(resOff + 16);
    const dv = new DataView(out.buffer);
    out[0] = 0x49; out[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, ifdOff, true);
    out.set(data, dataOff);
    let p = ifdOff;
    dv.setUint16(p, entries, true); p += 2;
    const tag = (id, type, count, val) => {
      dv.setUint16(p, id, true); dv.setUint16(p + 2, type, true); dv.setUint32(p + 4, count, true);
      if (type === 3 && count === 1) dv.setUint16(p + 8, val, true); else dv.setUint32(p + 8, val, true);
      p += 12;
    };
    tag(256, 4, 1, w);               // ImageWidth
    tag(257, 4, 1, h);               // ImageLength
    tag(258, 3, 1, 1);               // BitsPerSample
    tag(259, 3, 1, 4);               // Compression = CCITT G4
    tag(262, 3, 1, 0);               // Photometric = WhiteIsZero
    tag(273, 4, 1, dataOff);         // StripOffsets
    tag(277, 3, 1, 1);               // SamplesPerPixel
    tag(278, 4, 1, h);               // RowsPerStrip
    tag(279, 4, 1, data.length);     // StripByteCounts
    tag(282, 5, 1, resOff);          // XResolution
    tag(283, 5, 1, resOff + 8);      // YResolution
    tag(293, 4, 1, 0);               // T6Options
    tag(296, 3, 1, 2);               // ResolutionUnit = inch
    dv.setUint32(p, 0, true);
    dv.setUint32(resOff, dpi, true); dv.setUint32(resOff + 4, 1, true);
    dv.setUint32(resOff + 8, dpi, true); dv.setUint32(resOff + 12, 1, true);
    return out;
  }

  /** 그레이(0~255, Uint8) → Floyd-Steinberg 1비트(1=검정) */
  function ditherFS(gray, w, h) {
    const f = new Float32Array(gray);
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, old = f[i], nv = old < 128 ? 0 : 255, err = old - nv;
        out[i] = nv === 0 ? 1 : 0;
        if (x + 1 < w) f[i + 1] += err * 7 / 16;
        if (y + 1 < h) {
          if (x > 0) f[i + w - 1] += err * 3 / 16;
          f[i + w] += err * 5 / 16;
          if (x + 1 < w) f[i + w + 1] += err * 1 / 16;
        }
      }
    }
    return out;
  }

  const api = { encodeG4, makeTiff, ditherFS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.G4 = api;
})(typeof self !== "undefined" ? self : this);
