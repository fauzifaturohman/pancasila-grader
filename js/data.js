/* Kunci jawaban & layout — versi 2 dengan varian jawaban fuzzy */

const ANSWER_KEY = {
  mc: {
    1:'B', 2:'C', 3:'C', 4:'C', 5:'B', 6:'A', 7:'B', 8:'C', 9:'C', 10:'B',
    11:'B', 12:'C', 13:'A', 14:'B', 15:'B', 16:'C', 17:'B', 18:'D', 19:'B', 20:'C'
  },
  mcComplex: {
    21:[1,3,4], 22:[1,3], 23:[1,2,4], 24:[1,3], 25:[1,2,4]
  },
  matching: {
    26:'C', 27:'E', 28:'A', 29:'F', 30:'B'
  },
  shortAnswer: {
    31: [
      'monodualis', 'makhluk monodualis', 'mahluk monodualis',
      'makhluk individu dan sosial', 'mahluk individu dan sosial',
      'individu dan sosial', 'makhluk individu sosial'
    ],
    32: [
      'agama', 'norma agama', 'norma keagamaan', 'agama islam',
      'agama kristen', 'agama hindu', 'agama buddha', 'agama katolik',
      'agama khonghucu'
    ],
    33: [
      'subak', 'sistem subak', 'irigasi subak', 'sistem irigasi subak',
      'pengairan subak', 'sistem pengairan subak'
    ],
    34: [
      'rumah gadang', 'gadang', 'rumah godang', 'godang',
      'rumah adat gadang', 'rumah adat minangkabau', 'rumah minangkabau'
    ],
    35: [
      'bhinneka tunggal ika', 'bhineka tunggal ika', 'bhinneka tunggalika',
      'bineta tunggal ika', 'binneka tunggal ika', 'bhineka tunggalika',
      'bhinneka tunggal ika', 'bhineka-tunggal-ika', 'bhinneka-tunggal-ika'
    ]
  },
  points: { mc: 2, mcComplex: 4, matching: 3, shortAnswer: 5 },
  maxScore: 100
};

/* ====== LAYOUT LEMBAR JAWABAN (mm) — A4 210×297 ====== */
const Layout = (() => {
  // Marker 8mm di 4 pojok, 15mm dari tepi (aman dari margin printer)
  const markers = [
    { id: 'TL', x: 15,  y: 15  },
    { id: 'TR', x: 195, y: 15  },
    { id: 'BR', x: 195, y: 282 },
    { id: 'BL', x: 15,  y: 282 }
  ];
  const markerSize = 8;
  const bubbleDiameter = 5;    // bubble seragam 5mm

  /* ===== Section I: Q1–20, 2 kolom ===== */
  const s1 = {
    headerY: 63,
    startY: 71,
    rowH: 6,
    left:  { numX: 22,  bubbles: [33,  44,  55,  66]  }, // Q1–10
    right: { numX: 110, bubbles: [121, 132, 143, 154] }  // Q11–20
  };

  /* ===== Section II: Q21–25, 4 checkbox ===== */
  const s2 = {
    headerY: 133,
    startY: 141,
    rowH: 7,
    numX: 22,
    bubbles: [45, 75, 105, 135]
  };

  /* ===== Section III: Q26–30, 7 pilihan A–G ===== */
  const s3 = {
    headerY: 176,
    startY: 184,
    rowH: 7,
    numX: 22,
    bubbles: [40, 56, 72, 88, 104, 120, 136]
  };

  /* ===== Section IV: Q31–35, garis isian ===== */
  const s4 = {
    headerY: 218,
    startY: 230,
    rowH: 9,
    numX: 22,
    lineStart: 32,
    lineEnd: 188
  };

  /* ===== Bangun map `bubbles` & `questions` ===== */
  const bubbles = {};
  const questions = {};

  for (let i = 0; i < 20; i++) {
    const q = i + 1;
    const isLeft = i < 10;
    const row = i % 10;
    const y = s1.startY + row * s1.rowH;
    const col = isLeft ? s1.left : s1.right;
    const bs = ['A','B','C','D'].map((opt, j) => ({
      q, option: opt, x: col.bubbles[j], y
    }));
    bubbles[`q${q}`] = bs;
    questions[q] = { numX: col.numX, y, type: 'mc', bubbles: bs };
  }

  for (let i = 0; i < 5; i++) {
    const q = 21 + i;
    const y = s2.startY + i * s2.rowH;
    const bs = [1,2,3,4].map((num, j) => ({
      q, option: num, x: s2.bubbles[j], y
    }));
    bubbles[`q${q}`] = bs;
    questions[q] = { numX: s2.numX, y, type: 'mcc', bubbles: bs };
  }

  for (let i = 0; i < 5; i++) {
    const q = 26 + i;
    const y = s3.startY + i * s3.rowH;
    const bs = 'ABCDEFG'.split('').map((opt, j) => ({
      q, option: opt, x: s3.bubbles[j], y
    }));
    bubbles[`q${q}`] = bs;
    questions[q] = { numX: s3.numX, y, type: 'match', bubbles: bs };
  }

  for (let i = 0; i < 5; i++) {
    const q = 31 + i;
    const y = s4.startY + i * s4.rowH;
    questions[q] = {
      numX: s4.numX, y, type: 'short',
      lineStart: s4.lineStart, lineEnd: s4.lineEnd
    };
  }

  return { markers, markerSize, bubbleDiameter, bubbles, questions,
           sections: { s1, s2, s3, s4 } };
})();
