import assert from 'node:assert/strict'
import fs from 'node:fs'
import Papa from 'papaparse'
import {
  buildSearchIndex,
  runSearch,
  MATCH_PRIORITY,
  optimalStringAlignmentDistance,
} from '../src/utils/search.js'

const csvText = fs.readFileSync(
  new URL('../public/companies.csv', import.meta.url),
  'utf8'
)
const parsed = Papa.parse(csvText, { header: true, skipEmptyLines: true })
const index = buildSearchIndex(parsed.data)

let passed = 0
function test(name, fn) {
  try {
    fn()
    console.log(`✅ PASS: ${name}`)
    passed++
  } catch (err) {
    console.error(`❌ FAIL: ${name}`)
    console.error('  ', err.message)
    process.exitCode = 1
  }
}

test('Index loads all 600 companies with 132 duplicate groups and 8 exact twin groups', () => {
  assert.equal(index.totalCount, 600)
  assert.equal(index.duplicateGroupCount, 132)
  assert.equal(index.exactTwinGroupCount, 8)
})

test('Q1: Lowercase spaced full CIN finds Chandika Textiles (UP, Strike Off)', () => {
  const res = runSearch(index, 'u63241 up 2023 ptc 100000')
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 1)
  assert.equal(res.results[0].record.name, 'Chandika Textiles Private Limited')
  assert.equal(res.results[0].record.state, 'Uttar Pradesh')
  assert.equal(res.results[0].record.status, 'Strike Off')
  assert.equal(res.results[0].match.priority, MATCH_PRIORITY.EXACT_CIN)
})

test('Q2: CIN prefix U53131KA finds Falconry Healthcare India (2023)', () => {
  const res = runSearch(index, 'U53131KA')
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 1)
  assert.equal(res.results[0].record.name, 'Falconry Healthcare India Private Limited')
  assert.ok(res.results[0].record.incorporated.startsWith('2023'))
  assert.equal(res.results[0].match.priority, MATCH_PRIORITY.CIN_PREFIX)
})

test('Q3: CIN suffix 157129 finds Manthan Logistics (Telangana, 2000)', () => {
  const res = runSearch(index, '157129')
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 1)
  assert.equal(res.results[0].record.name, 'Manthan Logistics Private Limited')
  assert.equal(res.results[0].record.state, 'Telangana')
  assert.ok(res.results[0].record.incorporated.startsWith('2000'))
  assert.equal(res.results[0].match.priority, MATCH_PRIORITY.CIN_SUFFIX)
})

test('Q4: 1-char typo in 21-char CIN returns 0 matches + 1 unique suggestion marking index 20', () => {
  const res = runSearch(index, 'U63241UP2023PTC100001')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
  assert.equal(res.cinSuggestions.length, 1)
  assert.equal(res.cinSuggestions[0].record.company_number, 'U63241UP2023PTC100000')
  assert.deepEqual(res.cinSuggestions[0].diffIndices, [20])
  assert.equal(res.cinSuggestions[0].outsideFilters, false)
})

test('Q4b: CIN typo suggestion marks outsideFilters when active filter excludes it', () => {
  const res = runSearch(index, 'U63241UP2023PTC100001', { statuses: ['Active'] })
  assert.equal(res.mode, 'no-results')
  assert.equal(res.cinSuggestions.length, 1)
  assert.equal(res.cinSuggestions[0].outsideFilters, true)
})

test('Q5: Transposition typo "Zephryus Logsitics" finds Zephyrus Logistics Private Limited', () => {
  const res = runSearch(index, 'Zephryus Logsitics')
  assert.equal(res.mode, 'results')
  assert.equal(res.isFuzzy, true)
  assert.equal(res.results[0].record.name, 'Zephyrus Logistics Private Limited')
})

