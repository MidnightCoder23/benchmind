export default function DashboardShell({ children, activeSection, onSectionChange }) {
  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true" style={{flexDirection:'column', gap:'1px'}}>
            <span style={{fontSize:'11px', fontWeight:400, opacity:0.8}}>BE</span>
            <span style={{fontSize:'15px', fontWeight:700}}>NYO</span>
          </div>
        <div>
        <h1>BenchMind</h1>
        <p className="eyebrow">Bench-side Calculator Suite</p>
      </div>
    </div>
      <p className="header-copy">
          Your bench-side research companion — calculators, timers, culture tracking, and virus stock management in one place.
        </p>
      </header>

      <div className="section-nav" role="tablist" aria-label="BenchMind sections">
        <button
          type="button"
          className={activeSection === 'home' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('home')}
        >
          🏠 Home
        </button>
        <button
          type="button"
          className={activeSection === 'calculators' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('calculators')}
        >
          Calculators
        </button>
        <button
          type="button"
          className={activeSection === 'lab' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('lab')}
        >
          📋 Lab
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
