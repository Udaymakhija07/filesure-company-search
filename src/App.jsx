import { useEffect, useMemo, useRef, useState } from 'react'
import Papa from 'papaparse'
import {
  Search,
  X,
  AlertCircle,
  Loader2,
  ArrowRight,
  Link2,
  Check,
  RefreshCw,
} from 'lucide-react'
import CompanyCard from './components/CompanyCard.jsx'
import TwinGroupCard from './components/TwinGroupCard.jsx'
import CompanyDetailModal from './components/CompanyDetailModal.jsx'
import CompareModal from './components/CompareModal.jsx'
import FilterBar from './components/FilterBar.jsx'
import {
  MAX_QUERY_LENGTH,
  buildSearchIndex,
  runSearch,
} from './utils/search.js'

const PAGE_SIZE = 30
const MAX_COMPARE = 3

const EXAMPLES = [
  {
    label: 'Manthan Logistics',
    prefix: 'Name',
    states: ['Telangana'],
    statuses: ['Active'],
  },
  {
    label: 'Everline Foods Pvt Ltd',
    prefix: 'Old name',
    states: [],
    statuses: [],
  },
  {
    label: 'U63241UP2023PTC100000',
    prefix: 'CIN',
    states: [],
    statuses: [],
  },
]

function DiffHighlightedCIN({ text, diffIndices = [], tone = 'emerald' }) {
  if (!text) return null
  const diffSet = new Set(diffIndices)
  const markClass =
    tone === 'rose'
      ? 'bg-rose-100 text-rose-900 font-semibold underline decoration-rose-500 px-0.5 rounded-[2px]'
      : 'bg-[#FEF08A]/80 text-[#09090B] font-semibold px-0.5 rounded-[2px]'

  return (
    <span className="font-mono tracking-tight">
      {text.split('').map((ch, i) =>
        diffSet.has(i) ? (
          <mark key={i} className={markClass}>
            {ch}
          </mark>
        ) : (
          <span key={i}>{ch}</span>
        )
      )}
    </span>
  )
}

function readInitialUrlParams() {
  if (typeof window === 'undefined') {
    return { q: '', states: [], statuses: [] }
  }
  const params = new URLSearchParams(window.location.search)
  const q = params.get('q') || ''
  const stateParam = params.get('state') || ''
  const statusParam = params.get('status') || ''
  return {
    q,
    states: stateParam ? stateParam.split(',').map((s) => s.trim()).filter(Boolean) : [],
    statuses: statusParam ? statusParam.split(',').map((s) => s.trim()).filter(Boolean) : [],
  }
}

function groupResultsForDisplay(items) {
  const groups = []
  const twinBuckets = new Map()
  for (const item of items) {
    const r = item.record
    const key = `${r.name.toLowerCase()}|${r.state.toLowerCase()}|${r.status.toLowerCase()}`
    let bucket = twinBuckets.get(key)
    if (!bucket) {
      bucket = { key, items: [] }
      twinBuckets.set(key, bucket)
      groups.push(bucket)
    }
    bucket.items.push(item)
  }
  return groups
}

function FileSureMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect width="24" height="24" rx="5" fill="#09090B" />
      <rect x="6" y="6" width="3.5" height="12" fill="#FFFFFF" />
      <rect x="11.5" y="6" width="6.5" height="3" fill="#FFFFFF" />
      <rect x="11.5" y="10.75" width="4.75" height="2.75" fill="#A1A1AA" />
    </svg>
  )
}

