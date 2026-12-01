/* Generator lembar jawaban (HTML + preview) */

const Sheet = (() => {

  function render(container) {
    const L = Layout;
    let html = '<div class="answer-sheet" id="answer-sheet">';

    // Markers
    L.markers.forEach(m => {
      const s = L.markerSize;
      html += `<div class="marker" style="left:${m.x}mm;top:${m.y}mm;width:${s}mm;height:${s}mm;"></div>`;
    });

    // Title
    html += `<div class="sheet-title">LEMBAR JAWABAN ASAS</div>`;
    html += `<div class="sheet-subtitle">Pendidikan Pancasila · Kelas VII SMP/MTs</div>`;

    // Student info
    html += `<div class="sheet-info">
      Nama : ______________________________<br>
      Kelas : ____________ &nbsp; No. Absen : ____________<br>
      Tanggal : ____________________
    </div>`;

    // Section 1
    html += sectionHeader('I. PILIHAN GANDA (1–20)', 18, L.sections.s1.headerY);
    Object.entries(L.bubbles).forEach(([key, bubbles]) => {
      const q = bubbles[0].q;
      if (q > 20) return;
      const qNumX = bubbles[0].x - 12;
      const y = bubbles[0].y;
      html += `<div class="qnum" style="left:${qNumX}mm;top:${y}mm;">${q}.</div>`;
      bubbles.forEach(b => {
        html += `<div class="bubble" style="left:${b.x}mm;top:${b.y}mm;">${b.option}</div>`;
      });
    });

    // Section 2
    html += sectionHeader('II. PG KOMPLEKS (21–25) — pilih lebih dari satu', 18, L.sections.s2.headerY);
    for (let q = 21; q <= 25; q++) {
      const bubbles = L.bubbles[`q${q}`];
      const y = bubbles[0].y;
      html += `<div class="qnum" style="left:18mm;top:${y}mm;">${q}.</div>`;
      bubbles.forEach(b => {
        html += `<div class="bubble" style="left:${b.x}mm;top:${b.y}mm;">${b.option}</div>`;
      });
    }

    // Section 3
    html += sectionHeader('III. MENJODOHKAN (26–30) — tulis huruf A–G', 18, L.sections.s3.headerY);
    for (let q = 26; q <= 30; q++) {
      const bubbles = L.bubbles[`q${q}`];
      const y = bubbles[0].y;
      html += `<div class="qnum" style="left:18mm;top:${y}mm;">${q}.</div>`;
      bubbles.forEach(b => {
        html += `<div class="bubble" style="left:${b.x}mm;top:${b.y}mm;">${b.option}</div>`;
      });
    }

    // Section 4
    const s4 = L.sections.s4;
    html += sectionHeader('IV. ISIAN SINGKAT (31–35)', 18, s4.headerY);
    for (let i = 0; i < 5; i++) {
      const q = 31 + i;
      const y = s4.startY + i * s4.rowH;
      html += `<div class="shortlabel" style="left:18mm;top:${y}mm;">${q}.</div>`;
      html += `<div class="shortline" style="left:26mm;top:${y + 1}mm;width:160mm;"></div>`;
    }

    html += '</div>';
    container.innerHTML = html;
  }

  function sectionHeader(text, x, y) {
    return `<div class="section-title" style="left:${x}mm;top:${y}mm;transform:translateY(-50%);">${text}</div>`;
  }

  /* ===== Generate filled sample (untuk mode demo & uji OMR) ===== */
  function generateSampleCanvas(key = ANSWER_KEY) {
    const scale = 6; // px/mm
    const canvas = document.createElement('canvas');
    canvas.width = 210 * scale;
    canvas.height = 297 * scale;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Markers
    ctx.fillStyle = '#000';
    Layout.markers.forEach(m => {
      const s = Layout.markerSize * scale;
      ctx.fillRect(m.x * scale - s / 2, m.y * scale - s / 2, s, s);
    });

    // Fill bubbles
    const br = (Layout.bubbleDiameter * scale) / 2 * 0.75;

    // Section 1
    for (let q = 1; q <= 20; q++) {
      const ans = key.mc[q];
      const bubble = Layout.bubbles[`q${q}`].find(b => b.option === ans);
      if (bubble) fillBubble(ctx, bubble.x * scale, bubble.y * scale, br);
    }
    // Section 2
    for (let q = 21; q <= 25; q++) {
      key.mcComplex[q].forEach(num => {
        const bubble = Layout.bubbles[`q${q}`].find(b => b.option === num);
        if (bubble) fillBubble(ctx, bubble.x * scale, bubble.y * scale, br);
      });
    }
    // Section 3
    for (let q = 26; q <= 30; q++) {
      const ans = key.matching[q];
      const bubble = Layout.bubbles[`q${q}`].find(b => b.option === ans);
      if (bubble) fillBubble(ctx, bubble.x * scale, bubble.y * scale, br);
    }

    return canvas;
  }

  function fillBubble(ctx, x, y, r) {
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return { render, generateSampleCanvas };
})();
