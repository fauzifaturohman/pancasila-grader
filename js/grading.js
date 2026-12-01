/* Logika penilaian */

const Grading = (() => {

  function normalize(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function grade(studentAnswers) {
    const K = ANSWER_KEY;
    const P = K.points;
    const result = { sections: {}, total: 0, max: K.maxScore };

    // --- Bagian I ---
    let s1 = 0, d1 = [];
    for (let q = 1; q <= 20; q++) {
      const correct = K.mc[q];
      const student = studentAnswers.mc[q];
      const ok = student === correct;
      if (ok) s1 += P.mc;
      d1.push({ q, student, correct, ok });
    }
    result.sections.mc = { name: 'I. Pilihan Ganda', score: s1, max: 20 * P.mc, details: d1 };

    // --- Bagian II ---
    let s2 = 0, d2 = [];
    for (let q = 21; q <= 25; q++) {
      const correct = K.mcComplex[q].slice().sort((a, b) => a - b);
      const student = (studentAnswers.mcComplex[q] || []).slice().sort((a, b) => a - b);
      const ok = correct.length === student.length && correct.every((v, i) => v === student[i]);
      if (ok) s2 += P.mcComplex;
      d2.push({ q, student: student.join(',') || '-', correct: correct.join(','), ok });
    }
    result.sections.mcComplex = { name: 'II. PG Kompleks', score: s2, max: 5 * P.mcComplex, details: d2 };

    // --- Bagian III ---
    let s3 = 0, d3 = [];
    for (let q = 26; q <= 30; q++) {
      const correct = K.matching[q];
      const student = studentAnswers.matching[q];
      const ok = student === correct;
      if (ok) s3 += P.matching;
      d3.push({ q, student, correct, ok });
    }
    result.sections.matching = { name: 'III. Menjodohkan', score: s3, max: 5 * P.matching, details: d3 };

    // --- Bagian IV ---
    let s4 = 0, d4 = [];
    for (let q = 31; q <= 35; q++) {
      const correctList = K.shortAnswer[q];
      const student = normalize(studentAnswers.shortAnswer[q]);
      const ok = correctList.some(c => normalize(c) === student);
      if (ok) s4 += P.shortAnswer;
      d4.push({ q, student: studentAnswers.shortAnswer[q] || '-', correct: correctList[0], ok });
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

  return { grade };
})();
