import { useEffect, useRef, useState } from 'react';

export default function DashboardShell({ children, activeSection, onSectionChange }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsName, setSettingsName] = useState('');
  const [settingsTheme, setSettingsTheme] = useState('light');
  const [clearConfirm, setClearConfirm] = useState(false);
  const importInputRef = useRef(null);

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
    setClearConfirm(false);
  }, [settingsOpen]);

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
            <p className="eyebrow">Bench-side Calculator Suite</p>
          </div>
        </div>

        <button
          type="button"
          className="settings-button"
          aria-label="Open settings"
          onClick={() => setSettingsOpen(true)}
        >
          ⚙️
        </button>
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
    </main>
  );
}
