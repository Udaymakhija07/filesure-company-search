import { useState } from 'react'
import { Check, Copy, ArrowLeftRight } from 'lucide-react'
import HighlightText from './HighlightText.jsx'
import {
  formatCapitalCompact,
  formatCapitalFull,
  formatIncorporatedDate,
  getStatusMeta,
  parseCIN,
} from '../utils/formatters.js'
import { MATCH_LABELS, MATCH_PRIORITY, getHighlightTerms } from '../utils/search.js'

function FormattedCIN({ cin }) {
  if (!cin || cin.length < 6) {
    return <span className="font-mono">{cin}</span>
  }
  return (
    <span className="font-mono tracking-tight">
      <span className="text-[#52525B]">{cin.slice(0, -6)}</span>
      <span className="font-semibold text-[#09090B]">{cin.slice(-6)}</span>
    </span>
  )
}

/**
 * Unified ledger block for 2+ companies sharing the exact same name, state, and status.
 * Shows shared attributes once in the header and aligns differentiating fields row-by-row.
 */
export default function TwinGroupCard({
  items,
  query,
  compareList,
  compareLimitReached,
  onToggleCompare,
  onSelect,
  onQuickFilterState,
}) {
  const [copiedCin, setCopiedCin] = useState(null)

  const first = items[0].record
  const firstMatch = items[0].match
  const statusMeta = getStatusMeta(first.status)
  const cinInfo = parseCIN(first.company_number)
  const matchLabel = firstMatch ? MATCH_LABELS[firstMatch.priority] : null

  const isFormerGroup =
    firstMatch &&
    (firstMatch.field === 'old_name' ||
      firstMatch.priority === MATCH_PRIORITY.EXACT_FORMER_FULL ||
      firstMatch.priority === MATCH_PRIORITY.EXACT_FORMER_CORE ||
      firstMatch.priority === MATCH_PRIORITY.WORD_FORMER ||
      firstMatch.priority === MATCH_PRIORITY.PREFIX_FORMER ||
      firstMatch.priority === MATCH_PRIORITY.FUZZY_FORMER)

  const nameTerms = !isFormerGroup ? getHighlightTerms(query, 'name') : []
  const oldTerms = isFormerGroup ? getHighlightTerms(query, 'old_name') : []

  const sortedItems = [...items].sort((a, b) =>
    a.record.incorporated.localeCompare(b.record.incorporated)
  )

  const handleCopy = (e, cin) => {
    e.stopPropagation()
    navigator.clipboard?.writeText(cin).catch(() => {})
    setCopiedCin(cin)
    setTimeout(() => setCopiedCin(null), 1500)
  }

  return (
    <section className="overflow-hidden rounded-lg border border-[#D4D4D8] bg-white">
      {/* Shared Header — shown ONCE */}
      <div className="flex flex-col gap-2 border-b border-[#E4E4E7] bg-[#F4F4F5]/60 px-4 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h3 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.015em] text-[#09090B]">
              <HighlightText text={first.name} terms={nameTerms} />
            </h3>
            {matchLabel && (
              <span className="text-[12px] font-medium text-[#52525B]">
                · {matchLabel.text}
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-[#52525B]">
            <button
              type="button"
              onClick={() => onQuickFilterState?.(first.state)}
              className="font-medium text-[#27272A] underline decoration-[#D4D4D8] underline-offset-2 hover:decoration-[#09090B] transition-colors"
            >
              {first.state}
            </button>
            <span className="text-[#A1A1AA]">/</span>
            <span>{cinInfo?.classLabel || 'Company'}</span>
            <span className="text-[#A1A1AA]">/</span>
            <span className="font-medium text-[#09090B]">
              {items.length} separate legal entities
            </span>
          </div>
        </div>

        <span className={`inline-flex shrink-0 items-center gap-1.5 text-[12.5px] font-medium ${statusMeta.text}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
          {statusMeta.label}
        </span>
      </div>

      {/* Desktop Column Header */}
      <div className="hidden md:grid md:grid-cols-[minmax(0,1.45fr)_124px_112px_92px_96px] md:items-center md:gap-4 border-b border-[#E4E4E7] bg-white px-5 py-2 text-[12px] font-medium text-[#52525B]">
        <div>Former name</div>
        <div>Incorporated</div>
        <div className="text-right">Paid-up capital</div>
        <div className="text-right">CIN ends</div>
        <div className="text-right">Compare</div>
      </div>

      {/* Aligned Entity Rows */}
      <div className="divide-y divide-[#E4E4E7]">
        {sortedItems.map(({ record, match }) => {
          const isSelected = compareList.some(
            (r) => r.company_number === record.company_number
          )
          const rowFormerMatch =
            match &&
            (match.field === 'old_name' ||
              match.priority === MATCH_PRIORITY.EXACT_FORMER_FULL ||
              match.priority === MATCH_PRIORITY.EXACT_FORMER_CORE ||
              match.priority === MATCH_PRIORITY.WORD_FORMER ||
              match.priority === MATCH_PRIORITY.PREFIX_FORMER ||
              match.priority === MATCH_PRIORITY.FUZZY_FORMER)

          return (
            <div
              key={record.company_number}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(record)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelect(record)
                }
              }}
              className={`group cursor-pointer px-4 py-3.5 transition-colors hover:bg-[#FAFAFA] focus:outline-none focus-visible:bg-[#F4F4F5] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#5B21B6] sm:px-5 ${
                rowFormerMatch ? 'border-l-2 border-l-amber-500' : ''
              }`}
            >
              {/* Desktop Row */}
              <div className="hidden md:grid md:grid-cols-[minmax(0,1.45fr)_124px_112px_92px_96px] md:items-center md:gap-4">
                <div className="min-w-0">
                  {record.old_name ? (
                    <span className="block truncate text-[13.5px] font-medium text-[#18181B]">
                      <HighlightText text={record.old_name} terms={rowFormerMatch ? oldTerms : []} />
                    </span>
                  ) : (
                    <span className="text-[13px] text-[#71717A]">—</span>
                  )}
                </div>

                <div className="text-[13.5px] font-medium text-[#09090B] tabular-nums">
                  {formatIncorporatedDate(record.incorporated)}
                </div>

                <div
                  className="text-right text-[13.5px] font-medium text-[#09090B] tabular-nums"
                  title={formatCapitalFull(record.paid_up_capital_inr)}
                >
                  {formatCapitalCompact(record.paid_up_capital_inr)}
                </div>

                <div className="text-right font-mono text-[13.5px] font-semibold text-[#09090B] tabular-nums">
                  {record.company_number.slice(-6)}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onToggleCompare(record)
                    }}
                    disabled={!isSelected && compareLimitReached}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors ${
                      isSelected
                        ? 'border-[#09090B] bg-[#09090B] text-white'
                        : compareLimitReached
                          ? 'border-[#E4E4E7] bg-[#FAFAFA] text-[#A1A1AA] cursor-not-allowed'
                          : 'border-[#D4D4D8] bg-white text-[#27272A] hover:border-[#09090B] hover:text-[#09090B]'
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                    <span>{isSelected ? 'Added' : 'Compare'}</span>
                  </button>
                </div>
              </div>

              {/* Mobile Stacked Adjacent Row */}
              <div className="space-y-2 md:hidden">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[13.5px] font-semibold text-[#09090B]">
                    CIN ends {record.company_number.slice(-6)}
                  </span>
                  <span className="text-[12.5px] font-medium text-[#5B21B6]">
                    View →
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-[13px]">
                  <div>
                    <div className="text-[12px] text-[#52525B]">Incorporated</div>
                    <div className="font-semibold text-[#09090B] tabular-nums">
                      {formatIncorporatedDate(record.incorporated)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] text-[#52525B]">Paid-up capital</div>
                    <div className="font-semibold text-[#09090B] tabular-nums">
                      {formatCapitalCompact(record.paid_up_capital_inr)}
                    </div>
                  </div>
                </div>
                {record.old_name && (
                  <div className="text-[13px] text-[#27272A]">
                    <span className="text-[#52525B]">Formerly: </span>
                    <HighlightText text={record.old_name} terms={rowFormerMatch ? oldTerms : []} />
                  </div>
                )}
              </div>

              {/* Full CIN line below each entity row */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 md:mt-1.5">
                <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                  <FormattedCIN cin={record.company_number} />
                  <button
                    type="button"
                    onClick={(e) => handleCopy(e, record.company_number)}
                    aria-label={`Copy CIN ${record.company_number}`}
                    className="inline-flex min-h-[40px] md:min-h-[24px] items-center gap-1 rounded px-1.5 text-[12px] font-medium text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B] transition-colors"
                  >
                    {copiedCin === record.company_number ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-700" />
                        <span className="text-emerald-800">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Mobile Compare button (44px tap area) */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onToggleCompare(record)
                  }}
                  disabled={!isSelected && compareLimitReached}
                  className={`md:hidden inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-3.5 text-[13px] font-medium transition-colors ${
                    isSelected
                      ? 'border-[#09090B] bg-[#09090B] text-white'
                      : compareLimitReached
                        ? 'border-[#E4E4E7] bg-[#FAFAFA] text-[#A1A1AA]'
                        : 'border-[#D4D4D8] bg-white text-[#18181B]'
                  }`}
                >
                  {isSelected ? <Check className="h-3.5 w-3.5" /> : <ArrowLeftRight className="h-3.5 w-3.5" />}
                  <span>{isSelected ? 'Added' : 'Compare'}</span>
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
