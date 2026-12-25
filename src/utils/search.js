/**
 * Deterministic client-side search & ranking engine for FileSure Company Search.
 *
 * Key invariants (verified by tests/search.test.mjs):
 * 1. Unicode NFKC + whitespace trim before length checks (code-point limit: 128).
 * 2. Identifier extraction handles mixed "Name + CIN" pastes (e.g. from emails/PDFs).
 *    Conflicting names are surfaced with a prominent warning; multiple CINs are rejected.
 * 3. Exact CIN > prefix > suffix > substring. CINs are NEVER silently auto-corrected.
 *    1-char typo suggestions require a 21-char CIN and exactly 1 global candidate.
 * 4. Explicit legal form ("Private Limited"/"Pvt Ltd" vs "Limited"/"Ltd") is a HARD
 *    constraint across every direct and fuzzy matching tier.
 * 5. One-to-one token matching prevents repeated words ("man man") from reusing tokens.
 * 6. Controlled Optimal String Alignment (restricted Damerau-Levenshtein) fuzzy fallback
 *    runs ONLY on distinctive tokens, ONLY when direct matching returns 0 global results,
 *    uses min(queryWordLen, targetWordLen) for edit caps, and keeps only the minimum
 *    global edit distance tier before applying filters.
 * 7. Never auto-promotes Active companies over Strike Off / Amalgamated / Liquidation.
 */

export const MAX_QUERY_LENGTH = 128

const GENERIC_WORDS = new Set([
  'private', 'limited', 'pvt', 'ltd', 'india', 'company', 'co', 'corp', 'inc', 'llp',
])

// Industry words alone cannot anchor a single-word fuzzy match (prevents "logsitics" noise)
const INDUSTRY_WORDS = new Set([
  'chemicals', 'textiles', 'logistics', 'trading', 'healthcare', 'software',
  'electricals', 'foods', 'agro', 'infra', 'steels', 'packaging',
])

export const MATCH_PRIORITY = {
  EXACT_CIN: 1,
  CIN_PREFIX: 2,
  CIN_SUFFIX: 3,
  CIN_SUBSTRING: 4,
  EXACT_CURRENT_FULL: 5,
  EXACT_FORMER_FULL: 6,
  EXACT_CURRENT_CORE: 7,
  EXACT_FORMER_CORE: 8,
  WORD_CURRENT: 9,
  WORD_FORMER: 9.2,
  PREFIX_CURRENT: 10,
  PREFIX_FORMER: 10.2,
  FUZZY_CURRENT: 11,
  FUZZY_FORMER: 11.2,
}

export const MATCH_LABELS = {
  [MATCH_PRIORITY.EXACT_CIN]: { text: 'Exact CIN', tone: 'purple' },
  [MATCH_PRIORITY.CIN_PREFIX]: { text: 'CIN prefix', tone: 'purple' },
  [MATCH_PRIORITY.CIN_SUFFIX]: { text: 'CIN ending', tone: 'purple' },
  [MATCH_PRIORITY.CIN_SUBSTRING]: { text: 'CIN match', tone: 'purple' },
  [MATCH_PRIORITY.EXACT_CURRENT_FULL]: { text: 'Exact name', tone: 'emerald' },
  [MATCH_PRIORITY.EXACT_FORMER_FULL]: { text: 'Former name', tone: 'amber' },
  [MATCH_PRIORITY.EXACT_CURRENT_CORE]: { text: 'Current name', tone: 'emerald' },
  [MATCH_PRIORITY.EXACT_FORMER_CORE]: { text: 'Former name', tone: 'amber' },
  [MATCH_PRIORITY.WORD_CURRENT]: { text: 'Name match', tone: 'slate' },
  [MATCH_PRIORITY.WORD_FORMER]: { text: 'Former name', tone: 'amber' },
  [MATCH_PRIORITY.PREFIX_CURRENT]: { text: 'Partial match', tone: 'slate' },
  [MATCH_PRIORITY.PREFIX_FORMER]: { text: 'Former name', tone: 'amber' },
  [MATCH_PRIORITY.FUZZY_CURRENT]: { text: 'Similar spelling', tone: 'sky' },
  [MATCH_PRIORITY.FUZZY_FORMER]: { text: 'Similar former name', tone: 'amber' },
}

const FULL_CIN_TOKEN_RE = /\b[UL]\s*[0-9O]{5}\s*[A-Z]{2}\s*[0-9O]{4}\s*[A-Z]{3}\s*[0-9O]{6}\b/gi
const PARTIAL_CIN_TOKEN_RE = /\b(?=[A-Z0-9]*\d)[A-Z0-9]{4,20}\b/gi
const CIN_LABEL_PREFIX_RE = /^(?:company\s*(?:no\.?|number|#)|corporate\s*identity\s*number|cin\s*(?:no\.?|number|#)?)\s*[:\-]?\s+/i
const NUMERIC_CIN_POSITIONS = [1, 2, 3, 4, 5, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20]

/**
 * Optimal String Alignment distance (restricted Damerau-Levenshtein).
 * Counts adjacent character transpositions (e.g. "ab" <-> "ba") as 1 edit.
 * Note: Differs from unrestricted DL only on cases like "CA" <-> "ABC" (3 vs 2).
 */
export function optimalStringAlignmentDistance(a, b) {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m
  if (a === b) return 0

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let best = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      )
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, dp[i - 2][j - 2] + 1)
      }
      dp[i][j] = best
    }
  }
  return dp[m][n]
}

function maxEditsForWord(shorterLen) {
  if (shorterLen <= 3) return 0
  if (shorterLen <= 7) return 1
  return 2
}

function codePointLength(str) {
  return Array.from(str).length
}

/**
 * Strips common copy-pasted labels before a CIN (e.g. "company no.", "CIN:").
 */
export function stripCINLabelPrefix(raw) {
  if (!raw || typeof raw !== 'string') return ''
  return raw.trim().replace(CIN_LABEL_PREFIX_RE, '').trim()
}

/**
 * Strips whitespace/separators/surrounding punctuation and uppercases a CIN candidate.
 */
