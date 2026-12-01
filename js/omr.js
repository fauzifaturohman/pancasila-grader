/* OpenCV.js OMR Engine */

const OMR = (() => {
  let cvReady = false;
  let cvPromise = null;

  function waitCv() {
    if (cvReady && window.cv && cv.Mat) return Promise.resolve();
    if (cvPromise) return cvPromise;
    cvPromise = new Promise((resolve, reject) => {
      const check = () => {
        if (window.cv && window.cv.Mat) { cvReady = true; resolve(); }
        else setTimeout(check, 200);
      };
      check();
      setTimeout(() => { if (!cvReady) reject(new Error('OpenCV gagal dimuat')); }, 30000);
    });
    return cvPromise;
  }

  /* ====== Helper ====== */
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function imageToCanvas(img, maxW = 1600) {
    const scale = Math.min(1, maxW / img.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  /* ====== Deteksi marker (4 kotak hitam di pojok) ====== */
  function detectMarkers(gray) {
    const thresh = new cv.Mat();
    cv.threshold(gray, thresh, 100, 255, cv.THRESH_BINARY_INV);

    const contours = new cv.MatVector();
    const hierarchy = new cv.Mat();
    cv.findContours(thresh, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    const imgArea = gray.rows * gray.cols;
    const candidates = [];

    for (let i = 0; i < contours.size(); i++) {
      const cnt = contours.get(i);
      const area = cv.contourArea(cnt);
      // Filter area
      if (area < imgArea * 0.0005 || area > imgArea * 0.03) { cnt.delete(); continue; }

      const rect = cv.boundingRect(cnt);
      const aspect = rect.width / Math.max(1, rect.height);
      if (aspect < 0.65 || aspect > 1.55) { cnt.delete(); continue; }

      // Fill ratio (area / bounding box) — marker solid, bubble berongga
      const fillRatio = area / (rect.width * rect.height + 1e-6);
      if (fillRatio < 0.70) { cnt.delete(); continue; }

      candidates.push({
        x: rect.x + rect.width / 2,
        y: rect.y + rect.height / 2,
        area
      });
      cnt.delete();
    }

    contours.delete(); hierarchy.delete(); thresh.delete();

    if (candidates.length < 4) return null;

    // Pilih 4 ekstrem: TL (min x+y), BR (max x+y), TR (max x-y), BL (min x-y)
    const bySum = [...candidates].sort((a, b) => (a.x + a.y) - (b.x + b.y));
    const TL = bySum[0];
    const BR = bySum[bySum.length - 1];

    const byDiff = [...candidates].sort((a, b) => (a.x - a.y) - (b.x - b.y));
    const BL = byDiff[0];
    const TR = byDiff[byDiff.length - 1];

    // Validasi: 4 marker harus berbeda
    const uniq = new Set([TL, TR, BR, BL].map(m => `${Math.round(m.x)},${Math.round(m.y)}`));
    if (uniq.size < 4) return null;

    return [TL, TR, BR, BL]; // urutan sama dengan Layout.markers
  }

  /* ====== Main OMR ====== */
  async function process(imageDataUrl, opts = {}) {
    await waitCv();
    const img = await loadImage(imageDataUrl);
    const canvas = imageToCanvas(img, opts.maxWidth || 1600);

    const src = cv.imread(canvas);
    const gray = new cv.Mat();
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

    const detected = detectMarkers(gray);
    if (!detected) {
      src.delete(); gray.delete();
      throw new Error('4 marker hitam tidak terdeteksi. Pastikan seluruh lembar terlihat & pencahayaan cukup.');
    }

    // Homografi: layout mm → pixel image
    // Skala referensi: 6 px/mm (sesuai generateSampleCanvas)
    const SCALE = 6;
    const srcPts = cv.matFromArray(4, 1, cv.CV_32FC2, [
      Layout.markers[0].x * SCALE, Layout.markers[0].y * SCALE, // TL
      Layout.markers[1].x * SCALE, Layout.markers[1].y * SCALE, // TR
      Layout.markers[2].x * SCALE, Layout.markers[2].y * SCALE, // BR
      Layout.markers[3].x * SCALE, Layout.markers[3].y * SCALE  // BL
    ]);
    const dstPts = cv.matFromArray(4, 1, cv.CV_32FC2, [
      detected[0].x, detected[0].y,
      detected[1].x, detected[1].y,
      detected[2].x, detected[2].y,
      detected[3].x, detected[3].y
    ]);
    const H = cv.getPerspectiveTransform(srcPts, dstPts);

    // Siapkan semua titik bubble
    const bubbleList = [];
    Object.entries(Layout.bubbles).forEach(([key, arr]) => {
      arr.forEach(b => bubbleList.push({ ...b, key }));
    });

    const ptsData = [];
    bubbleList.forEach(b => {
      ptsData.push(b.x * SCALE, b.y * SCALE);
    });
    const bubblePts = cv.matFromArray(bubbleList.length, 1, cv.CV_32FC2, ptsData);
    const transformed = new cv.Mat();
    cv.perspectiveTransform(bubblePts, transformed, H);

    // Sampling intensitas per bubble
    const bubbleRadiusPx = (Layout.bubbleDiameter * SCALE / 2) * 0.55;
    const sampled = [];
    for (let i = 0; i < bubbleList.length; i++) {
      const px = transformed.data32F[i * 2];
      const py = transformed.data32F[i * 2 + 1];
      const intensity = sampleDisc(gray, px, py, bubbleRadiusPx);
      sampled.push({ ...bubbleList[i], intensity });
    }

    // Interpretasi
    const answers = {
      mc: {}, mcComplex: {}, matching: {}, shortAnswer: {},
      confidence: {}, raw: sampled
    };

    // --- Q1–20: pilih yang paling gelap ---
    for (let q = 1; q <= 20; q++) {
      const opts = sampled.filter(s => s.q === q);
      const sorted = [...opts].sort((a, b) => a.intensity - b.intensity);
      const darkest = sorted[0];
      const second = sorted[1];
      const gap = second.intensity - darkest.intensity;
      answers.mc[q] = (darkest.intensity < 160 && gap > 20) ? darkest.option : null;
      answers.confidence[q] = Math.min(1, gap / 100);
    }

    // --- Q21–25: tandai semua yang gelap ---
    for (let q = 21; q <= 25; q++) {
      const opts = sampled.filter(s => s.q === q);
      const mean = opts.reduce((s, o) => s + o.intensity, 0) / opts.length;
      const thr = Math.min(170, mean * 0.7);
      answers.mcComplex[q] = opts
        .filter(o => o.intensity < thr)
        .map(o => o.option)
        .sort((a, b) => a - b);
    }

    // --- Q26–30: pilih yang paling gelap ---
    for (let q = 26; q <= 30; q++) {
      const opts = sampled.filter(s => s.q === q);
      const sorted = [...opts].sort((a, b) => a.intensity - b.intensity);
      const darkest = sorted[0];
      const second = sorted[1];
      const gap = second.intensity - darkest.intensity;
      answers.matching[q] = (darkest.intensity < 160 && gap > 20) ? darkest.option : null;
    }

    // cleanup
    src.delete(); gray.delete(); srcPts.delete(); dstPts.delete();
    H.delete(); bubblePts.delete(); transformed.delete();

    return answers;
  }

  function sampleDisc(gray, cx, cy, r) {
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(gray.cols - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(gray.rows - 1, Math.ceil(cy + r));
    let sum = 0, count = 0;
    const r2 = r * r;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy <= r2) {
          sum += gray.ucharPtr(y, x)[0];
          count++;
        }
      }
    }
    return count > 0 ? sum / count : 255;
  }

  return { process, waitCv, generateSampleCanvas: Sheet.generateSampleCanvas };
})();