test('Q6: Typo in former name "Everlne Foods Private Limited" finds Quillon Agro India', () => {
  const res = runSearch(index, 'Everlne Foods Private Limited')
  assert.equal(res.mode, 'results')
  assert.equal(res.isFuzzy, true)
  assert.equal(res.results[0].record.name, 'Quillon Agro India Private Limited')
  assert.equal(res.results[0].record.old_name, 'Everline Foods Pvt Ltd')
  assert.equal(res.results[0].match.field, 'old_name')
})

test('Q7: "Bluepeak Chemicals Pvt. Ltd." ranks current name #1 and former name #2', () => {
  const res = runSearch(index, 'Bluepeak Chemicals Pvt. Ltd.')
  assert.equal(res.mode, 'results')
  assert.equal(res.results[0].record.name, 'Bluepeak Chemicals Private Limited')
  assert.equal(res.results[0].match.field, 'name')
  assert.equal(res.results[1].record.name, 'Nilgirica Steels India Private Limited')
  assert.equal(res.results[1].match.field, 'old_name')
})

test('Q8: "Aarohan Infra (India) Pvt Ltd" ranks bracketed (India) #1 and unbracketed #2', () => {
  const res = runSearch(index, 'Aarohan Infra (India) Pvt Ltd')
  assert.equal(res.mode, 'results')
  assert.ok(res.results.length >= 2)
  assert.equal(res.results[0].record.name, 'Aarohan Infra (India) Private Limited')
  assert.equal(res.results[1].record.name, 'Aarohan Infra India Private Limited')
})

test('Q9: "Manthan Logistics Ltd" returns ONLY 1 public company (0 private companies)', () => {
  const res = runSearch(index, 'Manthan Logistics Ltd')
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 1)
  assert.equal(res.results[0].record.name, 'Manthan Logistics Limited')
  assert.equal(res.results[0].record.state, 'Kerala')
  assert.equal(res.results[0].record.status, 'Amalgamated')
})

test('Q10: "Manthan Logistics" + Telangana + Active returns both identical twins', () => {
  const res = runSearch(index, 'Manthan Logistics', {
    states: ['Telangana'],
    statuses: ['Active'],
  })
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 2)
  const endings = res.results.map((r) => r.record.company_number.slice(-6)).sort()
  assert.deepEqual(endings, ['100685', '157129'])
})

test('Q11: Garbage distinctive word "Qzxvorn Chemicals Pvt Ltd" returns 0 results & no misleading suggestion', () => {
  const res = runSearch(index, 'Qzxvorn Chemicals Pvt Ltd')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
  assert.equal(res.isFuzzy, false)
  assert.equal(res.attemptedFuzzy, true)
})

test('Q12: 300-character query triggers too-long guard without searching', () => {
  const res = runSearch(index, 'x'.repeat(300))
  assert.equal(res.mode, 'too-long')
  assert.equal(res.rawLength, 300)
  assert.equal(res.results.length, 0)
})

// ---- ChatGPT QA Regression Tests (13–30) ----

test('R13: Ambiguous 6-digit typo "157128" returns 0 results and 0 suggestions', () => {
  const res = runSearch(index, '157128')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
  assert.equal(res.cinSuggestions.length, 0)
})

test('R14: All 94 public companies NEVER return private companies on full-name search', () => {
  const publicRecords = index.records.filter((r) => r.nameNorm.legalForm === 'public')
  assert.equal(publicRecords.length, 94)
  for (const pub of publicRecords) {
    const res = runSearch(index, pub.name)
    for (const hit of res.results) {
      assert.equal(
        hit.record.nameNorm.legalForm,
        'public',
        `Query "${pub.name}" leaked private company "${hit.record.name}"`
      )
    }
  }
})

test('R15: "Manthan Logistics Ltd" + Active is filtered-out (not 4 private companies)', () => {
  const res = runSearch(index, 'Manthan Logistics Ltd', { statuses: ['Active'] })
  assert.equal(res.mode, 'filtered-out')
  assert.equal(res.unfilteredCount, 1)
  assert.equal(res.results.length, 0)
})

