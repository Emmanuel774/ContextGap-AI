# Changelog

Notable changes for each release are recorded here.

## 1.0.0 — release preparation (2026-12-27; local tag, not pushed)

- Added message analysis with summaries, missing details, ambiguities,
  contradictions, clarification questions, suggested replies, and subjective
  clarity estimates.
- Added Clarity Repair, Context DNA, readiness assessment, and minimum
  clarification questions.
- Added Context Studio with GapMap, hypothetical What If analysis, and
  Conversation Resolver.
- Added ContextMate AI with opt-in Context Bridge, temporary server-memory
  chat history, multilingual responses, and response regeneration.
- Added request/response validation, mocked automated tests, privacy-safe error
  handling, security headers, and a health endpoint.
- Deployed the live demo at <https://contextgap-ai.onrender.com/>; the root
  page and `/healthz` returned HTTP 200 during the release review.
- Updated the README with the live demo button, technology/deployment badges,
  public repository links, current feature descriptions, and provider
  eligibility caveats.
- Automated suite: 88 tests pass with mocked Gemini responses.
- Added the owner-approved MIT License.
- Provider eligibility remains unresolved: current Gemini API terms restrict
  consumer use, which conflicts with the broad everyday communication purpose.
  Do not promote the deployed demo as eligible until this is resolved.
- The release commit and `v1.0.0` tag are local review artifacts and have not
  been pushed.

## Earlier development

The initial project checkpoint contains the Flask analysis application and
frontend foundation. Release preparation is in progress; see Git status before
creating the final release commit.
