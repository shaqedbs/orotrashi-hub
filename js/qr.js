/**
 * מחולל QR Code נקי ב-JavaScript טהור (ללא שירותים חיצוניים, עובד 100% אופליין!)
 * מותאם לסטנדרט ISO/IEC 18004 (Byte Mode, Error Correction Level M, גרסאות 1–12)
 * מיועד לסריקה מהירה וברורה מהלוח החכם בכיתה ומהנייד.
 */
window.QRCodeSVG = (function () {
  // טבלאות GF(256) עם פולינום 0x11D
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGenerator(ecCount);
    const res = new Uint8Array(ecCount);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      for (let j = 0; j < ecCount - 1; j++) res[j] = res[j + 1];
      res[ecCount - 1] = 0;
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return res;
  }

  // פרמטרי ECC רמה M לגרסאות 1..12: [totalDataBytes, ecBytesPerBlock, numBlocksGroup1, dataBytesGroup1, numBlocksGroup2, dataBytesGroup2]
  const VERSIONS_M = [
    null,
    [16, 10, 1, 16, 0, 0],
    [28, 16, 1, 28, 0, 0],
    [44, 26, 1, 44, 0, 0],
    [64, 18, 2, 32, 0, 0],
    [86, 24, 2, 43, 0, 0],
    [108, 16, 4, 27, 0, 0],
    [124, 18, 4, 31, 0, 0],
    [154, 22, 2, 38, 2, 39],
    [182, 22, 3, 36, 2, 37],
    [216, 26, 4, 43, 1, 44],
    [254, 30, 1, 50, 4, 51],
    [290, 22, 6, 36, 2, 37]
  ];

  const ALIGN_POS = [
    null,
    [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58]
  ];

  // מחרוזות Format Info מוכנות לרמת ECC M (00) ומסכות 0..7 עם BCH + XOR 0x5412
  const FORMAT_BITS_M = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0];

  // מחרוזות Version Info לגרסאות 7..12
  const VERSION_BITS = {
    7: 0x07c94, 8: 0x085bc, 9: 0x09a99, 10: 0x0a4d3, 11: 0x0bbf6, 12: 0x0c762
  };

  function utf8Bytes(str) {
    return Array.from(new TextEncoder().encode(str));
  }

  function makeMatrix(text) {
    const bytes = utf8Bytes(text);
    let version = 1;
    while (version <= 12) {
      const charCountBits = version < 10 ? 8 : 16;
      const capBits = VERSIONS_M[version][0] * 8;
      if (4 + charCountBits + bytes.length * 8 <= capBits) break;
      version++;
    }
    if (version > 12) version = 12;

    const [totalDataBytes, ecPerBlock, g1Count, g1Data, g2Count, g2Data] = VERSIONS_M[version];
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    // Byte mode (0100)
    pushBits(0b0100, 4);
    pushBits(bytes.length, version < 10 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);

    const capBits = totalDataBytes * 8;
    pushBits(0, Math.min(4, capBits - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      dataBytes.push(v);
    }
    const pads = [0xec, 0x11];
    let padIdx = 0;
    while (dataBytes.length < totalDataBytes) {
      dataBytes.push(pads[padIdx++ & 1]);
    }

    // חלוקה לבלוקים + RS ECC
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < g1Count; i++) {
      const blk = dataBytes.slice(offset, offset + g1Data);
      offset += g1Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }
    for (let i = 0; i < g2Count; i++) {
      const blk = dataBytes.slice(offset, offset + g2Data);
      offset += g2Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }

    // Interleaving
    const codewords = [];
    const maxDataLen = Math.max(g1Data, g2Data);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) {
        if (i < blk.length) codewords.push(blk[i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const ec of ecBlocks) codewords.push(ec[i]);
    }

    const size = version * 4 + 17;
    const mat = Array.from({ length: size }, () => new Int8Array(size)); // 0=empty, 1=white, 2=black
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    function setFunc(r, c, dark) {
      mat[r][c] = dark ? 2 : 1;
      isFunc[r][c] = 1;
    }

    function drawFinder(r, c) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
          const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const center = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFunc(rr, cc, inBox && (border || center));
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Alignment patterns
    const aligns = ALIGN_POS[version];
    for (const ar of aligns) {
      for (const ac of aligns) {
        if (isFunc[ar][ac]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFunc(ar + dr, ac + dc, dark);
          }
        }
      }
    }

    // Reserve format areas + dark module
    for (let i = 0; i < 9; i++) {
      if (i !== 6) { setFunc(8, i, false); setFunc(i, 8, false); }
    }
    for (let i = 0; i < 8; i++) {
      setFunc(8, size - 1 - i, false);
      setFunc(size - 1 - i, 8, false);
    }
    setFunc(size - 8, 8, true);

    // Version info (>= 7)
    if (version >= 7) {
      const vb = VERSION_BITS[version];
      for (let i = 0; i < 18; i++) {
        const bit = ((vb >>> i) & 1) === 1;
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        setFunc(r, c, bit);
        setFunc(c, r, bit);
      }
    }

    // Place data bits in zigzag
    const allBits = [];
    for (const cw of codewords) {
      for (let b = 7; b >= 0; b--) allBits.push((cw >>> b) & 1);
    }
    let bitIdx = 0;
    let upward = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const row = upward ? (size - 1 - i) : i;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (!isFunc[row][c]) {
            const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
            mat[row][c] = bit ? 2 : 1;
          }
        }
      }
      upward = !upward;
    }

    // בחירת המסכה הטובה ביותר (0..7)
    const masks = [
      (r, c) => (r + c) % 2 === 0,
      (r, c) => r % 2 === 0,
      (r, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    ];

    function applyMask(mIdx) {
      const clone = mat.map((row) => Int8Array.from(row));
      const fn = masks[mIdx];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && fn(r, c)) {
            clone[r][c] = clone[r][c] === 2 ? 1 : 2;
          }
        }
      }
      // Write format bits
      const fb = FORMAT_BITS_M[mIdx];
      for (let i = 0; i < 15; i++) {
        const dark = ((fb >>> i) & 1) === 1 ? 2 : 1;
        // Around top-left
        if (i < 6) clone[i][8] = dark;
        else if (i < 8) clone[i + 1][8] = dark;
        else clone[size - 15 + i][8] = dark;

        if (i < 8) clone[8][size - 1 - i] = dark;
        else if (i < 9) clone[8][15 - i] = dark;
        else clone[8][14 - i] = dark;
      }
      return clone;
    }

    function penaltyScore(grid) {
      let score = 0;
      for (let r = 0; r < size; r++) {
        let runR = 1, runC = 1;
        for (let c = 1; c < size; c++) {
          if (grid[r][c] === grid[r][c - 1]) runR++;
          else { if (runR >= 5) score += 3 + (runR - 5); runR = 1; }
          if (grid[c][r] === grid[c - 1][r]) runC++;
          else { if (runC >= 5) score += 3 + (runC - 5); runC = 1; }
        }
        if (runR >= 5) score += 3 + (runR - 5);
        if (runC >= 5) score += 3 + (runC - 5);
      }
      let darkCount = 0;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (grid[r][c] === 2) darkCount++;
          if (r + 1 < size && c + 1 < size) {
            const v = grid[r][c];
            if (grid[r][c + 1] === v && grid[r + 1][c] === v && grid[r + 1][c + 1] === v) score += 3;
          }
        }
      }
      const ratio = Math.abs((darkCount * 100) / (size * size) - 50);
      score += Math.floor(ratio / 5) * 10;
      return score;
    }

    let bestGrid = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const g = applyMask(m);
      const sc = penaltyScore(g);
      if (sc < bestScore) {
        bestScore = sc;
        bestGrid = g;
      }
    }
    return bestGrid;
  }

  function renderSVG(text, opts = {}) {
    const grid = makeMatrix(String(text || 'https://example.com'));
    const size = grid.length;
    const margin = opts.margin != null ? opts.margin : 4;
    const total = size + margin * 2;
    const fg = opts.fg || '#102A43';
    const bg = opts.bg || '#FFFFFF';
    const px = opts.size || 240;

    let paths = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] === 2) {
          paths += `M${c + margin},${r + margin}h1v1h-1z`;
        }
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}" role="img" aria-label="QR Code" style="display:block;max-width:100%;height:auto;border-radius:12px;">
      <rect width="${total}" height="${total}" fill="${bg}"/>
      <path d="${paths}" fill="${fg}"/>
    </svg>`;
  }

  return { renderSVG };
})();
