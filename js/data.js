/* Kunci jawaban & layout — versi dengan varian jawaban fuzzy */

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

/* ====== LAYOUT LEMBAR JAWABAN (mm) ====== */
const Layout = (() => {
  const markers = [
    { id:'TL', x:18, y:18 },
    { id:'TR', x:192, y:18 },
    { id:'BR', x:192, y:279 },
    { id:'BL', x:18, y:279 }
  ];
  const markerSize = 8;
  const bubbleDiameter = 5.5;

  const bubbles = {};

  // --- Section 1: Q1–20, 2 kolom ---
  const s1 = { headerY: 48, startY: 56, rowH: 7.5 };
  const s1Cols = [22, 112]; // x posisi nomor soal
  for (let i = 0; i < 20; i++) {
    const col = i < 10 ? 0 : 1;
    const row = i % 10;
    const qNumX = s1Cols[col];
    const y = s1.startY + row * s1.rowH;
    bubbles[`q${i+1}`] = ['A','B','C','D'].map((opt, j) => ({
      q: i+1, option: opt,
      x: qNumX + 12 + j * 9.5, y
    }));
  }

  // --- Section 2: Q21–25, 4 checkbox per soal ---
  const s2 = { headerY: 138, startY: 146, rowH: 7 };
  for (let i = 0; i < 5; i++) {
    const y = s2.startY + i * s2.rowH;
    bubbles[`q${21+i}`] = [1,2,3,4].map((num, j) => ({
      q: 21+i, option: num,
      x: 35 + j * 11, y
    }));
  }

  // --- Section 3: Q26–30, 7 pilihan A–G ---
  const s3 = { headerY: 184, startY: 192, rowH: 6.5 };
  for (let i = 0; i < 5; i++) {
    const y = s3.startY + i * s3.rowH;
    bubbles[`q${26+i}`] = 'ABCDEFG'.split('').map((opt, j) => ({
      q: 26+i, option: opt,
      x: 35 + j * 10.5, y
    }));
  }

  // --- Section 4: Q31–35, garis isian ---
  const s4 = { headerY: 228, startY: 238, rowH: 8.5 };

  return { markers, markerSize, bubbleDiameter, bubbles, sections: { s1, s2, s3, s4 } };
})();
