/**
 * Safely highlights matched terms inside text using React elements (no HTML injection).
 */
export default function HighlightText({ text, terms = [], className = '' }) {
  if (!text) return null
  if (!terms || terms.length === 0) return <span className={className}>{text}</span>

  const escaped = terms
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))

  if (escaped.length === 0) return <span className={className}>{text}</span>

  const regex = new RegExp(`(${escaped.join('|')})`, 'gi')
  const parts = String(text).split(regex)

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        const isMatch = terms.some((t) => t.toLowerCase() === part.toLowerCase())
        return isMatch ? (
          <mark
            key={idx}
            className="bg-[#FEF08A]/70 text-[#09090B] rounded-[2px] px-0.5 font-medium"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      })}
    </span>
  )
}
