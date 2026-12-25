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

export default function CompanyCard({
  record,
  match,
  query,
  isSelectedForCompare = false,
  compareLimitReached = false,
  onToggleCompare,
  onSelect,
  onQuickFilterState,
}) {
  const [copied, setCopied] = useState(false)

  const statusMeta = getStatusMeta(record.status)
  const cinInfo = parseCIN(record.company_number)
  const matchLabel = match ? MATCH_LABELS[match.priority] : null
  const isFormerMatch =
    match &&
    (match.field === 'old_name' ||
      match.priority === MATCH_PRIORITY.EXACT_FORMER_FULL ||
      match.priority === MATCH_PRIORITY.EXACT_FORMER_CORE ||
      match.priority === MATCH_PRIORITY.WORD_FORMER ||
      match.priority === MATCH_PRIORITY.PREFIX_FORMER ||
      match.priority === MATCH_PRIORITY.FUZZY_FORMER)

  const nameTerms =
    !isFormerMatch && match?.field !== 'company_number'
      ? getHighlightTerms(query, 'name')
      : []
  const oldTerms = isFormerMatch ? getHighlightTerms(query, 'old_name') : []
  const cinTerms =
    match?.field === 'company_number' ? getHighlightTerms(query, 'company_number') : []

  const hasDuplicateName = record.duplicates.sameNameCount > 1

  const handleCopyCin = (e) => {
    e.stopPropagation()
    navigator.clipboard?.writeText(record.company_number).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <article
      onClick={() => onSelect(record, match)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect(record, match)
        }
      }}
      className={`group cursor-pointer rounded-lg border bg-white px-4 py-4 transition-colors hover:border-[#A1A1AA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B21B6] focus-visible:ring-offset-1 sm:px-5 ${
        isFormerMatch
          ? 'border-[#E4E4E7] border-l-2 border-l-amber-500'
          : 'border-[#E4E4E7]'
      }`}
    >
      {/* Top row: Name + status dot */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h3 className="text-[16px] font-semibold leading-snug tracking-[-0.01em] text-[#09090B] group-hover:text-[#5B21B6] transition-colors">
              <HighlightText text={record.name} terms={nameTerms} />
            </h3>
            {matchLabel && (
              <span
                className={`text-[12px] font-medium ${
                  isFormerMatch ? 'text-amber-800' : 'text-[#52525B]'
                }`}
              >
                · {matchLabel.text}
              </span>
            )}
          </div>

          {/* CIN line */}
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px]">
            {cinTerms.length > 0 ? (
              <span className="font-mono tracking-tight text-[#18181B]">
                <HighlightText text={record.company_number} terms={cinTerms} />
              </span>
            ) : (
              <span className="font-mono tracking-tight">
                <span className="text-[#52525B]">{record.company_number.slice(0, -6)}</span>
                <span className="font-semibold text-[#09090B]">{record.company_number.slice(-6)}</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleCopyCin}
              aria-label={`Copy CIN ${record.company_number}`}
              className="inline-flex min-h-[40px] sm:min-h-[24px] items-center gap-1 rounded px-1.5 text-[12px] font-medium text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B] transition-colors"
            >
              {copied ? (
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
        </div>

        {/* Status text + Compare button */}
        <div className="flex flex-wrap items-center gap-3 shrink-0 self-start">
          <span className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium ${statusMeta.text}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
            {statusMeta.label}
          </span>

          {onToggleCompare && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onToggleCompare(record)
              }}
              disabled={!isSelectedForCompare && compareLimitReached}
              className={`inline-flex min-h-[44px] sm:min-h-[30px] items-center gap-1.5 rounded-md border px-3 sm:px-2.5 text-[12.5px] sm:text-[12px] font-medium transition-colors ${
                isSelectedForCompare
                  ? 'border-[#09090B] bg-[#09090B] text-white'
                  : compareLimitReached
                    ? 'border-[#E4E4E7] bg-[#FAFAFA] text-[#A1A1AA] cursor-not-allowed'
                    : 'border-[#D4D4D8] bg-white text-[#27272A] hover:border-[#09090B] hover:text-[#09090B]'
              }`}
            >
              {isSelectedForCompare ? (
                <Check className="h-3 w-3" />
              ) : (
                <ArrowLeftRight className="h-3 w-3 sm:hidden" />
              )}
              <span>{isSelectedForCompare ? 'Added' : 'Compare'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Former name line — understated inline editorial style, not a puffy box */}
      {record.old_name && (
        <p
          className={`mt-2.5 text-[13px] leading-snug ${
            isFormerMatch ? 'text-amber-950' : 'text-[#3F3F46]'
          }`}
        >
          <span className={isFormerMatch ? 'font-semibold text-amber-900' : 'text-[#52525B]'}>
            {isFormerMatch ? 'Matched former name: ' : 'Formerly: '}
          </span>
          <HighlightText text={record.old_name} terms={oldTerms} />
        </p>
      )}

      {/* Inline metadata strip — zero nested cards, razor-sharp hairline */}
      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 border-t border-[#F4F4F5] pt-3 text-[13px] sm:flex sm:flex-wrap sm:items-baseline sm:gap-x-8">
        <div>
          <dt className="text-[12px] text-[#52525B]">State</dt>
          <dd className="mt-0.5 font-medium text-[#09090B]">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onQuickFilterState?.(record.state)
              }}
              className="underline decoration-[#D4D4D8] underline-offset-2 hover:decoration-[#09090B] transition-colors"
            >
              {record.state}
            </button>
          </dd>
        </div>

        <div>
          <dt className="text-[12px] text-[#52525B]">Incorporated</dt>
          <dd className="mt-0.5 font-medium text-[#09090B] tabular-nums">
            {formatIncorporatedDate(record.incorporated)}
          </dd>
        </div>

        <div>
          <dt className="text-[12px] text-[#52525B]">Paid-up capital</dt>
          <dd
            className="mt-0.5 font-medium text-[#09090B] tabular-nums"
            title={formatCapitalFull(record.paid_up_capital_inr)}
          >
            {formatCapitalCompact(record.paid_up_capital_inr)}
          </dd>
        </div>

        <div>
          <dt className="text-[12px] text-[#52525B]">Entity type</dt>
          <dd className="mt-0.5 font-medium text-[#09090B]">
            {cinInfo?.classLabel || 'Company'}
          </dd>
        </div>
      </dl>

      {hasDuplicateName && (
        <p className="mt-2.5 text-[12px] text-[#52525B]">
          {record.duplicates.sameNameCount - 1} other{' '}
          {record.duplicates.sameNameCount - 1 === 1 ? 'company shares' : 'companies share'} this name.
        </p>
      )}
    </article>
  )
}
