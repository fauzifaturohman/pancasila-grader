/* UI Controller — 2 mode: OMR & Sheet-OCR */

(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const state = {
    // OMR mode
    imageDataUrl: null,
    reviewAnswers: null,
    cameraStream: null,
    // Sheet OCR mode
    sheetImageDataUrl: null,
    sheetCameraStream: null,
    sheetParsed: null,
    sheetReviewAnswers: null,
    // Shared
    finalResult: null
  };

  /* ==================== TABS ==================== */
  $$('.tabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.tabs button').forEach(b => b.classList.remove('active'));
      $$('.tab').forEach(t => t.classList.remove('active'));
      btn.classList.add('active');
      $('#tab-' + btn.dataset.tab).classList.add('active');
    });
  });

  function switchTab(name) {
    $$('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + name));
  }

  /* ==================== ANSWER KEY ==================== */
  function renderAnswerKey() {
    const K = ANSWER_KEY;
    let html = '';
    for (let q = 1; q <= 20; q++) html += `<div class="key-item">${q}. <b>${K.mc[q]}</b></div>`;
    $('#key-mc').innerHTML = html;

    html = '';
    for (let q = 21; q <= 25; q++) html += `<div class="key-item short">${q}. <b>${K.mcComplex[q].join(', ')}</b></div>`;
    $('#key-mcc').innerHTML = html;

    html = '';
    for (let q = 26; q <= 30; q++) html += `<div class="key-item">${q}. <b>${K.matching[q]}</b></div>`;
    $('#key-match').innerHTML = html;

    html = '';
    for (let q = 31; q <= 35; q++) html += `<div class="key-item short">${q}. <b>${K.shortAnswer[q][0]}</b></div>`;
    $('#key-short').innerHTML = html;
  }

  /* ==================== CAMERA HELPER ==================== */
  async function startCamera(videoEl) {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
    });
    videoEl.srcObject = stream;
    return stream;
  }
  function stopStream(stream) {
    if (stream) stream.getTracks().forEach(t => t.stop());
  }
  function captureFrame(videoEl) {
    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    canvas.getContext('2d').drawImage(videoEl, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  /* ==================== SHARED REVIEW RENDERER ==================== */
  function renderReviewFor(answers, prefix) {
    // prefix: 'review' (OMR) atau 'sheet-review'
    const conf = answers.confidences || {};

    // MC
    let html = '';
    for (let q = 1; q <= 20; q++) {
      const c = conf[`mc${q}`] || 0;
      const cls = c > 70 ? 'conf-high' : c > 40 ? 'conf-mid' : c > 0 ? 'conf-low' : '';
      html += `<div class="review-row ${cls}">
        <label>${q}.</label>
        <select data-type="mc" data-q="${q}" data-prefix="${prefix}">
          <option value="">—</option>
          ${['A','B','C','D'].map(o => `<option value="${o}" ${answers.mc[q] === o ? 'selected' : ''}>${o}</option>`).join('')}
        </select>
        ${c > 0 ? `<small class="conf-pct">${Math.round(c)}%</small>` : ''}
      </div>`;
    }
    $(`#${prefix}-mc`).innerHTML = html;

    // MC Complex
    html = '';
    for (let q = 21; q <= 25; q++) {
      const sel = answers.mcComplex[q] || [];
      const c = conf[`mcc${q}`] || 0;
      const cls = c > 70 ? 'conf-high' : c > 40 ? 'conf-mid' : c > 0 ? 'conf-low' : '';
      html += `<div class="review-row ${cls}">
        <label>${q}.</label>
        ${[1,2,3,4].map(n => `<label class="cb-lbl"><input type="checkbox" data-type="mcc" data-q="${q}" data-prefix="${prefix}" value="${n}" ${sel.includes(n) ? 'checked' : ''}> ${n}</label>`).join(' ')}
        ${c > 0 ? `<small class="conf-pct">${Math.round(c)}%</small>` : ''}
      </div>`;
    }
    $(`#${prefix}-mcc`).innerHTML = html;

    // Matching
    html = '';
    for (let q = 26; q <= 30; q++) {
      const c = conf[`match${q}`] || 0;
      const cls = c > 70 ? 'conf-high' : c > 40 ? 'conf-mid' : c > 0 ? 'conf-low' : '';
      html += `<div class="review-row ${cls}">
        <label>${q}.</label>
        <select data-type="match" data-q="${q}" data-prefix="${prefix}">
          <option value="">—</option>
          ${'ABCDEFG'.split('').map(o => `<option value="${o}" ${answers.matching[q] === o ? 'selected' : ''}>${o}</option>`).join('')}
        </select>
        ${c > 0 ? `<small class="conf-pct">${Math.round(c)}%</small>` : ''}
      </div>`;
    }
    $(`#${prefix}-match`).innerHTML = html;

    // Short
    html = '';
    for (let q = 31; q <= 35; q++) {
      html += `<div class="review-row">
        <label>${q}.</label>
        <input type="text" data-type="short" data-q="${q}" data-prefix="${prefix}" placeholder="Jawaban..." value="${answers.shortAnswer[q] || ''}">
      </div>`;
    }
    $(`#${prefix}-short`).innerHTML = html;

    // Bind
    $$(`#${prefix}-mc, #${prefix}-mcc, #${prefix}-match, #${prefix}-short`).forEach(wrap => {
      wrap.querySelectorAll('[data-type]').forEach(el => {
        el.addEventListener('change', onReviewChange);
        if (el.type === 'text') el.addEventListener('input', onReviewChange);
      });
    });
  }

  function onReviewChange(e) {
    const t = e.target.dataset.type;
    const q = Number(e.target.dataset.q);
    const prefix = e.target.dataset.prefix;
    const A = prefix === 'review' ? state.reviewAnswers : state.sheetReviewAnswers;
    if (!A) return;

    if (t === 'mc') A.mc[q] = e.target.value || null;
    else if (t === 'match') A.matching[q] = e.target.value || null;
    else if (t === 'short') A.shortAnswer[q] = e.target.value;
    else if (t === 'mcc') {
      const arr = [];
      $$(`#${prefix}-mcc input[data-q="${q}"]`).forEach(cb => {
        if (cb.checked) arr.push(Number(cb.value));
      });
      A.mcComplex[q] = arr.sort((a, b) => a - b);
    }
  }

  /* ==================== MODE A: OMR ==================== */
  $('#btn-render-sheet').addEventListener('click', () => {
    Sheet.render($('#sheet-preview'));
    $('#sheet-preview').scrollIntoView({ behavior: 'smooth' });
  });

  $('#btn-demo').addEventListener('click', () => {
    const canvas = Sheet.generateSampleCanvas();
    state.imageDataUrl = canvas.toDataURL('image/png');
    $('#captured-img').src = state.imageDataUrl;
    $('#preview-image').classList.remove('hidden');
    $('#btn-process').disabled = false;
    setOmrStatus('🧪 Mode demo: lembar terisi penuh (kunci). Klik "Proses OMR".');
    switchTab('scan');
  });

  $('#btn-camera').addEventListener('click', async () => {
    try {
      state.cameraStream = await startCamera($('#video'));
      $('#camera-wrap').classList.remove('hidden');
      setOmrStatus('Kamera aktif — arahkan ke lembar jawaban OMR.');
    } catch (e) {
      alert('Tidak bisa membuka kamera: ' + e.message);
    }
  });

  $('#btn-capture').addEventListener('click', () => {
    state.imageDataUrl = captureFrame($('#video'));
    $('#captured-img').src = state.imageDataUrl;
    $('#preview-image').classList.remove('hidden');
    $('#btn-process').disabled = false;
    stopStream(state.cameraStream);
    state.cameraStream = null;
    $('#camera-wrap').classList.add('hidden');
    setOmrStatus('Foto diambil. Klik "Proses OMR".');
  });

  $('#btn-stop-camera').addEventListener('click', () => {
    stopStream(state.cameraStream);
    state.cameraStream = null;
    $('#camera-wrap').classList.add('hidden');
  });

  $('#file-upload').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      state.imageDataUrl = ev.target.result;
      $('#captured-img').src = state.imageDataUrl;
      $('#preview-image').classList.remove('hidden');
      $('#btn-process').disabled = false;
      setOmrStatus('Foto diunggah. Klik "Proses OMR".');
    };
    reader.readAsDataURL(file);
  });

  $('#btn-process').addEventListener('click', async () => {
    if (!state.imageDataUrl) return;
    setOmrStatus('⏳ Memuat OpenCV & memproses OMR...');
    $('#btn-process').disabled = true;
    try {
      await OMR.waitCv();
      const answers = await OMR.process(state.imageDataUrl);
      state.reviewAnswers = JSON.parse(JSON.stringify(answers));
      renderReviewFor(state.reviewAnswers, 'review');
      $('#review-panel').classList.remove('hidden');
      setOmrStatus('✅ OMR selesai. Periksa & koreksi jawaban.');
    } catch (err) {
      console.error(err);
      setOmrStatus('❌ Gagal: ' + err.message);
    } finally {
      $('#btn-process').disabled = false;
    }
  });

  $('#btn-grade').addEventListener('click', () => {
    if (!state.reviewAnswers) return;
    finalize(state.reviewAnswers);
  });

  /* ==================== MODE B: SHEET OCR ==================== */
  $('#btn-sheet-camera').addEventListener('click', async () => {
    try {
      state.sheetCameraStream = await startCamera($('#sheet-video'));
      $('#sheet-camera-wrap').classList.remove('hidden');
      setSheetStatus('Kamera aktif — arahkan ke lembar soal.');
    } catch (e) {
      alert('Tidak bisa membuka kamera: ' + e.message);
    }
  });

  $('#btn-sheet-capture').addEventListener('click', () => {
    state.sheetImageDataUrl = captureFrame($('#sheet-video'));
    $('#sheet-img').src = state.sheetImageDataUrl;
    $('#sheet-preview').classList.remove('hidden');
    $('#btn-sheet-ocr').disabled = false;
    stopStream(state.sheetCameraStream);
    state.sheetCameraStream = null;
    $('#sheet-camera-wrap').classList.add('hidden');
    setSheetStatus('Foto diambil. Klik "Deteksi OCR".');
  });

  $('#btn-sheet-stop-camera').addEventListener('click', () => {
    stopStream(state.sheetCameraStream);
    state.sheetCameraStream = null;
    $('#sheet-camera-wrap').classList.add('hidden');
  });

  $('#sheet-upload').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      state.sheetImageDataUrl = ev.target.result;
      $('#sheet-img').src = state.sheetImageDataUrl;
      $('#sheet-preview').classList.remove('hidden');
      $('#btn-sheet-ocr').disabled = false;
      setSheetStatus('Foto diunggah. Klik "Deteksi OCR".');
    };
    reader.readAsDataURL(file);
  });

  $('#btn-sheet-demo').addEventListener('click', () => {
    state.sheetImageDataUrl = OcrSheet.generateSheetSample();
    $('#sheet-img').src = state.sheetImageDataUrl;
    $('#sheet-preview').classList.remove('hidden');
    $('#btn-sheet-ocr').disabled = false;
    setSheetStatus('🧪 Mode demo: lembar soal sintetis dengan jawaban kunci. Klik "Deteksi OCR".');
    switchTab('sheet-scan');
  });

  $('#btn-sheet-ocr').addEventListener('click', async () => {
    if (!state.sheetImageDataUrl) return;
    $('#btn-sheet-ocr').disabled = true;
    setSheetStatus('⏳ Memuat Tesseract & memproses OCR... (pertama kali bisa 30-60 detik)');

    try {
      const data = await OcrSheet.detect(state.sheetImageDataUrl, m => {
        if (m.status === 'recognizing text') {
          setSheetStatus(`⏳ OCR: ${Math.round((m.progress || 0) * 100)}%`);
        }
      });

      const img = new Image();
      img.src = state.sheetImageDataUrl;
      await new Promise(r => { img.onload = r; });

      const parsed = OcrSheet.parseAnswers(data, img.width, img.height);
      state.sheetParsed = parsed;
      state.sheetReviewAnswers = JSON.parse(JSON.stringify(parsed.answers));
      state.sheetReviewAnswers.confidences = parsed.answers.confidences;

      // Anotasi
      const annotated = await OcrSheet.annotateImage(state.sheetImageDataUrl, parsed.annotations);
      $('#sheet-img').src = annotated;

      // Render form review
      renderReviewFor(state.sheetReviewAnswers, 'sheet-review');
      $('#sheet-review-panel').classList.remove('hidden');

      const detected =
        Object.keys(parsed.answers.mc).length +
        Object.keys(parsed.answers.mcComplex).length +
        Object.keys(parsed.answers.matching).length;

      setSheetStatus(`✅ OCR selesai. Terdeteksi ${detected} jawaban (verifikasi & koreksi di bawah).`);
    } catch (err) {
      console.error(err);
      setSheetStatus('❌ Gagal: ' + err.message);
    } finally {
      $('#btn-sheet-ocr').disabled = false;
    }
  });

  $('#btn-sheet-grade').addEventListener('click', () => {
    if (!state.sheetReviewAnswers) return;
    finalize(state.sheetReviewAnswers);
  });

  /* ==================== SHARED: FINALIZE + RESULT ==================== */
  function finalize(answers) {
    const result = Grading.grade(answers);
    state.finalResult = result;
    renderResult(result);
    switchTab('result');
  }

  function renderResult(R) {
    const g = R.grade;
    let html = `
      <div class="result-header">
        <div class="result-score">${R.total}<small> / ${R.max}</small></div>
        <div class="result-grade" style="color:${g.color}">Predikat: ${g.letter} — ${g.label}</div>
      </div>
      <h3>Rincian Per Bagian</h3>
    `;
    Object.values(R.sections).forEach(s => {
      html += `<div class="section-score"><span>${s.name}</span><span><b>${s.score}</b> / ${s.max}</span></div>`;
    });

    html += `<h3>Detail Jawaban</h3>`;
    Object.values(R.sections).forEach(s => {
      html += `<h4>${s.name}</h4><table class="detail-table">
        <tr><th>No</th><th>Jawaban Siswa</th><th>Kunci</th><th>Status</th></tr>`;
      s.details.forEach(d => {
        html += `<tr>
          <td>${d.q}</td>
          <td>${d.student || '-'}</td>
          <td>${d.correct}</td>
          <td class="${d.ok ? 'ok' : 'no'}">${d.ok ? '✓' : '✗'}</td>
        </tr>`;
      });
      html += `</table>`;
    });
    $('#result-panel').innerHTML = html;
    $('#btn-download').disabled = false;
  }

  /* ==================== DOWNLOAD CSV ==================== */
  $('#btn-download').addEventListener('click', () => {
    if (!state.finalResult) return;
    const R = state.finalResult;
    let csv = 'Bagian,Soal,Jawaban Siswa,Kunci,Status\n';
    Object.values(R.sections).forEach(s => {
      s.details.forEach(d => {
        csv += `"${s.name}",${d.q},"${(d.student || '').toString().replace(/"/g, '""')}","${d.correct}",${d.ok ? 'BENAR' : 'SALAH'}\n`;
      });
    });
    csv += `\nTotal,${R.total},${R.max}\nGrade,${R.grade.letter} - ${R.grade.label}\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `hasil-asas-pancasila-${Date.now()}.csv`;
    a.click();
  });

  /* ==================== RESET ==================== */
  $('#btn-reset').addEventListener('click', () => {
    if (!confirm('Reset semua data?')) return;
    stopStream(state.cameraStream);
    stopStream(state.sheetCameraStream);
    Object.assign(state, {
      imageDataUrl: null, reviewAnswers: null, cameraStream: null,
      sheetImageDataUrl: null, sheetCameraStream: null,
      sheetParsed: null, sheetReviewAnswers: null,
      finalResult: null
    });
    $('#preview-image').classList.add('hidden');
    $('#sheet-preview').classList.add('hidden');
    $('#review-panel').classList.add('hidden');
    $('#sheet-review-panel').classList.add('hidden');
    $('#btn-process').disabled = true;
    $('#btn-sheet-ocr').disabled = true;
    $('#btn-download').disabled = true;
    $('#result-panel').innerHTML = '<p class="hint">Belum ada hasil.</p>';
    setOmrStatus('Belum ada gambar.');
    setSheetStatus('Belum ada gambar.');
  });

  /* ==================== HELPERS ==================== */
  function setOmrStatus(msg) { $('#omr-status').textContent = msg; }
  function setSheetStatus(msg) { $('#sheet-ocr-status').textContent = msg; }

  /* ==================== INIT ==================== */
  renderAnswerKey();
  OMR.waitCv()
    .then(() => setOmrStatus('✅ OpenCV siap.'))
    .catch(() => setOmrStatus('⚠️ OpenCV gagal dimuat (butuh internet).'));
})();
