# JobShield AI — local development

This repository contains the Next.js/React frontend (`jobshield-ai`), Express API (`jobshield-backend`), MongoDB persistence, and Python/Playwright job-posting scraper. Users can analyze job details and URLs, review a source-linked evidence report, and continue a saved hiring-safety conversation attached to each analysis.

## Prerequisites

- Node.js 20 or newer
- MongoDB local instance or MongoDB Atlas connection string
- Python 3.10+ (3.11/3.12 recommended)
- One or two Groq API keys for `openai/gpt-oss-20b`
- Chromium installed through Playwright for URL scraping

## 1. Configure the backend

```powershell
cd jobshield-backend
Copy-Item .env.example .env
npm install
```

Set the values in `.env`:

- `MONGO_URI`: MongoDB connection string
- `JWT_SECRET`: long random secret (at least 32 random bytes recommended)
- `GROQ_API_KEY`: primary Groq API key
- `GROQ_API_KEY_2`: optional secondary key, tried after rate limits and provider failures
- `GROQ_MODEL`: defaults to `openai/gpt-oss-20b`
- `GROQ_TIMEOUT_MS`: request timeout (default `60000`)
- `OLLAMA_API`: optional key used only for web search enrichment; all model inference uses Groq
- `OLLAMA_CONNECT_TIMEOUT_SECONDS` / `OLLAMA_READ_TIMEOUT_SECONDS`: Python scraper connection/read timeouts (defaults `10` / `90` seconds), so a network connection failure does not hang for 180 seconds.
- `FRONTEND_URL`: frontend origin, normally `http://localhost:3000`
- `PYTHON_BIN`: `python` on Windows; `python3` on macOS/Linux

Install scraper dependencies and browser:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m playwright install chromium
```

On macOS/Linux, activate with `source .venv/bin/activate` instead.

Start the API:

```powershell
npm run dev
```

Health check: `http://localhost:5000/api/health`

## 2. Configure the frontend

In another terminal:

```powershell
cd jobshield-ai
Copy-Item .env.local.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`. `NEXT_PUBLIC_API_URL` defaults to `http://localhost:5000/api` if unset.

## API endpoints

- `POST /api/user/signup` — create account and set an HTTP-only JWT cookie
- `POST /api/user/login` — sign in
- `POST /api/user/logout` — sign out
- `GET /api/user/me` — current user
- `PATCH /api/user/profile` — update profile details
- `POST /api/job/analyze` — analyze pasted job details with Groq
- `POST /api/job/url/get-data` — scrape a public job URL, enrich it, analyze it, and save the result
- `POST /api/job/screenshot` — returns a clear unsupported response; use pasted details or a public job URL
- `GET /api/job/history` — paginated current-user analysis history
- `GET /api/job/stats` — dashboard counters
- `GET /api/job/:id` — retrieve one of the current user's analyses
- `GET /api/job/:id/chat` and `POST /api/job/:id/chat` — load and continue the analysis conversation; messages persist with the analysis after sign-out
- `DELETE /api/job/:id` — delete one of the current user's analyses

Analysis routes require an authenticated session. Analysis records are scoped to the signed-in user. Risk scores are screening signals, not proof that a job is fraudulent or legitimate.

Scoring rules and point limits are documented in [`jobshield-backend/RISK_RULEBOOK.md`](jobshield-backend/RISK_RULEBOOK.md) (Rulebook v2.5). Model-generated indicators, weights, and company-fit opinions do not affect scores. Fixed rules, capped identity-matched public research, and capped profile gaps determine the score.

Run backend regression tests after installing backend dependencies:

```powershell
cd jobshield-backend
npm test
```

The scoring tests check that numeric model scores and positive signals cannot alter the final score, missing job details are reflected, and direct critical evidence is not offset by positive signals.

## Security notes

- Never commit `.env` or `.env.local`; the example files contain placeholders only.
- URL validation blocks common local/private literal addresses. For a public deployment, add network-level egress restrictions and stricter DNS/redirect validation before allowing arbitrary URLs to be scraped.
- Screenshot reading is not available with the configured text model. Use the URL or pasted-details workflow.
- Full end-to-end runs require working MongoDB and Groq credentials, optional Ollama web-search credentials, and installed Node/Python dependencies.

## Company Intelligence UI

The analysis result page includes a Company Intelligence section for newly analyzed job URLs. It displays the extracted company website and hiring-platform profile, industry/domain, registration information, review summaries, reported scam patterns, and clickable company-research search results. Search enrichment requires the optional Ollama web-search key.

The URL scraper now saves the actual URLs returned by Ollama web search as `job["Company Research Sources"]`, grouped by search category, so the UI links to returned sources rather than fabricating source URLs. Search-derived details are not independently verified. Analyses created before this change will not have saved research-source links; rerun those URL analyses to populate the new section.

The URL scraper runs company searches concurrently. Posting extraction, summaries, and chat use Groq's OpenAI-compatible API with `openai/gpt-oss-20b` by default. The model provides concise context; the deterministic rulebook owns all risk scoring.