export function normalizeCIN(raw) {
  if (!raw || typeof raw !== 'string') return ''
  return raw
    .normalize('NFKC')
    .toUpperCase()
    .replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, '')
    .replace(/[\s\-_/]+/g, '')
}

/**
 * Replaces lookalike letter 'O' with '0' ONLY in numeric positions of a 21-char CIN
 * (or 6-char registration ending made of digits + 'O').
 */
function replaceLookalikeZerosInCIN(cinCompact) {
  if (cinCompact.length === 21) {
    const chars = cinCompact.split('')
    for (const pos of NUMERIC_CIN_POSITIONS) {
      if (chars[pos] === 'O') chars[pos] = '0'
    }
    return chars.join('')
  }
  if (/^[0-9O]{6}$/.test(cinCompact) && cinCompact.includes('O')) {
    return cinCompact.replace(/O/g, '0')
  }
  return cinCompact
}

/**
 * Returns character indices where two equal-length strings differ.
 */
export function getDiffIndices(a, b) {
  if (!a || !b || a.length !== b.length) return []
  const diffs = []
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) diffs.push(i)
  }
  return diffs
}

/**
 * Normalizes a company name or search query while remembering legal form and "(India)" brackets.
 */
export function normalizeName(raw) {
  if (!raw || typeof raw !== 'string') {
    return {
      text: '',
      tokens: [],
      coreTokens: [],
      distinctiveTokens: [],
      legalForm: 'none',
      hasIndia: false,
      hasBracketIndia: false,
    }
  }

  const lower = raw.normalize('NFKC').toLowerCase().trim()
  const hasBracketIndia = /\(\s*india\s*\)/.test(lower)
  const cleaned = lower.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()

  if (!cleaned) {
    return {
      text: '',
      tokens: [],
      coreTokens: [],
      distinctiveTokens: [],
      legalForm: 'none',
      hasIndia: false,
      hasBracketIndia: false,
    }
  }

  const rawTokens = cleaned.split(' ')
  const tokens = []
  let hasPrivateToken = false
  let hasLimitedToken = false

  for (const t of rawTokens) {
    if (t === 'pvt' || t === 'private') {
      hasPrivateToken = true
      tokens.push('private')
    } else if (t === 'ltd' || t === 'limited') {
      hasLimitedToken = true
      tokens.push('limited')
    } else {
      tokens.push(t)
    }
  }

  const legalForm = hasPrivateToken ? 'private' : hasLimitedToken ? 'public' : 'none'
  const text = tokens.join(' ')
  const hasIndia = tokens.includes('india')
  const coreTokens = tokens.filter((t) => t !== 'private' && t !== 'limited')
  const distinctiveTokens = tokens.filter((t) => !GENERIC_WORDS.has(t))

  return {
    text,
    tokens,
    coreTokens,
    distinctiveTokens,
    legalForm,
    hasIndia,
    hasBracketIndia,
  }
}

/**
 * Extracts full 21-char CINs (including spaced/O-for-0 variants) and any leftover name text.
 */
function extractIdentifiers(trimmed) {
  const fullMatches = []
  const seen = new Set()

  // Strip common label prefix so "CIN: U63241..." leaves clean remainder
  const withoutPrefix = stripCINLabelPrefix(trimmed)

  let remainder = withoutPrefix.replace(FULL_CIN_TOKEN_RE, (rawMatch) => {
    const compact = rawMatch.toUpperCase().replace(/\s+/g, '')
    if (!seen.has(compact)) {
      seen.add(compact)
      fullMatches.push(compact)
    }
    return ' '
  })

  // Also detect a single standalone compact CIN with separators (e.g. "U63241-UP-2023-PTC-100000,")
  const standaloneCompact = normalizeCIN(withoutPrefix)
  if (
    fullMatches.length === 0 &&
    standaloneCompact.length === 21 &&
    /^[UL][0-9O]{5}[A-Z]{2}[0-9O]{4}[A-Z]{3}[0-9O]{6}$/.test(standaloneCompact)
  ) {
    fullMatches.push(standaloneCompact)
    remainder = ''
  }

  remainder = remainder.replace(/\s+/g, ' ').replace(/^[\s,.:;\-|]+|[\s,.:;\-|]+$/g, '').trim()

  // If no full CIN, check whether a partial CIN fragment is embedded alongside name words (e.g. "Manthan 157129")
  let embeddedPartialCin = ''
  let nameWithoutPartial = withoutPrefix
  if (fullMatches.length === 0) {
    const strippedStandalone = normalizeCIN(withoutPrefix)
    const isStandaloneAlnum = /^[A-Z0-9]+$/.test(strippedStandalone)
    if (!isStandaloneAlnum) {
      const partialHits = withoutPrefix.match(PARTIAL_CIN_TOKEN_RE) || []
      if (partialHits.length === 1) {
        const candidate = partialHits[0].toUpperCase()
        if (/\d/.test(candidate)) {
          const left = withoutPrefix
            .replace(partialHits[0], ' ')
            .replace(/\s+/g, ' ')
            .replace(/^[\s,.:;\-|]+|[\s,.:;\-|]+$/g, '')
            .trim()
          if (normalizeName(left).distinctiveTokens.length > 0) {
            embeddedPartialCin = candidate
            nameWithoutPartial = left
          }
        }
      }
    }
  }

  return {
    fullCins: fullMatches,
    remainderName: remainder,
    embeddedPartialCin,
    nameWithoutPartial,
  }
}

function isStandaloneCINQuery(compact) {
  if (!compact || !/^[A-Z0-9]+$/.test(compact)) return false
  // 21-char full CIN with lookalike O's
  if (compact.length === 21 && /^[UL][0-9O]{5}[A-Z]{2}[0-9O]{4}[A-Z]{3}[0-9O]{6}$/.test(compact)) {
    return true
  }
  // 6-char ending with lookalike O's (e.g. "1OOOOO")
  if (/^[0-9O]{6}$/.test(compact) && /\d/.test(compact) && compact.includes('O')) {
    return true
  }
  return /\d/.test(compact)
}

/**
 * Pre-indexes all records once after CSV load.
 */
