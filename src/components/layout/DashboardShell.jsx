import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';

const LAST_DRIVE_SYNC_KEY = 'benchmind_last_drive_sync';

function formatRelativeTime(value) {
  if (!value) return 'Never';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return 'Never';

  const diffMs = Date.now() - timestamp;
  if (diffMs < 60 * 1000) return 'just now';

  const minutes = Math.floor(diffMs / (60 * 1000));
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;

  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;

  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;

  const years = Math.floor(months / 12);
  return `${years} year${years === 1 ? '' : 's'} ago`;
}

function loadSearchIndex() {
  const results = [];

  if (typeof window === 'undefined') {
    return results;
  }

  try {
    const experiments = JSON.parse(window.localStorage.getItem('benchmind_experiments') || '[]');
    experiments.forEach((experiment) =>
      results.push({
        type: 'Experiment',
        title: experiment.title || 'Untitled experiment',
        subtitle: `${experiment.status || ''} · ${experiment.cellLine || ''}`.trim(),
        tab: 'lab',
        color: '#7c3aed',
        emoji: '🧪',
      })
    );
  } catch {}

  try {
    const cultures = JSON.parse(window.localStorage.getItem('benchmind_cultures') || '[]');
    cultures.forEach((culture) =>
      results.push({
        type: 'Culture',
        title: culture.name || 'Untitled culture',
        subtitle: `${culture.type || ''} · P${culture.passageNumber || 0} · ${culture.status || ''}`,
        tab: 'cultures',
        color: '#059669',
        emoji: '🔬',
      })
    );
  } catch {}

  try {
    const stocks = JSON.parse(window.localStorage.getItem('benchmind_virus_stocks') || '[]');
    stocks.forEach((stock) =>
      results.push({
        type: 'Virus Stock',
        title: stock.name || 'Untitled stock',
        subtitle: `${stock.titer || ''} · ${(stock.volumeRemaining ?? stock.volume ?? '')}µL remaining`,
        tab: 'virus-stocks',
        color: '#dc2626',
        emoji: '🦠',
      })
    );
  } catch {}

  try {
    const protocols = JSON.parse(window.localStorage.getItem('benchmind_protocols') || '[]');
    protocols.forEach((protocol) =>
      results.push({
        type: 'Protocol',
        title: protocol.title || 'Untitled protocol',
        subtitle: protocol.category || '',
        tab: 'lab',
        color: '#0369a1',
        emoji: '📋',
      })
    );
  } catch {}

  try {
    const papers = JSON.parse(window.localStorage.getItem('benchmind_papers') || '[]');
    papers.forEach((paper) =>
      results.push({
        type: 'Paper',
        title: paper.title || 'Untitled paper',
        subtitle: [paper.authors, paper.year, paper.journal, Array.isArray(paper.tags) ? paper.tags.join(', ') : '']
          .filter(Boolean)
          .join(' · '),
        tab: 'research',
        color: '#7c3aed',
        emoji: '🧠',
      })
    );
  } catch {}

  const calculators = [
    { title: 'Seeding Calculator', emoji: '🌱' },
    { title: 'Viability Calculator', emoji: '💊' },
    { title: 'MOI Calculator', emoji: '🦠' },
    { title: 'Dilution Calculator', emoji: '💧' },
    { title: 'Molarity Calculator', emoji: '⚗️' },
    { title: 'Bradford / BCA', emoji: '🔬' },
    { title: 'Dosing Planner', emoji: '💉' },
    { title: 'Master Mix Calculator', emoji: '🧬' },
    { title: 'Nanodrop / Purity', emoji: '📊' },
    { title: 'AAV qPCR / Titration', emoji: '🧫' },
    { title: 'WB Loading Calculator', emoji: '🧪' },
    { title: 'Matrigel Dome Calculator', emoji: '🫧' },
    { title: 'Growth Factor Calculator', emoji: '📈' },
    { title: 'Resuspension Calculator', emoji: '💊' },
    { title: 'Tm Calculator', emoji: '🌡️' },
    { title: 'Fold Dilution Calculator', emoji: '🔢' },
    { title: 'Percent Solution Calculator', emoji: '💯' },
    { title: 'Antibody Calculator', emoji: '🔬' },
  ];

  calculators.forEach((calculator) =>
    results.push({
      type: 'Calculator',
      title: calculator.title,
      subtitle: 'Calculator',
      tab: 'calculators',
      color: '#d97706',
      emoji: calculator.emoji,
    })
  );

  return results;
}

