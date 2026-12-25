import { useEffect, useState } from 'react'
import { X, Copy, Check } from 'lucide-react'
import {
  formatCapitalCompact,
  formatCapitalFull,
  formatIncorporatedDate,
  getStatusMeta,
  parseCIN,
} from '../utils/formatters.js'

export default function CompanyDetailModal({ record, siblings = [], onClose, onSelectSibling }) {
  const [copiedCin, setCopiedCin] = useState(false)
  const [copiedSummary, setCopiedSummary] = useState(false)

  useEffect(() => {
    if (!record) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [record, onClose])

  if (!record) return null

  const statusMeta = getStatusMeta(record.status)
  const cinInfo = parseCIN(record.company_number)

  const handleCopyCin = () => {
    navigator.clipboard?.writeText(record.company_number).catch(() => {})
    setCopiedCin(true)
    setTimeout(() => setCopiedCin(false), 1500)
  }

  const handleCopySummary = () => {
    const lines = [
      record.name,
      `CIN: ${record.company_number}`,
      `Status: ${record.status}`,
      `State: ${record.state}`,
      `Incorporated: ${formatIncorporatedDate(record.incorporated)}`,
      `Paid-up Capital: ${formatCapitalFull(record.paid_up_capital_inr)}`,
      record.old_name ? `Former Name: ${record.old_name}` : null,
    ].filter(Boolean)
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {})
    setCopiedSummary(true)
    setTimeout(() => setCopiedSummary(false), 1600)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="company-detail-title"
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-xl border border-[#D4D4D8] bg-white shadow-xl sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E4E7] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${statusMeta.text}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                {statusMeta.label}
              </span>
              <span className="text-[#A1A1AA]">·</span>
              <span className="text-[#52525B]">
                {cinInfo?.listingLabel} {cinInfo?.classLabel}
              </span>
            </div>
            <h2
              id="company-detail-title"
              className="mt-1.5 text-[19px] sm:text-[21px] font-semibold tracking-[-0.02em] leading-snug text-[#09090B]"
            >
              {record.name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="font-mono text-[13px] tracking-tight">
                <span className="text-[#52525B]">{record.company_number.slice(0, -6)}</span>
                <span className="font-semibold text-[#09090B]">{record.company_number.slice(-6)}</span>
              </span>
              <button
                type="button"
                onClick={handleCopyCin}
                className="inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 rounded px-2 text-[12px] font-medium text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B] transition-colors"
              >
                {copiedCin ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                {copiedCin ? 'Copied' : 'Copy CIN'}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close company details"
            className="flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-6">
          {/* Hairline Key-Value Ledger */}
          <dl className="divide-y divide-[#E4E4E7] border-y border-[#E4E4E7] text-[13.5px]">
            <div className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
              <dt className="text-[#52525B]">State</dt>
              <dd className="font-medium text-[#09090B] sm:col-span-2">{record.state}</dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
              <dt className="text-[#52525B]">Incorporated</dt>
              <dd className="font-medium text-[#09090B] tabular-nums sm:col-span-2">
                {formatIncorporatedDate(record.incorporated)}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
              <dt className="text-[#52525B]">Paid-up capital</dt>
              <dd className="font-medium text-[#09090B] tabular-nums sm:col-span-2">
                {formatCapitalCompact(record.paid_up_capital_inr)}{' '}
                <span className="font-normal text-[#52525B]">
                  ({formatCapitalFull(record.paid_up_capital_inr)})
                </span>
              </dd>
            </div>
            {record.old_name && (
              <div className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-3 sm:gap-4 border-l-2 border-l-amber-500 pl-3 -ml-3">
                <dt className="text-amber-900 font-medium">Former name</dt>
                <dd className="font-medium text-[#09090B] sm:col-span-2">{record.old_name}</dd>
              </div>
            )}
          </dl>

          {/* CIN Segment Breakdown */}
          {cinInfo && (
            <div>
              <h3 className="text-[12.5px] font-semibold text-[#09090B]">
                CIN structure
              </h3>
              <div className="mt-2.5 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-[#E4E4E7] bg-[#E4E4E7] sm:grid-cols-6">
                {[
                  { code: cinInfo.listing, label: cinInfo.listingLabel },
                  { code: cinInfo.industryCode, label: 'Industry' },
                  { code: cinInfo.stateCode, label: cinInfo.stateLabel },
                  { code: cinInfo.year, label: 'Year' },
                  { code: cinInfo.companyClass, label: cinInfo.companyClass === 'PTC' ? 'Private' : 'Public' },
                  { code: cinInfo.regNumber, label: 'Reg. no.' },
                ].map((seg, i) => (
                  <div key={i} className="bg-white px-2.5 py-2.5 text-center">
                    <div className="font-mono text-[13px] font-semibold text-[#09090B]">
                      {seg.code}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#52525B]">
                      {seg.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Other entities sharing the exact same name */}
          {siblings.length > 0 && (
            <div>
              <h3 className="text-[12.5px] font-semibold text-[#09090B]">
                Other entities with this exact name ({siblings.length})
              </h3>
              <div className="mt-2.5 divide-y divide-[#E4E4E7] overflow-hidden rounded-md border border-[#E4E4E7]">
                {siblings.map((sib) => {
                  const sibStatus = getStatusMeta(sib.status)
                  const isTwin = sib.state === record.state && sib.status === record.status
                  return (
                    <button
                      key={sib.company_number}
                      type="button"
                      onClick={() => onSelectSibling(sib)}
                      className="flex w-full flex-col gap-1 bg-white px-3.5 py-2.5 text-left hover:bg-[#FAFAFA] transition-colors sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[12.5px] font-medium text-[#09090B]">
                            {sib.company_number}
                          </span>
                          {isTwin && (
                            <span className="text-[11px] font-medium text-[#5B21B6]">
                              Same state &amp; status
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[12.5px] text-[#52525B]">
                          <span>{sib.state}</span>
                          <span className="text-[#A1A1AA]">·</span>
                          <span className="tabular-nums">{formatIncorporatedDate(sib.incorporated)}</span>
                          <span className="text-[#A1A1AA]">·</span>
                          <span className="tabular-nums">{formatCapitalCompact(sib.paid_up_capital_inr)}</span>
                        </div>
                      </div>
                      <span className={`self-start sm:self-center inline-flex items-center gap-1.5 text-[12px] font-medium ${sibStatus.text}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${sibStatus.dot}`} />
                        {sibStatus.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] bg-[#FAFAFA] px-5 py-3.5 sm:px-6">
          <span className="text-[12px] text-[#52525B]">
            Sample MCA-style record
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-md border border-[#D4D4D8] bg-white px-3 text-[13px] font-medium text-[#18181B] hover:border-[#09090B] transition-colors"
            >
              {copiedSummary ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSummary ? 'Copied summary' : 'Copy summary'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] sm:min-h-[34px] rounded-md bg-[#09090B] px-3.5 text-[13px] font-medium text-white hover:bg-[#27272A] transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
