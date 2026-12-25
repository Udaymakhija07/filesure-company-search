import { X } from 'lucide-react'
import { getStatusMeta } from '../utils/formatters.js'

export default function FilterBar({
  states,
  statuses,
  selectedStates,
  selectedStatuses,
  stateFacetCounts,
  statusFacetCounts,
  onToggleState,
  onToggleStatus,
  onClearAll,
  showCounts,
}) {
  const hasFilters = selectedStates.length > 0 || selectedStatuses.length > 0

  return (
    <div className="flex flex-col gap-2.5 border-b border-[#E4E4E7] pb-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center min-w-0">
        {/* State select */}
        <div className="shrink-0">
          <label htmlFor="state-filter" className="sr-only">
            Filter by state
          </label>
          <select
            id="state-filter"
            value={selectedStates[0] || ''}
            onChange={(e) => onToggleState(e.target.value)}
            className={`min-h-[44px] sm:min-h-[34px] w-full sm:w-auto min-w-[168px] rounded-md border px-2.5 pr-8 text-[13px] font-medium transition-colors focus:border-[#09090B] focus:outline-none focus:ring-1 focus:ring-[#09090B] ${
              selectedStates.length > 0
                ? 'border-[#09090B] bg-white text-[#09090B]'
                : 'border-[#D4D4D8] bg-white text-[#27272A] hover:border-[#A1A1AA]'
            }`}
          >
            <option value="">All states ({states.length})</option>
            {states.map((st) => {
              const count = showCounts ? (stateFacetCounts?.get(st.value) ?? 0) : st.count
              return (
                <option key={st.value} value={st.value}>
                  {st.value} ({count})
                </option>
              )
            })}
          </select>
        </div>

        {/* Status controls — clean hairline buttons in 1 horizontal row on mobile */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
          {statuses.map((st) => {
            const active = selectedStatuses.includes(st.value)
            const meta = getStatusMeta(st.value)
            const count = showCounts ? (statusFacetCounts?.get(st.value) ?? 0) : st.count
            return (
              <button
                key={st.value}
                type="button"
                onClick={() => onToggleStatus(st.value)}
                aria-pressed={active}
                className={`inline-flex min-h-[44px] sm:min-h-[34px] shrink-0 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium transition-colors ${
                  active
                    ? 'border-[#09090B] bg-[#09090B] text-white'
                    : 'border-[#D4D4D8] bg-white text-[#27272A] hover:border-[#A1A1AA] hover:bg-[#FAFAFA]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-white' : meta.dot}`}
                />
                <span>{st.value}</span>
                <span
                  className={`tabular-nums text-[12px] ${
                    active ? 'text-zinc-300' : 'text-[#52525B]'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {hasFilters && (
        <button
          type="button"
          onClick={onClearAll}
          className="inline-flex min-h-[44px] sm:min-h-[32px] self-start sm:self-center shrink-0 items-center gap-1 text-[13px] font-medium text-[#52525B] hover:text-[#09090B] underline decoration-[#D4D4D8] underline-offset-2 transition-colors"
        >
          <X className="h-3.5 w-3.5" />
          Clear filters
        </button>
      )}
    </div>
  )
}
