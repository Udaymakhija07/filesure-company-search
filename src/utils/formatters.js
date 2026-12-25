/**
 * Formatting helpers for Indian corporate records (INR, dates, CIN segments, status badges).
 */

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

const STATE_CODE_NAMES = {
  DL: 'Delhi',
  GJ: 'Gujarat',
  KA: 'Karnataka',
  KL: 'Kerala',
  MH: 'Maharashtra',
  RJ: 'Rajasthan',
  TG: 'Telangana',
  TN: 'Tamil Nadu',
  UP: 'Uttar Pradesh',
  WB: 'West Bengal',
}

/**
 * Formats an integer INR amount into concise Indian units (Cr / L)
 * while also exposing the full comma-separated Indian currency string.
 */
export function formatCapitalCompact(amount) {
  const num = Number(amount)
  if (!Number.isFinite(num) || num <= 0) return '—'
  if (num >= 10000000) {
    const cr = num / 10000000
    return `₹${Number.isInteger(cr) ? cr : cr.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')} Cr`
  }
  if (num >= 100000) {
    const lk = num / 100000
    return `₹${Number.isInteger(lk) ? lk : lk.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')} L`
  }
  return formatCapitalFull(num)
}

export function formatCapitalFull(amount) {
  const num = Number(amount)
  if (!Number.isFinite(num)) return '—'
  return `₹${num.toLocaleString('en-IN')}`
}

/**
 * Formats ISO YYYY-MM-DD into "23 Oct 1997" without timezone drift.
 */
export function formatIncorporatedDate(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '—'
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  const year = parts[0]
  const monthIdx = parseInt(parts[1], 10) - 1
  const day = parseInt(parts[2], 10)
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day)) return isoDate
  return `${day} ${MONTH_SHORT[monthIdx]} ${year}`
}

/**
 * Splits a 21-character Indian CIN (e.g. U63241UP2023PTC100000) into meaningful parts.
 */
export function parseCIN(cin) {
  if (!cin || cin.length !== 21) return null
  const listing = cin[0]
  const industryCode = cin.slice(1, 6)
  const stateCode = cin.slice(6, 8)
  const year = cin.slice(8, 12)
  const companyClass = cin.slice(12, 15)
  const regNumber = cin.slice(15, 21)

  return {
    listing,
    listingLabel: listing === 'L' ? 'Listed' : 'Unlisted',
    industryCode,
    stateCode,
    stateLabel: STATE_CODE_NAMES[stateCode] || stateCode,
    year,
    companyClass,
    classLabel: companyClass === 'PTC' ? 'Private Limited' : companyClass === 'PLC' ? 'Public Limited' : companyClass,
    regNumber,
  }
}

export const STATUS_META = {
  Active: {
    label: 'Active',
    pill: 'bg-emerald-50/70 text-emerald-900 border border-emerald-200',
    dot: 'bg-emerald-600',
    text: 'text-emerald-800',
  },
  Amalgamated: {
    label: 'Amalgamated',
    pill: 'bg-sky-50/70 text-sky-900 border border-sky-200',
    dot: 'bg-sky-600',
    text: 'text-sky-800',
  },
  'Strike Off': {
    label: 'Strike Off',
    pill: 'bg-rose-50/70 text-rose-900 border border-rose-200',
    dot: 'bg-rose-600',
    text: 'text-rose-800',
  },
  'Under Liquidation': {
    label: 'Under Liquidation',
    pill: 'bg-amber-50/70 text-amber-950 border border-amber-300',
    dot: 'bg-amber-600',
    text: 'text-amber-900',
  },
}

export function getStatusMeta(status) {
  return STATUS_META[status] || {
    label: status || 'Unknown',
    pill: 'bg-zinc-100 text-zinc-800 border border-zinc-200',
    dot: 'bg-zinc-500',
    text: 'text-zinc-700',
  }
}
