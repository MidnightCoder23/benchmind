export default function DashboardShell({ children }) {
  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            BM
          </div>
          <div>
            <p className="eyebrow">Bench-side Calculator Suite</p>
            <h1>BenchMind</h1>
          </div>
        </div>
        <p className="header-copy">
          A focused set of lab calculators for dilution planning, viral dosing,
          and seeding workflows.
        </p>
      </header>

      {children}
    </main>
  );
}
