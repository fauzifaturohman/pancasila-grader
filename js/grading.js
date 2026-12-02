/* Logika penilaian — versi dengan fuzzy matching */

const Grading = (() => {

  function normalize(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ====== Levenshtein distance ====== */
  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const m = a.length, n = b.length;
    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      for (let j = 1; j <= n; j++) {
        const cost = a[i-1] === b[j-1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j-1] + 1, prev[j-1] + cost);
      }
      [prev, curr] = [curr, prev];
    }
    return prev[n];
  }

  /* ====== Phonetic normalization untuk nama/kata Indonesia ====== */
  function phonetic(s) {
    return normalize(s)
      .replace(/bh/g, 'b')
      .replace(/dh/g, 'd')
      .replace(/th/g, 't')
      .replace(/kh/g, 'k')
      .replace(/ng/g, 'n')
      .replace(/ny/g, 'n')
      .replace(/sy/g, 's')
      .replace(/ck/g, 'k')
      .replace(/oe/g, 'u')
      .replace(/dj/g, 'j')
      .replace(/tj/g, 'c')
      .replace(/(.)\1+/g, '$1'); // hapus huruf dobel
  }

  /* ====== Fuzzy match score (0..1) ====== */
  function fuzzyScore(a, b) {
    const na = normalize(a), nb = normalize(b);
    if (!na || !nb) return 0;
    if (na === nb) return 1;
    if (na.includes(nb) || nb.includes(na)) return 0.95;

    const pa = phonetic(a), pb = phonetic(b);
    if (pa === pb) return 0.98;

    const dist = levenshtein(na, nb);
    const maxLen = Math.max(na.length, nb.length);
    return Math.max(0, 1 - dist / maxLen);
  }

  /* ====== Cek isian singkat dengan fuzzy ====== */
  function checkShortAnswer(studentText, keyList, threshold = 0.70) {
    if (!studentText || !studentText.trim()) return { ok: false, score: 0, bestMatch: null };
    let best = { score: 0, match: null };
    for (const k of keyList) {
      const s = fuzzyScore(studentText, k);
      if (s > best.score) best = { score: s, match: k };
    }
    return {
      ok: best.score >= threshold,
      score: best.score,
      bestMatch: best.match,
      threshold
    };
  }

  function grade(studentAnswers) {
    const K = ANSWER_KEY;
    const P = K.points;
    const result = { sections: {}, total: 0, max: K.maxScore };

    // Bagian I
    let s1 = 0, d1 = [];
    for (let q = 1; q <= 20; q++) {
      const correct = K.mc[q];
      const student = studentAnswers.mc[q];
      const ok = student === correct;
      if (ok) s1 += P.mc;
      d1.push({ q, student, correct, ok });
    }
    result.sections.mc = { name: 'I. Pilihan Ganda', score: s1, max: 20 * P.mc, details: d1 };

    // Bagian II
    let s2 = 0, d2 = [];
    for (let q = 21; q <= 25; q++) {
      const correct = K.mcComplex[q].slice().sort((a, b) => a - b);
      const student = (studentAnswers.mcComplex[q] || []).slice().sort((a, b) => a - b);
      const ok = correct.length === student.length && correct.every((v, i) => v === student[i]);
      if (ok) s2 += P.mcComplex;
      d2.push({ q, student: student.join(',') || '-', correct: correct.join(','), ok });
    }
    result.sections.mcComplex = { name: 'II. PG Kompleks', score: s2, max: 5 * P.mcComplex, details: d2 };

    // Bagian III
    let s3 = 0, d3 = [];
    for (let q = 26; q <= 30; q++) {
      const correct = K.matching[q];
      const student = studentAnswers.matching[q];
      const ok = student === correct;
      if (ok) s3 += P.matching;
      d3.push({ q, student, correct, ok });
    }
    result.sections.matching = { name: 'III. Menjodohkan', score: s3, max: 5 * P.matching, details: d3 };

    // Bagian IV — fuzzy match
    let s4 = 0, d4 = [];
    for (let q = 31; q <= 35; q++) {
      const correctList = K.shortAnswer[q];
      const student = studentAnswers.shortAnswer[q] || '';
      const check = checkShortAnswer(student, correctList);
      if (check.ok) s4 += P.shortAnswer;
      d4.push({
        q,
        student: student || '-',
        correct: correctList[0],
        ok: check.ok,
        fuzzyScore: check.score,
        bestMatch: check.bestMatch
      });
    }
    result.sections.shortAnswer = { name: 'IV. Isian Singkat', score: s4, max: 5 * P.shortAnswer, details: d4 };

    result.total = s1 + s2 + s3 + s4;
    result.grade = gradeLetter(result.total, result.max);
    return result;
  }

  function gradeLetter(score, max) {
    const pct = (score / max) * 100;
    if (pct >= 90) return { letter: 'A', label: 'Sangat Baik', color: '#16a34a' };
    if (pct >= 80) return { letter: 'B', label: 'Baik', color: '#2563eb' };
    if (pct >= 70) return { letter: 'C', label: 'Cukup', color: '#d97706' };
    if (pct >= 60) return { letter: 'D', label: 'Kurang', color: '#dc2626' };
    return { letter: 'E', label: 'Sangat Kurang', color: '#991b1b' };
  }

  return { grade, fuzzyScore, checkShortAnswer, levenshtein };
})();