export function buildSearchIndex(rows) {
  const nameCounts = new Map()
  const nameStateCounts = new Map()
  const nameStateStatusCounts = new Map()
  const cinMap = new Map()
  const stateCounts = new Map()
  const statusCounts = new Map()

  const validRows = rows
    .filter((r) => r && r.company_number && r.name)
    .map((r) => {
      const company_number = String(r.company_number).trim().toUpperCase()
      const name = String(r.name).trim()
      const old_name = r.old_name ? String(r.old_name).trim() : ''
      const state = String(r.state || '').trim()
      const incorporated = String(r.incorporated || '').trim()
      const status = String(r.status || '').trim()
      const paid_up_capital_inr = Number(r.paid_up_capital_inr) || 0

      return {
        company_number,
        name,
        old_name,
        state,
        incorporated,
        status,
        paid_up_capital_inr,
      }
    })

  for (const r of validRows) {
    const nKey = r.name.toLowerCase()
    const nsKey = `${nKey}|${r.state.toLowerCase()}`
    const nssKey = `${nsKey}|${r.status.toLowerCase()}`
    nameCounts.set(nKey, (nameCounts.get(nKey) || 0) + 1)
    nameStateCounts.set(nsKey, (nameStateCounts.get(nsKey) || 0) + 1)
    nameStateStatusCounts.set(nssKey, (nameStateStatusCounts.get(nssKey) || 0) + 1)
    stateCounts.set(r.state, (stateCounts.get(r.state) || 0) + 1)
    statusCounts.set(r.status, (statusCounts.get(r.status) || 0) + 1)
  }

  // Normalize once and reuse for currentNormSet + record index
  const preNormalized = validRows.map((r) => ({
    row: r,
    nameNorm: normalizeName(r.name),
    oldNorm: normalizeName(r.old_name),
  }))

  const currentNormSet = new Set(preNormalized.map((item) => item.nameNorm.text))

  const records = preNormalized.map(({ row: r, nameNorm, oldNorm }) => {
    const nKey = r.name.toLowerCase()
    const nsKey = `${nKey}|${r.state.toLowerCase()}`
    const nssKey = `${nsKey}|${r.status.toLowerCase()}`

    const record = {
      ...r,
      cinCompact: normalizeCIN(r.company_number),
      nameNorm,
      oldNorm,
      oldMatchesAnotherCurrent: Boolean(r.old_name && currentNormSet.has(oldNorm.text)),
      duplicates: {
        sameNameCount: nameCounts.get(nKey) || 1,
        sameNameStateCount: nameStateCounts.get(nsKey) || 1,
        sameNameStateStatusCount: nameStateStatusCounts.get(nssKey) || 1,
      },
    }
    cinMap.set(record.cinCompact, record)
    return record
  })

  const states = Array.from(stateCounts.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([value, count]) => ({ value, count }))

  const statusOrder = ['Active', 'Amalgamated', 'Strike Off', 'Under Liquidation']
  const statuses = Array.from(statusCounts.entries())
    .sort((a, b) => {
      const ia = statusOrder.indexOf(a[0])
      const ib = statusOrder.indexOf(b[0])
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    })
    .map(([value, count]) => ({ value, count }))

  return {
    records,
    cinMap,
    states,
    statuses,
    totalCount: records.length,
    duplicateGroupCount: Array.from(nameCounts.values()).filter((c) => c > 1).length,
    exactTwinGroupCount: Array.from(nameStateStatusCounts.values()).filter((c) => c > 1).length,
  }
}

function preservesWordOrder(matchedIndices) {
  for (let i = 1; i < matchedIndices.length; i++) {
    if (matchedIndices[i] < matchedIndices[i - 1]) return false
  }
  return true
}

function computeBracketMismatch(qNorm, tNorm) {
  return qNorm.hasIndia && qNorm.hasBracketIndia !== tNorm.hasBracketIndia ? 1 : 0
}

/**
 * One-to-one direct name matcher (Tiers 5–10).
 * Enforces explicit legal form and explicit "India" as hard constraints.
 */
