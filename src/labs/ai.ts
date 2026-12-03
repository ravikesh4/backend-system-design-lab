import { code, list, objTable, stats } from '../engine/panels';
import { fmtMs } from '../engine/sim/util';
import type { PacketSpec } from '../engine/tracer';
import { defineLab, type ListItem } from '../engine/types';
import { edges, n, WAN } from './common';
import { analyze } from './realtime-search';

/* ------------------------------------------------------------------ */
/* RAG: embeddings + vector search                                     */
/* ------------------------------------------------------------------ */

const HANDBOOK = [
  'Vacation: full-time employees get 24 days of paid leave per year. Unused days carry over up to 5 days.',
  'Sick leave: up to 12 paid sick days per year. A doctor note is needed after 3 consecutive days.',
  'Expenses: submit receipts within 30 days in the finance portal. Meals are reimbursed up to 50 USD per day while travelling.',
  'Laptops: every engineer gets a laptop refresh every 3 years. Report lost devices to IT security within 24 hours.',
  'Remote work: you may work remotely up to 3 days a week. Core hours are 11:00 to 16:00 local time.',
  'Parental leave: 16 weeks of fully paid parental leave for all parents, usable within the first year.',
  'Security: enable two-factor authentication on all accounts. Never share passwords, even with IT.',
  'Onboarding: new hires get a buddy for their first 30 days and a laptop on day one.',
];
const SYN: Record<string, string> = { holiday: 'vacat', holidai: 'vacat', vacation: 'vacat', vacat: 'vacat', pto: 'vacat', off: 'leav', leave: 'leav', leav: 'leav', ill: 'sick', sick: 'sick', reimburs: 'expens', expens: 'expens', receipt: 'expens', home: 'remot', remote: 'remot', remot: 'remot', wfh: 'remot', computer: 'laptop', laptop: 'laptop', baby: 'parent', parent: 'parent', maternity: 'parent', paternity: 'parent', '2fa': 'two-factor', password: 'secur' };
const toks = (text: string) => analyze(text).map((t) => SYN[t] ?? t);
/** Vocabulary of the handbook: one vector dimension per distinct term. */
const VOCAB = [...new Set(HANDBOOK.flatMap(toks))].sort();
const DIM = VOCAB.length;

/**
 * Toy embedding: bag-of-words over the handbook vocabulary (after stemming and a few synonyms),
 * normalised to length 1. Words outside the vocabulary still count towards the length, so
 * off-topic questions score low. Real systems use a neural embedding model.
 */
function embed(text: string): number[] {
  const v = new Array<number>(DIM).fill(0);
  let unknown = 0;
  for (const tok of toks(text)) {
    const k = VOCAB.indexOf(tok);
    if (k >= 0) v[k] += 1;
    else unknown += 1;
  }
  const norm = Math.sqrt(v.reduce((a, x) => a + x * x, 0) + unknown) || 1;
  return v.map((x) => x / norm);
}
const cosine = (a: number[], b: number[]) => a.reduce((s, x, k) => s + x * b[k], 0);

interface RagWorld {
  vectors: { id: number; text: string; vec: number[] }[];
  results: ListItem[];
  prompt: string;
  answer: string;
}

