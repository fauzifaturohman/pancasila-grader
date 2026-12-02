/* Generator lembar jawaban ASAS — Layout A4 rapi */

const Sheet = (() => {

  /* ============================================
     RENDER LEMBAR KE KONTAINER
     ============================================ */
  function render(container) {
    const L = Layout;
    const S = L.sections;
    let html = '<div class="answer-sheet" id="answer-sheet">';

    /* ---------- 4 MARKER ---------- */
    L.markers.forEach(m => {
      const s = L.markerSize;
      html += `<div class="marker"
        style="left:${m.x - s/2}mm;top:${m.y - s/2}mm;width:${s}mm;height:${s}mm;"></div>`;
    });

    /* ---------- HEADER ---------- */
    html += `
      <div class="sheet-header">
        <div class="sheet-title">LEMBAR JAWABAN</div>
        <div class="sheet-subtitle">
          ASESMEN SUMATIF AKHIR SEMESTER · PENDIDIKAN PANCASILA · KELAS VII
        </div>
        <div class="sheet-school">
          Sekolah Rakyat Terintegrasi 39 Garut · Kementerian Sosial RI
        </div>
      </div>`;

    /* ---------- IDENTITAS SISWA ---------- */
    html += `
      <div class="sheet-info">
        ${infoRow('Nama Lengkap', 45)}
        ${infoRow('Kelas', 49, 60)}
        ${infoRow('No. Absen', 53, 60)}
        ${infoRow('Hari / Tanggal', 57)}
      </div>`;

    /* ---------- SECTION I ---------- */
    html += sectionHeader(
      'BAGIAN I · PILIHAN GANDA (1–20)',
      S.s1.headerY,
      '20 soal · 2 poin/soal · silang (X) satu jawaban'
    );
    for (let q = 1; q <= 20; q++) {
      const qd = L.questions[q];
      html += `<div class="qnum" style="left:${qd.numX}mm;top:${qd.y}mm;">${q}.</div>`;
      qd.bubbles.forEach(b => {
        html += `<div class="bubble" style="left:${b.x}mm;top:${b.y}mm;">${b.option}</div>`;
      });
    }

    /* ---------- SECTION II ---------- */
    html += sectionHeader(
      'BAGIAN II · PG KOMPLEKS (21–25)',
      S.s2.headerY,
      '5 soal · 4 poin/soal · centang (✓) lebih dari satu'
    );
    for (let q = 21; q <= 25; q++) {
      const qd = L.questions[q];
      html += `<div class="qnum" style="left:${qd.numX}mm;top:${qd.y}mm;">${q}.</div>`;
      qd.bubbles.forEach(b => {
        html += `<div class="bubble square" style="left:${b.x}mm;top:${b.y}mm;">${b.option}</div>`;
      });
    }

    /* ---------- SECTION III ---------- */
    html += sectionHeader(
      'BAGIAN III · MENJODOHKAN (26–30)',
      S.s3.headerY,
      '5 soal · 3 poin/soal · pilih A–G'
    );
    for (let q = 26; q <= 30; q++) {
      const qd = L.questions[q];
      html += `<div class="qnum" style="left:${qd.numX}mm;top:${qd.y}mm;">${q}.</div>`;
      qd.bubbles.forEach(b => {
        html += `<div class="bubble" style="left:${b.x}mm;top:${b.y}mm;">${b.option}</div>`;
      });
    }

    /* ---------- SECTION IV ---------- */
    html += sectionHeader(
      'BAGIAN IV · ISIAN SINGKAT (31–35)',
      S.s4.headerY,
      '5 soal · 5 poin/soal · tulis jawaban singkat'
    );
    for (let q = 31; q <= 35; q++) {
      const qd = L.questions[q];
      html += `<div class="qnum" style="left:${qd.numX}mm;top:${qd.y}mm;">${q}.</div>`;
      html += `<div class="shortline"
        style="left:${qd.lineStart}mm;top:${qd.y + 2}mm;width:${qd.lineEnd - qd.lineStart}mm;"></div>`;
    }

    /* ---------- FOOTER ---------- */
    html += `
      <div class="sheet-footer">
        <span>ASAS Pancasila · Kelas VII SMP/MTs</span>
        <span>Halaman 1 / 1</span>
      </div>`;

    html += '</div>';
    container.innerHTML = html;
  }

  /* ============================================
     HELPERS
     ============================================ */
  function infoRow(label, labelWidth) {
    const lw = labelWidth || 30;
    // Hapus style top:${y - 45}mm, biarkan CSS yang mengatur jarak
    return `<div class="info-row">
      <span class="info-label" style="width:${lw}mm;">${label}</span>
      <span class="info-colon">:</span>
      <span class="info-line"></span>
    </div>`;
  }

  function sectionHeader(text, y, subtitle) {
    return `<div class="section-header" style="top:${y}mm;">
      <span class="section-title">${text}</span>
      ${subtitle ? `<span class="section-meta">${subtitle}</span>` : ''}
    </div>`;
  }

  /* ============================================
     DEMO CANVAS — untuk uji OMR
     ============================================ */
  function generateSampleCanvas(key = ANSWER_KEY) {
    const scale = 6; // px per mm
    const canvas = document.createElement('canvas');
    canvas.width  = 210 * scale;
    canvas.height = 297 * scale;
    const ctx = canvas.getContext('2d');

    // background putih
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // gambar marker
    ctx.fillStyle = '#000';
    Layout.markers.forEach(m => {
      const s = Layout.markerSize * scale;
      ctx.fillRect(m.x * scale - s / 2, m.y * scale - s / 2, s, s);
    });

    // radius outline & fill
    const R = (Layout.bubbleDiameter * scale) / 2;
    const fillR = R * 0.7;

    // 1) gambar OUTLINE semua bubble (simulasi cetak nyata)
    Object.values(Layout.bubbles).forEach(arr => {
      arr.forEach(b => {
        ctx.strokeStyle = '#444';
        ctx.lineWidth = Math.max(1, 0.35 * scale);
        ctx.beginPath();
        ctx.arc(b.x * scale, b.y * scale, R, 0, Math.PI * 2);
        ctx.stroke();
      });
    });

    // 2) isi bubble yang benar
    const fill = (bubble) => {
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(bubble.x * scale, bubble.y * scale, fillR, 0, Math.PI * 2);
      ctx.fill();
    };

    for (let q = 1; q <= 20; q++) {
      const ans = key.mc[q];
      const b = Layout.bubbles[`q${q}`].find(x => x.option === ans);
      if (b) fill(b);
    }
    for (let q = 21; q <= 25; q++) {
      key.mcComplex[q].forEach(num => {
        const b = Layout.bubbles[`q${q}`].find(x => x.option === num);
        if (b) fill(b);
      });
    }
    for (let q = 26; q <= 30; q++) {
      const ans = key.matching[q];
      const b = Layout.bubbles[`q${q}`].find(x => x.option === ans);
      if (b) fill(b);
    }

    return canvas;
  }

  return { render, generateSampleCanvas };
})();