test('R16: "Monthan Logistics Ltd" returns 0 private companies', () => {
  const res = runSearch(index, 'Monthan Logistics Ltd')
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 1)
  assert.equal(res.results[0].record.name, 'Manthan Logistics Limited')
})

test('R17: Generic fuzzy "Indai" returns 0 results', () => {
  const res = runSearch(index, 'Indai')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
})

test('R18: Generic fuzzy "privat" returns 0 results', () => {
  const res = runSearch(index, 'privat')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
})

test('R19: "li ltd" returns 0 results (never 600 companies!)', () => {
  const res = runSearch(index, 'li ltd')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
})

test('R20: Repeated token "man man" returns 0 results (no token reuse)', () => {
  const res = runSearch(index, 'man man')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
})

test('R20b: "Manthan Logistics Manthan" returns 0 results (no token reuse)', () => {
  const res = runSearch(index, 'Manthan Logistics Manthan')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
})

test('R21: Short CIN queries "U1", "12", "U16" return too-short', () => {
  for (const q of ['U1', '12', 'U16']) {
    const res = runSearch(index, q)
    assert.equal(res.mode, 'too-short', `Expected too-short for "${q}", got ${res.mode}`)
    assert.equal(res.attemptedFuzzy, false)
  }
})

test('R22: Single-char queries "U", "P", "A" return too-short without running fuzzy', () => {
  for (const q of ['U', 'P', 'A']) {
    const res = runSearch(index, q)
    assert.equal(res.mode, 'too-short', `Expected too-short for "${q}", got ${res.mode}`)
    assert.equal(res.attemptedFuzzy, false)
  }
})

test('R23: Symmetric India bracket preference — unbracketed query ranks unbracketed #1', () => {
  const res = runSearch(index, 'Aarohan Infra India Pvt Ltd')
  assert.equal(res.mode, 'results')
  assert.ok(res.results.length >= 2)
  assert.equal(res.results[0].record.name, 'Aarohan Infra India Private Limited')
  assert.equal(res.results[1].record.name, 'Aarohan Infra (India) Private Limited')
})

test('R24: "Manthan gro" returns 0 results (3-char word gets 0 fuzzy edits)', () => {
  const res = runSearch(index, 'Manthan gro')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
})

test('R25: "Xxuepeak" returns 0 results (2-edit word lacks same first 2 letters)', () => {
  const res = runSearch(index, 'Xxuepeak')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
})

test('R25b: Standalone industry typo "logsitics" returns 0 results', () => {
  const res = runSearch(index, 'logsitics')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
})

test('R26: "Monthan Logistics India" + Active is filtered-out', () => {
  const res = runSearch(index, 'Monthan Logistics India', { statuses: ['Active'] })
  assert.equal(res.mode, 'filtered-out')
  assert.equal(res.unfilteredCount, 1)
})

test('R27: Mistyped name + valid full CIN returns exact CIN with minor-typo check', () => {
  const res = runSearch(index, 'Monthan Logistics Private Limited U16488TG1997PTC100685')
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 1)
  assert.equal(res.results[0].record.company_number, 'U16488TG1997PTC100685')
  assert.equal(res.nameCheck, 'minor-typo')
})

test('R28: Conflicting name + valid full CIN returns exact CIN with mismatch warning', () => {
  const res = runSearch(index, 'Zephyrus Chemicals Private Limited U16488TG1997PTC100685')
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 1)
  assert.equal(res.results[0].record.company_number, 'U16488TG1997PTC100685')
  assert.equal(res.nameCheck, 'mismatch')
})

test('R28b: Two distinct full CINs prompt user to search one at a time', () => {
  const res = runSearch(index, 'U16488TG1997PTC100685 U98736TG2000PTC157129')
  assert.equal(res.mode, 'multiple-cins')
})

test('R28c: Valid name + nonexistent full CIN offers fallbackNameQuery', () => {
  const res = runSearch(index, 'Manthan Logistics U63241UP2023PTC100001')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.fallbackNameQuery, 'Manthan Logistics')
  assert.equal(res.cinSuggestions.length, 1)
})