export const rag = defineLab({
  id: 'rag',
  title: 'RAG: embeddings, vector search, grounded answers',
  category: 'AI in the backend',
  topics: ['RAGs', 'Embeddings', 'Vectors', 'How LLMs work?'],
  summary: 'Ingest an employee handbook: split it into chunks, turn each chunk into a vector, store it. A question is embedded the same way, the nearest chunks are retrieved by cosine similarity and pasted into the LLM prompt, so the answer is grounded in your data.',
  learn: [
    'An LLM only knows its training data. Retrieval-Augmented Generation fetches relevant private documents at question time and puts them in the prompt.',
    'Embeddings map text to vectors so that similar meaning → nearby vectors. Similarity is usually the cosine of the angle between them.',
    'A vector database (pgvector, Pinecone, Qdrant, Weaviate) stores vectors and finds the top-k nearest quickly with approximate indexes (HNSW).',
    'Good chunking, metadata filters and citing sources matter as much as the model.',
    'Note: this lab uses a toy embedding (word counts over the handbook vocabulary, plus a few synonyms) so it runs offline. Real embedding models capture meaning far better.',
  ],
  tryThis: ['Ingest the handbook, then ask "How many vacation days do I get?"', 'Ask "Can I work from home on Fridays?"', 'Ask the same thing without RAG.'],
  nodes: [
    n('user', 'Employee', 'user', 0, 50),
    n('app', 'Assistant backend', 'server', 30, 50),
    n('embed', 'Embedding model', 'ai', 64, 5, 'text → vector'),
    n('vdb', 'Vector DB', 'vector', 64, 95, 'pgvector / Qdrant'),
    n('llm', 'LLM', 'ai', 98, 50, 'chat model'),
  ],
  edges: edges('user-app', 'app-embed', 'app-vdb', 'app-llm'),
  init: (): RagWorld => ({ vectors: [], results: [], prompt: '(no prompt yet)', answer: '' }),
  view: (w) => ({
    panels: [
      objTable(
        '🧭 Vector DB',
        w.vectors.map((v) => ({ id: v.id, chunk: v.text.slice(0, 48) + '…', vector: `[${v.vec.slice(0, 4).map((x) => x.toFixed(2)).join(', ')}, …] (${DIM} dims)` })),
        'id',
      ),
      list('🎯 Retrieved chunks (cosine similarity)', w.results),
      code('📝 Prompt sent to the LLM', w.prompt, undefined, true),
    ],
  }),
  actions: [
    {
      id: 'ingest',
      label: 'Ingest the handbook',
      kind: 'primary',
      run: (t, w) => {
        t.work('app', `split into ${HANDBOOK.length} chunks`, { caption: 'Documents are split into chunks small enough to fit several into a prompt (here one paragraph each).' });
        t.call('app', 'embed', `embed ${HANDBOOK.length} chunks`, `${HANDBOOK.length} × ${DIM}-dim vectors`, { tone: 'event', ms: 300, caption: 'Each chunk becomes a list of numbers. Similar topics end up pointing in similar directions.' });
        w.vectors = HANDBOOK.map((text, k) => ({ id: k + 1, text, vec: embed(text) }));
        t.call('app', 'vdb', `upsert ${HANDBOOK.length} vectors + text`, 'OK', { tone: 'db', ms: 20 });
      },
    },
    {
      id: 'ask',
      label: 'Ask (with RAG)',
      fields: [{ name: 'q', label: 'Question', default: 'How many vacation days do I get?' }],
      run: (t, w, i) => {
        if (!w.vectors.length) {
          t.note('Ingest the handbook first.');
          return;
        }
        t.send('user', 'app', `"${i.q}"`, { ms: WAN });
        const qv = embed(i.q);
        t.call('app', 'embed', 'embed question', `[${qv.slice(0, 3).map((x) => x.toFixed(2)).join(', ')}, …]`, { tone: 'event', ms: 80 });
        const ranked = w.vectors.map((v) => ({ ...v, score: cosine(qv, v.vec) })).sort((a, b) => b.score - a.score);
        const top = ranked.slice(0, 3);
        w.results = ranked.slice(0, 5).map((r, k) => ({ key: `c${r.id}`, text: `#${r.id} ${r.text}`, meta: `cos ${r.score.toFixed(3)}`, tone: k < 3 ? ('ok' as const) : ('info' as const) }));
        t.call('app', 'vdb', 'top-3 by cosine similarity', top.map((x) => `#${x.id}`).join(', '), { tone: 'db', ms: 15, caption: 'The vector DB returns the chunks whose vectors are closest to the question vector.' });
        w.prompt = `SYSTEM: Answer using ONLY the context. Cite chunk ids. If the answer is not in the context, say you don't know.\n\nCONTEXT:\n${top.map((x) => `[#${x.id}] ${x.text}`).join('\n')}\n\nQUESTION: ${i.q}`;
        t.work('app', 'build prompt with 3 chunks', { detail: w.prompt });
        t.send('app', 'llm', 'prompt (context + question)', { ms: 50, detail: w.prompt });
        const best = top[0];
        const sentence = best.text.split(': ')[1] ?? best.text;
        w.answer = best.score > 0.2 ? `${sentence} [#${best.id}]` : "I don't know: the handbook does not cover that.";
        t.work('llm', 'generate grounded answer', { tone: 'event', ms: 900 });
        t.reply('llm', 'app', 'answer + citation', { ms: 50, detail: w.answer });
        t.reply('app', 'user', w.answer.slice(0, 40) + '…', { ms: WAN, detail: w.answer, caption: 'The answer comes from your document, with a citation the user can check.' });
      },
    },
    {
      id: 'norag',
      label: 'Ask without RAG',
      kind: 'ghost',
      fields: [{ name: 'q', label: 'Question', default: 'How many vacation days do I get?' }],
      run: (t, w, i) => {
        t.send('user', 'app', `"${i.q}"`, { ms: WAN });
        w.prompt = `USER: ${i.q}`;
        t.send('app', 'llm', 'question only', { ms: 50, detail: w.prompt });
        t.work('llm', 'no company data available', { tone: 'warn', ms: 700 });
        t.reply('llm', 'app', '"Typically 15-20 days…"', { tone: 'warn', ms: 50, caption: 'Without context the model guesses from general knowledge. It sounds confident but is not your policy (a hallucination).' });
        t.reply('app', 'user', 'a plausible but wrong answer', { tone: 'warn', ms: WAN });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* LLM tool calling + streaming                                        */
/* ------------------------------------------------------------------ */

const TOOL_SCHEMA = {
  name: 'get_weather',
  description: 'Current weather for a city',
  parameters: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] },
};

interface ToolWorld {
  convo: ListItem[];
  stats: Record<string, string>;
}

export const llmTools = defineLab({
  id: 'llm-tools-streaming',
  title: 'LLM tool calling (agents, MCP) and streamed responses',
  category: 'AI in the backend',
  topics: ['Function Calling', 'Structured Outputs', 'Streamed Responses', 'Agents', 'MCP'],
  summary: 'Ask an assistant about the weather. The model cannot look it up, so it returns a structured tool call; your backend validates it, runs the tool and sends the result back; the model then answers, streamed token by token or all at once.',
  learn: [
    'Function/tool calling: you describe tools with a JSON schema; the model replies with structured JSON naming a tool and its arguments instead of text.',
    'Your backend is the agent loop: validate the arguments, run the tool (API, DB query, MCP server), append the result, and call the model again.',
    'Structured outputs: constrain the model to a JSON schema so your code can parse it reliably.',
    'MCP (Model Context Protocol) is a standard way to expose tools and data to any model client.',
    'Streaming (SSE) sends tokens as they are generated. Total time is the same, but time-to-first-token drops from seconds to a few hundred ms.',
  ],
  tryThis: ['Ask with streaming and note time to first token.', 'Switch to not streamed and ask again.'],
  nodes: [
    n('user', 'Chat UI', 'browser', 0, 50),
    n('app', 'App backend', 'server', 35, 50, 'agent loop'),
    n('llm', 'LLM API', 'ai', 92, 8),
    n('tool', 'Weather tool', 'tool', 92, 92, 'MCP server'),
  ],
  edges: edges('user-app', 'app-llm', 'app-tool'),
  settings: [{ name: 'mode', label: 'Response', type: 'select', options: ['streamed (SSE tokens)', 'not streamed (wait for full reply)'] }],
  init: (): ToolWorld => ({ convo: [], stats: {} }),
  view: (w) => ({
    panels: [list('💬 Conversation & tool messages', w.convo), stats('⏱️ Last answer', Object.keys(w.stats).length ? w.stats : { 'ask something': '—' }), code('🛠️ Tool schema given to the model', JSON.stringify(TOOL_SCHEMA, null, 2))],
  }),
  actions: [
    {
      id: 'ask',
      label: 'Ask: "Weather in Delhi? Umbrella?"',
      kind: 'primary',
      run: (t, w, i) => {
        const stream = i.mode.startsWith('streamed');
        w.convo = [{ key: 'u', text: 'user: What is the weather in Delhi? Do I need an umbrella?', tone: 'req' }];
        t.send('user', 'app', 'POST /chat', { ms: WAN });
        t.send('app', 'llm', 'messages + tools [get_weather]', { ms: 60, detail: { messages: [{ role: 'user', content: 'What is the weather in Delhi? Do I need an umbrella?' }], tools: [TOOL_SCHEMA] } });
        t.work('llm', 'decide: I need a tool', { tone: 'event', ms: 600 });
        const call = { type: 'tool_call', name: 'get_weather', arguments: { city: 'Delhi' } };
        w.convo.push({ key: 'tc', text: `assistant → tool_call ${JSON.stringify(call.arguments)}`, tone: 'event' });
        t.reply('llm', 'app', 'tool_call get_weather({city:"Delhi"})', { tone: 'event', ms: 60, detail: call, caption: 'Instead of text, the model returns structured JSON: which tool, which arguments.' });
        t.work('app', 'validate args against JSON schema ✔', { tone: 'secure', caption: 'Never trust model output blindly: validate types, check permissions, then execute.' });
        const result = { city: 'Delhi', temp_c: 31, condition: 'thunderstorms likely', rain_chance: 0.7 };
        t.call('app', 'tool', 'tools/call get_weather', JSON.stringify(result).slice(0, 30) + '…', { ms: 180, detail: { jsonrpc: '2.0', method: 'tools/call', params: { name: 'get_weather', arguments: { city: 'Delhi' } }, result } });
        w.convo.push({ key: 'tr', text: `tool result: ${JSON.stringify(result)}`, tone: 'info' });
        t.send('app', 'llm', 'messages + tool result', { ms: 60, caption: 'The backend appends the tool result to the conversation and calls the model again.' });
        const answer = 'It is 31°C in Delhi with a 70% chance of thunderstorms, so yes, take an umbrella.';
        const start = t.elapsed;
        if (stream) {
          const words = answer.split(' ');
          const chunks: string[] = [];
          for (let k = 0; k < words.length; k += 3) chunks.push(words.slice(k, k + 3).join(' '));
          let ttft = 0;
          chunks.forEach((c, k) => {
            t.many(
              [
                ['llm', 'app', `"${c}"`, 'event'],
                ['app', 'user', `data: "${c}"`, 'event'],
              ] as PacketSpec[],
              { ms: k === 0 ? 350 : 180, title: `token chunk ${k + 1}`, caption: k === 0 ? 'The first tokens reach the user after ~350 ms. The backend forwards each chunk as a Server-Sent Event.' : 'More tokens stream in; the user is already reading.' },
            );
            if (k === 0) ttft = t.elapsed - start;
          });
          w.stats = { mode: 'streamed', 'time to first token': fmtMs(ttft), 'time to full answer': fmtMs(t.elapsed - start) };
        } else {
          t.work('llm', 'generating all tokens…', { tone: 'event', ms: 350 + 180 * 5 });
          t.reply('llm', 'app', 'full answer', { ms: 30 });
          t.reply('app', 'user', 'full answer', { ms: WAN, caption: 'The user stared at a spinner until the whole answer was ready.' });
          w.stats = { mode: 'not streamed', 'time to first token': fmtMs(t.elapsed - start), 'time to full answer': fmtMs(t.elapsed - start) };
        }
        w.convo.push({ key: 'a', text: `assistant: ${answer}`, tone: 'ok' });
      },
    },
  ],
});

export const aiLabs = [rag, llmTools];
