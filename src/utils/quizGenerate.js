'use strict';

const { seededRandom, shuffle } = require('./quiz');

function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

function extractSentences(text) {
  return clean(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .map(s => s.replace(/^[\s•\-\d.)]+/, '').trim())
    .filter(s => s.length >= 35 && s.length <= 260 && /[a-zA-Z]{3}/.test(s));
}

function extractKeywords(text) {
  const stop = new Set(['the','and','for','with','that','this','from','are','was','were','have','has','not','but','you','your','their','about','into','which','what','when','where','how','why','can','will','would','should','could','there','they','them','then','than','also','more','most','some','such','only','used','using','been','being','each','other','over','under','between','during','before','after','through','these','those','its','our','out','one','two','three','all','any','may','might','must','does','did','doing','made','make','like','just','very','well','even','here','both','while','because','however','therefore','example','examples','important','following']);
  const words = clean(text).toLowerCase().match(/[a-z][a-z'-]{3,}/g) || [];
  const freq = new Map();
  for (const w of words) {
    if (stop.has(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  return [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);
}

function titleCase(s) { return s.replace(/\b[a-z]/g, c => c.toUpperCase()); }

// Offline deterministic generator. Produces editable MCQs from uploaded text
// or a topic name; no external API key required.
function generateLocal({ topic = '', text = '', count = 5, points = 1 }) {
  const rand = seededRandom(`${topic}:${text.slice(0, 500)}:${count}`);
  const n = Math.max(1, Math.min(30, Number(count) || 5));
  const pts = Math.max(0, Number(points) || 1);
  const sentences = extractSentences(text);
  const keywords = extractKeywords(`${topic} ${text}`);
  const questions = [];

  if (sentences.length >= 2) {
    // Reading-comprehension MCQs: pick the true statement, distractors are other sentences.
    for (let i = 0; i < n && i < sentences.length; i++) {
      const correct = sentences[i];
      const pool = shuffle(sentences.filter((_, j) => j !== i), rand).slice(0, 3);
      const distractors = pool.length >= 2 ? pool.slice(0, 2) : ['None of the above', 'All of the above'];
      const opts = shuffle([{ text: correct, correct: true }, ...distractors.map(d => ({ text: d, correct: false }))], rand);
      questions.push({
        prompt: `Which statement is supported by the study material? (${i + 1})`,
        type: 'multiple_choice', points: pts,
        options: opts,
      });
    }
  }

  const topicWords = keywords.length ? keywords : clean(topic).split(/\s+/).filter(w => w.length > 3);
  const templates = [
    t => `Which of the following is most closely associated with "${titleCase(t)}"?`,
    t => `What is a key concept when studying "${titleCase(t)}"?`,
    t => `Which term best fits the topic "${titleCase(t)}"?`,
    t => `When learning about "${titleCase(t)}", which idea is most relevant?`,
  ];
  let idx = 0;
  while (questions.length < n) {
    const focus = topicWords[idx % Math.max(1, topicWords.length)] || clean(topic) || 'the topic';
    const others = shuffle(topicWords.filter(w => w !== focus), rand).slice(0, 3);
    const distractors = others.length >= 2
      ? others.map(titleCase)
      : ['Unrelated concept', 'Not applicable', 'None of these'];
    const correct = titleCase(focus);
    const opts = shuffle([{ text: correct, correct: true }, ...distractors.slice(0, 3).map(d => ({ text: d, correct: false }))], rand);
    questions.push({
      prompt: templates[idx % templates.length](titleCase(focus)),
      type: 'multiple_choice', points: pts,
      options: opts,
    });
    idx++;
  }
  return { questions: questions.slice(0, n), source: 'local' };
}

// Optional OpenAI-compatible generator when OPENAI_API_KEY is configured.
async function generateWithAI({ topic = '', text = '', count = 5, points = 1 }) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return generateLocal({ topic, text, count, points });
  const n = Math.max(1, Math.min(30, Number(count) || 5));
  const pts = Math.max(0, Number(points) || 1);
  const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const prompt = `Create ${n} multiple-choice quiz questions about the topic "${topic}" using the following reference material if provided:\n${String(text || '').slice(0, 8000)}\nReturn ONLY valid JSON: {"questions":[{"prompt":"...","type":"multiple_choice","points":${pts},"options":[{"text":"...","correct":true},{"text":"...","correct":false}]}]} with exactly one correct option per question. No short-answer questions.`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4o-mini', temperature: 0.4, messages: [{ role: 'user', content: prompt }] }),
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error('AI provider error');
    const data = await res.json();
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const parsed = JSON.parse(String(content).replace(/^```json\s*/i, '').replace(/```$/i, '').trim());
    const questions = (parsed.questions || [])
      .filter(q => q && String(q.prompt || '').trim() && Array.isArray(q.options) && q.options.length >= 2 && q.options.some(o => o.correct))
      .map(q => ({
        prompt: String(q.prompt).slice(0, 4000),
        type: 'multiple_choice',
        points: pts,
        options: q.options.map(o => ({ text: String(o.text || '').slice(0, 1000), correct: !!o.correct })),
      }));
    if (questions.length) return { questions, source: 'ai' };
  } catch { /* fall back to offline generator */ }
  return generateLocal({ topic, text, count, points });
}

module.exports = { generateLocal, generateWithAI };
