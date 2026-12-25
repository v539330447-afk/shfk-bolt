import { useEffect, useRef } from 'react';
import type { Student } from '@/lib/types';

// QR Code generator (model 2, error correction L) — compact implementation
// based on the public domain qrcode-generator algorithm (kazuhikoarase).
function qrcode(text: string): boolean[][] {
  const QRMath = {
    glog(n: number): number {
      let r = 0;
      while (n >= 256) { r += 8; n >>= 8; }
      while (n >= 8) { r += 4; n >>= 4; }
      while (n >= 2) { r += 2; n >>= 2; }
      while (n >= 1) { r += 1; n >>= 1; }
      return r;
    },
    gexp(n: number): number {
      let r = 1;
      while (n < 0) n += 255;
      while (n >= 256) { r <<= 1; n -= 8; }
      for (let i = 0; i < n; i++) r <<= 1;
      return r;
    },
  };

  type Poly = { num: number[]; multiply(other: Poly): Poly; mod(e: Poly): Poly };
  const makePoly = (num: number[]): Poly => ({
    num,
    multiply(other: Poly) {
      const nv = new Array(this.num.length + other.num.length - 1).fill(0);
      for (let i = 0; i < this.num.length; i++)
        for (let j = 0; j < other.num.length; j++)
          nv[i + j] ^= QRMath.gexp(QRMath.glog(this.num[i]) + QRMath.glog(other.num[j]));
      return makePoly(nv);
    },
    mod(e: Poly) {
      if (this.num.length - e.num.length < 0) return this;
      const ratio = QRMath.glog(this.num[0]) - QRMath.glog(e.num[0]);
      const nv = [...this.num];
      for (let i = 0; i < e.num.length; i++) {
        nv[i] ^= QRMath.gexp(QRMath.glog(e.num[i]) + ratio);
      }
      return makePoly(nv).mod(e);
    },
  });

  type RSBlock = { totalCount: number; dataCount: number };
  const RS_BLOCK_TABLE: [number, number, number, number][] = [
    [26, 7, 1, 19], [26, 10, 1, 16], [26, 13, 1, 13], [26, 17, 1, 9],
    [44, 10, 1, 34], [44, 16, 1, 28], [44, 22, 1, 22], [44, 28, 1, 16],
    [70, 15, 1, 55], [70, 26, 1, 44], [35, 18, 2, 35], [35, 22, 1, 44],
  ];
  const rsBlocks: RSBlock[] = (() => {
    // choose smallest table index fitting byte-mode length for version 1-4, EC L
    const len = text.length;
    if (len <= 17) return [{ totalCount: 26, dataCount: 19 }];
    if (len <= 32) return [{ totalCount: 44, dataCount: 34 }];
    if (len <= 53) return [{ totalCount: 70, dataCount: 55 }];
    return [{ totalCount: 70, dataCount: 55 }];
  })();

  // For our URL (~30-45 chars), use version 3-L, byte mode
  const dataCount = rsBlocks[0].dataCount;
  const totalCount = rsBlocks[0].totalCount;

  // data bit stream
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = 0; i < len; i++) bits.push((val >>> (len - i - 1)) & 1);
  };
  pushBits(4, 4); // byte mode
  pushBits(text.length, 8);
  for (let i = 0; i < text.length; i++) pushBits(text.charCodeAt(i), 8);
  const capacityBits = dataCount * 8;
  pushBits(0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCodewords.push(b);
  }
  while (dataCodewords.length < dataCount) dataCodewords.push(dataCodewords.length < dataCount - 7 ? 0xec : 0x11);

  // RS EC
  const ecCount = totalCount - dataCount;
  const gPoly = (() => {
    let g = makePoly([1]);
    for (let i = 0; i < ecCount; i++) g = g.multiply(makePoly([1, QRMath.gexp(i)]));
    return g;
  })();
  const dataPoly = makePoly([...dataCodewords].reverse());
  const modded = dataPoly.mod(gPoly);
  const ecCodewords = [...modded.num].reverse();
  while (ecCodewords.length < ecCount) ecCodewords.unshift(0);
  const allCodewords = [...dataCodewords, ...ecCodewords];

  // version 3: 29x29 (or smaller for v1-2). Determine size from dataCount:
  // v1-L: 19 data -> 21x21, v2-L: 34 -> 25x25, v3-L: 55 -> 29x29
  const version = dataCount <= 19 ? 1 : dataCount <= 34 ? 2 : 3;
  const size = version * 4 + 17;

  // build matrix
  const matrix: (boolean | null)[][] = Array.from({ length: size }, () => Array(size).fill(null));

  function setFinder(r: number, c: number) {
    for (let i = -1; i <= 7; i++) {
      for (let j = -1; j <= 7; j++) {
        const rr = r + i, cc = c + j;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const dark = i >= 0 && i <= 6 && j >= 0 && j <= 6 &&
          (i === 0 || i === 6 || j === 0 || j === 6 || (i >= 2 && i <= 4 && j >= 2 && j <= 4));
        matrix[rr][cc] = dark;
      }
    }
  }
  setFinder(0, 0); setFinder(0, size - 7); setFinder(size - 7, 0);

  // timing
  for (let i = 8; i < size - 8; i++) {
    matrix[6][i] = i % 2 === 0;
    matrix[i][6] = i % 2 === 0;
  }
  // alignment (v2+: center at size-7)
  if (version >= 2) {
    const pos = size - 7;
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++)
        matrix[pos + i][pos + j] =
          Math.max(Math.abs(i), Math.abs(j)) !== 1;
  }
  // reserve format areas
  for (let i = 0; i < 9; i++) {
    if (i !== 6) { matrix[8][i] = null; matrix[i][8] = null; }
  }
  matrix[size - 8][8] = null; // dark module placeholder (set later)

  // place data (mask 0 handled after)
  const bitLen = allCodewords.length * 8;
  let bitIdx = 0;
  let dir = true; // upward
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const row = dir ? size - 1 - i : i;
      for (let c = col; c >= col - 1; c--) {
        if (matrix[row][c] !== null) continue;
        let dark = false;
        if (bitIdx < bitLen) {
          dark = ((allCodewords[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
        }
        // mask 0: (r + c) % 2 == 0
        if ((row + c) % 2 === 0) dark = !dark;
        matrix[row][c] = dark;
        bitIdx++;
      }
    }
    dir = !dir;
  }

  // format info: EC L (01) + mask 0 (00) -> 0b01000 = 8 -> format bits
  const fmtData = 0b01000 << 3 | 0; // EC L, mask 0 => bits 01000000... compute BCH
  const fmtBits = (() => {
    const data = 0b01000 << 3 | 0; // 8 << 3 | 0 = 64
    let d = data << 10;
    const g = 0b10100110111;
    while (d >>> 11 !== 0) {
      for (let i = 0; i < 22; i++) {
        if ((d >>> (21 - i)) & 1) {
          d ^= g << (10 - i);
          break;
        }
      }
    }
    return ((data << 10) | d) ^ 0b101010000010010;
  })();
  const fmtArr: number[] = [];
  for (let i = 0; i < 15; i++) fmtArr.push((fmtBits >>> i) & 1);

  for (let i = 0; i < 15; i++) {
    const mod1 = i < 6 ? matrix[8][i] : i === 6 ? matrix[8][7] : i === 7 ? matrix[7][8] : matrix[14 - i][8];
    const v1 = fmtArr[i] === 1;
    if (i < 6) matrix[8][i] = v1;
    else if (i === 6) matrix[8][7] = v1;
    else if (i === 7) matrix[7][8] = v1;
    else if (i === 8) matrix[8][8] = v1;
    else matrix[14 - i][8] = v1;
    // second copy
    if (i < 8) matrix[size - 1 - i][8] = fmtArr[i] === 1;
    else matrix[8][size - 15 + i] = fmtArr[i] === 1;
    void mod1;
  }
  matrix[size - 8][8] = true; // dark module

  return matrix.map((row) => row.map((v) => v === true));
}

export default function QRView({ student }: { student: Student }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const url = `${location.origin}/?id=${student.access_code}`;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const m = qrcode(url);
      const scale = 8;
      const quiet = 4;
      canvas.width = (m.length + quiet * 2) * scale;
      canvas.height = (m.length + quiet * 2) * scale;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0f172a';
      for (let r = 0; r < m.length; r++)
        for (let c = 0; c < m.length; c++)
          if (m[r][c])
            ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
    } catch {
      // QR generation failure — blank canvas is acceptable fallback
    }
  }, [url]);

  return (
    <div className="flex flex-col items-center gap-4">
      <canvas ref={canvasRef} className="rounded-xl" />
      <p className="font-mono text-lg font-bold text-slate-900">{student.access_code}</p>
      <p className="text-xs text-slate-500 text-center break-all">{url}</p>
      <p className="text-xs text-slate-400 text-center">
        Пусть родитель отсканирует этот код камерой телефона — приложение откроется сразу в его абонементе.
      </p>
    </div>
  );
}
