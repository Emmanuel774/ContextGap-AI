# ContextGap AI

**Find what's missing.** ContextGap AI helps people identify unclear
instructions, missing details, ambiguities, and contradictions in messages.

> **Release status:** v1.0.0 is being prepared; this repository has not been
> published and the hosted application is not approved for public use.

## Features

- **Analyze:** summaries, missing information, ambiguities, contradictions,
  priority labels, clarification questions, and suggested replies.
- **Context DNA:** separates stated facts, interpretations, unsupported
  assumptions, and details needing confirmation; includes readiness and a
  condensed minimum-question set.
- **Clarity Repair:** add confirmed details or mark them unknown, compare the
  original and appended draft, reassess it, and review unresolved gaps.
- **GapMap:** keyboard-operable SVG links message details to instructions,
  missing information, uncertainty, blockers, contradictions, and questions.
- **What If Simulator:** re-analyzes a hypothetical detail without changing the
  original analysis or treating the scenario as confirmed.
- **Conversation Resolver:** compares the original message with follow-up
  replies to identify resolved gaps, remaining questions, new ambiguities,
  contradictions, and readiness.
- **ContextMate AI:** multilingual multi-turn assistance for general questions,
  writing, learning, translation, technical topics, and communication advice.
- **Context Bridge:** asks permission before sharing the current analysis with
  ContextMate; users can remove the shared context or clear the conversation.
- Responsive dark-violet interface, copy controls, reduced-motion support,
  desktop chat docking/resizing, and mobile full-screen chat.

The clarity score is a subjective AI-generated estimate, not a validated
measurement. Suggested replies are drafts; verify them and do not assume they
represent confirmed facts, commitments, or responsibilities.

## Screenshot

![ContextGap AI clarity result](docs/screenshots/contextgap-studio.png)

This focused Context Studio result uses mocked sample data; it does not show a
live Gemini response or real user content.

## Requirements and local setup

The deployment runtime is pinned to Python **3.14.6**, the only version tested
for this release candidate. `.python-version` and the Render Blueprint pin it;
project metadata declares Python 3.14 or newer.

### macOS and Linux

```bash
python3.14 -m venv venv
source venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
```

### Windows PowerShell

```powershell
py -3.14 -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY`, `GEMINI_MODEL`, and a stable random `FLASK_SECRET_KEY` in
`.env`. Keep `.env` private. For local HTTP development,
`SESSION_COOKIE_SECURE=false` is appropriate; production must use HTTPS and set
it to `true`.

Start the local development server:

```bash
python app.py
```

Open <http://127.0.0.1:8000>. Message analysis, hypothetical analysis,
Conversation Resolver, and ContextMate requests are sent to Google Gemini.
Clarity Repair itself only assembles user-confirmed details; its subsequent
reassessment makes a Gemini request.

## Provider eligibility and data handling — review before use

This app sends submitted messages, follow-up replies, and (only after explicit
Context Bridge consent) analysis context to Google Gemini. The app does not
persist conversations in a database; ContextMate history and shared context
reside temporarily in process memory and expire according to
`CHAT_SESSION_TTL_SECONDS`. Clearing chat removes the app's in-memory history
and shared context.