export default function App() {
  const [index, setIndex] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  const initialUrl = useMemo(() => readInitialUrlParams(), [])
  const [query, setQuery] = useState(initialUrl.q)
  const [selectedStates, setSelectedStates] = useState(initialUrl.states)
  const [selectedStatuses, setSelectedStatuses] = useState(initialUrl.statuses)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [activeCompany, setActiveCompany] = useState(null)
  const [compareList, setCompareList] = useState([])
  const [showCompareModal, setShowCompareModal] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)

  const inputRef = useRef(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams()
    if (query.trim()) params.set('q', query.trim())
    if (selectedStates.length > 0) params.set('state', selectedStates.join(','))
    if (selectedStatuses.length > 0) params.set('status', selectedStatuses.join(','))
    const qs = params.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`)
  }, [query, selectedStates, selectedStatuses])

  useEffect(() => {
    if (!index) return
    const validStates = new Set(index.states.map((s) => s.value))
    const validStatuses = new Set(index.statuses.map((s) => s.value))
    setSelectedStates((prev) => prev.filter((s) => validStates.has(s)))
    setSelectedStatuses((prev) => prev.filter((s) => validStatuses.has(s)))
  }, [index])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)

    fetch('./companies.csv')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.text()
      })
      .then((csvText) => {
        if (cancelled) return
        const parsed = Papa.parse(csvText, { header: true, skipEmptyLines: true })
        if (parsed.errors.length > 0 && parsed.data.length === 0) {
          throw new Error('Could not parse company CSV file.')
        }
        const built = buildSearchIndex(parsed.data)
        if (built.totalCount === 0) {
          throw new Error('No company records found in CSV.')
        }
        setIndex(built)
        setLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        setLoadError(err?.message || 'Unable to load the company list.')
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.key === '/' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) &&
        !activeCompany &&
        !showCompareModal
      ) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeCompany, showCompareModal])

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [query, selectedStates, selectedStatuses])

  const searchResult = useMemo(() => {
    if (!index) return null
    return runSearch(index, query, { states: selectedStates, statuses: selectedStatuses })
  }, [index, query, selectedStates, selectedStatuses])

  const { stateFacetCounts, statusFacetCounts } = useMemo(() => {
    if (!index) return { stateFacetCounts: new Map(), statusFacetCounts: new Map() }
    const baseForState = runSearch(index, query, { states: [], statuses: selectedStatuses })
    const baseForStatus = runSearch(index, query, { states: selectedStates, statuses: [] })
    const stMap = new Map()
    const srMap = new Map()

    if (
      query.trim().length > 0 &&
      !['too-long', 'too-short', 'multiple-cins', 'generic', 'invalid'].includes(baseForState.mode)
    ) {
      for (const item of baseForState.results) {
        stMap.set(item.record.state, (stMap.get(item.record.state) || 0) + 1)
      }
      for (const item of baseForStatus.results) {
        srMap.set(item.record.status, (srMap.get(item.record.status) || 0) + 1)
      }
    } else {
      for (const r of index.records) {
        if (selectedStatuses.length === 0 || selectedStatuses.includes(r.status)) {
          stMap.set(r.state, (stMap.get(r.state) || 0) + 1)
        }
        if (selectedStates.length === 0 || selectedStates.includes(r.state)) {
          srMap.set(r.status, (srMap.get(r.status) || 0) + 1)
        }
      }
    }
    return { stateFacetCounts: stMap, statusFacetCounts: srMap }
  }, [index, query, selectedStates, selectedStatuses])

  const groupedVisibleResults = useMemo(() => {
    const slice = searchResult?.results?.slice(0, visibleCount) || []
    return groupResultsForDisplay(slice)
  }, [searchResult, visibleCount])

  const activeSiblings = useMemo(() => {
    if (!activeCompany || !index) return []
    const targetName = activeCompany.name.toLowerCase()
    return index.records.filter(
      (r) =>
        r.name.toLowerCase() === targetName &&
        r.company_number !== activeCompany.company_number
    )
  }, [activeCompany, index])

  const handleToggleState = (value) => setSelectedStates(value ? [value] : [])
  const handleToggleStatus = (status) =>
    setSelectedStatuses((prev) =>
      prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
    )
  const handleClearFilters = () => {
    setSelectedStates([])
    setSelectedStatuses([])
  }
  const handleApplyExample = (ex) => {
    setQuery(ex.label)
    setSelectedStates(ex.states || [])
    setSelectedStatuses(ex.statuses || [])
    inputRef.current?.focus()
  }
  const handleResetAll = () => {
    setQuery('')
    setSelectedStates([])
    setSelectedStatuses([])
    inputRef.current?.focus()
  }
  const handleToggleCompare = (record) => {
    setCompareList((prev) => {
      const exists = prev.some((r) => r.company_number === record.company_number)
      if (exists) {
        const next = prev.filter((r) => r.company_number !== record.company_number)
        if (next.length < 2) setShowCompareModal(false)
        return next
      }
      if (prev.length >= MAX_COMPARE) return prev
      return [...prev, record]
    })
  }
  const handleCopyShareLink = () => {
    if (typeof window === 'undefined') return
    navigator.clipboard?.writeText(window.location.href).catch(() => {})
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 1600)
  }

  const remainingCount =
    (searchResult?.results?.length || 0) -
    Math.min(visibleCount, searchResult?.results?.length || 0)
  const isCompactMode =
    query.trim().length > 0 || selectedStates.length > 0 || selectedStatuses.length > 0

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#09090B]">
      {/* Minimal solid header */}
      <header className="sticky top-0 z-30 border-b border-[#E4E4E7] bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={handleResetAll}
            className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B21B6] rounded"
          >
            <FileSureMark />
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#09090B]">
              FileSure
            </span>
            <span className="hidden sm:inline text-[#D4D4D8]">/</span>
            <span className="hidden sm:inline text-[13.5px] text-[#52525B]">
              Company search
            </span>
          </button>

          <span className="text-[12.5px] text-[#52525B] tabular-nums">
            {index ? `${index.totalCount} sample records` : 'Registry'}
          </span>
        </div>
      </header>

      {/* Main content */}
      <main
        className={`mx-auto w-full max-w-4xl flex-1 px-4 sm:px-6 ${
          isCompactMode ? 'py-5' : 'py-10 sm:py-16'
        }`}
      >
        {/* Editorial left-aligned header / compact bar */}
        <section className="w-full">
          {!isCompactMode && (
            <div className="mb-6">
              <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-tight text-[#09090B]">
                Company search
              </h1>
              <p className="mt-1.5 text-[15px] text-[#52525B]">
                Look up Indian companies by registered name, former name, or CIN.
              </p>
            </div>
          )}

          {/* Crisp precision search input */}
          <div
            className={`relative flex items-center rounded-lg border bg-white transition-colors ${
              searchResult?.mode === 'too-long'
                ? 'border-rose-500 ring-1 ring-rose-500'
                : 'border-[#D4D4D8] focus-within:border-[#09090B] focus-within:ring-1 focus-within:ring-[#09090B]'
            }`}
          >
            <Search className="ml-3.5 h-4.5 w-4.5 shrink-0 text-[#52525B]" />
            <label htmlFor="company-search-input" className="sr-only">
              Search by company name, former name, or CIN
            </label>
            <input
              ref={inputRef}
              id="company-search-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, former name, or CIN"
              autoComplete="off"
              spellCheck="false"
              className="h-12 sm:h-[50px] w-full bg-transparent px-3 text-[15px] text-[#09090B] placeholder:text-[#71717A] focus:outline-none"
            />
            {query.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  inputRef.current?.focus()
                }}
                aria-label="Clear search"
                className="mr-1.5 flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B] transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <kbd className="mr-3 hidden md:inline-flex h-5 items-center rounded border border-[#E4E4E7] bg-[#FAFAFA] px-1.5 font-mono text-[11px] text-[#52525B]">
                /
              </kbd>
            )}
          </div>

          {query.length > 90 && (
            <div className="mt-2 flex items-center justify-between text-[12.5px]">
              <span className={query.length > MAX_QUERY_LENGTH ? 'font-medium text-rose-700' : 'text-[#52525B]'}>
                {query.length > MAX_QUERY_LENGTH
                  ? `${query.length} characters entered. Limit is ${MAX_QUERY_LENGTH}.`
                  : `${query.length} / ${MAX_QUERY_LENGTH} characters`}
              </span>
              {query.length > MAX_QUERY_LENGTH && (
                <button
                  type="button"
                  onClick={() => setQuery(query.slice(0, MAX_QUERY_LENGTH))}
                  className="font-medium text-[#09090B] underline underline-offset-2"
                >
                  Trim to {MAX_QUERY_LENGTH}
                </button>
              )}
            </div>
          )}

          {/* Quiet inline try links on landing (no puffy example card) */}
          {!isCompactMode && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-[#52525B]">
              <span>Try:</span>
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => handleApplyExample(ex)}
                  className="font-medium text-[#09090B] underline decoration-[#D4D4D8] underline-offset-4 hover:decoration-[#09090B] transition-colors"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Loading */}
        {loading && (
          <div className="mt-10 flex items-center gap-2.5 text-[14px] text-[#52525B]">
            <Loader2 className="h-4 w-4 animate-spin text-[#09090B]" />
            <span>Loading company index…</span>
          </div>
        )}

        {/* Load error */}
        {!loading && loadError && (
          <div className="mt-8 border-l-2 border-l-rose-600 pl-4 py-1">
            <h2 className="text-[15px] font-semibold text-[#09090B]">
              Could not load company list
            </h2>
            <p className="mt-1 text-[13.5px] text-[#52525B]">{loadError}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-[#D4D4D8] bg-white px-3 py-1.5 text-[13px] font-medium text-[#09090B] hover:border-[#09090B]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* Loaded Workspace */}
        {!loading && index && searchResult && (
          <div className={isCompactMode ? 'mt-4 space-y-4' : 'mt-10 space-y-8'}>
            {/* On landing show minimal reference notes; once searching show filters */}
            {isCompactMode ? (
              <FilterBar
                states={index.states}
                statuses={index.statuses}
                selectedStates={selectedStates}
                selectedStatuses={selectedStatuses}
                stateFacetCounts={stateFacetCounts}
                statusFacetCounts={statusFacetCounts}
                onToggleState={handleToggleState}
                onToggleStatus={handleToggleStatus}
                onClearAll={handleClearFilters}
                showCounts={true}
              />
            ) : (
              <div className="space-y-8">
                <div className="border-t border-[#E4E4E7] pt-7">
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 text-[13.5px]">
                    <div>
                      <h2 className="font-semibold text-[#09090B]">Name and former name</h2>
                      <p className="mt-1 leading-relaxed text-[#52525B]">
                        Handles spelling mistakes, abbreviations like <code className="font-mono text-[12.5px] text-[#27272A]">Pvt Ltd</code>, and companies renamed in the past. Duplicate names sharing state and status are grouped so you can compare them directly.
                      </p>
                    </div>
                    <div>
                      <h2 className="font-semibold text-[#09090B]">Company number (CIN)</h2>
                      <p className="mt-1 leading-relaxed text-[#52525B]">
                        Paste a full 21-character CIN (spaces and lowercase are fine), a prefix like <code className="font-mono text-[12.5px] text-[#27272A]">U53131KA</code>, or the last 6 digits. You can also paste a company name together with its CIN.
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <h2 className="mb-3 text-[12.5px] font-medium text-[#52525B]">
                    Browse by status
                  </h2>
                  <FilterBar
                    states={index.states}
                    statuses={index.statuses}
                    selectedStates={selectedStates}
                    selectedStatuses={selectedStatuses}
                    stateFacetCounts={stateFacetCounts}
                    statusFacetCounts={statusFacetCounts}
                    onToggleState={handleToggleState}
                    onToggleStatus={handleToggleStatus}
                    onClearAll={handleClearFilters}
                    showCounts={false}
                  />
                </div>
              </div>
            )}

            {/* TOO LONG */}
            {searchResult.mode === 'too-long' && (
              <div className="border-l-2 border-l-rose-600 pl-4 py-1">
                <h2 className="text-[15px] font-semibold text-[#09090B]">
                  Search text is too long
                </h2>
                <p className="mt-1 text-[13.5px] text-[#52525B]">
                  Your entry has <strong className="tabular-nums text-[#09090B]">{searchResult.rawLength}</strong> characters. Keep it to {searchResult.maxLength} or fewer.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setQuery(query.slice(0, searchResult.maxLength))}
                    className="min-h-[38px] rounded-md bg-[#09090B] px-3.5 text-[13px] font-medium text-white hover:bg-[#27272A]"
                  >
                    Trim to {searchResult.maxLength} characters
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('')
                      inputRef.current?.focus()
                    }}
                    className="min-h-[38px] rounded-md border border-[#D4D4D8] bg-white px-3.5 text-[13px] font-medium text-[#18181B] hover:border-[#09090B]"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* TOO SHORT */}
            {searchResult.mode === 'too-short' && (
              <div className="border-l-2 border-l-[#A1A1AA] pl-4 py-1">
                <h2 className="text-[15px] font-semibold text-[#09090B]">Keep typing</h2>
                <p className="mt-1 text-[13.5px] text-[#52525B]">
                  {searchResult.isCINSearch
                    ? 'Enter at least 4 characters of a CIN (for example, U164 or 157129).'
                    : 'Enter at least 2 letters of a company name or former name.'}
                </p>
              </div>
            )}

            {/* MULTIPLE CINS */}
            {searchResult.mode === 'multiple-cins' && (
              <div className="border-l-2 border-l-amber-500 pl-4 py-1">
                <h2 className="text-[15px] font-semibold text-[#09090B]">
                  Search one CIN at a time
                </h2>
                <p className="mt-1 text-[13.5px] text-[#52525B]">
                  More than one company number was found in your search. Paste a single CIN to look up that entity.
                </p>
              </div>
            )}

            {/* GENERIC */}
            {searchResult.mode === 'generic' && (
              <div className="border-l-2 border-l-[#A1A1AA] pl-4 py-1">
                <h2 className="text-[15px] font-semibold text-[#09090B]">
                  Add a company name or CIN
                </h2>
                <p className="mt-1 text-[13.5px] text-[#52525B]">
                  &ldquo;{query.trim()}&rdquo; appears in hundreds of records. Add a distinguishing word or the last 6 digits of a CIN.
                </p>
              </div>
            )}

            {/* INVALID */}
            {searchResult.mode === 'invalid' && (
              <div className="border-l-2 border-l-[#A1A1AA] pl-4 py-1">
                <h2 className="text-[15px] font-semibold text-[#09090B]">
                  No letters or digits to search
                </h2>
                <p className="mt-1 text-[13.5px] text-[#52525B]">
                  Enter a company name, former name, or CIN such as{' '}
                  <span className="font-mono text-[12.5px] text-[#18181B]">U63241UP2023PTC100000</span>.
                </p>
              </div>
            )}

            {/* FILTERED OUT */}
            {searchResult.mode === 'filtered-out' && (
              <div className="rounded-lg border border-[#E4E4E7] bg-white px-5 py-6">
                <h2 className="text-[15px] font-semibold text-[#09090B]">
                  {searchResult.unfilteredCount}{' '}
                  {searchResult.unfilteredCount === 1 ? 'company matches' : 'companies match'} &ldquo;{query.trim()}&rdquo;, but none match your active filters
                </h2>
                <p className="mt-1 text-[13.5px] text-[#52525B]">
                  Clear the state or status filters to view matching records.
                </p>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#09090B] px-3.5 text-[13px] font-medium text-white hover:bg-[#27272A]"
                >
                  Clear filters
                </button>
              </div>
            )}

            {/* NO RESULTS */}
            {searchResult.mode === 'no-results' && (
              <div className="rounded-lg border border-[#E4E4E7] bg-white px-5 py-6 space-y-4">
                <div>
                  <h2 className="text-[15.5px] font-semibold text-[#09090B]">
                    No matching company found
                  </h2>
                  <p className="mt-1 text-[13.5px] text-[#52525B]">
                    {searchResult.cinHint === 'invalid-length' ? (
                      <>
                        Indian CINs are 21 characters long. Your entry has{' '}
                        <strong className="tabular-nums text-[#09090B]">{searchResult.rawLength}</strong> characters.
                      </>
                    ) : (
                      <>
                        Nothing matched <strong className="font-medium text-[#09090B] break-words">&ldquo;{query.trim()}&rdquo;</strong>. Check spelling, try a shorter name, or search using the last 6 digits of its CIN.
                      </>
                    )}
                  </p>
                </div>

                {/* Alternative legal form (opt-in) */}
                {searchResult.alternativeSuggestion && (
                  <div className="border-t border-[#E4E4E7] pt-4">
                    <p className="text-[13.5px] text-[#27272A]">
                      No match with this legal form. Found{' '}
                      <strong className="tabular-nums">{searchResult.alternativeSuggestion.count}</strong>{' '}
                      {searchResult.alternativeSuggestion.count === 1 ? 'company' : 'companies'} registered as{' '}
                      <strong>{searchResult.alternativeSuggestion.label}</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={() => setQuery(searchResult.alternativeSuggestion.suggestedQuery)}
                      className="mt-2.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#09090B] bg-white px-3.5 text-[13px] font-medium text-[#09090B] hover:bg-[#09090B] hover:text-white transition-colors"
                    >
                      <span>Search for {searchResult.alternativeSuggestion.suggestedQuery}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Name fallback when mixed name + wrong CIN failed */}
                {searchResult.fallbackNameQuery && (
                  <div className="border-t border-[#E4E4E7] pt-4">
                    <p className="text-[13px] text-[#52525B]">
                      The CIN wasn&apos;t found in this registry.
                    </p>
                    <button
                      type="button"
                      onClick={() => setQuery(searchResult.fallbackNameQuery)}
                      className="mt-2 inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#D4D4D8] bg-white px-3.5 text-[13px] font-medium text-[#09090B] hover:border-[#09090B]"
                    >
                      <span>Search by name: &ldquo;{searchResult.fallbackNameQuery}&rdquo;</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Separate CIN typo suggestion */}
                {searchResult.cinSuggestions?.length > 0 && (
                  <div className="border-t border-[#E4E4E7] pt-4 space-y-2">
                    <p className="text-[12.5px] font-medium text-[#52525B]">
                      Possible CIN match (not applied automatically)
                    </p>
                    {searchResult.cinSuggestions.map((sug) => {
                      const rec = sug.record
                      const typedDiffs = sug.isSuffixSuggestion
                        ? sug.diffIndices.map((i) => i - (rec.cinCompact.length - sug.typedCin.length))
                        : sug.diffIndices
                      return (
                        <button
                          key={rec.company_number}
                          type="button"
                          onClick={() => setQuery(rec.company_number)}
                          className="flex w-full items-center justify-between gap-3 rounded-md border border-[#D4D4D8] bg-[#FAFAFA] px-3.5 py-2.5 text-left hover:border-[#09090B] transition-colors"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                              <DiffHighlightedCIN text={sug.typedCin} diffIndices={typedDiffs} tone="rose" />
                              <span className="text-[#71717A]">→</span>
                              <DiffHighlightedCIN text={rec.company_number} diffIndices={sug.diffIndices} tone="yellow" />
                            </div>
                            <div className="truncate text-[13px] font-medium text-[#09090B]">
                              {rec.name} · {rec.state}
                            </div>
                            <div className="text-[12px] text-[#52525B]">
                              {sug.reason}
                              {sug.outsideFilters && (
                                <span className="ml-2 font-medium text-amber-800">
                                  · Outside current filters
                                </span>
                              )}
                            </div>
                          </div>
                          <ArrowRight className="h-4 w-4 shrink-0 text-[#52525B]" />
                        </button>
                      )
                    })}
                  </div>
                )}

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="text-[13px] font-medium text-[#52525B] underline decoration-[#D4D4D8] underline-offset-4 hover:text-[#09090B] hover:decoration-[#09090B]"
                  >
                    Reset search and filters
                  </button>
                </div>
              </div>
            )}

            {/* RESULTS */}
            {(searchResult.mode === 'results' || searchResult.mode === 'browse-filtered') && (
              <div className="space-y-3">
                {/* Quiet results metadata bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#52525B]">
                  <p>
                    <strong className="font-semibold text-[#09090B] tabular-nums">
                      {searchResult.results.length}
                    </strong>{' '}
                    {searchResult.results.length === 1 ? 'result' : 'results'}
                    {searchResult.mode === 'results' && query.trim() && (
                      <>
                        {' '}for <span className="font-medium text-[#09090B]">&ldquo;{query.trim()}&rdquo;</span>
                      </>
                    )}
                    {searchResult.mode === 'results' &&
                      searchResult.unfilteredCount > searchResult.results.length && (
                        <span> (of {searchResult.unfilteredCount} matching)</span>
                      )}
                  </p>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className="inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 text-[12.5px] font-medium text-[#52525B] hover:text-[#09090B] transition-colors"
                    >
                      {linkCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          <span className="text-emerald-800">Link copied</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5" />
                          <span>Copy link</span>
                        </>
                      )}
                    </button>
                    <span className="text-[12px] text-[#52525B] tabular-nums">
                      {searchResult.elapsedMs < 1 ? '<1' : Math.round(searchResult.elapsedMs)} ms
                    </span>
                  </div>
                </div>

                {/* Inline notices (quiet left-border editorial callouts, NOT loud colored cards) */}
                {searchResult.nameCheck === 'mismatch' && searchResult.results.length === 1 && (
                  <div className="flex items-start gap-2.5 border-l-2 border-l-amber-600 bg-amber-50/60 px-3.5 py-2.5 text-[13px] text-amber-950">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <p>
                      The CIN matches <strong>{searchResult.results[0].record.name}</strong>. The company name you entered differs from the registered name — please verify before continuing.
                    </p>
                  </div>
                )}
                {searchResult.nameCheck === 'minor-typo' && searchResult.results.length === 1 && (
                  <p className="border-l-2 border-l-[#A1A1AA] pl-3 text-[13px] text-[#3F3F46]">
                    Matched by exact CIN. The name you entered has a minor spelling difference from{' '}
                    <strong className="font-medium text-[#09090B]">{searchResult.results[0].record.name}</strong>.
                  </p>
                )}
                {searchResult.isFuzzy && (
                  <p className="border-l-2 border-l-[#5B21B6] pl-3 text-[13px] text-[#3F3F46]">
                    No exact match for &ldquo;{query.trim()}&rdquo; — showing closest spelling matches.
                  </p>
                )}

                {/* Result rows & grouped exact twins */}
                <div className="space-y-2.5">
                  {groupedVisibleResults.map((group) => {
                    if (group.items.length > 1) {
                      return (
                        <TwinGroupCard
                          key={group.key}
                          items={group.items}
                          query={query}
                          compareList={compareList}
                          compareLimitReached={compareList.length >= MAX_COMPARE}
                          onToggleCompare={handleToggleCompare}
                          onSelect={(rec) => setActiveCompany(rec)}
                          onQuickFilterState={(state) => setSelectedStates([state])}
                        />
                      )
                    }
                    const { record, match } = group.items[0]
                    return (
                      <CompanyCard
                        key={record.company_number}
                        record={record}
                        match={match}
                        query={query}
                        isSelectedForCompare={compareList.some(
                          (r) => r.company_number === record.company_number
                        )}
                        compareLimitReached={compareList.length >= MAX_COMPARE}
                        onToggleCompare={handleToggleCompare}
                        onSelect={(rec) => setActiveCompany(rec)}
                        onQuickFilterState={(state) => setSelectedStates([state])}
                      />
                    )
                  })}
                </div>

                {remainingCount > 0 && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                      className="min-h-[42px] w-full rounded-md border border-[#D4D4D8] bg-white text-[13px] font-medium text-[#18181B] hover:border-[#09090B] transition-colors"
                    >
                      Show {Math.min(PAGE_SIZE, remainingCount)} more ({remainingCount} remaining)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Minimal hairline footer */}
      <footer className="mt-auto border-t border-[#E4E4E7] bg-white">
        <div className="mx-auto flex max-w-4xl flex-col gap-1.5 px-4 py-4 text-[12.5px] text-[#52525B] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Demo dataset — 600 fictional Indian company records.</span>
          <span className="hidden md:inline">
            Press <kbd className="rounded border border-[#D4D4D8] bg-[#FAFAFA] px-1.5 py-0.5 font-mono text-[11px] text-[#27272A]">/</kbd> to focus search
          </span>
        </div>
      </footer>

      {/* Floating Compare bar (crisp dark bar, minimal shadow) */}
      {compareList.length > 0 && (
        <div className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[#27272A] bg-[#09090B] px-4 py-2.5 text-white shadow-lg">
            <div className="min-w-0">
              <p className="text-[13px] font-medium">
                {compareList.length} of {MAX_COMPARE} selected
              </p>
              <p className="truncate font-mono text-[11.5px] text-zinc-400">
                {compareList.length < 2
                  ? 'Select 1 more company'
                  : compareList.map((r) => r.company_number.slice(-6)).join(', ')}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCompareList([])}
                className="min-h-[36px] rounded px-2.5 text-[12.5px] font-medium text-zinc-300 hover:text-white"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={compareList.length < 2}
                onClick={() => setShowCompareModal(true)}
                className={`min-h-[36px] rounded-md px-3.5 text-[12.5px] font-semibold transition-colors ${
                  compareList.length >= 2
                    ? 'bg-white text-[#09090B] hover:bg-zinc-200'
                    : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                }`}
              >
                Compare ({compareList.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      <CompanyDetailModal
        record={activeCompany}
        siblings={activeSiblings}
        onClose={() => setActiveCompany(null)}
        onSelectSibling={(sib) => setActiveCompany(sib)}
      />

      {/* Compare Modal */}
      {showCompareModal && (
        <CompareModal
          records={compareList}
          onClose={() => setShowCompareModal(false)}
          onOpenCompany={(rec) => {
            setShowCompareModal(false)
            setActiveCompany(rec)
          }}
          onRemove={(cin) =>
            setCompareList((prev) => {
              const next = prev.filter((r) => r.company_number !== cin)
              if (next.length < 2) setShowCompareModal(false)
              return next
            })
          }
        />
      )}
    </div>
  )
}
