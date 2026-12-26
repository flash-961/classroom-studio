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
  // Fast path: valid JSON (even with whitespace before colons) needs no repair.
  try { return JSON.parse(body); } catch { /* try repairs below */ }
  // Repair unquoted prompt text after a missing colon: "prompt"Unquoted text,"options"
  body = body.replace(/"(prompt|question|statement)"(?!\s*:)\s*([\s\S]*?)"?\s*(,\s*"(?:options|correct_answer|answer|type)")/g,
    (_, key, val, tail) => `"${key}": ` + JSON.stringify(val.trim()) + tail);
  const repaired = body
    .replace(/("(?:questions|prompt|question|statement|options|text|correct|type|points|explanation|answer|correct_answer|is_correct|question_type)")\s*(?![:\s,}\]])/g, '$1: ')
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
    if (!/"(?:prompt|question|statement)"/.test(piece) || !/"(?:options|correct_answer|answer)"/.test(piece)) continue;
    try {
      let fixed = piece
        .replace(/"(prompt|question|statement)"\s*:?\s*([^:"\[{\s][^\]]*?)(,\s*"(?:options|correct_answer|answer)")/,
          (_, key, val, tail) => `"${key}": ` + JSON.stringify(val.trim()) + tail)
        .replace(/("(?:prompt|question|statement|options|text|correct|questions|type|points|answer|correct_answer|is_correct|question_type)")\s*(?![:\s,}\]])/g, '$1: ');
      questions.push(JSON.parse(fixed));
    } catch { /* skip broken object */ }
  }
  return questions.length ? { questions } : null;
}

function asBool(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  const s = clean(v).toLowerCase();
  if (['true', 't', 'yes', 'y', 'correct', '1'].includes(s)) return true;
  if (['false', 'f', 'no', 'n', 'incorrect', '0'].includes(s)) return false;
  return null;
}

function optionTruth(text) {
  const s = clean(text).toLowerCase();
  if (['true', 't', 'yes', 'y', 'correct', '1'].includes(s)) return true;
  if (['false', 'f', 'no', 'n', 'incorrect', '0'].includes(s)) return false;
  return null;
}

function rawOptions(q) {
  const arr = Array.isArray(q && q.options) ? q.options : [];
  return arr.map(o => {
    if (typeof o === 'string') return { text: clean(o), correct: null };
    if (!o || typeof o !== 'object') return null;
    const flag = o.correct ?? o.is_correct ?? o.isCorrect ?? o.correct_answer;
    return {
      text: clean(o.text ?? o.option ?? o.label ?? o.answer ?? ''),
      correct: flag === undefined || flag === null ? null : asBool(flag),
    };
  }).filter(o => o && o.text && o.text.length < 500);
}