function scoreDirectNameMatch(qNorm, tNorm, isFormer) {
  if (!tNorm.text || !qNorm.text) return null

  // Hard legal-form constraint: "Ltd" never returns "Private Limited" and vice versa
  if (qNorm.legalForm !== 'none' && qNorm.legalForm !== tNorm.legalForm) return null
  // Hard "India" constraint when explicitly entered
  if (qNorm.hasIndia && !tNorm.hasIndia) return null

  const pExactFull = isFormer ? MATCH_PRIORITY.EXACT_FORMER_FULL : MATCH_PRIORITY.EXACT_CURRENT_FULL
  const pExactCore = isFormer ? MATCH_PRIORITY.EXACT_FORMER_CORE : MATCH_PRIORITY.EXACT_CURRENT_CORE
  const pWord = isFormer ? MATCH_PRIORITY.WORD_FORMER : MATCH_PRIORITY.WORD_CURRENT
  const pPrefix = isFormer ? MATCH_PRIORITY.PREFIX_FORMER : MATCH_PRIORITY.PREFIX_CURRENT

  const bracketMismatch = computeBracketMismatch(qNorm, tNorm)

  // Tier 5 / 6: Exact full normalized match
  if (qNorm.text === tNorm.text) {
    return {
      priority: pExactFull,
      field: isFormer ? 'old_name' : 'name',
      bracketMismatch,
      exactWordCount: qNorm.tokens.length,
      extraTokens: 0,
      orderMismatch: 0,
      editDistance: 0,
    }
  }

  // Tier 7 / 8: Exact core match (omitted legal form or omitted "India")
  const qNoLegal = qNorm.coreTokens.join(' ')
  const tNoLegal = tNorm.coreTokens.join(' ')
  const qNoIndia = qNorm.coreTokens.filter((t) => t !== 'india').join(' ')
  const tNoIndia = tNorm.coreTokens.filter((t) => t !== 'india').join(' ')

  if (
    qNoLegal &&
    (qNoLegal === tNoLegal || (!qNorm.hasIndia && qNoIndia && qNoIndia === tNoIndia))
  ) {
    return {
      priority: pExactCore,
      field: isFormer ? 'old_name' : 'name',
      bracketMismatch,
      exactWordCount: qNorm.tokens.length,
      extraTokens: Math.abs(tNorm.tokens.length - qNorm.tokens.length),
      orderMismatch: 0,
      editDistance: 0,
    }
  }

  const tTokens = tNorm.tokens
  const qTokens = qNorm.tokens

  // Pass 1: Reserve exact one-to-one token matches first
  const used = new Set()
  const assignedIndex = new Array(qTokens.length).fill(-1)
  let exactWordCount = 0

  for (let qi = 0; qi < qTokens.length; qi++) {
    const qt = qTokens[qi]
    const idx = tTokens.findIndex((tt, ti) => !used.has(ti) && tt === qt)
    if (idx !== -1) {
      used.add(idx)
      assignedIndex[qi] = idx
      exactWordCount++
    }
  }

  // Tier 9: Every query token matched an unused exact target token
  if (exactWordCount === qTokens.length) {
    return {
      priority: pWord,
      field: isFormer ? 'old_name' : 'name',
      bracketMismatch,
      exactWordCount,
      extraTokens: Math.max(0, tTokens.length - qTokens.length),
      orderMismatch: preservesWordOrder(assignedIndex) ? 0 : 1,
      editDistance: 0,
    }
  }

  // Pass 2: Assign remaining query tokens as prefixes of unused target tokens
  let allPrefix = true
  for (let qi = 0; qi < qTokens.length; qi++) {
    if (assignedIndex[qi] !== -1) continue
    const qt = qTokens[qi]
    if (qt.length < 2) {
      allPrefix = false
      break
    }
    const idx = tTokens.findIndex((tt, ti) => !used.has(ti) && tt.startsWith(qt))
    if (idx === -1) {
      allPrefix = false
      break
    }
    used.add(idx)
    assignedIndex[qi] = idx
  }

  if (!allPrefix) return null

  // Ensure at least one distinctive TARGET token matched (prevents "li ltd" -> 600 and "privat" -> 506)
  if (qNorm.distinctiveTokens.length > 0) {
    const anyDistinctiveMatched = qTokens.some(
      (qt, qi) => !GENERIC_WORDS.has(qt) && assignedIndex[qi] !== -1 && !GENERIC_WORDS.has(tTokens[assignedIndex[qi]])
    )
    if (!anyDistinctiveMatched) return null
  }

  return {
    priority: pPrefix,
    field: isFormer ? 'old_name' : 'name',
    bracketMismatch,
    exactWordCount,
    extraTokens: Math.max(0, tTokens.length - qTokens.length),
    orderMismatch: preservesWordOrder(assignedIndex) ? 0 : 1,
    editDistance: 0,
  }
}

const CANONICAL_QUALIFIERS = ['private', 'limited', 'india']

/**
 * Generates candidate queries where at most ONE mistyped qualifier token (len >= 4, OSA edit === 1)
 * is replaced by its unique canonical qualifier ('private', 'limited', or 'india').
 * Never allows qualifier-only queries (must retain at least 1 other distinctive company word).
 */
function buildQualifierCorrectedVariants(qNorm) {
  const qDist = qNorm.distinctiveTokens
  if (qDist.length < 2) return []

  const variants = []
  for (let i = 0; i < qDist.length; i++) {
    const token = qDist[i]
    if (token.length < 4) continue

    const matches = []
    for (const qual of CANONICAL_QUALIFIERS) {
      if (Math.abs(token.length - qual.length) > 1) continue
      if (optimalStringAlignmentDistance(token, qual) === 1) {
        matches.push(qual)
      }
    }
    if (matches.length !== 1) continue
    const replacement = matches[0]

    // Avoid duplicating a qualifier that is already explicitly present
    if (replacement === 'private' && qNorm.tokens.includes('private')) continue
    if (replacement === 'limited' && qNorm.tokens.includes('limited')) continue
    if (replacement === 'india' && qNorm.hasIndia) continue

    // Rebuild tokens swapping the single mistyped qualifier token
    let swapped = false
    const nextTokens = qNorm.tokens.map((t) => {
      if (!swapped && t === token) {
        swapped = true
        return replacement
      }
      return t
    })
    const nextLegalForm = nextTokens.includes('private')
      ? 'private'
      : nextTokens.includes('limited')
        ? 'public'
        : 'none'
    const nextHasIndia = qNorm.hasIndia || replacement === 'india'
    const nextCoreTokens = nextTokens.filter((t) => t !== 'private' && t !== 'limited')
    const nextDistinctiveTokens = nextTokens.filter((t) => !GENERIC_WORDS.has(t))

    // Must still have at least 1 independent distinctive company word
    if (nextDistinctiveTokens.length === 0) continue

    variants.push({
      mistypedToken: token,
      correctedToken: replacement,
      qualifierCost: 1,
      queryNorm: {
        text: nextTokens.join(' '),
        tokens: nextTokens,
        coreTokens: nextCoreTokens,
        distinctiveTokens: nextDistinctiveTokens,
        legalForm: nextLegalForm,
        hasIndia: nextHasIndia,
        hasBracketIndia: qNorm.hasBracketIndia,
      },
    })
  }
  // Only allow unambiguous single-qualifier correction (reject e.g. "Privat Limted")
  return variants.length === 1 ? variants : []
}

/**
 * Checks if zero matches under an explicit legal form have exact distinctive matches
 * under the opposite legal form, returning an opt-in alternative suggestion (never mixed into results).
 */
