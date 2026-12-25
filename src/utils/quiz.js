'use strict';

// Deterministic per-student PRNG so a student's question/option order stays
// stable across reloads while differing between students.
function seededRandom(seed) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h += 0x6D2B79F5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const allowedType = t => (t === 'multiple_choice' || t === 'true_false' ? t : 'multiple_choice');

// Build the question set one student will receive. Only MCQ / true_false are
// allowed; correct flags are kept server-side and stripped before sending.
function buildQuizSnapshot(cw, studentId) {
  const quiz = cw.quiz || {};
  const rand = seededRandom(`${cw._id}:${studentId}`);
  const source = (quiz.questions || [])
    .filter(q => q && String(q.prompt || '').trim())
    .map(q => ({
      _id: String(q._id),
      prompt: String(q.prompt),
      type: allowedType(q.type),
      points: Number(q.points) || 0,
      options: (q.options || []).filter(o => o && String(o.text || '').trim()).map(o => ({
        _id: String(o._id),
        text: String(o.text),
        correct: !!o.correct,
      })),
      explanation: String(q.explanation || ''),
    }))
    .filter(q => q.options.length >= 2 && q.options.some(o => o.correct));

  const count = Number(quiz.questionCount) || 0;
  let chosen = quiz.shuffleQuestions === false ? source : shuffle(source, rand);
  if (count > 0 && count < chosen.length) chosen = chosen.slice(0, count);
  if (quiz.shuffleOptions !== false) {
    chosen = chosen.map(q => ({ ...q, options: shuffle(q.options, rand) }));
  }
  return chosen;
}

// Strip answer keys before responding to a student.
function sanitizeQuestions(questions) {
  return (questions || []).map(q => ({
    _id: q._id,
    prompt: q.prompt,
    type: q.type,
    points: q.points,
    options: (q.options || []).map(o => ({ _id: o._id, text: o.text })),
  }));
}

// Auto-grade an attempt strictly against the student's assigned question set.
// Short-answer questions are not supported (removed completely).
function gradeQuiz(questions, answers) {
  const qs = questions || [];
  const byId = new Map((answers || []).map(a => [String(a.questionId), a]));
  let autoScore = 0;
  let maxScore = 0;
  const graded = qs.map(q => {
    const pts = Number(q.points) || 0;
    maxScore += pts;
    const a = byId.get(String(q._id)) || {};
    const correctIds = (q.options || []).filter(o => o.correct).map(o => String(o._id)).sort();
    const selected = (a.selectedOptionIds || []).map(String).sort();
    const correct = correctIds.length > 0 && correctIds.length === selected.length && correctIds.every((id, i) => id === selected[i]);
    if (correct) autoScore += pts;
    return { questionId: q._id, selectedOptionIds: selected, correct, pointsAwarded: correct ? pts : 0 };
  });
  return { answers: graded, autoScore, maxScore, needsManualGrading: false };
}

module.exports = { seededRandom, shuffle, buildQuizSnapshot, sanitizeQuestions, gradeQuiz, allowedType };