function declaredQuestionType(q) {
  return clean(q && (q.type || q.question_type || q.questionType))
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

function correctAnswerValue(q) {
  return q.correct_answer ?? q.answer ?? q.correct ?? q.correct_option ?? q.correctOption;
}

function normalizeTrueFalseQuestion(q, promptText, opts, points) {
  let correctBool = null;
  // Prefer an explicitly flagged option when the AI provided one.
  for (const o of opts) {
    if (o.correct === true) {
      const b = optionTruth(o.text);
      if (b !== null) correctBool = b;
    }
  }
  // Otherwise read correct_answer/answer (boolean, text, or option letter).
  if (correctBool === null) {
    const ans = correctAnswerValue(q);
    if (typeof ans === 'boolean') correctBool = ans;
    else if (typeof ans === 'number') correctBool = ans !== 0;
    else if (ans !== undefined && ans !== null && clean(ans) !== '') {
      const b = optionTruth(ans);
      if (b !== null) correctBool = b;
      else {
        const ansText = clean(ans).toLowerCase();
        const hit = opts.find(o => o.text.toLowerCase() === ansText);
        if (hit) {
          const b2 = optionTruth(hit.text);
          if (b2 !== null) correctBool = b2;
        } else if (/^[a-f]$/i.test(clean(ans))) {
          const idx = clean(ans).toUpperCase().charCodeAt(0) - 65;
          if (opts[idx]) {
            const b2 = optionTruth(opts[idx].text);
            if (b2 !== null) correctBool = b2;
          }
        }
      }
    }
  }
  const isTrue = correctBool === null ? true : correctBool;
  return {
    prompt: promptText.slice(0, 4000),
    type: 'true_false',
    points: Number(points) || 1,
    options: [{ text: 'True', correct: isTrue }, { text: 'False', correct: !isTrue }],
  };
}

function normalizeMultipleChoiceQuestion(q, promptText, opts, points) {
  if (opts.length < 2) return null;
  const ans = correctAnswerValue(q);
  if (!opts.some(o => o.correct === true) && ans !== undefined && ans !== null && clean(ans) !== '') {
    const ansText = clean(ans).toLowerCase();
    let hit = opts.find(o => o.text.toLowerCase() === ansText);
    if (!hit && typeof ans === 'string' && /^[a-f]$/i.test(clean(ans))) {
      const idx = clean(ans).toUpperCase().charCodeAt(0) - 65;
      if (opts[idx]) hit = opts[idx];
    }
    if (!hit && typeof ans === 'number' && Number.isInteger(ans)) {
      if (opts[ans]) hit = opts[ans];
      else if (ans > 0 && opts[ans - 1]) hit = opts[ans - 1];
    }
    if (hit) hit.correct = true;
  }
  if (!opts.some(o => o.correct === true)) opts[0].correct = true;
  let seenCorrect = false;
  const options = opts.map(o => {
    const c = o.correct === true && !seenCorrect;
    if (c) seenCorrect = true;
    return { text: o.text.trim(), correct: c };
  });
  return {
    prompt: promptText.slice(0, 4000),
    type: 'multiple_choice',
    points: Number(points) || 1,
    options: options.slice(0, 6),
  };
}

function normalizeAiQuestions(parsed, points) {
  const list = Array.isArray(parsed)
    ? parsed
    : (parsed && Array.isArray(parsed.questions) ? parsed.questions : (parsed && (parsed.prompt || parsed.question || parsed.statement) ? [parsed] : []));
  const out = [];
  for (const q of list) {
    if (!q || typeof q !== 'object') continue;
    const promptText = clean(q.prompt || q.question || q.statement || q.text);
    if (!promptText) continue;
    const opts = rawOptions(q);
    const declared = declaredQuestionType(q);
    const ans = correctAnswerValue(q);
    const lowerTexts = opts.map(o => o.text.toLowerCase());
    let type = 'multiple_choice';
    if (/(^|_)true_?(?:false|or_false)(_|$)|^(tf|boolean)$/.test(declared)) type = 'true_false';
    else if (/(^|_)(?:multiple_choice|mcq|multiple_select|single_choice)(_|$)/.test(declared)) type = 'multiple_choice';
    else if (lowerTexts.length === 2 && lowerTexts.includes('true') && lowerTexts.includes('false')) type = 'true_false';
    else if (!declared && opts.length < 2 && (typeof ans === 'boolean' || ['true', 'false'].includes(clean(ans).toLowerCase()))) type = 'true_false';

    if (type === 'true_false') {
      out.push(normalizeTrueFalseQuestion(q, promptText, opts, points));
    } else {
      const normalized = normalizeMultipleChoiceQuestion(q, promptText, opts, points);
      if (normalized) out.push(normalized);
    }
  }
  return out;
}

// Parse natural-language topic prompts such as
// "generate 1 mcqs and 1 true false question from software engineering subject"
// into a total count and per-type breakdown. Unsupported types are ignored.
function parsePromptIntent(text) {
  const t = String(text || '');
  let mcq = 0, tf = 0;
  const remainder = t
    .replace(/\b(\d{1,2})\s*(?:x\s*)?(?:mcqs?|multiple[-\s]*(?:choice|select))(?:[-\s]+questions?)?\b/gi,
      (_, n) => { mcq += Number(n) || 0; return ' '; })
    .replace(/\b(\d{1,2})\s*(?:x\s*)?(?:true\b[\s\/,&-]*(?:or|and)?[\s\/,&-]*\bfalse\b|t\s*\/\s*f|tf)(?:[-\s]+questions?)?\b/gi,
      (_, n) => { tf += Number(n) || 0; return ' '; });
  const generic = remainder.match(/\b(\d{1,2})\s+(?:[a-z][a-z-]*\s+){0,4}questions?\b/i);
  const genericTotal = generic ? Number(generic[1]) : 0;
  const typeTotal = mcq + tf;
  const total = Math.max(typeTotal, genericTotal) || 0;
  const hasMcq = /\bmcqs?\b|\bmultiple[-\s]*(?:choice|select)\b/i.test(t);
  const hasTf = /\btrue\b[\s\/,&-]*(?:or|and)?[\s\/,&-]*\bfalse\b|\bt\s*\/\s*f\b|\btf\b/i.test(t);
  const types = [];
  if (hasMcq) types.push('multiple_choice');
  if (hasTf) types.push('true_false');
  const typeCounts = [];
  if (mcq > 0) typeCounts.push({ type: 'multiple_choice', count: mcq });
  if (tf > 0) typeCounts.push({ type: 'true_false', count: tf });
  return { total, types, typeCounts };
}

function buildTypePlan(intent, target) {
  const total = Math.max(1, Math.min(30, Math.floor(Number(target)) || 1));
  const types = intent && Array.isArray(intent.types) && intent.types.length
    ? [...intent.types]
    : ['multiple_choice'];
  const counts = new Map();
  for (const tc of (intent && intent.typeCounts) || []) {
    if (tc && tc.type && tc.count > 0) counts.set(tc.type, (counts.get(tc.type) || 0) + tc.count);
  }
  for (const t of counts.keys()) if (!types.includes(t)) types.push(t);
  if (types.length === 1) return [{ type: types[0], count: total }];
  const known = [...counts.values()].reduce((a, b) => a + b, 0);
  if (known === total && types.every(t => counts.has(t))) {
    return types.map(t => ({ type: t, count: counts.get(t) }));
  }
  const weights = types.map(t => counts.get(t) || 1);
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map(w => (total * w) / weightSum);
  const alloc = raw.map(v => Math.floor(v));
  const left = total - alloc.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => (b.frac - a.frac) || (a.i - b.i));
  for (let k = 0; k < left; k++) alloc[order[k % order.length].i] += 1;
  // Make sure every requested type appears when there are enough questions.
  if (total >= types.length) {
    for (let i = 0; i < types.length; i++) {
      if (alloc[i] === 0) {
        let donor = -1;
        for (let j = 0; j < types.length; j++) {
          if (alloc[j] > 1 && (donor < 0 || alloc[j] > alloc[donor])) donor = j;
        }
        if (donor >= 0) { alloc[donor] -= 1; alloc[i] += 1; }
      }
    }
  }
  return types.map((t, i) => ({ type: t, count: alloc[i] })).filter(x => x.count > 0);
}

