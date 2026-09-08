import { FoundationStatus } from './components/FoundationStatus'

export function App() {
  return (
    <main className="app-shell">
      <section className="hero" aria-labelledby="shifthue-title">
        <p className="eyebrow">ShiftHuế · MVP foundation</p>
        <h1 id="shifthue-title">Rảnh ca nào, làm ca đó.</h1>
        <p className="lede">
          Nền tảng kết nối ca làm ngắn hạn tại Huế. Phiên bản này mới là nền móng kỹ thuật để bắt đầu build Worker → Shift → Booking ở phiên tiếp theo.
        </p>
        <FoundationStatus />
      </section>
    </main>
  )
}
