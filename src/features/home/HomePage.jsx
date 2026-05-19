import { useEffect, useMemo, useState } from 'react';
import { getCalculatorById } from '../calculators/calculatorCatalog';


const categoryColors = {
  Experiment: '#3b82f6',
  'Lab Meeting': '#7c3aed',
  Presentation: '#f97316',
  OOO: '#dc2626',
  'Cell Culture': '#059669',
  'Restocking/Misc': '#6b7280',
  Training: '#2563eb',
  'Virus Work': '#c0392b',
  'Data/Analysis': '#0e7490',
  Writing: '#7c3aed',
};

const splitSoonDotColors = {
  today: '#d97706',
  soon: '#ca8a04',
  later: '#059669',
};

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

function loadExperiments() {
  return readJson('benchmind_experiments', []);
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
    window.localStorage.setItem('benchmind_recent', JSON.stringify([id, ...filtered].slice(0, 6)));
  } catch {
    // Intentionally silent. Recent calculators are a convenience, not critical state.
  }
}

export default function HomePage({ onLaunchCalculator }) {
  const [username, setUsername] = useState(() => (typeof window === 'undefined' ? '' : window.localStorage.getItem('benchmind_username') || ''));
  const [draftName, setDraftName] = useState('');
  const [weeklyTasks, setWeeklyTasks] = useState(() => readJson('benchmind_weekly_planner', []));

  const timeGreeting = useMemo(() => greetingForHour(new Date().getHours()), []);

  const cultures = useMemo(() => loadCultures(), []);
  const stocks = useMemo(() => loadStocks(), []);
  const experiments = useMemo(() => loadExperiments(), []);
  const recentIds = useMemo(() => {
    const stored = readJson('benchmind_recent', []);
    return Array.isArray(stored) ? stored.slice(0, 6) : [];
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

  const experimentStats = useMemo(() => {
    const inProgress = experiments.filter((experiment) => experiment.status === 'In Progress').length;
    return { inProgress };
  }, [experiments]);

  const mycoplasmaReviewDue = useMemo(() => {
    return cultures.filter((culture) => {
      if (culture.mycoplasmaResult === 'Never tested') {
        return true;
      }

      const daysSinceTest = countDaysSince(culture.lastMycoplasmaTestDate);
      return daysSinceTest !== null && daysSinceTest > 90;
    }).length;
  }, [cultures]);

  const mediaStats = useMemo(() => {
    const recipes = readJson('benchmind_media_reagents', []);
    if (!Array.isArray(recipes)) return { expiringSoon: 0 };
    
    const now = new Date();
    const offset = now.getTimezoneOffset();
    const today = new Date(now.getTime() - offset * 60 * 1000);
    today.setUTCHours(0,0,0,0);

    const expiringSoon = recipes.filter(recipe => {
      if (!recipe.datePrepared || !recipe.reminderDays) return false;
      
      const prepDate = new Date(`${recipe.datePrepared}T00:00:00`);
      if (Number.isNaN(prepDate.getTime())) return false;
      
      const expiryDate = new Date(prepDate);
      expiryDate.setDate(expiryDate.getDate() + Number(recipe.reminderDays));
      
      const diffTime = expiryDate.getTime() - today.getTime();
      const diffDays = diffTime / (1000 * 60 * 60 * 24);
      
      return diffDays <= 3;
    }).length;

    return { expiringSoon };
  }, []);

  const todayTasks = useMemo(() => {
    const now = new Date();
    const offset = now.getTimezoneOffset();
    const local = new Date(now.getTime() - offset * 60 * 1000);
    const today = local.toISOString().slice(0, 10);
    return Array.isArray(weeklyTasks) ? weeklyTasks.filter((task) => task.date === today) : [];
  }, [weeklyTasks]);

  const upcomingSplits = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const sevenDaysLater = new Date(today);
    sevenDaysLater.setDate(today.getDate() + 7);

    return cultures
      .filter((culture) => culture.status !== 'Frozen Down' && culture.status !== 'Retired')
      .map((culture) => {
        const lastSplit = new Date(`${culture.dateOfLastSplit}T00:00:00`);
        const nextSplit = new Date(lastSplit);
        nextSplit.setDate(lastSplit.getDate() + Number(culture.splitIntervalDays));
        return { ...culture, nextSplitDate: nextSplit };
      })
      .filter((culture) => culture.nextSplitDate >= today && culture.nextSplitDate <= sevenDaysLater)
      .sort((a, b) => a.nextSplitDate - b.nextSplitDate);
  }, [cultures]);

  const upcomingSplitBaseDate = useMemo(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  }, []);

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

  function toggleTodayTaskDone(taskId) {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      const current = readJson('benchmind_weekly_planner', []);
      const next = Array.isArray(current)
        ? current.map((task) =>
            task.id === taskId
              ? {
                  ...task,
                  done: !task.done,
                }
              : task
          )
        : [];

      window.localStorage.setItem('benchmind_weekly_planner', JSON.stringify(next));
      setWeeklyTasks(next);
    } catch {
      // Keep the home view responsive even if storage is unavailable.
    }
  }

  const recentCards = recentIds
    .map((id) => getCalculatorById(id))
    .filter(Boolean);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    function syncUsername() {
      setUsername(window.localStorage.getItem('benchmind_username') || '');
    }

    window.addEventListener('benchmind-settings-saved', syncUsername);
    return () => window.removeEventListener('benchmind-settings-saved', syncUsername);
  }, []);

  function statCardClass(baseTone, value, isSourceEmpty) {
    if (value === 0 && isSourceEmpty) {
      return 'home-stat-card home-stat-card-zero';
    }

    return `home-stat-card home-stat-card-${baseTone}`;
  }

  return (
    <section className="home-page" aria-label="BenchMind home">
      <div className="home-hero">
        <div>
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
        <div className="home-middle-grid">
          <section className="home-today-card">
            <div className="home-section-header">
              <h3>Today</h3>
              <p>Your planned tasks for {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}.</p>
            </div>
            <div className="home-today-list-container home-today-list-container-plain">
              {todayTasks.length > 0 ? (
                <div className="home-today-list">
                  {todayTasks.map((task) => (
                    <div
                      key={task.id}
                      className="home-today-row"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '6px 0',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={!!task.done}
                        onChange={() => toggleTodayTaskDone(task.id)}
                        aria-label={`Mark ${task.text || 'task'} as done`}
                        style={{ cursor: 'pointer' }}
                      />
                      <span
                        className={task.done ? 'today-text today-done' : 'today-text'}
                        style={{
                          opacity: task.done ? 0.5 : 1,
                          textDecoration: task.done ? 'line-through' : 'none',
                        }}
                      >
                        {task.text}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="home-today-empty">Nothing planned for today</p>
              )}
              {upcomingSplits.length > 0 ? (
                <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--color-border)' }}>
                  <div
                    style={{
                      fontSize: '0.75rem',
                      color: '#7c3aed',
                      marginBottom: '6px',
                      fontWeight: 700,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                    }}
                  >
                    Upcoming Splits
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '38%', overflowY: 'auto' }}>
                    {upcomingSplits.slice(0, 7).map((split) => {
                      const diffDays = Math.floor((split.nextSplitDate.getTime() - upcomingSplitBaseDate.getTime()) / 86400000);
                      const tone = diffDays <= 1 ? 'today' : diffDays <= 3 ? 'soon' : 'later';
                      const dateLabel = split.nextSplitDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

                      return (
                        <div
                          key={split.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            fontSize: '0.82rem',
                            padding: '3px 0',
                          }}
                        >
                          <span
                            style={{
                              width: '8px',
                              height: '8px',
                              borderRadius: '50%',
                              flexShrink: 0,
                              backgroundColor: splitSoonDotColors[tone],
                            }}
                          />
                          <span
                            style={{
                              display: 'inline-block',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              maxWidth: '180px',
                            }}
                          >
                            {split.name}
                          </span>
                          <span>→</span>
                          <span style={{ color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
                            {dateLabel}
                          </span>
                        </div>
                      );
                    })}
                    {upcomingSplits.length > 7 ? (
                      <div style={{ fontSize: '0.76rem', padding: '3px 0', color: 'var(--color-text-muted)' }}>
                        +{upcomingSplits.length - 7} more
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          <section className="home-stats-card">
            <div className="home-section-header">
              <h3>At a glance</h3>
            </div>
            <p
              style={{
                fontSize: '0.75rem',
                color: 'var(--color-text-muted)',
                marginBottom: '12px',
                display: 'flex',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <span>🟢 All good</span>
              <span>🟡 Needs attention</span>
              <span>🔴 Urgent action</span>
              <span style={{ color: '#7c3aed' }}>🟣 Informational</span>
            </p>
            <div className="home-stats-grid">
              <article className={statCardClass('green', cultureStats.active, cultures.length === 0)} style={{ borderLeft: '4px solid #059669' }}>
                <span className="summary-label home-stat-label">Cultures Active</span>
                <strong>{cultureStats.active}</strong>
              </article>
              <article
                className={statCardClass(cultureStats.dueForSplit > 0 ? 'yellow' : 'green', cultureStats.dueForSplit, cultures.length === 0)}
                style={{ borderLeft: `4px solid ${cultureStats.dueForSplit > 0 ? '#d97706' : '#059669'}` }}
              >
                <span className="summary-label home-stat-label">Due for Split</span>
                <strong>{cultureStats.dueForSplit}</strong>
              </article>
              <article className={statCardClass('green', stockStats.active, stocks.length === 0)} style={{ borderLeft: '4px solid #059669' }}>
                <span className="summary-label home-stat-label">Virus Stocks Active</span>
                <strong>{stockStats.active}</strong>
              </article>
              <article
                className={statCardClass(stockStats.runningLow > 0 ? 'yellow' : 'green', stockStats.runningLow, stocks.length === 0)}
                style={{ borderLeft: `4px solid ${stockStats.runningLow > 0 ? '#d97706' : '#059669'}` }}
              >
                <span className="summary-label home-stat-label">Stocks Running Low</span>
                <strong>{stockStats.runningLow}</strong>
              </article>
              <article className={statCardClass('purple', experimentStats.inProgress, experiments.length === 0)} style={{ borderLeft: '4px solid #7c3aed' }}>
                <span className="summary-label home-stat-label">Experiments In Progress</span>
                <strong>{experimentStats.inProgress}</strong>
              </article>
              <article
                className={statCardClass(mycoplasmaReviewDue > 0 ? 'red' : 'green', mycoplasmaReviewDue, cultures.length === 0)}
                style={{ borderLeft: `4px solid ${mycoplasmaReviewDue > 0 ? '#dc2626' : '#059669'}` }}
              >
                <span className="summary-label home-stat-label">Mycoplasma Review Due</span>
                <strong>{mycoplasmaReviewDue}</strong>
              </article>
            </div>
          </section>
        </div>
      </section>

      <section className="home-launch-section">
        <div className="home-section-header">
          <h3>Recently Used</h3>
          <p>The last few calculators you opened for quick access.</p>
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
            <p className="panel-copy">No recently used calculators yet.</p>
          </div>
        )}
      </section>
    </section>
  );
}
