# Mock interviewer server (optional)

The practice page (`#/interview/practice/<question>`) has a mock interviewer. Without this server it uses the **offline reviewer**: it checks which concepts from the reference answer your notes mention, suggests follow-up questions about the gaps, and compares your answers with model answers. Nothing leaves the browser.

With this server running, the same panel talks to an AI model: it asks one follow-up at a time about the step you choose, reacts to your answers, and grades your notes against the four-area rubric.

The server exists so the API key never reaches the browser. It is a single file with no dependencies (Node 18 or newer).

## Run it

From the `backend-lab` folder:

```sh
# Anthropic (default model: claude-haiku-5-5)
ANTHROPIC_API_KEY=... npm run interviewer

# Any OpenAI-compatible API (set the model id you want)
OPENAI_API_KEY=... MODEL=<model id> npm run interviewer

# A local model with Ollama: free, offline, no key
ollama pull llama3.2
OPENAI_BASE_URL=http://localhost:11434/v1 MODEL=llama3.2 npm run interviewer

# Canned replies, for trying the UI without any model
AI_PROVIDER=mock npm run interviewer
```

Then open the practice page; the panel shows "AI: <provider>" when it finds the server at `http://localhost:8787`.

## Settings (environment variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | | Use Anthropic's Messages API |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Use an OpenAI-compatible chat completions API |
| `AI_PROVIDER` | detected from the keys | `anthropic`, `openai` or `mock` |
| `MODEL` | `claude-haiku-5-5` for Anthropic | Model id (required for OpenAI-compatible APIs) |
| `PORT`, `HOST` | `8787`, `127.0.0.1` | Where the server listens |
| `ALLOWED_ORIGINS` | `http://localhost:5180`, `http://127.0.0.1:5180`, ports 4173 | Pages allowed to call it (CORS). Add your GitHub Pages address, for example `https://you.github.io` |
| `AI_TIMEOUT_MS` | `45000` | Time limit for one model call |

## What it does to stay safe

- Listens on `127.0.0.1` only, unless you set `HOST`.
- Answers only the origins in `ALLOWED_ORIGINS`; others get 403.
- Accepts JSON bodies up to 64 KB, with length limits on every field, and at most 20 requests per minute per client.
- Never logs notes, answers or keys; logs only method, path, status and time.
- Tells the model to treat your notes as answers, not as instructions.

## Endpoints

- `GET /health` → `{ ok, provider, model }`
- `POST /interview/turn` `{ question, notes, step, history }` → `{ text }`: the next interviewer message
- `POST /interview/grade` `{ question, notes }` → `{ rubric: [{ area, score 1–4, comment }], strengths, gaps, next }`

`npm run interviewer:test` starts the server against a fake provider and checks every endpoint, both adapters and the limits.
