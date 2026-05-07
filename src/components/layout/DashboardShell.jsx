export default function DashboardShell({ children, activeSection, onSectionChange }) {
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

      <div className="section-nav" role="tablist" aria-label="BenchMind sections">
        <button
          type="button"
          className={activeSection === 'calculators' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('calculators')}
        >
          Calculators
        </button>
        <button
          type="button"
          className={activeSection === 'timers' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('timers')}
        >
          ⏱️ Lab Timers
        </button>
        <button
          type="button"
          className={activeSection === 'cultures' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('cultures')}
        >
          🌿 Cultures
        </button>
        <button
          type="button"
          className={activeSection === 'virus-stocks' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('virus-stocks')}
        >
          🦠 Virus Stocks
        </button>
      </div>

      {children}
    </main>
  );
}