Provider handling depends on the Gemini API service tier. Under Google's
current [Gemini API Additional Terms](https://aistudio.google.com/docs/terms),
content submitted through unpaid services may be used to improve Google
products and may be read or processed by human reviewers. Google states that
paid-service prompts and responses are not used to improve its products, but
may be logged for a limited time for safety, policy, and legal purposes. Do not
submit sensitive, confidential, or personal information.

**Important eligibility blocker:** Google's current terms say API clients must
not be directed to or likely accessed by people under 18, limit use to
professional/business purposes rather than consumer use, and require paid
services for API clients available in the EEA, Switzerland, or United Kingdom.
This project is intended for broad everyday communication use. Confirm the
provider terms, product eligibility, age scope, and regional requirements
before connecting a real user-facing deployment. This repository does not
claim that the current product or model configuration is approved for those
uses. These terms were checked on 2026-12-27 and can change. No billing has
been enabled.

## Configuration and usage controls

See `.env.example` for settings. Gemini-backed analysis, What If,
Conversation Resolver, and ContextMate messages/regeneration share a
per-session request limit and a process-wide request cap. The default controls
are in-memory: they reset when the process restarts and are not coordinated
across instances. Run one Gunicorn worker only with the current architecture.
These limits are guardrails, not a durable cost-control or abuse-prevention
system.

The chat service applies message, context, response, history, and upstream
timeout limits. The Flask app also rejects oversized HTTP bodies and validates
AI response schemas. API credentials are read server-side from environment
variables and are never sent to the browser.

## Tests

```bash
python -m pip install -r requirements-dev.txt
python -m pytest -q
```

Automated tests mock Gemini and do not consume API quota. The current suite also
checks request validation, schemas, API failures, session isolation, rate and
usage limits, and privacy-safe error logging. Browser regression checks should
be run against a local instance with mocked `/analyze`, `/resolve`, and `/chat`
responses; do not use live user data for screenshots or tests.

## Architecture

- `app.py`: Flask routes, input validation, Gemini analysis, health endpoint,
  security headers, response validation, and deployment settings.
- `chat_service.py`: ContextMate prompt/response handling, in-memory sessions,
  Context Bridge validation, and process-local limits.
- `resolver_service.py`: Conversation Resolver prompt construction and schema
  validation.
- `templates/index.html`: accessible page structure and privacy/support text.
- `static/js/script.js`: analysis rendering, repair, GapMap, What If, and
  Conversation Resolver interactions.
- `static/js/contextmate.js`: chat behavior, safe Markdown rendering, consent,
  desktop docking/resizing, and mobile controls.
- `static/css/`: responsive dark-violet UI and reduced-motion styles.
- `tests/test_app.py`: mocked backend, input, schema, privacy, and limit tests.

## Production configuration

`render.yaml` defines a Render Python web service with Gunicorn, a health check,
HTTPS-only session cookies, a generated Flask session secret, a manually
provided Gemini key, and automatic deployments disabled. It specifies one
worker because request limits and chat state are process-local. Review this
configuration and resolve the provider-eligibility blocker before creating or
deploying a service. No deployment has been performed.

The health endpoint is `GET /healthz`. For a different host, use its supported
Python 3.14.6 runtime, provide secrets through that host's secret manager, serve
with a production WSGI server, enable HTTPS, and preserve the single-worker
constraint unless the in-memory state and limits are replaced with coordinated
shared storage.

## Developer and support

ContextGap AI is an independent project by **Emmanuel**. No personal email,
phone number, or location is published in this repository. Public project
support and GitHub issue links are configurable with
`CONTEXTGAP_SUPPORT_NAME`, `CONTEXTGAP_SUPPORT_URL`, and
`CONTEXTGAP_GITHUB_URL`; they are blank by default, so the app does not expose
an unconfigured or personal contact channel. Support links open a channel but
do not submit or forward chat content.

## Known limitations

- AI output can be inaccurate; the clarity estimate is subjective and is not
  objectively validated.
- No login, persistent database, durable/global quota store, or cross-worker
  session coordination is implemented.
- Process-local usage caps reset on restart and do not guarantee a hard spend
  limit.
- Prompt-injection defenses are prompt-level safeguards, not a guarantee.
- The app has not had an independent penetration test, legal review, or formal
  accessibility certification.
- Screenshot analysis, voice input, PWA installation, and downloadable reports
  are not implemented.
- Provider eligibility and service-tier data practices must be reviewed before
  public hosting.

## License

No license has been selected or included. The repository is not yet licensed
for public reuse. A permissive MIT License is recommended for approval; do not
assume permission to reuse or redistribute the code until the owner approves
and a license file is added.
