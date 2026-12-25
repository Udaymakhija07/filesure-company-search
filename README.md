# FileSure Company Search

Live page: https://filesure-company-search-snowy.vercel.app

Client-side search over 600 fictional Indian company records (`public/companies.csv`), built so CAs, lawyers, and business owners can find the right legal entity even when names are mistyped, shortened, or duplicated.

## What it does

- **Search by name, old name, or CIN** — handles typos, `Pvt Ltd` / `Private Limited`, `(India)` / `India`, lowercase/spaced CINs, and labels like `company no.`.
- **Handles near-twins clearly** — companies sharing the exact same name, state, and status are grouped into one aligned block (`Former name`, `Incorporated`, `Paid-up capital`, bold last 6 CIN digits). You can also compare up to 3 companies side by side (defaults to showing only differences).
- **Safe CIN handling** — never silently auto-corrects a CIN. Full 21-char typos (or `O` typed for `0`) show a separate suggestion with the differing digit highlighted. Ambiguous 6-digit typos like `157128` return no suggestion.
- **Mixed name + CIN pastes** — extracts the CIN when pasted together with a name and warns if the name doesn't match the registered entity.
- **Legal form guard** — `Ltd` never leaks `Private Limited` companies into results. When zero matches exist under the requested legal form, an opt-in suggestion offers the other form.
- **Filters & shareable URLs** — filter by state and status with live counts; search and filter state stay synced in the URL.
- **Clear edge states** — empty landing, too short, too long (>128 chars), generic terms (`Pvt Ltd`), punctuation-only input, filtered-out matches, and load errors.

## Search logic in short

Everything runs locally in `src/utils/search.js` after parsing `companies.csv` once:

1. Trim and normalize Unicode (`NFKC`), then check length and extract any CIN.
2. Exact/prefix/suffix/substring CIN matching runs first.
3. For names, direct one-to-one matching runs across both current and former names (enforcing legal form and `India` when typed).
4. Only if direct matching returns zero results does a bounded Optimal String Alignment (restricted Damerau-Levenshtein) fuzzy fallback run on distinctive words (plus max 1 mistyped qualifier like `Limted` or `Indai` within a 2-edit budget), keeping only the lowest edit-distance tier.
5. State and status filters are applied after global matching so filters never cause weaker fuzzy results to appear.

## Run locally

```bash
npm install
npm run dev
```

## Tests & build

Runs 53 checks against `public/companies.csv` (all 600 CINs, all 600 names, all 90 old names, all 94 public companies, plus edge cases and regression bugs found during testing):

```bash
npm run test:search
npm run build
```

## AI chats

The Antigravity session used to build this repo is exported verbatim in [`ai-chats/`](./ai-chats). ChatGPT and Claude review chats are shared directly as public links in the submission form.