test('R29: Full CIN followed by trailing comma returns exact match', () => {
  const res = runSearch(index, 'U63241UP2023PTC100000,')
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 1)
  assert.equal(res.results[0].record.company_number, 'U63241UP2023PTC100000')
})

test('R30: 130 whitespace characters return empty mode (trimmed before length check)', () => {
  const res = runSearch(index, ' '.repeat(130))
  assert.equal(res.mode, 'empty')
})

test('R31: 22-char CIN-like input returns invalid-length hint and 0 suggestions', () => {
  const res = runSearch(index, 'U63241UP2023PTC1000009')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.cinHint, 'invalid-length')
  assert.equal(res.cinSuggestions.length, 0)
})

test('R32: Synthetic fixture — 1-edit former name beats & excludes 2-edit current name', () => {
  const synthIndex = buildSearchIndex([
    {
      company_number: 'U11111MH2020PTC111111',
      name: 'Bluepexx Foods Private Limited',
      old_name: '',
      state: 'Maharashtra',
      incorporated: '2020-01-01',
      status: 'Active',
      paid_up_capital_inr: '1000000',
    },
    {
      company_number: 'U22222MH2021PTC222222',
      name: 'OtherCo Traders Private Limited',
      old_name: 'Bluepeax Foods Private Limited',
      state: 'Maharashtra',
      incorporated: '2021-01-01',
      status: 'Active',
      paid_up_capital_inr: '1000000',
    },
  ])
  const res = runSearch(synthIndex, 'Bluepeak Foods')
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 1)
  assert.equal(res.results[0].record.company_number, 'U22222MH2021PTC222222')
  assert.equal(res.results[0].match.editDistance, 1)
})

test('R33: OSA distance documents exact restricted DL behavior', () => {
  assert.equal(optimalStringAlignmentDistance('ab', 'ba'), 1)
  assert.equal(optimalStringAlignmentDistance('CA', 'ABC'), 3)
})

test('R34: "company no." & "CIN:" prefixes, O->0 OCR corrections, and punctuation-only "@@@"', () => {
  assert.equal(runSearch(index, 'company no. U63241UP2023PTC100000').results[0].record.company_number, 'U63241UP2023PTC100000')
  assert.equal(runSearch(index, 'CIN: u63241 up 2023 ptc 100000').results[0].record.company_number, 'U63241UP2023PTC100000')
  const ocr = runSearch(index, 'U63241UP2O23PTC1OOOOO')
  assert.equal(ocr.mode, 'no-results')
  assert.equal(ocr.cinSuggestions.length, 1)
  assert.equal(ocr.cinSuggestions[0].record.company_number, 'U63241UP2023PTC100000')
  assert.deepEqual(ocr.cinSuggestions[0].diffIndices, [9, 16, 17, 18, 19, 20])
  assert.equal(runSearch(index, '@@@').mode, 'invalid')
  assert.equal(runSearch(index, ',').mode, 'invalid')
})

test('R35: Full-width Unicode CIN normalized via NFKC matches exactly', () => {
  const fullWidth = 'Ｕ６３２４１ＵＰ２０２３ＰＴＣ１０００００'
  const res = runSearch(index, fullWidth)
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 1)
  assert.equal(res.results[0].record.company_number, 'U63241UP2023PTC100000')
})

test('R36: Exhaustive — all 600 CINs, all 600 current names, and all 90 old names found', () => {
  for (const rec of index.records) {
    assert.equal(runSearch(index, rec.company_number).results[0].record.company_number, rec.company_number)
    assert.ok(runSearch(index, rec.name).results.some((r) => r.record.company_number === rec.company_number))
    if (rec.old_name) {
      assert.ok(runSearch(index, rec.old_name).results.some((r) => r.record.company_number === rec.company_number))
    }
  }
})

// ---- Final Locked Decision Tests (R43–R52) ----

