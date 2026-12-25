# AI Chats (Unedited)

This folder holds the exported **Antigravity** editor conversation used to build, debug, test, and refine this project.

## Files & Links

- **`antigravity-chat-export.md`** — Full, unedited transcript of user prompts and assistant replies from the Antigravity workspace session (dataset checks, search engine build, bug fixes, ChatGPT QA fixes, Claude UI review integration, and final monochrome redesign).
- **ChatGPT Plus & Claude Free chats** — Submitted directly as public **Share** links in the FileSure submission form (as instructed for web chats).

## Summary of How Each Tool Was Used

1. **ChatGPT Plus (web):** Initial 600-row CSV audit, deterministic ranking specification, adversarial QA audit of `search.js` (catching 7 real bugs), and locking the final 3 product rules (hard legal-form constraint + opt-in alternative, context-aware qualifier typo correction, narrow 6-char `O`→`0` exception).
2. **Claude Free (web):** Visual UI/UX critique of screenshots — led to merging exact twins into one aligned row-by-row block (`TwinGroupCard`), compacting the search header after the first query, defaulting `Only differences` ON in `CompareModal`, removing test jargon from the landing screen, and raising contrast / mobile tap targets.
3. **Antigravity (editor):** Local project setup, implementation, automated Node regression suite (`53/53` passing tests), and production redesign into a clean registry-ledger UI.
