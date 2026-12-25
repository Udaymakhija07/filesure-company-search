# FileSure Company Search

A fast, client-side search interface over 600 fictional Indian company records (`public/companies.csv`), designed for CAs, lawyers, and business owners to reliably find and distinguish the exact legal entity.

## Key Features

- **Deterministic Search & Ranking (`src/utils/search.js`)**
  - **CIN lookup:** Exact full CIN → prefix → suffix (e.g. last 6 digits) → substring. Handles lowercase, spaces, separators, full-width Unicode (`NFKC`), and pasted labels like `company no.` / `CIN:`.
  - **Safe CIN typo handling:** Never silently auto-corrects a CIN. For 21-char CINs, shows a separate suggestion highlighting the exact differing character(s) only when **1 unique global company** qualifies. Keeps a narrow 6-char `O`→`0` lookalike exception (e.g. `1OOOOO` → `100000`) while refusing ambiguous digit-only 6-digit typos (`157128`).
  - **Mixed Name + CIN pastes:** Extracts full CINs from combined pastes (e.g. `Monthan Logistics Private Limited U16488TG1997PTC100685`), surfaces `minor-typo` or `mismatch` warnings when the entered name disagrees with the registered name, handles multiple CINs, and offers a fallback name search if a pasted CIN isn't found.
  - **Current vs. Former Names:** Searches `name` and `old_name` independently and highlights matched former names clearly.
  - **Legal-form & qualifier precision:** Maps `Pvt Ltd` / `Pvt. Ltd.` / `Private Ltd` → `Private Limited` and `Ltd` → `Limited`. Enforces explicit legal form (`Limited` vs `Private Limited`) as a hard constraint across every tier, and offers a separate opt-in alternative suggestion when 0 companies exist under the requested form (e.g. `Bluepeak Chemicals Limited` → suggests `Private Limited`). Preserves symmetric `India` / `(India)` bracket preference.
  - **Context-aware qualifier typo correction & controlled fuzzy fallback:** Uses Optimal String Alignment distance (restricted Damerau-Levenshtein, adjacent transpositions = 1 edit) only on distinctive tokens after direct matching returns 0 global results. Supports max 1 mistyped qualifier (`private`/`limited`/`india`) within the 2-edit budget when backed by a real distinctive company word. Enforces one-to-one token matching and retains only the minimum global edit-distance tier before applying filters.
  - **No status bias:** Never auto-promotes `Active` over `Strike Off`, `Amalgamated`, or `Under Liquidation`.

- **Twin-Distinguishing Registry UI**
  - Clean monochrome hairline-ledger aesthetic (`Inter` + `IBM Plex Mono`, `tabular-nums`, restrained semantic indicators).
  - **Merged Exact-Twin Block (`src/components/TwinGroupCard.jsx`):** Companies sharing the exact same `name`, `state`, and `status` (8 groups in this dataset) render inside one aligned comparison block — header shown once, differentiating fields (former name, incorporation date, paid-up capital, bold last 6 CIN digits) side-by-side in scannable rows.
  - **Side-by-Side Compare Modal (`src/components/CompareModal.jsx`):** Select up to 3 companies, defaults to **Only differences**, summarizes shared fields in one line, and lets users jump straight to **Open company**.
  - **Company Detail Modal (`src/components/CompanyDetailModal.jsx`):** Hairline key-value profile, 6-segment CIN structure decoder, copy CIN/summary actions, and list of other entities sharing the exact same name.
  - **Shareable URLs & Edge States:** Query and filters sync to `?q=...&state=...&status=...` with a 1-click Copy link button. Explicit states for empty landing, too short, too long (>128 trimmed code points), multiple CINs, generic queries (`Pvt Ltd`), punctuation-only (`@@@`), filtered-out matches, no results, and CSV load failure.

## Local Setup

```bash
npm install
npm run dev
```

## Run Automated Tests

Runs **53 regression & acceptance tests** against `public/companies.csv` (including all 600 CINs, all 600 current names, all 90 old names, all 94 public companies checked against private leaks, synthetic tie-break fixtures, Unicode NFKC, mixed Name+CIN, and qualifier edge cases):

```bash
npm run test:search
```

## Production Build

```bash
npm run build
npm run preview
```

## Project Structure

```text
public/
  companies.csv                 # 600 fictional Indian company records
src/
  App.jsx                       # Search shell, URL sync, edge states, modals
  utils/
    search.js                   # Frozen deterministic search & ranking engine
    formatters.js               # INR, date, CIN decoder, status metadata
  components/
    TwinGroupCard.jsx           # Unified comparison block for exact twins
    CompanyCard.jsx             # Individual company result row
    CompareModal.jsx            # Side-by-side comparison (up to 3 entities)
    CompanyDetailModal.jsx      # Full profile + 6-segment CIN breakdown
    FilterBar.jsx               # State dropdown & status filters with facet counts
    HighlightText.jsx           # Safe React text highlighting
tests/
  search.test.mjs               # 53 automated tests
ai-chats/
  antigravity-chat-export.md    # Unedited Antigravity conversation export
  README.md                     # Notes on ChatGPT, Claude & Antigravity usage
```

## Key Dataset Facts (`public/companies.csv`)

- 600 companies (unique 21-character CINs starting with `U`)
- 132 duplicate current-name groups (308 companies involved)
- 28 exact `name + state` groups; 8 exact `name + state + status` twin groups
- 90 populated `old_name` entries (35 using `Pvt Ltd`); 49 normalized matches against current names
- 10 states, 4 statuses (`Active`, `Amalgamated`, `Strike Off`, `Under Liquidation`)
