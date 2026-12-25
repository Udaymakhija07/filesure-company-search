import { useEffect, useState } from 'react'
import { X, Copy, Check, ArrowUpRight } from 'lucide-react'
import {
  formatCapitalCompact,
  formatCapitalFull,
  formatIncorporatedDate,
  getStatusMeta,
  parseCIN,
} from '../utils/formatters.js'

const ROWS = [
  {
    key: 'company_number',
    label: 'CIN',
    getValue: (r) => r.company_number,
    render: (r) => (
      <span className="font-mono text-[13px] tracking-tight break-all">
        <span className="text-[#52525B]">{r.company_number.slice(0, -6)}</span>
        <span className="font-semibold text-[#09090B]">{r.company_number.slice(-6)}</span>
      </span>
    ),
  },
  {
    key: 'status',
    label: 'Status',
    getValue: (r) => r.status,
    render: (r) => {
      const meta = getStatusMeta(r.status)
      return (
        <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${meta.text}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
          {meta.label}
        </span>
      )
    },
  },
  {
    key: 'state',
    label: 'State',
    getValue: (r) => r.state,
    render: (r) => <span className="font-medium text-[#09090B]">{r.state}</span>,
  },
  {
    key: 'incorporated',
    label: 'Incorporated',
    getValue: (r) => r.incorporated,
    render: (r) => (
      <span className="tabular-nums font-medium text-[#09090B]">
        {formatIncorporatedDate(r.incorporated)}
      </span>
    ),
  },
  {
    key: 'paid_up_capital_inr',
    label: 'Paid-up capital',
    getValue: (r) => String(r.paid_up_capital_inr),
    render: (r) => (
      <div className="tabular-nums">
        <div className="font-medium text-[#09090B]">
          {formatCapitalCompact(r.paid_up_capital_inr)}
        </div>
        <div className="text-[12px] text-[#52525B]">
          {formatCapitalFull(r.paid_up_capital_inr)}
        </div>
      </div>
    ),
  },
  {
    key: 'entity_type',
    label: 'Entity type',
    getValue: (r) => parseCIN(r.company_number)?.classLabel || '—',
    render: (r) => {
      const info = parseCIN(r.company_number)
      return (
        <span className="text-[#18181B]">
          {info ? `${info.classLabel} (${info.companyClass})` : '—'}
        </span>
      )
    },
  },
  {
    key: 'old_name',
    label: 'Former name',
    getValue: (r) => r.old_name || '',
    render: (r) =>
      r.old_name ? (
        <span className="text-[#09090B] font-medium">{r.old_name}</span>
      ) : (
        <span className="text-[#71717A]">—</span>
      ),
  },
]

