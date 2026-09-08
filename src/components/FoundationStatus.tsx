const items = [
  'React + Vite + TypeScript',
  'Responsive/PWA-first foundation',
  'Domain contracts cho Worker, Business, Shift, Booking',
  'Product spec + implementation plan trong repo',
]

export function FoundationStatus() {
  return (
    <div className="status-card">
      <div className="status-card__header">
        <span className="status-dot" aria-hidden="true" />
        <strong>Sẵn sàng cho phiên build tiếp theo</strong>
      </div>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
}
