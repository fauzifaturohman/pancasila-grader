/* OCR untuk memeriksa jawaban yang ditulis langsung di lembar soal */

const OcrSheet = (() => {
  let workerPromise = null;

  function getWorker(onProgress) {
    if (!workerPromise) {
      workerPromise = (async () => {
        const worker = await Tesseract.createWorker('eng', 1, {
          logger: m => onProgress && onProgress(m)
        });
        await worker.setParameters({
          tessedit_char_whitelist: 'ABCDEFGabcdefg0123456789.,',
          tessedit_pageseg_mode: '11' // SPARSE_TEXT — temukan teks tersebar
        });
        return worker;
      })();
    }
    return workerPromise;
  }

  function extractWords(data) {
    if (data.words && data.words.length) return data.words;
    const out = [];
    (data.blocks || []).forEach(b =>
      (b.paragraphs || []).forEach(p =>
        (p.lines || []).forEach(l =>
          (l.words || []).forEach(w => out.push(w))
        )
      )
    );
    return out;
  }

  async function detect(imageDataUrl, onProgress) {
    const worker = await getWorker(onProgress);
    const { data } = await worker.recognize(imageDataUrl);
    return data;
  }

  /* ============ Parsing heuristik ============ */
  function parseAnswers(ocrData, imgW, imgH) {
    const words = extractWords(ocrData);
    const tokens = words.map(w => {
      const t = (w.text || '').trim();
      const bb = w.bbox || { x0: 0, y0: 0, x1: 0, y1: 0 };
      return {
        text: t,
        cx: (bb.x0 + bb.x1) / 2,
        cy: (bb.y0 + bb.y1) / 2,
        x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1,
        w: bb.x1 - bb.x0, h: bb.y1 - bb.y0,
        conf: w.confidence || 0
      };
    }).filter(t => t.text && t.w > 2 && t.h > 2);

    // 1) Cari anchor nomor soal
    const numTokens = tokens.filter(t => {
      const m = t.text.match(/^(\d{1,2})[.,]?$/);
      if (!m) return false;
      const n = parseInt(m[1]);
      return n >= 1 && n <= 35;
    });

    const qAnchors = {};
    for (let q = 1; q <= 35; q++) {
      const cand = numTokens.filter(t => {
        const m = t.text.match(/^(\d{1,2})[.,]?$/);
        return m && parseInt(m[1]) === q;
      });
      if (cand.length === 0) continue;
      // Prioritas: token di sisi kiri (x < 50% lebar) dengan confidence tinggi
      cand.sort((a, b) => {
        const aLeft = a.x0 < imgW * 0.5 ? 0 : 1;
        const bLeft = b.x0 < imgW * 0.5 ? 0 : 1;
        if (aLeft !== bLeft) return aLeft - bLeft;
        if (Math.abs(a.conf - b.conf) > 15) return b.conf - a.conf;
        return a.x0 - b.x0;
      });
      qAnchors[q] = cand[0];
    }

    // 2) Kumpulan kandidat jawaban
    const letterAnswers = tokens.filter(t => /^[A-Ga-g]$/.test(t.text));
    const digitGroupAnswers = tokens.filter(t => {
      const cleaned = t.text.replace(/[.,\s]/g, '');
      return /^[1-4]{2,4}$/.test(cleaned) && t.text.length <= 8;
    });

    const used = new Set();
    const answers = { mc: {}, mcComplex: {}, matching: {}, shortAnswer: {}, confidences: {} };
    const annotations = [];

    function pickCandidate(q, pool, validator) {
      const anchor = qAnchors[q];
      if (!anchor) return null;

      const cands = pool.filter(t => {
        if (used.has(t)) return false;
        if (!validator(t)) return false;
        const dx = t.cx - anchor.x1;
        const dy = t.cy - anchor.cy;
        const sameRow = Math.abs(dy) < 60 && dx > -10 && dx < 400;
        const below = dy > 30 && dy < 200 && t.x0 > anchor.x0 - 20;
        return sameRow || below;
      });

      if (cands.length === 0) return null;

      cands.sort((a, b) => {
        const da = Math.abs(a.cx - anchor.x1 - 50) + Math.abs(a.cy - anchor.cy) * 2;
        const db = Math.abs(b.cx - anchor.x1 - 50) + Math.abs(b.cy - anchor.cy) * 2;
        return da - db;
      });
      return cands[0];
    }

    function pushAnnotation(q, t, label, type) {
      annotations.push({
        q, type,
        bbox: { x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1 },
        label, conf: t.conf
      });
    }

    // Q1–20: huruf A–D
    for (let q = 1; q <= 20; q++) {
      const pick = pickCandidate(q, letterAnswers, t => /^[A-Da-d]$/.test(t.text));
      if (pick) {
        answers.mc[q] = pick.text.toUpperCase();
        answers.confidences[`mc${q}`] = pick.conf;
        used.add(pick);
        pushAnnotation(q, pick, `${q}:${pick.text.toUpperCase()}`, 'mc');
      }
    }

    // Q21–25: kelompok angka 1–4
    for (let q = 21; q <= 25; q++) {
      const pick = pickCandidate(q, digitGroupAnswers, t => {
        const cleaned = t.text.replace(/[.,\s]/g, '');
        return /^[1-4]{2,4}$/.test(cleaned);
      });
      if (pick) {
        const nums = [...new Set((pick.text.match(/[1-4]/g) || []).map(n => parseInt(n)))].sort((a, b) => a - b);
        if (nums.length > 0) {
          answers.mcComplex[q] = nums;
          answers.confidences[`mcc${q}`] = pick.conf;
          used.add(pick);
          pushAnnotation(q, pick, `${q}:${nums.join(',')}`, 'mcc');
        }
      }
    }

    // Q26–30: huruf A–G
    for (let q = 26; q <= 30; q++) {
      const pick = pickCandidate(q, letterAnswers, t => /^[A-Ga-g]$/.test(t.text));
      if (pick) {
        answers.matching[q] = pick.text.toUpperCase();
        answers.confidences[`match${q}`] = pick.conf;
        used.add(pick);
        pushAnnotation(q, pick, `${q}:${pick.text.toUpperCase()}`, 'match');
      }
    }

    return { answers, qAnchors, annotations };
  }

  /* ============ Anotasi gambar ============ */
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

          const fs = Math.max(16, img.width / 50);
          ctx.font = `bold ${fs}px Arial, sans-serif`;
          const tw = ctx.measureText(a.label).width;
          const lh = fs + 6;
          const lx = a.bbox.x0 - 2;
          const ly = a.bbox.y0 > lh ? a.bbox.y0 - lh : a.bbox.y1 + 2;

          ctx.fillStyle = color;
          ctx.fillRect(lx, ly, tw + 8, lh);
          ctx.fillStyle = '#fff';
          ctx.fillText(a.label, lx + 4, ly + fs);
        });

        resolve(canvas.toDataURL('image/jpeg', 0.9));
      };
      img.src = imageDataUrl;
    });
  }

  /* ============ Demo: sintesis lembar soal ============ */
  function generateSheetSample() {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 2200;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#000';
    ctx.font = 'bold 40px Arial';
    ctx.fillText('LEMBAR SOAL ASAS — DEMO', 100, 80);
    ctx.font = '24px Arial';
    ctx.fillText('(Contoh jawaban siswa tertulis di samping soal)', 100, 120);

    // Section I
    ctx.font = 'bold 30px Arial';
    ctx.fillText('I. PILIHAN GANDA (1-20)', 100, 180);
    const colX = [100, 850];
    for (let i = 0; i < 20; i++) {
      const col = i < 10 ? 0 : 1;
      const row = i % 10;
      const q = i + 1;
      const x = colX[col];
      const y = 240 + row * 100;
      ctx.font = 'bold 30px Arial';
      ctx.fillText(`${q}.`, x, y);
      ctx.font = '36px Georgia';
      ctx.fillText(ANSWER_KEY.mc[q], x + 70, y);
    }

    // Section II
    ctx.font = 'bold 30px Arial';
    ctx.fillText('II. PG KOMPLEKS (21-25)', 100, 1260);
    for (let i = 0; i < 5; i++) {
      const q = 21 + i;
      const y = 1320 + i * 100;
      ctx.font = 'bold 30px Arial';
      ctx.fillText(`${q}.`, 100, y);
      ctx.font = '36px Georgia';
      ctx.fillText(ANSWER_KEY.mcComplex[q].join(', '), 170, y);
    }

    // Section III
    ctx.font = 'bold 30px Arial';
    ctx.fillText('III. MENJODOHKAN (26-30)', 100, 1840);
    for (let i = 0; i < 5; i++) {
      const q = 26 + i;
      const y = 1900 + i * 60;
      ctx.font = 'bold 30px Arial';
      ctx.fillText(`${q}.`, 100, y);
      ctx.font = '36px Georgia';
      ctx.fillText(ANSWER_KEY.matching[q], 170, y);
    }

    return canvas.toDataURL('image/png');
  }

  return { detect, parseAnswers, annotateImage, generateSheetSample };
})();