export default function DashboardShell({ children, activeSection, onSectionChange, onSplitOpen, isSplitOpen }) {
  const { googleToken, googleEmail, connectGoogle, disconnectGoogle, signOut } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsName, setSettingsName] = useState('');
  const [settingsTheme, setSettingsTheme] = useState('light');
  const [lastDriveSync, setLastDriveSync] = useState('');
  const [clearConfirm, setClearConfirm] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchIndex, setSearchIndex] = useState([]);
  const importInputRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedTheme = window.localStorage.getItem('benchmind_theme');
    if (savedTheme === 'dark') {
      document.documentElement.classList.add('dark-mode');
    } else {
      document.documentElement.classList.remove('dark-mode');
    }
  }, []);

  useEffect(() => {
    if (!settingsOpen || typeof window === 'undefined') return;
    setSettingsName(window.localStorage.getItem('benchmind_username') || '');
    const savedTheme = window.localStorage.getItem('benchmind_theme') || (document.documentElement.classList.contains('dark-mode') ? 'dark' : 'light');
    setSettingsTheme(savedTheme === 'dark' ? 'dark' : 'light');
    setLastDriveSync(window.localStorage.getItem(LAST_DRIVE_SYNC_KEY) || '');
    setClearConfirm(false);
  }, [settingsOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    setSearchIndex(loadSearchIndex());
    setSearchQuery('');
    const timeout = setTimeout(() => searchInputRef.current?.focus(), 0);
    return () => clearTimeout(timeout);
  }, [searchOpen]);

  useEffect(() => {
    function handleKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;

    function handleEscape(event) {
      if (event.key === 'Escape') {
        setSearchOpen(false);
      }
    }

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [searchOpen]);

  function applyTheme(theme) {
    if (typeof window === 'undefined') return;
    document.documentElement.classList.toggle('dark-mode', theme === 'dark');
    setSettingsTheme(theme);
  }

  function saveSettings() {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('benchmind_username', settingsName.trim());
      window.localStorage.setItem('benchmind_theme', settingsTheme);
      applyTheme(settingsTheme);
      window.dispatchEvent(new Event('benchmind-settings-saved'));
    }
    setSettingsOpen(false);
  }

  function exportAllData() {
    if (typeof window === 'undefined') return;
    const exportPayload = {};
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && key.startsWith('benchmind_')) {
        exportPayload[key] = window.localStorage.getItem(key);
      }
    }

    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'benchmind_backup.json';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportFile(event) {
    const file = event.target.files?.[0];
    if (!file || typeof window === 'undefined') return;

    const text = await file.text();
    const parsed = JSON.parse(text);
    Object.entries(parsed).forEach(([key, value]) => {
      if (key.startsWith('benchmind_')) {
        window.localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
      }
    });
    window.location.reload();
  }

  function clearAllData() {
    if (typeof window === 'undefined') return;
    const keysToRemove = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && key.startsWith('benchmind_')) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => window.localStorage.removeItem(key));
    window.location.reload();
  }

  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return [];
    }

    return searchIndex
      .filter((item) => {
        const haystack = `${item.title} ${item.subtitle}`.toLowerCase();
        return haystack.includes(query);
      })
      .slice(0, 20);
  }, [searchIndex, searchQuery]);

  const groupedSearchResults = useMemo(() => {
    const groups = [];
    const seen = new Map();

    searchResults.forEach((result) => {
      if (!seen.has(result.type)) {
        seen.set(result.type, []);
        groups.push([result.type, seen.get(result.type)]);
      }
      seen.get(result.type).push(result);
    });

    return groups;
  }, [searchResults]);

  function handleSearchSelect(tab) {
    onSectionChange(tab);
    setSearchOpen(false);
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            <span style={{ fontSize: '15px', fontWeight: 400, opacity: 0.8 }}>BE</span>
            <span style={{ fontSize: '18px', fontWeight: 700 }}>NYO</span>
          </div>
          <div>
            <h1>BenchMind</h1>
            <p className="eyebrow">YOUR LAB OS</p>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="settings-button"
            aria-label="Toggle split screen"
            onClick={onSplitOpen}
            style={{ fontSize: '0.8rem', fontWeight: 600, color: isSplitOpen ? 'var(--color-primary)' : 'var(--color-text-muted)', padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--color-border)', background: isSplitOpen ? 'var(--color-primary-light)' : 'none' }}
>
  ⊞ Split
</button>
          <div className="header-search-wrap">
            <button
              type="button"
              className="settings-button"
              aria-label="Search BenchMind"
              onClick={() => setSearchOpen(true)}
            >
              🔍
            </button>
            <span className="header-shortcut">⌘K</span>
          </div>
          <button
            type="button"
            className="settings-button"
            aria-label="Open settings"
            onClick={() => setSettingsOpen(true)}
          >
            ⚙️
          </button>
        </div>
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
          🧮 Calculators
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
          className={activeSection === 'planner' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('planner')}
        >
          📅 Planner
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
        <button
          type="button"
          className={activeSection === 'progress' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('progress')}
        >
          📊 Progress
        </button>
        <button
          type="button"
          className={activeSection === 'vector-design' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('vector-design')}
        >
          📐 Vector Design
        </button>
        <button
          type="button"
          className={activeSection === 'research' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('research')}
        >
          🧠 Research
        </button>
        <button
          type="button"
          className={activeSection === 'timers' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => onSectionChange('timers')}
        >
          ⏱️ Lab Timers
        </button>
      </div>

      {children}

      {settingsOpen ? (
        <div className="settings-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="settings-modal" onClick={(event) => event.stopPropagation()}>
            <div className="settings-header">
              <div>
                <h2>Settings</h2>
                <p>Personalize BenchMind and manage your data.</p>
              </div>
              <button type="button" className="settings-close" aria-label="Close settings" onClick={() => setSettingsOpen(false)}>
                ×
              </button>
            </div>

            <section className="settings-section">
              <h3>Identity</h3>
              <label className="calc-field">
                <span className="calc-field-label">Display name</span>
                <input
                  className="calc-input"
                  type="text"
                  value={settingsName}
                  onChange={(event) => setSettingsName(event.target.value)}
                  placeholder="What should we call you?"
                />
              </label>
            </section>

            <section className="settings-section">
              <h3>Appearance</h3>
              <div className="settings-theme-row">
                <button
                  type="button"
                  className={settingsTheme === 'light' ? 'settings-theme-button settings-theme-button-active' : 'settings-theme-button'}
                  onClick={() => applyTheme('light')}
                >
                  ☀️ Light
                </button>
                <button
                  type="button"
                  className={settingsTheme === 'dark' ? 'settings-theme-button settings-theme-button-active' : 'settings-theme-button'}
                  onClick={() => applyTheme('dark')}
                >
                  🌙 Dark
                </button>
              </div>
            </section>

            <section className="settings-section">
              <h3>Account</h3>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                  padding: '12px 14px',
                  border: '1px solid var(--color-border)',
                  borderRadius: '8px',
                  background: 'var(--color-surface)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', fontWeight: 600 }}>
                    <span
                      aria-hidden="true"
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '999px',
                        background: googleToken ? '#059669' : 'var(--color-text-muted)',
                        flexShrink: 0,
                      }}
                    />
                    <span>
                      {googleToken
                        ? googleEmail
                          ? `Connected as ${googleEmail}`
                          : 'Connected'
                        : 'Not connected'}
                    </span>
                  </div>
                  <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                    Last synced: {formatRelativeTime(lastDriveSync)}
                  </p>
                </div>
                <button
                  type="button"
                  className="toolbar-button"
                  onClick={googleToken ? disconnectGoogle : connectGoogle}
                  style={{
                    width: 'auto',
                    whiteSpace: 'nowrap',
                    padding: '6px 12px',
                    background: 'var(--color-surface)',
                  }}
                >
                  {googleToken ? 'Disconnect' : 'Connect Google Drive'}
                </button>
              </div>

              <div
                style={{
                  borderTop: '1px solid var(--color-border)',
                  marginTop: '18px',
                  paddingTop: '16px',
                  display: 'flex',
                  justifyContent: 'flex-end',
                }}
              >
                <button
                  type="button"
                  className="toolbar-button"
                  onClick={signOut}
                  style={{
                    width: 'auto',
                    borderColor: '#fca5a5',
                    color: '#dc2626',
                    background: 'rgba(254, 242, 242, 0.45)',
                  }}
                >
                  Sign Out
                </button>
              </div>
            </section>

            <section className="settings-section">
              <h3>Data</h3>
              <div className="settings-actions">
                <button type="button" className="toolbar-button" onClick={exportAllData}>
                  Export all data
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={handleImportFile}
                />
                <button type="button" className="toolbar-button" onClick={() => importInputRef.current?.click()}>
                  Import data
                </button>
                <p className="settings-warning">This will overwrite your current data</p>
                <button type="button" className="toolbar-button settings-clear-button" onClick={() => setClearConfirm(true)}>
                  Clear all data
                </button>
              </div>
              {clearConfirm ? (
                <div className="settings-confirm">
                  <p>Are you sure? This cannot be undone.</p>
                  <div className="settings-confirm-actions">
                    <button type="button" className="toolbar-button" onClick={() => setClearConfirm(false)}>
                      Cancel
                    </button>
                    <button type="button" className="toolbar-button settings-clear-button" onClick={clearAllData}>
                      Confirm
                    </button>
                  </div>
                </div>
              ) : null}
            </section>

            <div className="settings-footer">
              <button type="button" className="toolbar-button" onClick={saveSettings}>
                Save
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {searchOpen ? (
        <div className="search-backdrop" onClick={() => setSearchOpen(false)}>
          <div className="search-modal" onClick={(event) => event.stopPropagation()}>
            <div className="search-input-shell">
              <span className="search-input-icon" aria-hidden="true">
                🔍
              </span>
              <input
                ref={searchInputRef}
                className="search-input"
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search experiments, cultures, calculators..."
              />
              <span className="search-esc">ESC</span>
            </div>

            <div className="search-results">
              {!searchQuery.trim() ? (
                <p className="search-empty">Start typing to search across all your BenchMind data...</p>
              ) : searchResults.length === 0 ? (
                <p className="search-empty">{`No results for "${searchQuery.trim()}"`}</p>
              ) : (
                groupedSearchResults.map(([type, items]) => (
                  <div key={type} className="search-group">
                    <div className="search-group-label">{type}</div>
                    {items.map((item) => (
                      <button
                        key={`${item.type}-${item.title}-${item.tab}`}
                        type="button"
                        className="search-result-row"
                        onClick={() => handleSearchSelect(item.tab)}
                      >
                        <span className="search-result-pill" style={{ background: `${item.color}20`, color: item.color }}>
                          {item.emoji}
                        </span>
                        <span className="search-result-copy">
                          <strong>{item.title}</strong>
                          <span>{item.subtitle}</span>
                        </span>
                        <span className="search-result-type">{item.type}</span>
                      </button>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