function buildPrompt({ topic = '', text = '', count = 5, points = 1, avoid = [], typePlan }) {
  let plan = Array.isArray(typePlan) ? typePlan.filter(p => p && p.count > 0) : [];
  if (!plan.length) plan = [{ type: 'multiple_choice', count: Math.max(1, Math.min(30, Number(count) || 5)) }];
  const n = plan.reduce((a, p) => a + p.count, 0);
  const hasTf = plan.some(p => p.type === 'true_false');
  const hasMcq = plan.some(p => p.type === 'multiple_choice');
  const mix = plan.map(p => `${p.count} ${p.type === 'true_false' ? 'true/false' : 'multiple-choice (MCQ)'}`).join(' + ');
  const rules = [];
  if (hasMcq) rules.push('- For each multiple-choice question: exactly 4 short options (under 140 characters each) and exactly ONE correct option. Distractors must be plausible but clearly incorrect; never use "None of the above" or "All of the above".');
  if (hasTf) rules.push('- For each true/false question: write a clear statement as the prompt, with "type":"true_false" and options exactly [{"text":"True","correct":true},{"text":"False","correct":false}] (or the reverse when False is correct).');
  rules.push('- Do not copy long raw lines or separator dashes from notes; write clear, concise questions testing real understanding.');
  const mcqShape = '{"type":"multiple_choice","prompt":"...","options":[{"text":"...","correct":true},{"text":"...","correct":false},{"text":"...","correct":false},{"text":"...","correct":false}]}';
  const tfShape = '{"type":"true_false","prompt":"...","options":[{"text":"True","correct":true},{"text":"False","correct":false}]}';
  const shapeItems = [];
  if (hasMcq) shapeItems.push(mcqShape);
  if (hasTf) shapeItems.push(tfShape);
  const shape = `{"questions":[${shapeItems.join(',')}]}`;
  return `You are an expert teacher creating a quiz. Create exactly ${n} original, accurate questions (${mix}) about the request below${text ? ', based strictly on the provided study material' : ''}.

Required question types for this batch: ${mix}. Follow these exact type counts for this batch; ignore any different total/type count wording in the user request because the request has already been split into batches.
Topic / request: ${clean(topic) || 'the provided study material'}
${text ? `Study material:\n${String(text).slice(0, 4000)}\n` : ''}Rules:
${rules.join('\n')}
${avoid.length ? `- Do NOT repeat these already-generated questions:\n${avoid.map((p, i) => (i + 1) + '. ' + p).join('\n')}\n` : ''}- Return ONLY compact valid JSON (no markdown) in this exact shape:
${shape}`;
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

async function callAI(args, { key, base, model, isGroq }) {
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
        temperature: 0.35,
        max_tokens: isGroq ? 750 : 2200, // Groq free tier caps output tokens per minute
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
  return normalizeAiQuestions(parseJsonLoose(content), args.points);
}

async function generateWithAI(args) {
  const provider = await resolveProvider();
  if (!provider.key) {
    const err = new Error('AI question generator is not configured. Ask an administrator to add an API key in Admin > Settings > Quiz question generator (AI).');
    err.status = 503;
    throw err;
  }
  const intent = parsePromptIntent(args.topic);
  const explicit = Number(args.count) > 0 ? Math.floor(Number(args.count)) : 0;
  const inferred = intent.total > 0 ? Math.floor(intent.total) : 0;
  const target = Math.max(1, Math.min(30, explicit || inferred || 5));
  const plan = buildTypePlan(intent, target);
  const remaining = plan.map(p => ({ ...p }));
  const totalRemaining = () => remaining.reduce((a, p) => a + p.count, 0);
  const questions = [];
  const seen = new Set();
  let emptyBatches = 0;

  while (totalRemaining() > 0 && emptyBatches < 2) {
    const batchPlan = [];
    let slots = Math.min(3, totalRemaining());
    for (const r of remaining) {
      if (slots <= 0) break;
      const take = Math.min(r.count, slots);
      if (take > 0) { batchPlan.push({ type: r.type, count: take }); slots -= take; }
    }
    const batchSize = batchPlan.reduce((a, p) => a + p.count, 0);
    let batch = [];
    for (let attempt = 0; attempt < 3 && batch.length === 0; attempt++) {
      try {
        batch = await callAI({ ...args, count: batchSize, points: args.points, typePlan: batchPlan, avoid: questions.map(q => q.prompt) }, provider);
      } catch (err) {
        if (attempt === 2) throw err;
        // Rate limit / transient error: back off briefly and retry.
        await new Promise(r => setTimeout(r, 18000));
      }
    }
    let accepted = 0;
    for (const q of batch) {
      if (accepted >= batchSize) break;
      const slot = remaining.find(r => r.type === q.type && r.count > 0);
      if (!slot) continue;
      const key = q.prompt.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!key || seen.has(key)) continue;
      seen.add(key);
      questions.push(q);
      slot.count -= 1;
      accepted += 1;
    }
    if (!accepted) emptyBatches++;
    else emptyBatches = 0;
    // Pace requests on Groq free tier (output token limit per minute).
    if (provider.isGroq && totalRemaining() > 0) await new Promise(r => setTimeout(r, 20000));
  }
  if (!questions.length) {
    const err = new Error('The AI returned an unexpected format. Please try again or adjust the topic/number of questions.');
    err.status = 502;
    throw err;
  }
  return { questions: questions.slice(0, target), source: 'ai' };
}

module.exports = {
  generateWithAI,
  resolveProvider,
  parsePromptIntent,
  buildTypePlan,
  normalizeAiQuestions,
  buildPrompt,
};