test('R43: "Bluepeak Chemicals Limited" has 0 primary results + Private Limited alternative', () => {
  const res = runSearch(index, 'Bluepeak Chemicals Limited')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
  assert.ok(res.alternativeSuggestion)
  assert.equal(res.alternativeSuggestion.legalForm, 'private')
  assert.equal(res.alternativeSuggestion.suggestedQuery, 'Bluepeak Chemicals Private Limited')
})

test('R44: "Manthan Logistics Limited" has 1 public result and NO alternative', () => {
  const res = runSearch(index, 'Manthan Logistics Limited')
  assert.equal(res.mode, 'results')
  assert.equal(res.results.length, 1)
  assert.equal(res.alternativeSuggestion, null)
})

test('R45: "Manthan Logistics Limited" + Active is filtered-out with NO alternative', () => {
  const res = runSearch(index, 'Manthan Logistics Limited', { statuses: ['Active'] })
  assert.equal(res.mode, 'filtered-out')
  assert.equal(res.alternativeSuggestion, null)
})

test('R46: "Bluepeak Chemicals Private Limted" finds Bluepeak Chemicals Private Limited', () => {
  const res = runSearch(index, 'Bluepeak Chemicals Private Limted')
  assert.equal(res.mode, 'results')
  assert.equal(res.isFuzzy, true)
  assert.equal(res.results[0].record.name, 'Bluepeak Chemicals Private Limited')
})

test('R47: "Monthan Logistics Indai Private Limited" finds Manthan Logistics India Private Limited', () => {
  const res = runSearch(index, 'Monthan Logistics Indai Private Limited')
  assert.equal(res.mode, 'results')
  assert.equal(res.isFuzzy, true)
  assert.equal(res.results[0].record.name, 'Manthan Logistics India Private Limited')
})

test('R47b: "Bluepeak Chemicals Privat Limited" finds Bluepeak Chemicals Private Limited', () => {
  const res = runSearch(index, 'Bluepeak Chemicals Privat Limited')
  assert.equal(res.mode, 'results')
  assert.equal(res.results[0].record.name, 'Bluepeak Chemicals Private Limited')
})

test('R48: Standalone "Indai" and "Indai Pvt Ltd" return 0 results', () => {
  assert.equal(runSearch(index, 'Indai').results.length, 0)
  assert.equal(runSearch(index, 'Indai Pvt Ltd').results.length, 0)
})

test('R49: "Privat Limted", "Limted", and "Qzxvorn Chemicals Privte Limited" return 0 results', () => {
  assert.equal(runSearch(index, 'Privat Limted').results.length, 0)
  assert.equal(runSearch(index, 'Limted').results.length, 0)
  assert.equal(runSearch(index, 'Qzxvorn Chemicals Privte Limited').results.length, 0)
})

test('R50: "1OOOOO", "1ooooo", and "100O00" uniquely suggest 100000', () => {
  for (const q of ['1OOOOO', '1ooooo', '100O00']) {
    const res = runSearch(index, q)
    assert.equal(res.mode, 'no-results')
    assert.equal(res.cinSuggestions.length, 1, `Failed suggestion for ${q}`)
    assert.equal(res.cinSuggestions[0].record.company_number, 'U63241UP2023PTC100000')
  }
})

test('R51: "OOOOOO", "1OOOOB", "1IIIII" return 0 suggestions', () => {
  for (const q of ['OOOOOO', '1OOOOB', '1IIIII']) {
    const res = runSearch(index, q)
    assert.equal(res.results.length, 0)
    assert.equal(res.cinSuggestions.length, 0, `Unexpected suggestion for ${q}`)
  }
})

test('R52: "157128" returns 0 results and 0 suggestions', () => {
  const res = runSearch(index, '157128')
  assert.equal(res.mode, 'no-results')
  assert.equal(res.results.length, 0)
  assert.equal(res.cinSuggestions.length, 0)
})

console.log(`\nTotal passed: ${passed}`)
