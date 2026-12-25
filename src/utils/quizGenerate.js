'use strict';

const { seededRandom, shuffle } = require('./quiz');
const { getSettings } = require('./settings');

function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

function parseJsonLoose(raw) {
  let t = String(raw || '').trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let body = t.slice(start, end + 1);
  // Repair unquoted prompt text after a missing colon: "prompt"Unquoted text,"options"
  body = body.replace(/"prompt"\s*(?!:)([\s\S]*?)"?\s*(,\s*"options")/g, (_, val, tail) => '"prompt": ' + JSON.stringify(val.trim()) + tail);
  // Repair common LLM JSON typos: missing colon after a key, trailing commas.
  const repaired = body
    .replace(/("(?:questions|prompt|options|text|correct|type|points|explanation)")\s*(?![:\s,}\]])/g, '$1: ')
    .replace(/,\s*([}\]])/g, '$1');
  for (const candidate of [body, repaired]) {
    try { return JSON.parse(candidate); } catch { /* try next */ }
  }
  // Salvage individual complete question objects even if the wrapper/typo breaks JSON.
  const questions = [];
  for (let startIdx = 0; startIdx < body.length; startIdx++) {
    if (body[startIdx] !== '{') continue;
    let depth = 0, inStr = false, esc = false, endIdx = -1;
    for (let i = startIdx; i < body.length; i++) {
      const ch = body[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) { endIdx = i; break; } }
    }
    if (endIdx < 0) continue;
    const piece = body.slice(startIdx, endIdx + 1);
    if (!piece.includes('"prompt"') || !piece.includes('"options"')) continue;
    try {
      let fixed = piece.replace(/"prompt"\s*:?\s*([^:"\[{\s][^\]]*?)(,\s*"options")/, (_, val, tail) => '"prompt": ' + JSON.stringify(val.trim()) + tail);
      fixed = fixed.replace(/("(?:prompt|options|text|correct|questions|type|points)")\s*(?![:\s,}\]])/g, '$1: ');
      questions.push(JSON.parse(fixed));
    } catch { /* skip broken object */ }
  }
  return questions.length ? { questions } : null;
}

function normalizeAiQuestions(parsed, points) {
  let list = parsed && Array.isArray(parsed.questions) ? parsed.questions : (parsed && parsed.prompt ? [parsed] : []);
  const out = [];
  for (const q of list) {
    if (!q || !String(q.prompt || '').trim()) continue;
    let opts = Array.isArray(q.options) ? q.options : [];
    // Some models return "correct_answer" as a string instead of flags on options.
    if (!opts.some(o => o && o.correct) && q.correct_answer) {
      opts = opts.map(o => (typeof o === 'string' ? { text: o } : o))
        .map(o => ({ ...o, correct: clean(o.text).toLowerCase() === clean(q.correct_answer).toLowerCase() }));
    } else {
      opts = opts.map(o => (typeof o === 'string' ? { text: o, correct: false } : o));
    }
    opts = opts.filter(o => o && String(o.text || '').trim() && String(o.text).length < 500);
    if (opts.length < 2) continue;
    if (!opts.some(o => o.correct)) opts[0].correct = true;
    // Keep exactly one correct option (single-answer MCQ).
    let seenCorrect = false;
    opts = opts.map(o => {
      const c = !!o.correct && !seenCorrect;
      if (c) seenCorrect = true;
      return { text: String(o.text).trim(), correct: c };
    });
    if (opts.length < 2 || opts.length > 6) opts = opts.slice(0, 6);
    out.push({
      prompt: String(q.prompt).trim().slice(0, 4000),
      type: 'multiple_choice',
      points,
      options: opts,
    });
  }
  return out;
}

function buildPrompt({ topic = '', text = '', count = 5, points = 1 }) {
  const n = Math.max(1, Math.min(30, Number(count) || 5));
  return `You are an expert teacher creating a quiz. Write ${n} original, accurate multiple-choice questions about the topic below${text ? ', based strictly on the provided study material' : ''}.

Topic: ${clean(topic) || 'the provided study material'}
${text ? `Study material:\n${String(text).slice(0, 6000)}\n` : ''}
Rules:
- Every question must have exactly 4 options and exactly ONE correct option.
- Distractors must be plausible but clearly incorrect; never use "None of the above", "All of the above", or irrelevant filler.
- Do not copy long raw lines or separator dashes from the notes; write clear, concise question prompts and options (under 160 characters each).
- Test real understanding (definitions, facts, cause/effect, differences), not trivial "Which statement is supported" guessing.
- Return ONLY valid JSON in this exact shape:
{"questions":[{"prompt":"...","options":[{"text":"...","correct":true},{"text":"...","correct":false},{"text":"...","correct":false},{"text":"...","correct":false}]}]}`;
}

async function fetchJsonWithTimeout(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) return null;
    return await res.text();
  } catch { return null; }
  finally { clearTimeout(timer); }
}

