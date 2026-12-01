/* UI Controller */

(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  let state = {
    imageDataUrl: null,
    ocrResult: null,
    reviewAnswers: null,
    finalResult: null,
    cameraStream: null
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

  /* ===== Render Kunci Jawaban ===== */
  function renderAnswerKey() {
    const K = ANSWER_KEY;
    // MC
    let html = '';
    for (let q = 1; q <= 20; q++) {
      html += `<div class="key-item">${q}. <b>${K.mc[q]}</b></div>`;
    }
    $('#key-mc').innerHTML = html;

    // MC Complex
    html = '';
    for (let q = 21; q <= 25; q++) {
      html += `<div class="key-item short">${q}. <b>${K.mcComplex[q].join(', ')}</b></div>`;
    }
    $('#key-mcc').innerHTML = html;

    // Matching
    html = '';
    for (let q = 26; q <= 30; q++) {
      html += `<div class="key-item">${q}. <b>${K.matching[q]}</b></div>`;
    }
    $('#key-match').innerHTML = html;

    // Short
    html = '';
    for (let q = 31; q <= 35; q++) {
      html += `<div class="key-item short">${q}. <b>${K.shortAnswer[q][0]}</b></div>`;
    }
    $('#key-short').innerHTML = html;
  }

  /* ===== Sheet ===== */
  $('#btn-render-sheet').addEventListener('click', () => {
    Sheet.render($('#sheet-preview'));
    $('#sheet-preview').scrollIntoView({ behavior: 'smooth' });
  });

  /* ===== Demo Mode ===== */
  $('#btn-demo').addEventListener('click', async () => {
    const canvas = Sheet.generateSampleCanvas();
    state.imageDataUrl = canvas.toDataURL('image/png');
    $('#captured-img').src = state.imageDataUrl;
    $('#preview-image').classList.remove('hidden');
    $('#btn-process').disabled = false;
    setStatus('🧪 Mode demo: lembar jawaban terisi penuh (kunci). Klik "Proses OMR".');
    $$('.tabs button').forEach(b => b.classList.remove('active'));
    $$('.tab').forEach(t => t.classList.remove('active'));
    document.querySelector('[data-tab="scan"]').classList.add('active');
    $('#tab-scan').classList.add('active');
  });

  /* ===== Camera ===== */
  $('#btn-camera').addEventListener('click', async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
      });
      state.cameraStream = stream;
      const video = $('#video');
      video.srcObject = stream;
      $('#camera-wrap').classList.remove('hidden');
      setStatus('Kamera aktif — arahkan ke lembar jawaban, lalu klik "Ambil Foto".');
    } catch (e) {
      alert('Tidak bisa membuka kamera: ' + e.message);
    }
  });

  $('#btn-capture').addEventListener('click', () => {
    const video = $('#video');
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    state.imageDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    $('#captured-img').src = state.imageDataUrl;
    $('#preview-image').classList.remove('hidden');
    $('#btn-process').disabled = false;
    stopCamera();
    setStatus('Foto diambil. Klik "Proses OMR" untuk mendeteksi jawaban.');
  });

  $('#btn-stop-camera').addEventListener('click', stopCamera);

  function stopCamera() {
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach(t => t.stop());
      state.cameraStream = null;
    }
    $('#camera-wrap').classList.add('hidden');
  }

  /* ===== Upload ===== */
  $('#file-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      state.imageDataUrl = ev.target.result;
      $('#captured-img').src = state.imageDataUrl;
      $('#preview-image').classList.remove('hidden');
      $('#btn-process').disabled = false;
      setStatus('Foto diunggah. Klik "Proses OMR".');
    };
    reader.readAsDataURL(file);
  });

  /* ===== Proses OMR ===== */
  $('#btn-process').addEventListener('click', async () => {
    if (!state.imageDataUrl) return;
    setStatus('⏳ Memuat OpenCV & memproses OMR...');
    $('#btn-process').disabled = true;

    try {
      await OMR.waitCv();
      const answers = await OMR.process(state.imageDataUrl);
      state.ocrResult = answers;
      state.reviewAnswers = JSON.parse(JSON.stringify(answers));
      renderReview();
      setStatus('✅ OMR selesai. Periksa & koreksi jawaban di bawah.');
    } catch (err) {
      console.error(err);
      setStatus('❌ Gagal: ' + err.message);
    } finally {
      $('#btn-process').disabled = false;
    }
  });

  /* ===== Review Panel ===== */
  function renderReview() {
    $('#review-panel').classList.remove('hidden');
    const A = state.reviewAnswers;

    // MC
    let html = '';
    for (let q = 1; q <= 20; q++) {
      html += `<div class="review-row"><label>${q}.</label>
        <select data-type="mc" data-q="${q}">
          <option value="">—</option>
          ${['A','B','C','D'].map(o => `<option value="${o}" ${A.mc[q] === o ? 'selected' : ''}>${o}</option>`).join('')}
        </select></div>`;
    }
    $('#review-mc').innerHTML = html;

    // MC Complex
    html = '';
    for (let q = 21; q <= 25; q++) {
      const sel = A.mcComplex[q] || [];
      html += `<div class="review-row"><label>${q}.</label>
        ${[1,2,3,4].map(n => `<label style="font-weight:400;"><input type="checkbox" data-type="mcc" data-q="${q}" value="${n}" ${sel.includes(n) ? 'checked' : ''}> ${n}</label>`).join(' ')}
      </div>`;
    }
    $('#review-mcc').innerHTML = html;

    // Matching
    html = '';
    for (let q = 26; q <= 30; q++) {
      html += `<div class="review-row"><label>${q}.</label>
        <select data-type="match" data-q="${q}">
          <option value="">—</option>
          ${'ABCDEFG'.split('').map(o => `<option value="${o}" ${A.matching[q] === o ? 'selected' : ''}>${o}</option>`).join('')}
        </select></div>`;
    }
    $('#review-match').innerHTML = html;

    // Short
    html = '';
    for (let q = 31; q <= 35; q++) {
      html += `<div class="review-row"><label>${q}.</label>
        <input type="text" data-type="short" data-q="${q}" placeholder="Jawaban..." value="${A.shortAnswer[q] || ''}">
      </div>`;
    }
    $('#review-short').innerHTML = html;

    // Bind events
    $$('#review-panel [data-type]').forEach(el => {
      el.addEventListener('change', onReviewChange);
      if (el.type === 'text') el.addEventListener('input', onReviewChange);
    });
  }

  function onReviewChange(e) {
    const t = e.target.dataset.type;
    const q = Number(e.target.dataset.q);
    const A = state.reviewAnswers;
    if (t === 'mc') A.mc[q] = e.target.value || null;
    else if (t === 'match') A.matching[q] = e.target.value || null;
    else if (t === 'short') A.shortAnswer[q] = e.target.value;
    else if (t === 'mcc') {
      const arr = [];
      $$(`#review-mcc input[data-q="${q}"]`).forEach(cb => {
        if (cb.checked) arr.push(Number(cb.value));
      });
      A.mcComplex[q] = arr.sort((a, b) => a - b);
    }
  }

  /* ===== Hitung Nilai ===== */
  $('#btn-grade').addEventListener('click', () => {
    if (!state.reviewAnswers) return;
    const result = Grading.grade(state.reviewAnswers);
    state.finalResult = result;
    renderResult(result);
    // switch tab
    $$('.tabs button').forEach(b => b.classList.remove('active'));
    $$('.tab').forEach(t => t.classList.remove('active'));
    document.querySelector('[data-tab="result"]').classList.add('active');
    $('#tab-result').classList.add('active');
  });

  /* ===== Render Hasil ===== */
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

  /* ===== Download CSV ===== */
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

  /* ===== Reset ===== */
  $('#btn-reset').addEventListener('click', () => {
    if (!confirm('Reset semua data?')) return;
    state = { imageDataUrl: null, ocrResult: null, reviewAnswers: null, finalResult: null, cameraStream: null };
    $('#preview-image').classList.add('hidden');
    $('#review-panel').classList.add('hidden');
    $('#btn-process').disabled = true;
    $('#btn-download').disabled = true;
    $('#result-panel').innerHTML = '<p class="hint">Belum ada hasil.</p>';
    setStatus('Belum ada gambar.');
  });

  /* ===== Helpers ===== */
  function setStatus(msg) { $('#omr-status').textContent = msg; }

  /* ===== Init ===== */
  renderAnswerKey();
  OMR.waitCv().then(() => {
    setStatus('✅ OpenCV siap. Silakan pilih metode scan.');
  }).catch(() => {
    setStatus('⚠️ OpenCV gagal dimuat (butuh internet). Coba refresh.');
  });
})();
