import { useMemo, useState } from 'react';
import { getCalculatorById } from '../calculators/calculatorCatalog';

const quickLaunchCards = [
  { id: 'bradford-bca', label: 'BCA/Bradford' },
  { id: 'dosing-v2', label: 'Dosing Planner' },
  { id: 'seeding', label: 'Seeding' },
  { id: 'moi', label: 'MOI' },
  { id: 'wb-loading', label: 'WB Loading' },
  { id: 'dilution', label: 'Dilution' },
];

function greetingForHour(hour) {
  if (hour < 12) {
    return 'Good morning';
  }

  if (hour < 18) {
    return 'Good afternoon';
  }

  return 'Good evening';
}

function readJson(key, fallback) {
  if (typeof window === 'undefined') {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return fallback;
    }

    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function loadCultures() {
  return readJson('benchmind_cultures', []);
}

function loadStocks() {
  return readJson('benchmind_virus_stocks', []);
}

function countDaysSince(date) {
  if (!date) {
    return null;
  }

  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return Math.max(0, Math.floor((Date.now() - parsed.getTime()) / 86400000));
}

function pushRecentCalculator(id) {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    const current = readJson('benchmind_recent', []);
    const filtered = Array.isArray(current) ? current.filter((item) => item !== id) : [];
    window.localStorage.setItem('benchmind_recent', JSON.stringify([id, ...filtered].slice(0, 3)));
  } catch {
    // Intentionally silent. Recent calculators are a convenience, not critical state.
  }
}

export default function HomePage({ onLaunchCalculator }) {
  const [username, setUsername] = useState(() => (typeof window === 'undefined' ? '' : window.localStorage.getItem('benchmind_username') || ''));
  const [draftName, setDraftName] = useState('');

  const timeGreeting = useMemo(() => greetingForHour(new Date().getHours()), []);

  const cultures = useMemo(() => loadCultures(), []);
  const stocks = useMemo(() => loadStocks(), []);
  const recentIds = useMemo(() => {
    const stored = readJson('benchmind_recent', []);
    return Array.isArray(stored) ? stored.slice(0, 3) : [];
  }, []);

  const cultureStats = useMemo(() => {
    const active = cultures.filter((culture) => ['Healthy', 'Concerning'].includes(culture.status)).length;
    const dueForSplit = cultures.filter((culture) => {
      const daysSinceSplit = countDaysSince(culture.dateOfLastSplit);
      const interval = Number(culture.splitIntervalDays);
      return daysSinceSplit !== null && Number.isFinite(interval) && daysSinceSplit >= interval;
    }).length;

    return { active, dueForSplit };
  }, [cultures]);

  const stockStats = useMemo(() => {
    const active = stocks.filter((stock) => ['Active', 'Low'].includes(stock.status)).length;
    const runningLow = stocks.filter((stock) => stock.status === 'Low' || Number(stock.volumeRemaining) < 10).length;

    return { active, runningLow };
  }, [stocks]);

  function handleNameSubmit(event) {
    if (event.key !== 'Enter') {
      return;
    }

    event.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) {
      return;
    }

    window.localStorage.setItem('benchmind_username', trimmed);
    setUsername(trimmed);
    setDraftName('');
  }

  function launchCalculator(id) {
    pushRecentCalculator(id);
    onLaunchCalculator(id);
  }

  const recentCards = recentIds
    .map((id) => getCalculatorById(id))
    .filter(Boolean);

  return (
    <section className="home-page" aria-label="BenchMind home">
      <div className="home-hero">
        <div>
          <p className="home-greeting-label">{timeGreeting}</p>
          {username ? (
            <h2 className="home-greeting">
              {timeGreeting}, {username}
            </h2>
          ) : (
            <h2 className="home-greeting home-greeting-inline">
              {timeGreeting},{' '}
              <input
                className="calc-input home-name-input"
                type="text"
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                onKeyDown={handleNameSubmit}
                placeholder="What should we call you?"
              />
            </h2>
          )}
          <p className="home-copy">
            Your bench-side research companion for calculators, timers, culture tracking, and virus stock management.
          </p>
        </div>
      </div>

      <section className="home-stats-section">
        <div className="home-section-header">
          <h3>At a glance</h3>
          <p>Live counts drawn from your saved cultures and virus stocks.</p>
        </div>
        <div className="home-stats-grid">
          <article className={cultureStats.active === 0 ? 'home-stat-card home-stat-card-zero' : 'home-stat-card'}>
            <span className="summary-label">Cultures Active</span>
            <strong>{cultureStats.active}</strong>
          </article>
          <article className={cultureStats.dueForSplit === 0 ? 'home-stat-card home-stat-card-zero' : 'home-stat-card'}>
            <span className="summary-label">Due for Split</span>
            <strong>{cultureStats.dueForSplit}</strong>
          </article>
          <article className={stockStats.active === 0 ? 'home-stat-card home-stat-card-zero' : 'home-stat-card'}>
            <span className="summary-label">Virus Stocks Active</span>
            <strong>{stockStats.active}</strong>
          </article>
          <article className={stockStats.runningLow === 0 ? 'home-stat-card home-stat-card-zero' : 'home-stat-card'}>
            <span className="summary-label">Stocks Running Low</span>
            <strong>{stockStats.runningLow}</strong>
          </article>
        </div>
      </section>

      <section className="home-launch-section">
        <div className="home-section-header">
          <h3>Quick Launch</h3>
          <p>Jump straight into the calculator you need.</p>
        </div>
        <div className="home-launch-grid">
          {quickLaunchCards.map((card) => {
            const calculator = getCalculatorById(card.id);
            if (!calculator) {
              return null;
            }

            return (
              <button
                key={card.id}
                type="button"
                className="launcher-card home-launch-card"
                onClick={() => launchCalculator(card.id)}
              >
                <span className="launcher-icon" aria-hidden="true">
                  {calculator.icon}
                </span>
                <span className="launcher-name">{card.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="home-launch-section">
        <div className="home-section-header">
          <h3>Recent</h3>
          <p>The last three calculators you opened.</p>
        </div>
        {recentCards.length > 0 ? (
          <div className="home-launch-grid">
            {recentCards.map((calculator) => (
              <button
                key={calculator.id}
                type="button"
                className="launcher-card home-launch-card"
                onClick={() => launchCalculator(calculator.id)}
              >
                <span className="launcher-icon" aria-hidden="true">
                  {calculator.icon}
                </span>
                <span className="launcher-name">{calculator.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="panel">
            <p className="panel-copy">No recent calculators yet.</p>
          </div>
        )}
      </section>
    </section>
  );
}