// 1) OpenAI-compatible provider when a key is configured in env or Admin Settings.
async function generateOpenAI(args) {
  const cfg = process.env.OPENAI_API_KEY ? {} : await getSettings();
  const key = process.env.OPENAI_API_KEY || cfg.quizAiApiKey;
  if (!key) return null;
  const base = (process.env.OPENAI_BASE_URL || cfg.quizAiBaseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.OPENAI_MODEL || cfg.quizAiModel || 'gpt-4o-mini';
  const raw = await fetchJsonWithTimeout(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      messages: [{ role: 'user', content: buildPrompt(args) }],
    }),
  }, 45000);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const qs = normalizeAiQuestions(parseJsonLoose(content), args.points);
    if (qs.length) return { questions: qs, source: 'ai', provider: 'openai' };
  } catch { /* fallback */ }
  return null;
}

// 2) Free hosted LLM (no API key required) as the default generator.
async function generatePollinations(args) {
  const url = 'https://text.pollinations.ai/' + encodeURIComponent(buildPrompt(args)) + '?model=openai';
  let raw = await fetchJsonWithTimeout(url, { method: 'GET' }, 30000);
  if (!raw) {
    // Free tier allows one reply every ~45s per network; wait out the cooldown and retry once.
    await new Promise(r => setTimeout(r, 46000));
    raw = await fetchJsonWithTimeout(url, { method: 'GET' }, 30000);
  }
  if (raw) {
    const qs = normalizeAiQuestions(parseJsonLoose(raw), args.points);
    if (qs.length) return { questions: qs, source: 'ai', provider: 'pollinations' };
    console.warn('[quiz-generate] AI response could not be parsed:', String(raw).slice(0, 2000));
  } else {
    console.warn('[quiz-generate] AI provider unavailable (rate-limited or offline)');
  }
  return null;
}

// 3) Offline fallback: clean lines first, then build simple MCQs (basic quality).
function extractSentences(text) {
  return clean(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .map(s => s.replace(/^[\s•\-\d.)]+/, '').trim())
    .filter(s => s.length >= 30 && s.length <= 180 && /[a-zA-Z]{4}/.test(s) && !/^-{3,}/.test(s) && (s.match(/[-_=]/g) || []).length < 6);
}

function extractKeywords(text) {
  const stop = new Set(['the','and','for','with','that','this','from','are','was','were','have','has','not','but','you','your','their','about','into','which','what','when','where','how','why','can','will','would','should','could','there','they','them','then','than','also','more','most','some','such','only','used','using','been','being','each','other','over','under','between','during','before','after','through','these','those','its','our','out','one','two','three','all','any','may','might','must','does','did','doing','made','make','like','just','very','well','even','here','both','while','because','however','therefore','example','examples','important','following']);
  const words = clean(text).toLowerCase().match(/[a-z][a-z'-]{3,}/g) || [];
  const freq = new Map();
  for (const w of words) { if (!stop.has(w)) freq.set(w, (freq.get(w) || 0) + 1); }
  return [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);
}

function titleCase(s) { return s.replace(/\b[a-z]/g, c => c.toUpperCase()); }

function generateLocal({ topic = '', text = '', count = 5, points = 1 }) {
  const rand = seededRandom(`${topic}:${text.slice(0, 500)}:${count}`);
  const n = Math.max(1, Math.min(30, Number(count) || 5));
  const pts = Math.max(0, Number(points) || 1);
  const sentences = extractSentences(text);
  const keywords = extractKeywords(`${topic} ${text}`);
  const questions = [];

  if (sentences.length >= 3) {
    for (let i = 0; i < n && i < sentences.length; i++) {
      const correct = sentences[i];
      const pool = shuffle(sentences.filter((_, j) => j !== i), rand).slice(0, 3);
      const opts = shuffle([{ text: correct, correct: true }, ...pool.map(d => ({ text: d, correct: false }))], rand);
      questions.push({ prompt: `Which statement accurately reflects the study material on "${titleCase(topic || keywords[0] || 'this topic')}"?`, type: 'multiple_choice', points: pts, options: opts });
    }
  }
  const topicWords = keywords.length ? keywords : clean(topic).split(/\s+/).filter(w => w.length > 3);
  const templates = [
    t => `Which concept is most closely associated with "${titleCase(t)}"?`,
    t => `What is a key term when studying "${titleCase(t)}"?`,
    t => `Which of the following best fits the topic "${titleCase(t)}"?`,
  ];
  let idx = 0;
  while (questions.length < n) {
    const focus = topicWords[idx % Math.max(1, topicWords.length)] || clean(topic) || 'the topic';
    const distractors = shuffle(topicWords.filter(w => w !== focus), rand).slice(0, 3).map(titleCase);
    while (distractors.length < 3) distractors.push(['Unrelated term', 'Not applicable', 'None of these'][distractors.length]);
    questions.push({
      prompt: templates[idx % templates.length](titleCase(focus)),
      type: 'multiple_choice', points: pts,
      options: shuffle([{ text: titleCase(focus), correct: true }, ...distractors.slice(0, 3).map(d => ({ text: d, correct: false }))], rand),
    });
    idx++;
  }
  return { questions: questions.slice(0, n), source: 'local', warning: 'AI service unavailable - generated basic practice questions; please review and edit.' };
}

async function generateWithAI(args) {
  return (await generateOpenAI(args)) || (await generatePollinations(args)) || generateLocal(args);
}

module.exports = { generateLocal, generateWithAI };