function findAlternativeLegalFormSuggestion(index, qNorm, rawTrimmed) {
  if (qNorm.legalForm === 'none' || qNorm.distinctiveTokens.length === 0) return null

  const altForm = qNorm.legalForm === 'public' ? 'private' : 'public'
  const altLabel = altForm === 'private' ? 'Private Limited' : 'Limited'

  const altTokens = qNorm.coreTokens.slice()
  if (altForm === 'private') {
    altTokens.push('private', 'limited')
  } else {
    altTokens.push('limited')
  }

  const altNorm = {
    text: altTokens.join(' '),
    tokens: altTokens,
    coreTokens: qNorm.coreTokens,
    distinctiveTokens: qNorm.distinctiveTokens,
    legalForm: altForm,
    hasIndia: qNorm.hasIndia,
    hasBracketIndia: qNorm.hasBracketIndia,
  }

  const altHits = []
  for (const rec of index.records) {
    const match = evaluateNameAgainstRecord(altNorm, rec)
    // Require exact distinctive word match (no loose prefix hits)
    if (
      match &&
      (match.priority === MATCH_PRIORITY.EXACT_CURRENT_FULL ||
        match.priority === MATCH_PRIORITY.EXACT_FORMER_FULL ||
        match.priority === MATCH_PRIORITY.EXACT_CURRENT_CORE ||
        match.priority === MATCH_PRIORITY.EXACT_FORMER_CORE ||
        match.priority === MATCH_PRIORITY.WORD_CURRENT ||
        match.priority === MATCH_PRIORITY.WORD_FORMER)
    ) {
      altHits.push({ record: rec, match })
    }
  }

  if (altHits.length === 0) return null
  altHits.sort(compareMatches)

  // Construct clean suggested query preserving original words & India qualifier
  const cleanedBase = rawTrimmed
    .replace(/\b(?:private|pvt\.?)\s+(?:limited|ltd\.?)\b/gi, '')
    .replace(/\b(?:private|pvt\.?|limited|ltd\.?)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()

  const suggestedQuery = cleanedBase ? `${cleanedBase} ${altLabel}` : altHits[0].record.name

  return {
    legalForm: altForm,
    label: altLabel,
    count: altHits.length,
    suggestedQuery,
    topCompanyName: altHits[0].record.name,
  }
}

/**
 * Controlled Optimal String Alignment fuzzy match (Tier 11).
 * Matches distinctive tokens ONLY, enforces legal form & India strictly,
 * uses min(qt.length, tt.length) for per-word edit allowance, and requires
 * either same first 2 letters or another exact distinctive match for 2-edit words.
 */
function scoreFuzzyNameMatch(qNorm, tNorm, isFormer, maxTotalEdits = 2) {
  if (!tNorm.text) return null
  const qDist = qNorm.distinctiveTokens
  const tDist = tNorm.distinctiveTokens
  if (qDist.length === 0 || tDist.length === 0) return null

  // Hard constraints
  if (qNorm.legalForm !== 'none' && qNorm.legalForm !== tNorm.legalForm) return null
  if (qNorm.hasIndia && !tNorm.hasIndia) return null

  // Single-word fuzzy queries shorter than 4 chars are never allowed
  if (qDist.length === 1 && qDist[0].length < 4) return null

  const used = new Set()
  const matchedEntries = []
  let totalEdits = 0
  let totalChars = 0
  let exactDistinctiveCount = 0
  let brandMatched = false

  // Reserve exact distinctive matches first
  const remainingQueryIndices = []
  for (let qi = 0; qi < qDist.length; qi++) {
    const qt = qDist[qi]
    const idx = tDist.findIndex((tt, ti) => !used.has(ti) && tt === qt)
    if (idx !== -1) {
      used.add(idx)
      exactDistinctiveCount++
      if (idx === 0) brandMatched = true
      totalChars += qt.length
      matchedEntries.push({ qt, tt: tDist[idx], dist: 0, targetIdx: idx })
    } else {
      remainingQueryIndices.push(qi)
    }
  }

  for (const qi of remainingQueryIndices) {
    const qt = qDist[qi]
    let bestIdx = -1
    let bestDist = Infinity

    for (let ti = 0; ti < tDist.length; ti++) {
      if (used.has(ti)) continue
      const tt = tDist[ti]
      const shorterLen = Math.min(qt.length, tt.length)
      const allowed = maxEditsForWord(shorterLen)
      if (allowed === 0) continue
      if (Math.abs(qt.length - tt.length) > allowed) continue

      const dist = optimalStringAlignmentDistance(qt, tt)
      if (dist > allowed) continue

      // Safeguard for 2-edit words: share first 2 letters OR have another exact distinctive word
      if (dist === 2 && qt.slice(0, 2) !== tt.slice(0, 2) && exactDistinctiveCount === 0) {
        continue
      }

      if (dist < bestDist) {
        bestDist = dist
        bestIdx = ti
      }
    }

    if (bestIdx === -1) return null

    used.add(bestIdx)
    if (bestIdx === 0) brandMatched = true
    totalEdits += bestDist
    totalChars += qt.length
    matchedEntries.push({ qt, tt: tDist[bestIdx], dist: bestDist, targetIdx: bestIdx })

    if (totalEdits > maxTotalEdits) return null
  }

  if (totalEdits === 0 || totalChars === 0) return null
  if (totalEdits / totalChars > 0.25) return null

  // Single-word fuzzy match cannot match ONLY a generic industry word (e.g. "logsitics" -> 0)
  if (qDist.length === 1 && INDUSTRY_WORDS.has(matchedEntries[0].tt)) return null
  // Require the company's primary brand token to be accounted for in fuzzy matches
  if (!brandMatched) return null

  return {
    priority: isFormer ? MATCH_PRIORITY.FUZZY_FORMER : MATCH_PRIORITY.FUZZY_CURRENT,
    field: isFormer ? 'old_name' : 'name',
    bracketMismatch: computeBracketMismatch(qNorm, tNorm),
    exactWordCount: exactDistinctiveCount,
    extraTokens: Math.max(0, tNorm.tokens.length - qNorm.tokens.length),
    orderMismatch: 0,
    editDistance: totalEdits,
  }
}

function compareRecordsDefault(a, b) {
  const nameCmp = a.name.localeCompare(b.name)
  if (nameCmp !== 0) return nameCmp
  const stateCmp = a.state.localeCompare(b.state)
  if (stateCmp !== 0) return stateCmp
  const dateCmp = a.incorporated.localeCompare(b.incorporated)
  if (dateCmp !== 0) return dateCmp
  return a.company_number.localeCompare(b.company_number)
}

function compareMatches(a, b) {
  const ma = a.match
  const mb = b.match

  // For fuzzy matches, minimum total edit distance takes priority over current vs former
  const bothFuzzy =
    ma.priority >= MATCH_PRIORITY.FUZZY_CURRENT &&
    mb.priority >= MATCH_PRIORITY.FUZZY_CURRENT
  if (bothFuzzy && ma.editDistance !== mb.editDistance) {
    return ma.editDistance - mb.editDistance
  }

  if (ma.priority !== mb.priority) return ma.priority - mb.priority
  if (ma.bracketMismatch !== mb.bracketMismatch) return ma.bracketMismatch - mb.bracketMismatch
  if (mb.exactWordCount !== ma.exactWordCount) return mb.exactWordCount - ma.exactWordCount
  if (ma.extraTokens !== mb.extraTokens) return ma.extraTokens - mb.extraTokens
  if (ma.orderMismatch !== mb.orderMismatch) return ma.orderMismatch - mb.orderMismatch
  if (ma.editDistance !== mb.editDistance) return ma.editDistance - mb.editDistance
  return compareRecordsDefault(a.record, b.record)
}

function passesFilters(record, selectedStates, selectedStatuses) {
  if (selectedStates.length > 0 && !selectedStates.includes(record.state)) return false
  if (selectedStatuses.length > 0 && !selectedStatuses.includes(record.status)) return false
  return true
}

function scoreCINFragment(record, cinCompact) {
  if (record.cinCompact === cinCompact) {
    return {
      priority: MATCH_PRIORITY.EXACT_CIN,
      field: 'company_number',
      bracketMismatch: 0,
      exactWordCount: 1,
      extraTokens: 0,
      orderMismatch: 0,
      editDistance: 0,
    }
  }
  if (record.cinCompact.startsWith(cinCompact)) {
    return {
      priority: MATCH_PRIORITY.CIN_PREFIX,
      field: 'company_number',
      bracketMismatch: 0,
      exactWordCount: 1,
      extraTokens: record.cinCompact.length - cinCompact.length,
      orderMismatch: 0,
      editDistance: 0,
    }
  }
  if (record.cinCompact.endsWith(cinCompact)) {
    return {
      priority: MATCH_PRIORITY.CIN_SUFFIX,
      field: 'company_number',
      bracketMismatch: 0,
      exactWordCount: 1,
      extraTokens: record.cinCompact.length - cinCompact.length,
      orderMismatch: 0,
      editDistance: 0,
    }
  }
  if (record.cinCompact.includes(cinCompact)) {
    return {
      priority: MATCH_PRIORITY.CIN_SUBSTRING,
      field: 'company_number',
      bracketMismatch: 0,
      exactWordCount: 1,
      extraTokens: record.cinCompact.length - cinCompact.length,
      orderMismatch: 0,
      editDistance: 0,
    }
  }
  return null
}

/**
 * Conservative CIN typo suggestion policy:
 * - Never auto-correct a CIN.
 * - For 21-char CINs: suggest ONLY if exactly 1 global company matches via O->0 OR 1-char edit.
 * - For 6-char ending with lookalike 'O's (e.g. "1OOOOO"): suggest ONLY if exactly 1 company matches.
 * - Never suggest for generic 6-digit digit-only typos (e.g. "157128").
 */
function findUniqueCINSuggestion(index, cinCompact, selectedStates, selectedStatuses) {
  const zeroFixed = replaceLookalikeZerosInCIN(cinCompact)
  if (zeroFixed !== cinCompact) {
    if (zeroFixed.length === 21 && index.cinMap.has(zeroFixed)) {
      const rec = index.cinMap.get(zeroFixed)
      return [
        {
          record: rec,
          typedCin: cinCompact,
          diffIndices: getDiffIndices(cinCompact, rec.cinCompact),
          reason: 'Letter O was used instead of zero (0)',
          outsideFilters: !passesFilters(rec, selectedStates, selectedStatuses),
        },
      ]
    }
    if (zeroFixed.length === 6) {
      const matches = index.records.filter((r) => r.cinCompact.endsWith(zeroFixed))
      if (matches.length === 1) {
        const rec = matches[0]
        const offset = rec.cinCompact.length - 6
        return [
          {
            record: rec,
            typedCin: cinCompact,
            diffIndices: getDiffIndices(cinCompact, zeroFixed).map((i) => i + offset),
            isSuffixSuggestion: true,
            reason: 'Letter O was used instead of zero (0)',
            outsideFilters: !passesFilters(rec, selectedStates, selectedStatuses),
          },
        ]
      }
    }
  }

  // Strict 21-char + unique global match policy for 1-char edit suggestions
  if (cinCompact.length === 21) {
    const close = []
    for (const rec of index.records) {
      if (optimalStringAlignmentDistance(cinCompact, rec.cinCompact) === 1) {
        close.push(rec)
        if (close.length > 1) return [] // ambiguous -> no suggestion
      }
    }
    if (close.length === 1) {
      const rec = close[0]
      return [
        {
          record: rec,
          typedCin: cinCompact,
          diffIndices: getDiffIndices(cinCompact, rec.cinCompact),
          reason: '1 character differs from this registered CIN',
          outsideFilters: !passesFilters(rec, selectedStates, selectedStatuses),
        },
      ]
    }
  }

  return []
}

function evaluateNameAgainstRecord(qNorm, rec) {
  const curMatch = scoreDirectNameMatch(qNorm, rec.nameNorm, false)
  const oldMatch = rec.old_name ? scoreDirectNameMatch(qNorm, rec.oldNorm, true) : null
  if (curMatch && oldMatch) {
    return compareMatches({ record: rec, match: curMatch }, { record: rec, match: oldMatch }) <= 0
      ? curMatch
      : oldMatch
  }
  return curMatch || oldMatch
}

function evaluateFuzzyAgainstRecord(qNorm, rec, maxTotalEdits = 2) {
  const curFuzzy = scoreFuzzyNameMatch(qNorm, rec.nameNorm, false, maxTotalEdits)
  const oldFuzzy = rec.old_name ? scoreFuzzyNameMatch(qNorm, rec.oldNorm, true, maxTotalEdits) : null
  if (curFuzzy && oldFuzzy) {
    return curFuzzy.editDistance <= oldFuzzy.editDistance ? curFuzzy : oldFuzzy
  }
  return curFuzzy || oldFuzzy
}

function makeResponse(start, fields) {
  const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start
  return {
    mode: 'no-results',
    rawLength: 0,
    maxLength: MAX_QUERY_LENGTH,
    results: [],
    unfilteredCount: 0,
    cinSuggestions: [],
    alternativeSuggestion: null,
    isFuzzy: false,
    attemptedFuzzy: false,
    isCINSearch: false,
    cinHint: null,
    nameCheck: null, // 'matched' | 'minor-typo' | 'mismatch' | null
    fallbackNameQuery: null,
    queryNorm: null,
    elapsedMs,
    ...fields,
  }
}

/**
 * Main search API used by the UI and tests.
 */
export function runSearch(index, rawQuery, filters = {}) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const selectedStates = filters.states || []
  const selectedStatuses = filters.statuses || []
  const hasActiveFilters = selectedStates.length > 0 || selectedStatuses.length > 0

  const normalizedRaw = typeof rawQuery === 'string' ? rawQuery.normalize('NFKC') : ''
  const trimmed = normalizedRaw.trim()
  const trimmedLen = codePointLength(trimmed)

  // 1) Empty / whitespace-only input
  if (!trimmed) {
    if (!hasActiveFilters) {
      return makeResponse(start, {
        mode: 'empty',
        unfilteredCount: index.totalCount,
      })
    }
    const filtered = index.records
      .filter((r) => passesFilters(r, selectedStates, selectedStatuses))
      .sort(compareRecordsDefault)
      .map((record) => ({ record, match: null }))

    return makeResponse(start, {
      mode: 'browse-filtered',
      results: filtered,
      unfilteredCount: index.totalCount,
    })
  }

  // 2) Length guard applied AFTER trimming whitespace (counts Unicode code points)
  if (trimmedLen > MAX_QUERY_LENGTH) {
    return makeResponse(start, {
      mode: 'too-long',
      rawLength: trimmedLen,
    })
  }

  const qNorm = normalizeName(trimmed)

  // 3) Punctuation-only / non-alphanumeric input (e.g. "@@@", ",")
  if (!qNorm.text) {
    return makeResponse(start, {
      mode: 'invalid',
      rawLength: trimmedLen,
      queryNorm: qNorm,
    })
  }

  // 4) Extract full or embedded CIN identifiers (handles mixed "Name + CIN" pastes)
  const { fullCins, remainderName, embeddedPartialCin, nameWithoutPartial } =
    extractIdentifiers(trimmed)

  if (fullCins.length > 1) {
    return makeResponse(start, {
      mode: 'multiple-cins',
      rawLength: trimmedLen,
      isCINSearch: true,
    })
  }

  if (fullCins.length === 1) {
    const fullCin = fullCins[0]
    const exactRec = index.cinMap.get(fullCin)
    const remNorm = normalizeName(remainderName)

    if (exactRec) {
      let nameCheck = null
      if (remNorm.distinctiveTokens.length > 0) {
        if (evaluateNameAgainstRecord(remNorm, exactRec)) {
          nameCheck = 'matched'
        } else if (evaluateFuzzyAgainstRecord(remNorm, exactRec)) {
          nameCheck = 'minor-typo'
        } else {
          nameCheck = 'mismatch'
        }
      }

      const rawMatches = [
        {
          record: exactRec,
          match: scoreCINFragment(exactRec, fullCin),
        },
      ]
      const filteredMatches = rawMatches.filter((m) =>
        passesFilters(m.record, selectedStates, selectedStatuses)
      )

      return makeResponse(start, {
        mode: filteredMatches.length > 0 ? 'results' : 'filtered-out',
        rawLength: trimmedLen,
        results: filteredMatches,
        unfilteredCount: 1,
        isCINSearch: true,
        nameCheck,
        queryNorm: qNorm,
      })
    }

    // Full CIN did not match — offer unique global suggestion + separate name search fallback
    const cinSuggestions = findUniqueCINSuggestion(index, fullCin, selectedStates, selectedStatuses)
    const fallbackNameQuery = remNorm.distinctiveTokens.length > 0 ? remainderName : null

    return makeResponse(start, {
      mode: 'no-results',
      rawLength: trimmedLen,
      cinSuggestions,
      isCINSearch: true,
      cinHint: 'not-found',
      fallbackNameQuery,
      queryNorm: qNorm,
    })
  }

  // 5) Mixed "Name + partial CIN fragment" (e.g. "Manthan 157129")
  if (embeddedPartialCin) {
    const nameNorm = normalizeName(nameWithoutPartial)
    const matches = []
    for (const rec of index.records) {
      const cinMatch = scoreCINFragment(rec, embeddedPartialCin)
      if (!cinMatch) continue
      const nameMatch = evaluateNameAgainstRecord(nameNorm, rec)
      if (nameMatch) {
        matches.push({ record: rec, match: cinMatch })
      }
    }
    matches.sort(compareMatches)
    const filtered = matches.filter((m) =>
      passesFilters(m.record, selectedStates, selectedStatuses)
    )
    return makeResponse(start, {
      mode: filtered.length > 0 ? 'results' : matches.length > 0 ? 'filtered-out' : 'no-results',
      rawLength: trimmedLen,
      results: filtered,
      unfilteredCount: matches.length,
      isCINSearch: true,
      queryNorm: nameNorm,
    })
  }

  // 6) Standalone CIN-like query (contains at least 1 digit, pure alphanumeric)
  const strippedStandalone = normalizeCIN(stripCINLabelPrefix(trimmed))
  if (isStandaloneCINQuery(strippedStandalone)) {
    if (strippedStandalone.length < 4) {
      return makeResponse(start, {
        mode: 'too-short',
        rawLength: trimmedLen,
        isCINSearch: true,
        queryNorm: qNorm,
      })
    }

    if (strippedStandalone.length > 21) {
      return makeResponse(start, {
        mode: 'no-results',
        rawLength: trimmedLen,
        isCINSearch: true,
        cinHint: 'invalid-length',
        queryNorm: qNorm,
      })
    }

    const rawMatches = []
    for (const rec of index.records) {
      const match = scoreCINFragment(rec, strippedStandalone)
      if (match) rawMatches.push({ record: rec, match })
    }
    rawMatches.sort(compareMatches)

    let cinSuggestions = []
    if (rawMatches.length === 0) {
      cinSuggestions = findUniqueCINSuggestion(
        index,
        strippedStandalone,
        selectedStates,
        selectedStatuses
      )
    }

    const filteredMatches = rawMatches.filter((m) =>
      passesFilters(m.record, selectedStates, selectedStatuses)
    )

    return makeResponse(start, {
      mode: filteredMatches.length > 0
        ? 'results'
        : rawMatches.length > 0
          ? 'filtered-out'
          : 'no-results',
      rawLength: trimmedLen,
      results: filteredMatches,
      unfilteredCount: rawMatches.length,
      cinSuggestions,
      isCINSearch: true,
      queryNorm: qNorm,
    })
  }

  // 7) Short standalone name query (1 char -> too-short)
  if (qNorm.text.length < 2) {
    return makeResponse(start, {
      mode: 'too-short',
      rawLength: trimmedLen,
      queryNorm: qNorm,
    })
  }

  // 8) Generic-only queries (e.g. "Pvt Ltd", "India", "Limited")
  if (qNorm.distinctiveTokens.length === 0) {
    return makeResponse(start, {
      mode: 'generic',
      rawLength: trimmedLen,
      queryNorm: qNorm,
    })
  }

  // 9) Direct matching across all records globally (Priorities 5–10)
  let rawMatches = []
  for (const rec of index.records) {
    const match = evaluateNameAgainstRecord(qNorm, rec)
    if (match) rawMatches.push({ record: rec, match })
  }

  let isFuzzy = false
  let attemptedFuzzy = false

  // 10) Context-aware single qualifier correction + Controlled OSA fuzzy fallback
  //     Runs ONLY when direct matching returns 0 global results and query length >= 4.
  if (rawMatches.length === 0 && qNorm.text.length >= 4) {
    attemptedFuzzy = true
    const fuzzyCandidates = []
    let minEditDistance = Infinity

    // 10a) Regular fuzzy matching on distinctive tokens (budget: 2 edits)
    for (const rec of index.records) {
      const match = evaluateFuzzyAgainstRecord(qNorm, rec, 2)
      if (!match) continue
      if (match.editDistance < minEditDistance) minEditDistance = match.editDistance
      fuzzyCandidates.push({ record: rec, match })
    }

    // 10b) Context-aware qualifier typo correction (max 1 qualifier, cost 1 edit -> 1 edit left)
    const qualifierVariants = buildQualifierCorrectedVariants(qNorm)
    for (const variant of qualifierVariants) {
      const remainingBudget = 2 - variant.qualifierCost
      for (const rec of index.records) {
        const directWithQual = evaluateNameAgainstRecord(variant.queryNorm, rec)
        if (directWithQual) {
          const totalDist = variant.qualifierCost
          if (totalDist < minEditDistance) minEditDistance = totalDist
          fuzzyCandidates.push({
            record: rec,
            match: {
              ...directWithQual,
              priority: directWithQual.field === 'old_name'
                ? MATCH_PRIORITY.FUZZY_FORMER
                : MATCH_PRIORITY.FUZZY_CURRENT,
              editDistance: totalDist,
            },
          })
          continue
        }
        if (remainingBudget > 0) {
          const fuzzyWithQual = evaluateFuzzyAgainstRecord(variant.queryNorm, rec, remainingBudget)
          if (fuzzyWithQual) {
            const totalDist = variant.qualifierCost + fuzzyWithQual.editDistance
            if (totalDist <= 2) {
              if (totalDist < minEditDistance) minEditDistance = totalDist
              fuzzyCandidates.push({
                record: rec,
                match: { ...fuzzyWithQual, editDistance: totalDist },
              })
            }
          }
        }
      }
    }

    // Deduplicate by CIN keeping the best match per company, then keep minEditDistance tier
    if (fuzzyCandidates.length > 0) {
      const bestByCin = new Map()
      for (const cand of fuzzyCandidates) {
        const key = cand.record.company_number
        const prev = bestByCin.get(key)
        if (!prev || compareMatches(cand, prev) < 0) {
          bestByCin.set(key, cand)
        }
      }
      rawMatches = Array.from(bestByCin.values()).filter(
        (c) => c.match.editDistance === minEditDistance
      )
      isFuzzy = true
    }
  }

  rawMatches.sort(compareMatches)

  const filteredMatches = rawMatches.filter((m) =>
    passesFilters(m.record, selectedStates, selectedStatuses)
  )

  // If 0 global matches exist under an explicit legal form, check opt-in alternative suggestion
  let alternativeSuggestion = null
  if (rawMatches.length === 0 && qNorm.legalForm !== 'none') {
    alternativeSuggestion = findAlternativeLegalFormSuggestion(index, qNorm, trimmed)
  }

  return makeResponse(start, {
    mode: filteredMatches.length > 0
      ? 'results'
      : rawMatches.length > 0
        ? 'filtered-out'
        : 'no-results',
    rawLength: trimmedLen,
    results: filteredMatches,
    unfilteredCount: rawMatches.length,
    alternativeSuggestion,
    isFuzzy: isFuzzy && filteredMatches.length > 0,
    attemptedFuzzy,
    queryNorm: qNorm,
  })
}

/**
 * Safely returns terms to highlight inside displayed text without modifying CSV casing.
 */
export function getHighlightTerms(rawQuery, matchField) {
  if (!rawQuery || !rawQuery.trim()) return []
  if (matchField === 'company_number') {
    const { fullCins, embeddedPartialCin } = extractIdentifiers(rawQuery.trim())
    if (fullCins.length === 1) return [fullCins[0]]
    if (embeddedPartialCin) return [embeddedPartialCin]
    const compact = normalizeCIN(stripCINLabelPrefix(rawQuery))
    return compact ? [compact] : []
  }
  const qNorm = normalizeName(rawQuery)
  const terms = new Set()
  for (const t of qNorm.tokens) {
    if (t.length >= 2 && !['private', 'limited'].includes(t)) {
      terms.add(t)
    } else if (t === 'private') {
      terms.add('private')
      terms.add('pvt')
    } else if (t === 'limited') {
      terms.add('limited')
      terms.add('ltd')
    }
  }
  return Array.from(terms).sort((a, b) => b.length - a.length)
}
