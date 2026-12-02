/* OCR + visual-mark detection untuk lembar soal yang dijawab manual */

const OcrSheet = (() => {
  let workerPromise = null;

  async function getWorker(onProgress) {
    if (!workerPromise) {
      workerPromise = (async () => {
        const worker = await Tesseract.createWorker('eng', 1, {
          logger: onProgress
        });
        await worker.setParameters({
          tessedit_char_whitelist: 'ABCDEFGabcdefg0123456789.,[]()xX×✓√/\\-',
          tessedit_pageseg_mode: '11'
        });
        return worker;
      })();
    }
    return workerPromise;
  }

  /* ==================================================
     UTIL GAMBAR
     ================================================== */
  function loadImage(src) {
    return new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = src;
    });
  }

  /* ==================================================
     VISUAL MARK DETECTION via Ink Density
     ================================================== */
  async function inkMap(imageDataUrl) {
    const img = await loadImage(imageDataUrl);
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const id = ctx.getImageData(0, 0, c.width, c.height);
    const gray = new Uint8Array(c.width * c.height);
    for (let i = 0, p = 0; i < id.data.length; i += 4, p++) {
      gray[p] = (id.data[i] * 299 + id.data[i+1] * 587 + id.data[i+2] * 114) / 1000;
    }
    return {
      w: c.width, h: c.height, data: gray,
      density(x, y, w, h) {
        let dark = 0, tot = 0;
        const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
        const x1 = Math.min(this.w, Math.ceil(x + w)), y1 = Math.min(this.h, Math.ceil(y + h));
        for (let j = y0; j < y1; j++) {
          for (let i = x0; i < x1; i++) {
            if (this.data[j * this.w + i] < 128) dark++;
            tot++;
          }
        }
        return tot > 0 ? dark / tot : 0;
      }
    };
  }

  /* ==================================================
     OCR → TOKEN
     ================================================== */
  function extractWords(data) {
    if (data.words && data.words.length) return data.words;
    const out = [];
    (data.blocks || []).forEach(b => (b.paragraphs || []).forEach(p =>
      (p.lines || []).forEach(l => (l.words || []).forEach(w => out.push(w)))));
    return out;
  }

  function toTokens(ocrData) {
    return extractWords(ocrData).map(w => {
      const t = (w.text || '').trim();
      const bb = w.bbox || { x0: 0, y0: 0, x1: 0, y1: 0 };
      return {
        text: t,
        cx: (bb.x0 + bb.x1) / 2, cy: (bb.y0 + bb.y1) / 2,
        x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1,
        w: Math.max(1, bb.x1 - bb.x0), h: Math.max(1, bb.y1 - bb.y0),
        conf: w.confidence || 0
      };
    }).filter(t => t.text.length > 0 && t.w > 2);
  }

  function groupLines(tokens) {
    const lines = [];
    const used = new Set();
    const sorted = [...tokens].sort((a, b) => a.cy - b.cy);
    for (const t of sorted) {
      if (used.has(t)) continue;
      const line = [t]; used.add(t);
      for (const o of sorted) {
        if (used.has(o)) continue;
        if (Math.abs(o.cy - t.cy) < Math.max(6, Math.min(t.h, o.h) * 0.7)) {
          line.push(o); used.add(o);
        }
      }
      line.sort((a, b) => a.x0 - b.x0);
      lines.push(line);
    }
    return lines;
  }

  /* ==================================================
     DETEKSI ANCHOR NOMOR SOAL
     ================================================== */
  function findAnchors(tokens, lines) {
    const anchors = {};

    // Strategi 1: token angka murni "N." / "N," / "N/" / "N)"
    for (const t of tokens) {
      const m = t.text.match(/^(\d{1,2})\s*[.,/)\]]+$/);
      if (m) {
        const n = parseInt(m[1]);
        if (n >= 1 && n <= 35) {
          if (!anchors[n] || t.x0 < anchors[n].x0) anchors[n] = t;
        }
      }
    }

    // Strategi 2: token "N.Xxx" gabungan ("12/Indonesia", "8/Berdasarkan")
    for (const t of tokens) {
      const m = t.text.match(/^(\d{1,2})\s*[.,/)\]]/);
      if (m) {
        const n = parseInt(m[1]);
        if (n >= 1 && n <= 35 && !anchors[n]) anchors[n] = t;
      }
    }

    // Strategi 3: token "N" murni 1-2 digit (fallback, prioritas margin kiri)
    for (const t of tokens) {
      const m = t.text.match(/^(\d{1,2})$/);
      if (m) {
        const n = parseInt(m[1]);
        if (n >= 1 && n <= 35) {
          if (!anchors[n] || t.x0 < anchors[n].x0) anchors[n] = t;
        }
      }
    }
    return anchors;
  }

  /* ==================================================
     PARSE UTAMA
     ================================================== */
  async function detect(imageDataUrl, onProgress) {
    const worker = await getWorker(onProgress);
    const { data } = await worker.recognize(imageDataUrl);
    return data;
  }

  async function parseAnswers(ocrData, imageDataUrl) {
    const img = await loadImage(imageDataUrl);
    const tokens = toTokens(ocrData);
    const lines = groupLines(tokens);
    const anchors = findAnchors(tokens, lines);
    const ink = await inkMap(imageDataUrl);

    const answers = {
      mc: {}, mcComplex: {}, matching: {}, shortAnswer: {},
      confidences: {}, methods: {}
    };
    const annotations = [];

    /* ---------- Q1-20: Pilihan Ganda ---------- */
    for (let q = 1; q <= 20; q++) {
      const anchor = anchors[q];
      if (!anchor) continue;
      const res = detectMC(lines, anchor, q, ink);
      if (res) {
        answers.mc[q] = res.answer;
        answers.confidences[`mc${q}`] = res.confidence;
        answers.methods[`mc${q}`] = res.method;
        annotations.push({ q, type: 'mc', bbox: res.bbox, label: `${q}:${res.answer}`, conf: res.confidence });
      }
    }

    /* ---------- Q21-25: PG Kompleks ---------- */
    for (let q = 21; q <= 25; q++) {
      const anchor = anchors[q];
      if (!anchor) continue;
      const res = detectMCComplex(lines, anchor, q, ink);
      if (res && res.answers.length) {
        answers.mcComplex[q] = res.answers;
        answers.confidences[`mcc${q}`] = res.confidence;
        answers.methods[`mcc${q}`] = res.method;
        annotations.push({ q, type: 'mcc', bbox: res.bbox, label: `${q}:${res.answers.join(',')}`, conf: res.confidence });
      }
    }

    /* ---------- Q26-30: Menjodohkan ---------- */
    for (let q = 26; q <= 30; q++) {
      const anchor = anchors[q];
      if (!anchor) continue;
      const res = detectMatching(lines, anchor, q);
      if (res) {
        answers.matching[q] = res.answer;
        answers.confidences[`match${q}`] = res.confidence;
        answers.methods[`match${q}`] = res.method;
        annotations.push({ q, type: 'match', bbox: res.bbox, label: `${q}:${res.answer}`, conf: res.confidence });
      }
    }

    /* ---------- Q31-35: Isian Singkat ---------- */
    for (let q = 31; q <= 35; q++) {
      const anchor = anchors[q];
      if (!anchor) continue;
      const res = extractShortAnswer(lines, anchor, q);
      if (res && res.answer) {
        answers.shortAnswer[q] = res.answer;
      }
    }

    return { answers, anchors, annotations };
  }

  /* ==================================================
     DETEKSI MC — multi-strategi
     ================================================== */
  function detectMC(lines, anchor, q, ink) {
    const ai = lines.findIndex(l => l.includes(anchor));
    if (ai < 0) return null;

    // Kumpulkan kandidat dari 3 strategi
    const candidates = [];

    // STRATEGI A — huruf A-D standalone pada baris anchor (jawaban ditulis di margin)
    for (const t of lines[ai]) {
      if (t === anchor) continue;
      if (t.x0 < anchor.x1 - 3) continue;
      const letter = normalizeLetter(t.text);
      if (letter) candidates.push({ letter, conf: t.conf, bbox: t, method: 'A:letter-same-line' });
    }

    // STRATEGI B — X mark / huruf opsi di baris-baris berikut (A/B/C/D vertikal)
    const optionLines = [];
    for (let i = 1; i <= 6 && ai + i < lines.length; i++) {
      const line = lines[ai + i];
      for (const t of line) {
        const letter = matchOptionLetter(t.text);
        if (letter) {
          const dens = ink.density(t.x0 - 8, t.y0 - 6, t.w + 16, t.h + 12);
          optionLines.push({ letter, token: t, density: dens });
        }
      }
    }

    if (optionLines.length >= 2) {
      // Cari densitas tertinggi
      const sorted = [...optionLines].sort((a, b) => b.density - a.density);
      const top = sorted[0], second = sorted[1] || { density: 0 };
      const gap = top.density - second.density;
      // Densitas > 0.05 dan gap > 0.03 → marker terdeteksi
      if (top.density > 0.05 && gap > 0.025) {
        return {
          answer: top.letter,
          confidence: Math.min(100, gap * 500 + top.token.conf * 0.3),
          method: 'B:ink-density',
          bbox: top.token
        };
      }
      // Fallback: gunakan densitas tertinggi jika > 0.08
      if (top.density > 0.08 && top.density > second.density * 1.3) {
        return {
          answer: top.letter,
          confidence: 50,
          method: 'B:ink-fallback',
          bbox: top.token
        };
      }
    }

    // STRATEGI C — token "K"/"X"/angka (X mark yang terbaca aneh)
    for (let i = 0; i <= 6 && ai + i < lines.length; i++) {
      const line = lines[ai + i];
      for (const t of line) {
        if (t.x0 < anchor.x0 - 5) continue;
        const mapped = WEIRD_CHARS[t.text.toUpperCase()];
        if (mapped) {
          candidates.push({ letter: mapped, conf: t.conf, bbox: t, method: 'C:weird-char' });
        }
      }
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => b.conf - a.conf);
      const best = candidates[0];
      return { answer: best.letter, confidence: best.conf, method: best.method, bbox: best.bbox };
    }

    return null;
  }

  /* ==================================================
     DETEKSI PG KOMPLEKS
     ================================================== */
  function detectMCComplex(lines, anchor, q, ink) {
    const ai = lines.findIndex(l => l.includes(anchor));
    if (ai < 0) return null;

    // Kumpulkan token 1-4 dan cek densitas
    const found = [];
    for (let i = 0; i <= 5 && ai + i < lines.length; i++) {
      for (const t of lines[ai + i]) {
        if (t.x0 < anchor.x0 - 5) continue;
        // Cek apakah token berisi digit 1-4
        const digits = (t.text.match(/[1-4]/g) || []).map(Number);
        if (digits.length === 0) continue;
        // Skip jika ini bagian dari angka soal lain (mis. "123" besar)
        if (t.text.length > 6) continue;

        const dens = ink.density(t.x0 - 10, t.y0 - 6, t.w + 20, t.h + 12);
        for (const d of digits) {
          found.push({ n: d, token: t, density: dens });
        }
      }
    }

    if (found.length === 0) return null;

    // Ambil semua yang densitasnya cukup tinggi
    const maxDens = Math.max(...found.map(f => f.density));
    if (maxDens < 0.04) return null;

    const threshold = Math.max(0.04, maxDens * 0.55);
    const selected = [...new Set(found.filter(f => f.density >= threshold).map(f => f.n))].sort((a, b) => a - b);

    if (selected.length === 0) return null;
    return {
      answers: selected,
      confidence: Math.min(100, maxDens * 800),
      method: 'ink-complex',
      bbox: found[0].token
    };
  }

  /* ==================================================
     DETEKSI MENJODOHKAN — parsing bracket [X]
     ================================================== */
  function detectMatching(lines, anchor, q) {
    const ai = lines.findIndex(l => l.includes(anchor));
    if (ai < 0) return null;

    // Scan baris anchor dan 2 baris berikutnya
    for (let i = 0; i <= 2 && ai + i < lines.length; i++) {
      const line = lines[ai + i];
      // Gabungkan teks baris
      const text = line.map(t => t.text).join(' ');

      // Cari pola [X] / (X) / [ X ]
      const m = text.match(/[\[(]\s*([A-Ga-g])\s*[\])]/);
      if (m) {
        const letter = m[1].toUpperCase();
        const token = line.find(t => t.text.includes('[') || t.text.includes(m[1]));
        return {
          answer: letter,
          confidence: 90,
          method: 'bracket',
          bbox: token || anchor
        };
      }

      // Fallback: huruf A-G terisolasi di baris yang sama setelah anchor
      for (const t of line) {
        if (t === anchor) continue;
        if (t.x0 < anchor.x1) continue;
        const clean = t.text.replace(/[^A-Ga-g]/g, '');
        if (clean.length === 1 && /^[A-G]$/i.test(clean)) {
          return {
            answer: clean.toUpperCase(),
            confidence: t.conf * 0.7,
            method: 'isolated-letter',
            bbox: t
          };
        }
      }
    }
    return null;
  }

  /* ==================================================
     EKSTRAKSI ISIAN SINGKAT (Q31-35)
     ================================================== */
  function extractShortAnswer(lines, anchor, q) {
    const ai = lines.findIndex(l => l.includes(anchor));
    if (ai < 0) return null;

    // Kumpulkan teks dari baris anchor + 2 baris berikut
    // Cari setelah "Jawaban:" atau setelah anchor
    const parts = [];
    for (let i = 0; i <= 2 && ai + i < lines.length; i++) {
      const line = lines[ai + i];
      for (const t of line) {
        if (i === 0 && t === anchor) continue;
        if (i === 0 && t.x0 < anchor.x1) continue;
        parts.push(t.text);
      }
    }

    let text = parts.join(' ').trim();

    // Buang prefix "Jawaban:" / "Jwb:" / "J:"
    text = text.replace(/^(jawaban|jwb|j)\s*[:.]\s*/i, '');
    // Buang titik-titik pengisi
    text = text.replace(/^[.\s_-]+/, '').replace(/[.\s_-]+$/, '');

    if (text.length < 2) return null;
    // Batasi panjang maksimum (isian singkat)
    if (text.length > 200) text = text.substring(0, 200);

    return { answer: text };
  }

  /* ==================================================
     HELPER: Normalisasi huruf
     ================================================== */
  function normalizeLetter(t) {
    t = t.trim();
    if (/^[Aa]$/.test(t) || t === '4') return 'A';
    if (/^[Bb]$/.test(t) || t === '8') return 'B';
    if (/^[Cc]$/.test(t)) return 'C';
    if (/^[Dd]$/.test(t)) return 'D';
    return null;
  }

  function matchOptionLetter(t) {
    const s = t.replace(/[.,)\]]+$/, '');
    if (/^[Aa]$/.test(s)) return 'A';
    if (/^[Bb]$/.test(s)) return 'B';
    if (/^[Cc]$/.test(s)) return 'C';
    if (/^[Dd]$/.test(s)) return 'D';
    // X mark yang terbaca sebagai K/9 → kemungkinan B atau C
    if (/^[Kk]$/.test(s)) return 'B';
    if (/^[9]$/.test(s)) return 'B';
    return null;
  }

  // Karakter "aneh" hasil OCR dari mark X → mapping ke opsi paling mungkin
  const WEIRD_CHARS = {
    'K': 'B', 'k': 'B',
    '9': 'B', '8': 'B',
    '4': 'A',
    'X': null, 'x': null, '*': null,
    'Y': 'B', 'y': 'B',
    'V': null, 'v': null
  };

  /* ==================================================
     ANOTASI GAMBAR
     ================================================== */
  function annotateImage(imageDataUrl, annotations) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        annotations.forEach(a => {
          const color = a.conf > 70 ? '#16a34a' : a.conf > 40 ? '#d97706' : '#dc2626';
          const lw = Math.max(2, img.width / 400);
          ctx.strokeStyle = color;
          ctx.lineWidth = lw;
          ctx.strokeRect(a.bbox.x0, a.bbox.y0, a.bbox.x1 - a.bbox.x0, a.bbox.y1 - a.bbox.y0);

          const fs = Math.max(18, img.width / 45);
          ctx.font = `bold ${fs}px Arial, sans-serif`;
          const tw = ctx.measureText(a.label).width;
          const lh = fs + 8;
          const lx = Math.max(0, a.bbox.x0 - 2);
          const ly = a.bbox.y0 > lh ? a.bbox.y0 - lh : a.bbox.y1 + 2;

          ctx.fillStyle = color;
          ctx.fillRect(lx, ly, tw + 10, lh);
          ctx.fillStyle = '#fff';
          ctx.fillText(a.label, lx + 5, ly + fs);
        });

        resolve(canvas.toDataURL('image/jpeg', 0.9));
      };
      img.src = imageDataUrl;
    });
  }

  /* ==================================================
     DEMO: sintesis lembar soal bergaya siswa asli
     ================================================== */
  function generateSheetSample() {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 2200;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#000';
    ctx.font = 'bold 40px Arial';
    ctx.fillText('LEMBAR SOAL ASAS — DEMO', 100, 70);
    ctx.font = '22px Arial';
    ctx.fillText('(Contoh jawaban siswa bergaya X mark & tulisan tangan)', 100, 105);

    // Section I — gaya X mark
    ctx.font = 'bold 28px Arial';
    ctx.fillText('I. PILIHAN GANDA (1-20)', 80, 160);

    const colX = [80, 850];
    for (let i = 0; i < 20; i++) {
      const col = i < 10 ? 0 : 1;
      const row = i % 10;
      const q = i + 1;
      const x = colX[col];
      const y = 210 + row * 100;
      ctx.font = 'bold 28px Arial';
      ctx.fillText(`${q}.`, x, y);

      // Gambar "A. (X) B. ( ) C. ( ) D. ( )" horizontal compact
      const opts = ['A', 'B', 'C', 'D'];
      const correct = ANSWER_KEY.mc[q];
      opts.forEach((opt, j) => {
        const ox = x + 60 + j * 130;
        ctx.font = '26px Arial';
        ctx.fillText(`${opt}.`, ox, y);
        if (opt === correct) {
          // Gambar X mark
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(ox + 42, y - 22);
          ctx.lineTo(ox + 70, y + 5);
          ctx.moveTo(ox + 70, y - 22);
          ctx.lineTo(ox + 42, y + 5);
          ctx.stroke();
        }
      });
    }

    // Section II — centang
    ctx.font = 'bold 28px Arial';
    ctx.fillText('II. PG KOMPLEKS (21-25)', 80, 1240);
    for (let i = 0; i < 5; i++) {
      const q = 21 + i;
      const y = 1300 + i * 90;
      ctx.font = 'bold 26px Arial';
      ctx.fillText(`${q}.`, 80, y);
      const selected = ANSWER_KEY.mcComplex[q];
      [1,2,3,4].forEach((n, j) => {
        const ox = 160 + j * 90;
        ctx.font = '24px Arial';
        ctx.fillText(`[ ]`, ox, y);
        if (selected.includes(n)) {
          // Centang
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(ox + 8, y - 8);
          ctx.lineTo(ox + 16, y);
          ctx.lineTo(ox + 30, y - 22);
          ctx.stroke();
        }
      });
    }

    // Section III — bracket
    ctx.font = 'bold 28px Arial';
    ctx.fillText('III. MENJODOHKAN (26-30)', 80, 1820);
    for (let i = 0; i < 5; i++) {
      const q = 26 + i;
      const y = 1880 + i * 70;
      ctx.font = 'bold 26px Arial';
      ctx.fillText(`${q}.`, 80, y);
      ctx.font = '30px Georgia';
      ctx.fillText(`[ ${ANSWER_KEY.matching[q]} ]`, 180, y);
    }

    return canvas.toDataURL('image/png');
  }

  return {
    detect, parseAnswers, annotateImage,
    generateSheetSample, inkMap
  };
})();
