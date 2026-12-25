'use strict';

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
    if (!opts.some(o => o && o.correct) && q.correct_answer) {
      opts = opts.map(o => (typeof o === 'string' ? { text: o } : o))
        .map(o => ({ ...o, correct: clean(o.text).toLowerCase() === clean(q.correct_answer).toLowerCase() }));
    } else {
      opts = opts.map(o => (typeof o === 'string' ? { text: o, correct: false } : o));
    }
    opts = opts.filter(o => o && String(o.text || '').trim() && String(o.text).length < 500);
    if (opts.length < 2) continue;
    if (!opts.some(o => o.correct)) opts[0].correct = true;
    let seenCorrect = false;
    opts = opts.map(o => {
      const c = !!o.correct && !seenCorrect;
      if (c) seenCorrect = true;
      return { text: String(o.text).trim(), correct: c };
    });
    out.push({
      prompt: String(q.prompt).trim().slice(0, 4000),
      type: 'multiple_choice',
      points,
      options: opts.slice(0, 6),
    });
  }
  return out;
}

function buildPrompt({ topic = '', text = '', count = 5, points = 1 }) {
  const n = Math.max(1, Math.min(10, Number(count) || 5));
  return `You are an expert teacher creating a quiz. Write ${n} original, accurate multiple-choice questions about the topic below${text ? ', based strictly on the provided study material' : ''}.

Topic: ${clean(topic) || 'the provided study material'}
${text ? `Study material:\n${String(text).slice(0, 4000)}\n` : ''}
Rules:
- Every question must have exactly 4 short options (under 140 characters each) and exactly ONE correct option.
- Distractors must be plausible but clearly incorrect; never use "None of the above" or "All of the above".
- Do not copy long raw lines or separator dashes from notes; write clear, concise questions testing real understanding.
- Return ONLY compact valid JSON in this exact shape:
{"questions":[{"prompt":"...","options":[{"text":"...","correct":true},{"text":"...","correct":false},{"text":"...","correct":false},{"text":"...","correct":false}]}]}`;
}

async function resolveProvider() {
  const cfg = await getSettings();
  const envKey = process.env.OPENAI_API_KEY || '';
  const key = envKey || cfg.quizAiApiKey || '';
  const rawBase = process.env.OPENAI_BASE_URL || cfg.quizAiBaseUrl || '';
  const isGroqKey = key.startsWith('gsk_');
  const base = (rawBase || (isGroqKey ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1')).replace(/\/$/, '');
  const rawModel = process.env.OPENAI_MODEL || cfg.quizAiModel || '';
  // Groq free-tier models currently available (llama-3.3-70b-versatile was retired).
  const model = rawModel || (isGroqKey ? 'qwen/qwen3.8-27b' : 'gpt-4o-mini');
  return { key, base, model, isGroq: base.includes('groq.com') };
}

async function generateWithAI(args) {
  const { key, base, model, isGroq } = await resolveProvider();
  if (!key) {
    const err = new Error('AI question generator is not configured. Ask an administrator to add an API key in Admin > Settings > Quiz question generator (AI).');
    err.status = 503;
    throw err;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  let response;
  try {
    response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: isGroq ? 800 : 1800, // Groq free tier caps output tokens per minute
        messages: [{ role: 'user', content: buildPrompt(args) }],
      }),
    });
  } catch {
    const err = new Error('Could not reach the AI provider. Check the API base URL in Admin Settings.');
    err.status = 502;
    throw err;
  } finally { clearTimeout(timer); }

  const rawBody = await response.text();
  if (!response.ok) {
    let msg = `AI provider error (${response.status})`;
    try { const j = JSON.parse(rawBody); if (j && j.error && j.error.message) msg = j.error.message; } catch {}
    const err = new Error(`AI generator failed: ${msg}. Check the API key and model in Admin > Settings.`);
    err.status = 502;
    throw err;
  }
  let content = '';
  try {
    const data = JSON.parse(rawBody);
    content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || '';
  } catch { /* handled below */ }
  const questions = normalizeAiQuestions(parseJsonLoose(content), args.points);
  if (!questions.length) {
    const err = new Error('The AI returned an unexpected format. Please try again or adjust the topic/number of questions.');
    err.status = 502;
    throw err;
  }
  return { questions, source: 'ai' };
}

module.exports = { generateWithAI, resolveProvider };
