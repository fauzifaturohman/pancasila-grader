/* UI Controller — v2 dengan side-by-side & koreksi manual */

(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const state = {
    imageDataUrl: null,
    reviewAnswers: null,
    cameraStream: null,
    sheetImageDataUrl: null,
    sheetCameraStream: null,
    sheetParsed: null,
    sheetReviewAnswers: null,
    sheetAnnotatedUrl: null,
    finalResult: null
  };

  /* ===== Tabs ===== */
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

  /* ===== Render kunci ===== */
  function renderAnswerKey() {
    const K = ANSWER_KEY;
    let h = '';
    for (let q = 1; q <= 20; q++) h += `<div class="key-item">${q}. <b>${K.mc[q]}</b></div>`;
    $('#key-mc').innerHTML = h;

    h = '';
    for (let q = 21; q <= 25; q++) h += `<div class="key-item short">${q}. <b>${K.mcComplex[q].join(', ')}</b></div>`;
    $('#key-mcc').innerHTML = h;

    h = '';
    for (let q = 26; q <= 30; q++) h += `<div class="key-item">${q}. <b>${K.matching[q]}</b></div>`;
    $('#key-match').innerHTML = h;

    h = '';
    for (let q = 31; q <= 35; q++) h += `<div class="key-item short">${q}. <b>${K.shortAnswer[q][0]}</b></div>`;
    $('#key-short').innerHTML = h;
  }

  /* ===== Camera helpers ===== */
  async function startCamera(videoEl) {
    const s = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
    });
    videoEl.srcObject = s;
    return s;
  }
  function stopStream(s) { if (s) s.getTracks().forEach(t => t.stop()); }
  function captureFrame(v) {
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    return c.toDataURL('image/jpeg', 0.92);
  }

  /* ===== Review renderer (shared OMR / OCR) ===== */
  function renderReviewFor(answers, prefix) {
    const conf = answers.confidences || {};
    const methods = answers.methods || {};

    let h = '';
    for (let q = 1; q <= 20; q++) {
      const c = conf[`mc${q}`] || 0;
      const m = methods[`mc${q}`] || '';
      const cls = c > 70 ? 'conf-high' : c > 40 ? 'conf-mid' : c > 0 ? 'conf-low' : '';
      const ambig = (answers.mc[q] == null && m) ? ' ambiguous' : '';
      h += `<div class="review-row ${cls}${ambig}">
        <label>${q}.</label>
        <select data-type="mc" data-q="${q}" data-prefix="${prefix}">
          <option value="">—</option>
          ${['A','B','C','D'].map(o => `<option value="${o}" ${answers.mc[q] === o ? 'selected' : ''}>${o}</option>`).join('')}
        </select>
        ${c > 0 ? `<small class="conf-pct">${Math.round(c)}% · ${m}</small>` : ''}
      </div>`;
    }
    $(`#${prefix}-mc`).innerHTML = h;

    h = '';
    for (let q = 21; q <= 25; q++) {
      const sel = answers.mcComplex[q] || [];
      const c = conf[`mcc${q}`] || 0;
      const cls = c > 70 ? 'conf-high' : c > 40 ? 'conf-mid' : c > 0 ? 'conf-low' : '';
      h += `<div class="review-row ${cls}">
        <label>${q}.</label>
        ${[1,2,3,4].map(n => `<label class="cb-lbl"><input type="checkbox" data-type="mcc" data-q="${q}" data-prefix="${prefix}" value="${n}" ${sel.includes(n) ? 'checked' : ''}> ${n}</label>`).join(' ')}
        ${c > 0 ? `<small class="conf-pct">${Math.round(c)}%</small>` : ''}
      </div>`;
    }
    $(`#${prefix}-mcc`).innerHTML = h;

    h = '';
    for (let q = 26; q <= 30; q++) {
      const c = conf[`match${q}`] || 0;
      const cls = c > 70 ? 'conf-high' : c > 40 ? 'conf-mid' : c > 0 ? 'conf-low' : '';
      h += `<div class="review-row ${cls}">
        <label>${q}.</label>
        <select data-type="match" data-q="${q}" data-prefix="${prefix}">
          <option value="">—</option>
          ${'ABCDEFG'.split('').map(o => `<option value="${o}" ${answers.matching[q] === o ? 'selected' : ''}>${o}</option>`).join('')}
        </select>
        ${c > 0 ? `<small class="conf-pct">${Math.round(c)}%</small>` : ''}
      </div>`;
    }
    $(`#${prefix}-match`).innerHTML = h;

    h = '';
    for (let q = 31; q <= 35; q++) {
      h += `<div class="review-row">
        <label>${q}.</label>
        <input type="text" data-type="short" data-q="${q}" data-prefix="${prefix}" placeholder="Jawaban..." value="${(answers.shortAnswer[q] || '').replace(/"/g, '&quot;')}">
      </div>`;
    }
    $(`#${prefix}-short`).innerHTML = h;

    $$(`#${prefix}-mc, #${prefix}-mcc, #${prefix}-match, #${prefix}-short`).forEach(w => {
      w.querySelectorAll('[data-type]').forEach(el => {
        el.addEventListener('change', onReviewChange);
        if (el.type === 'text') el.addEventListener('input', onReviewChange);
      });
    });
  }

  function onReviewChange(e) {
    const t = e.target.dataset.type, q = Number(e.target.dataset.q), p = e.target.dataset.prefix;
    const A = p === 'review' ? state.reviewAnswers : state.sheetReviewAnswers;
    if (!A) return;
    if (t === 'mc') A.mc[q] = e.target.value || null;
    else if (t === 'match') A.matching[q] = e.target.value || null;
    else if (t === 'short') A.shortAnswer[q] = e.target.value;
    else if (t === 'mcc') {
      const arr = [];
      $$(`#${p}-mcc input[data-q="${q}"]`).forEach(cb => { if (cb.checked) arr.push(Number(cb.value)); });
      A.mcComplex[q] = arr.sort((a, b) => a - b);
    }
  }

  /* ==================== MODE OMR ==================== */
  $('#btn-render-sheet').addEventListener('click', () => {
    Sheet.render($('#sheet-preview'));
    $('#sheet-preview').scrollIntoView({ behavior: 'smooth' });
  });
  $('#btn-demo').addEventListener('click', () => {
    const c = Sheet.generateSampleCanvas();
    state.imageDataUrl = c.toDataURL('image/png');
    $('#captured-img').src = state.imageDataUrl;
    $('#preview-image').classList.remove('hidden');
    $('#btn-process').disabled = false;
    setOmrStatus('🧪 Mode demo OMR. Klik "Proses OMR".');
    switchTab('scan');
  });
  $('#btn-camera').addEventListener('click', async () => {
    try {
      state.cameraStream = await startCamera($('#video'));
      $('#camera-wrap').classList.remove('hidden');
      setOmrStatus('Kamera aktif.');
    } catch (e) { alert('Gagal kamera: ' + e.message); }
  });
  $('#btn-capture').addEventListener('click', () => {
    state.imageDataUrl = captureFrame($('#video'));
    $('#captured-img').src = state.imageDataUrl;
    $('#preview-image').classList.remove('hidden');
    $('#btn-process').disabled = false;
    stopStream(state.cameraStream); state.cameraStream = null;
    $('#camera-wrap').classList.add('hidden');
    setOmrStatus('Foto diambil. Klik "Proses OMR".');
  });
  $('#btn-stop-camera').addEventListener('click', () => {
    stopStream(state.cameraStream); state.cameraStream = null;
    $('#camera-wrap').classList.add('hidden');
  });
  $('#file-upload').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      state.imageDataUrl = ev.target.result;
      $('#captured-img').src = state.imageDataUrl;
      $('#preview-image').classList.remove('hidden');
      $('#btn-process').disabled = false;
      setOmrStatus('Foto diunggah. Klik "Proses OMR".');
    };
    r.readAsDataURL(f);
  });
  $('#btn-process').addEventListener('click', async () => {
    if (!state.imageDataUrl) return;
    setOmrStatus('⏳ Memproses OMR...');
    $('#btn-process').disabled = true;
    try {
      await OMR.waitCv();
      const ans = await OMR.process(state.imageDataUrl);
      state.reviewAnswers = JSON.parse(JSON.stringify(ans));
      renderReviewFor(state.reviewAnswers, 'review');
      $('#review-panel').classList.remove('hidden');
      setOmrStatus('✅ OMR selesai. Periksa & koreksi jawaban.');
    } catch (e) {
      setOmrStatus('❌ ' + e.message);
    } finally {
      $('#btn-process').disabled = false;
    }
  });
  $('#btn-grade').addEventListener('click', () => state.reviewAnswers && finalize(state.reviewAnswers));

  /* ==================== MODE LEMBAR SOAL (OCR) ==================== */
  $('#btn-sheet-camera').addEventListener('click', async () => {
    try {
      state.sheetCameraStream = await startCamera($('#sheet-video'));
      $('#sheet-camera-wrap').classList.remove('hidden');
      setSheetStatus('Kamera aktif — arahkan ke lembar soal.');
    } catch (e) { alert('Gagal kamera: ' + e.message); }
  });
  $('#btn-sheet-capture').addEventListener('click', () => {
    state.sheetImageDataUrl = captureFrame($('#sheet-video'));
    $('#sheet-img').src = state.sheetImageDataUrl;
    $('#sheet-preview').classList.remove('hidden');
    $('#btn-sheet-ocr').disabled = false;
    stopStream(state.sheetCameraStream); state.sheetCameraStream = null;
    $('#sheet-camera-wrap').classList.add('hidden');
    setSheetStatus('Foto diambil. Klik "Deteksi OCR".');
  });
  $('#btn-sheet-stop-camera').addEventListener('click', () => {
    stopStream(state.sheetCameraStream); state.sheetCameraStream = null;
    $('#sheet-camera-wrap').classList.add('hidden');
  });
  $('#sheet-upload').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      state.sheetImageDataUrl = ev.target.result;
      $('#sheet-img').src = state.sheetImageDataUrl;
      $('#sheet-preview').classList.remove('hidden');
      $('#btn-sheet-ocr').disabled = false;
      setSheetStatus('Foto diunggah. Klik "Deteksi OCR".');
    };
    r.readAsDataURL(f);
  });
  $('#btn-sheet-demo').addEventListener('click', () => {
    state.sheetImageDataUrl = OcrSheet.generateSheetSample();
    $('#sheet-img').src = state.sheetImageDataUrl;
    $('#sheet-preview').classList.remove('hidden');
    $('#btn-sheet-ocr').disabled = false;
    setSheetStatus('🧪 Mode demo OCR. Klik "Deteksi OCR".');
    switchTab('sheet-scan');
  });
  $('#btn-sheet-ocr').addEventListener('click', async () => {
    if (!state.sheetImageDataUrl) return;
    $('#btn-sheet-ocr').disabled = true;
    setSheetStatus('⏳ Memuat Tesseract & OCR... (pertama kali 30-60 detik)');

    try {
      const data = await OcrSheet.detect(state.sheetImageDataUrl, m => {
        if (m.status === 'recognizing text') {
          setSheetStatus(`⏳ OCR: ${Math.round((m.progress || 0) * 100)}%`);
        }
      });
      const parsed = await OcrSheet.parseAnswers(data, state.sheetImageDataUrl);
      state.sheetParsed = parsed;
      state.sheetReviewAnswers = JSON.parse(JSON.stringify(parsed.answers));
      state.sheetReviewAnswers.confidences = parsed.answers.confidences || {};
      state.sheetReviewAnswers.methods = parsed.answers.methods || {};

      // Anotasi
      const annotated = await OcrSheet.annotateImage(state.sheetImageDataUrl, parsed.annotations);
      state.sheetAnnotatedUrl = annotated;
      $('#sheet-img').src = annotated;

      renderReviewFor(state.sheetReviewAnswers, 'sheet-review');
      $('#sheet-review-panel').classList.remove('hidden');

      const det = Object.keys(parsed.answers.mc).length
        + Object.keys(parsed.answers.mcComplex).length
        + Object.keys(parsed.answers.matching).length;
      const shortDet = Object.keys(parsed.answers.shortAnswer).filter(k => parsed.answers.shortAnswer[k]).length;

      setSheetStatus(`✅ OCR selesai. Terdeteksi ${det} jawaban + ${shortDet} isian. Verifikasi & koreksi di bawah.`);
    } catch (e) {
      console.error(e);
      setSheetStatus('❌ Gagal: ' + e.message);
    } finally {
      $('#btn-sheet-ocr').disabled = false;
    }
  });
  $('#btn-sheet-grade').addEventListener('click', () => state.sheetReviewAnswers && finalize(state.sheetReviewAnswers));

  /* ==================== FINALIZE ==================== */
  function finalize(answers) {
    const result = Grading.grade(answers);
    state.finalResult = result;
    renderResult(result);
    switchTab('result');
  }

  function renderResult(R) {
    const g = R.grade;
    let h = `
      <div class="result-header">
        <div class="result-score">${R.total}<small> / ${R.max}</small></div>
        <div class="result-grade" style="color:${g.color}">Predikat: ${g.letter} — ${g.label}</div>
      </div>
      <h3>Rincian Per Bagian</h3>
    `;
    Object.values(R.sections).forEach(s => {
      h += `<div class="section-score"><span>${s.name}</span><span><b>${s.score}</b> / ${s.max}</span></div>`;
    });

    h += `<h3>Detail Jawaban</h3>`;
    Object.values(R.sections).forEach(s => {
      h += `<h4>${s.name}</h4><table class="detail-table">
        <tr><th>No</th><th>Jawaban Siswa</th><th>Kunci</th><th>Status</th>${s.name.includes('Isian') ? '<th>Fuzzy</th>' : ''}</tr>`;
      s.details.forEach(d => {
        const fuzzy = s.name.includes('Isian') && d.fuzzyScore != null
          ? `<td>${Math.round(d.fuzzyScore * 100)}%${d.bestMatch && d.student.toLowerCase() !== d.correct.toLowerCase() ? ` → "${d.bestMatch}"` : ''}</td>`
          : (s.name.includes('Isian') ? '<td>—</td>' : '');
        h += `<tr>
          <td>${d.q}</td>
          <td>${d.student || '-'}</td>
          <td>${d.correct}</td>
          <td class="${d.ok ? 'ok' : 'no'}">${d.ok ? '✓' : '✗'}</td>
          ${fuzzy}
        </tr>`;
      });
      h += `</table>`;
    });
    $('#result-panel').innerHTML = h;
    $('#btn-download').disabled = false;
  }

  /* ==================== CSV ==================== */
  $('#btn-download').addEventListener('click', () => {
    if (!state.finalResult) return;
    const R = state.finalResult;
    let csv = 'Bagian,Soal,Jawaban Siswa,Kunci,Status,Fuzzy\n';
    Object.values(R.sections).forEach(s => {
      s.details.forEach(d => {
        const fz = d.fuzzyScore != null ? Math.round(d.fuzzyScore * 100) + '%' : '';
        csv += `"${s.name}",${d.q},"${(d.student || '').toString().replace(/"/g, '""')}","${d.correct}",${d.ok ? 'BENAR' : 'SALAH'},"${fz}"\n`;
      });
    });
    csv += `\nTotal,${R.total},${R.max}\nGrade,${R.grade.letter} - ${R.grade.label}\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `hasil-asas-${Date.now()}.csv`;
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
      sheetParsed: null, sheetReviewAnswers: null, sheetAnnotatedUrl: null,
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

  function setOmrStatus(m) { $('#omr-status').textContent = m; }
  function setSheetStatus(m) { $('#sheet-ocr-status').textContent = m; }

  /* ===== Init ===== */
  renderAnswerKey();
  OMR.waitCv()
    .then(() => setOmrStatus('✅ OpenCV siap.'))
    .catch(() => setOmrStatus('⚠️ OpenCV gagal dimuat.'));
})();