export default function CompareModal({ records, onClose, onRemove, onOpenCompany }) {
  const [onlyDiffs, setOnlyDiffs] = useState(true)
  const [copiedKey, setCopiedKey] = useState(null)

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  if (!records || records.length < 2) return null

  const enrichedRows = ROWS.map((row) => {
    const values = records.map((r) => row.getValue(r))
    return { ...row, allSame: values.every((v) => v === values[0]) }
  })

  const sharedParts = []
  if (records.every((r) => r.status === records[0].status)) sharedParts.push(records[0].status)
  if (records.every((r) => r.state === records[0].state)) sharedParts.push(records[0].state)
  const type0 = parseCIN(records[0].company_number)?.classLabel
  if (type0 && records.every((r) => parseCIN(r.company_number)?.classLabel === type0)) {
    sharedParts.push(type0)
  }

  const visibleRows = onlyDiffs ? enrichedRows.filter((r) => !r.allSame) : enrichedRows
  const diffCount = enrichedRows.filter((r) => !r.allSame).length

  const handleCopyCin = (cin) => {
    navigator.clipboard?.writeText(cin).catch(() => {})
    setCopiedKey(cin)
    setTimeout(() => setCopiedKey(null), 1500)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-xl border border-[#D4D4D8] bg-white shadow-xl sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E4E7] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="compare-modal-title"
              className="text-[18px] font-semibold tracking-[-0.015em] text-[#09090B]"
            >
              Compare {records.length} companies
            </h2>
            <p className="mt-0.5 text-[13px] text-[#52525B]">
              {diffCount} of {ROWS.length} fields differ
              {sharedParts.length > 0 && (
                <>
                  {' '}· Same in {records.length === 2 ? 'both' : 'all'}:{' '}
                  <span className="font-medium text-[#18181B]">
                    {sharedParts.join(', ')}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="inline-flex min-h-[44px] sm:min-h-[34px] cursor-pointer items-center gap-2 rounded-md border border-[#D4D4D8] bg-white px-3 text-[13px] font-medium text-[#18181B] hover:border-[#09090B]">
              <input
                type="checkbox"
                checked={onlyDiffs}
                onChange={(e) => setOnlyDiffs(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#09090B]"
              />
              <span>Only differences</span>
            </label>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison"
              className="flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-md text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block flex-1 overflow-auto">
          <table className="w-full border-collapse text-left text-[13.5px]">
            <thead className="sticky top-0 z-10 bg-[#FAFAFA]">
              <tr className="border-b border-[#E4E4E7]">
                <th className="w-40 px-6 py-3.5 text-[12px] font-medium text-[#52525B] align-bottom">
                  Field
                </th>
                {records.map((rec) => (
                  <th
                    key={rec.company_number}
                    className="px-4 py-3.5 align-top border-l border-[#E4E4E7]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[14px] font-semibold leading-snug text-[#09090B]">
                        {rec.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemove(rec.company_number)}
                        aria-label={`Remove ${rec.company_number} from comparison`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#71717A] hover:bg-[#E4E4E7]/60 hover:text-[#09090B]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {onOpenCompany && (
                        <button
                          type="button"
                          onClick={() => onOpenCompany(rec)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#09090B] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[#27272A] transition-colors"
                        >
                          <span>Open company</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyCin(rec.company_number)}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-1 font-mono text-[12px] font-medium text-[#52525B] hover:bg-[#E4E4E7]/50 hover:text-[#09090B]"
                      >
                        {copiedKey === rec.company_number ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-700" />
                            <span className="text-emerald-800">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy CIN</span>
                          </>
                        )}
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr
                  key={row.key}
                  className={`border-b border-[#E4E4E7] last:border-b-0 ${
                    row.allSame ? 'bg-white' : 'bg-[#FAFAFA]'
                  }`}
                >
                  <td className="px-6 py-3.5 align-top">
                    <div className="font-medium text-[#27272A]">{row.label}</div>
                    {!row.allSame && (
                      <div className="mt-0.5 text-[11px] font-medium text-[#5B21B6]">
                        Differs
                      </div>
                    )}
                  </td>
                  {records.map((rec) => (
                    <td
                      key={rec.company_number}
                      className="px-4 py-3.5 align-top border-l border-[#E4E4E7]"
                    >
                      {row.render(rec)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Cards */}
        <div className="sm:hidden flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {records.map((rec) => (
            <div
              key={rec.company_number}
              className="rounded-lg border border-[#D4D4D8] bg-white p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[15px] font-semibold leading-snug text-[#09090B]">
                  {rec.name}
                </h3>
                <button
                  type="button"
                  onClick={() => onRemove(rec.company_number)}
                  aria-label={`Remove ${rec.company_number}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-[#52525B] hover:bg-[#F4F4F5]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="divide-y divide-[#E4E4E7]">
                {visibleRows.map((row) => (
                  <div key={row.key} className="flex items-start justify-between gap-3 py-2 text-[13px]">
                    <span className="shrink-0 text-[#52525B]">{row.label}</span>
                    <div className="text-right min-w-0">{row.render(rec)}</div>
                  </div>
                ))}
              </div>
              {onOpenCompany && (
                <button
                  type="button"
                  onClick={() => onOpenCompany(rec)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md bg-[#09090B] text-[13.5px] font-medium text-white hover:bg-[#27272A]"
                >
                  <span>Open company</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E4E4E7] bg-[#FAFAFA] px-5 py-3 sm:px-6">
          <span className="text-[12px] text-[#52525B]">
            Verify CIN, date, and paid-up capital before filing.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] sm:min-h-[34px] rounded-md border border-[#D4D4D8] bg-white px-4 text-[13px] font-medium text-[#18181B] hover:border-[#09090B] transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
