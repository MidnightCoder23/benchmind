import { useEffect, useMemo, useState } from 'react';
import { getCalculatorById } from '../calculators/calculatorCatalog';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext'; // fixed import

const categoryColors = {
  Experiment: '#c4b5fd',
  'Lab Meeting': '#93c5fd',
  'Hood Work': '#6ee7b7',
  Presentation: '#fcd34d',
  OOO: '#fca5a5',
  Admin: '#cbd5e1',
  Training: '#fb923c',
  'Data/Analysis': '#67e8f9',
  Writing: '#818cf8',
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

// Helper to normalize any date input to YYYY-MM-DD
function normalizeDateKey(dateInput) {
  if (!dateInput) return null;
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

const HEATMAP_WEIGHTS = {
  Experiment: 3, 'Hood Work': 3,
  'Lab Meeting': 2, Presentation: 2, Training: 2,
  Admin: 1, Writing: 1, 'Data/Analysis': 1,
  OOO: 0,
};

function ActivityHeatmap({ tasks }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const startDate = new Date(today);
  startDate.setDate(today.getDate() - 364);
  const dayOfWeek = startDate.getDay();
  startDate.setDate(startDate.getDate() - dayOfWeek);

  const completedByDate = {};
  tasks.filter(t => t.done).forEach(t => {
    if (!t.date) {
      console.warn('Completed task missing date:', t);
      return;
    }
    const dateKey = normalizeDateKey(t.date);
    if (!dateKey) return;
    const cat = t.category || '';
    if (!completedByDate[dateKey]) completedByDate[dateKey] = { weight: 0, hasOOO: false, hasNonOOO: false };
    if (cat === 'OOO') {
      completedByDate[dateKey].hasOOO = true;
    } else {
      completedByDate[dateKey].weight += HEATMAP_WEIGHTS[cat] ?? 1;
      completedByDate[dateKey].hasNonOOO = true;
    }
  });

  function getCellColor(dateStr) {
    const d = completedByDate[dateStr];
    if (!d) return '#f3f4f6';
    if (d.hasOOO && !d.hasNonOOO) return '#e5e7eb';
    if (d.weight >= 6) return '#a855f7';
    if (d.weight >= 3) return '#c084fc';
    if (d.weight >= 1) return '#e9d5ff';
    return '#f3f4f6';
  }

  const weeks = [];
  const cursor = new Date(startDate);
  while (cursor <= today) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const dateStr = cursor.toISOString().slice(0, 10); // already YYYY-MM-DD
      const isFuture = cursor > today;
      week.push({ dateStr, isFuture });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  }

  const monthLabels = [];
  weeks.forEach((week, i) => {
    const firstDay = new Date(week[0].dateStr);
    if (firstDay.getDate() <= 7) {
      monthLabels.push({ index: i, label: firstDay.toLocaleDateString(undefined, { month: 'short' }) });
    }
  });

  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div style={{ padding: '20px', background: 'var(--color-surface)', borderRadius: '12px', border: '1px solid var(--color-border)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <div>
          <h3 style={{ color: 'var(--color-primary)', fontSize: '1rem', margin: 0 }}>Lab Activity</h3>
          <p style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', margin: '2px 0 0 0' }}>
            {tasks.filter(t => t.done).length} completed tasks in the past year
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
          <span>Less</span>
          {['#f3f4f6', '#e9d5ff', '#c084fc', '#a855f7'].map(c => (
            <span key={c} style={{ width: '12px', height: '12px', borderRadius: '2px', background: c, display: 'inline-block' }} />
          ))}
          <span>More</span>
        </div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <div style={{ display: 'flex', gap: '2px', marginBottom: '2px', paddingLeft: '28px' }}>
          {weeks.map((week, i) => {
            const label = monthLabels.find(m => m.index === i);
            return (
              <div key={i} style={{ width: '12px', flexShrink: 0, fontSize: '0.6rem', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
                {label ? label.label : ''}
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: '2px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginRight: '4px' }}>
            {dayLabels.map((d, i) => (
              <div key={d} style={{ height: '14px', fontSize: '0.6rem', color: 'var(--color-text-muted)', lineHeight: '14px', width: '24px', textAlign: 'right' }}>
                {i % 2 === 1 ? d : ''}
              </div>
            ))}
          </div>
          {weeks.map((week, wi) => (
            <div key={wi} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {week.map(({ dateStr, isFuture }) => {
                const d = completedByDate[dateStr];
                const tooltip = d
                  ? `${dateStr}: ${d.weight} pts${d.hasOOO ? ' · OOO' : ''}`
                  : dateStr;
                return (
                  <div
                    key={dateStr}
                    title={tooltip}
                    style={{
                      width: '14px', height: '14px', borderRadius: '2px',
                      background: isFuture ? 'transparent' : getCellColor(dateStr),
                      opacity: isFuture ? 0 : 1,
                      flexShrink: 0,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function HomePage({ onLaunchCalculator }) {
  const { user } = useAuth(); // now correctly destructured

  const [username, setUsername] = useState(() => (typeof window === 'undefined' ? '' : window.localStorage.getItem('benchmind_username') || ''));
  const [draftName, setDraftName] = useState('');
  const [weeklyTasks, setWeeklyTasks] = useState([]);
  const [weeklySummary, setWeeklySummary] = useState(() => {
    try {
      return JSON.parse(window.localStorage.getItem('benchmind_weekly_summary') || 'null');
    } catch {
      return null;
    }
  });
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  // ----- NEW: state for Supabase tables (replacing localStorage) -----
  const [cultures, setCultures] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [experiments, setExperiments] = useState([]);

  // ----- Supabase fetches for cultures, stocks, experiments (gated on user) -----
  useEffect(() => {
    async function fetchCultures() {
      if (!user) {
        setCultures([]);
        return;
      }
      const { data, error } = await supabase.from('cultures').select('*');
      if (!error && data) {
        // Map snake_case to camelCase to match existing logic
        const mapped = data.map(row => ({
          id: row.id,
          name: row.name,
          status: row.status,
          dateOfLastSplit: row.date_of_last_split,
          splitIntervalDays: row.split_interval_days,
          mycoplasmaResult: row.mycoplasma_result,
          lastMycoplasmaTestDate: row.last_mycoplasma_test_date,
          history: row.history, // JSON array of split history
        }));
        setCultures(mapped);
      } else {
        setCultures([]);
      }
    }
    fetchCultures();
  }, [user]);

  useEffect(() => {
    async function fetchStocks() {
      if (!user) {
        setStocks([]);
        return;
      }
      const { data, error } = await supabase.from('virus_stocks').select('*');
      if (!error && data) {
        const mapped = data.map(row => ({
          id: row.id,
          name: row.name,
          status: row.status,
          volumeRemaining: row.volume_remaining,
          usageHistory: row.usage_history, // JSON array
        }));
        setStocks(mapped);
      } else {
        setStocks([]);
      }
    }
    fetchStocks();
  }, [user]);

  useEffect(() => {
    async function fetchExperiments() {
      if (!user) {
        setExperiments([]);
        return;
      }
      const { data, error } = await supabase.from('experiments').select('*');
      if (!error && data) {
        const mapped = data.map(row => ({
          id: row.id,
          title: row.title,
          date: row.date, // or date_added
          status: row.status,
        }));
        setExperiments(mapped);
      } else {
        setExperiments([]);
      }
    }
    fetchExperiments();
  }, [user]);

  // ----- planner_tasks fetch (unchanged) -----
  useEffect(() => {
    async function fetchPlannerTasks() {
      if (!user) {
        setWeeklyTasks([]);
        return;
      }
      const { data, error } = await supabase
        .from('planner_tasks')
        .select('*');
      if (!error && data) {
        setWeeklyTasks(data.map(row => ({
          id: row.id,
          date: row.task_date,
          text: row.text,
          category: row.category,
          done: row.completed,
        })));
      }
    }
    fetchPlannerTasks();
  }, [user]);

  const timeGreeting = useMemo(() => greetingForHour(new Date().getHours()), []);

  // ----- Stats computed from Supabase state (replaces localStorage read) -----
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
    today.setUTCHours(0, 0, 0, 0);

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

  const recentIds = useMemo(() => {
    const stored = readJson('benchmind_recent', []);
    return Array.isArray(stored) ? stored.slice(0, 6) : [];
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

  // ----- collectWeekData now uses Supabase state instead of localStorage -----
  function collectWeekData() {
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - now.getDay());
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    function isThisWeek(dateStr) {
      if (!dateStr) return false;
      const d = new Date(`${dateStr}T00:00:00`);
      return d >= weekStart && d <= weekEnd;
    }

    const allTasks = weeklyTasks;
    const weekTasks = Array.isArray(allTasks) ? allTasks.filter((task) => isThisWeek(task.date)) : [];
    const completedTasks = weekTasks.filter((task) => task.done);
    const incompleteTasks = weekTasks.filter((task) => !task.done);

    // Use Supabase state instead of localStorage
    const experimentsArray = experiments;
    const newExperiments = experimentsArray.filter((experiment) => isThisWeek(experiment.date));

    const completedExperiments = experimentsArray.filter(
      (experiment) => experiment.status === 'Complete' && isThisWeek(experiment.date)
    );

    const culturesArray = cultures;
    const splitsThisWeek = [];
    culturesArray.forEach((culture) => {
      if (Array.isArray(culture.history)) {
        culture.history.forEach((historyEntry) => {
          if (isThisWeek(historyEntry.date)) {
            splitsThisWeek.push({ name: culture.name, passage: historyEntry.passageNumber });
          }
        });
      }
    });

    const stocksArray = stocks;
    const stocksUsed = [];
    stocksArray.forEach((stock) => {
      if (Array.isArray(stock.usageHistory)) {
        stock.usageHistory.forEach((usageEntry) => {
          if (isThisWeek(usageEntry.date)) {
            stocksUsed.push({ name: stock.name, volume: usageEntry.volumeUsed });
          }
        });
      }
    });

    const papersList = readJson('benchmind_papers', []);
    const papersArray = Array.isArray(papersList) ? papersList : [];
    const newPapers = papersArray.filter((paper) => isThisWeek(paper.dateAdded));

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const nextWeek = new Date(today);
    nextWeek.setDate(today.getDate() + 7);
    const upcomingSplits = culturesArray
      .filter((culture) => culture.status !== 'Frozen Down' && culture.status !== 'Retired')
      .map((culture) => {
        const last = new Date(`${culture.dateOfLastSplit}T00:00:00`);
        const next = new Date(last);
        next.setDate(last.getDate() + Number(culture.splitIntervalDays));
        return { name: culture.name, nextSplit: next };
      })
      .filter((culture) => culture.nextSplit > today && culture.nextSplit <= nextWeek)
      .sort((a, b) => a.nextSplit - b.nextSplit);

    const mycoOverdue = culturesArray.filter((culture) => {
      if (culture.status === 'Frozen Down' || culture.status === 'Retired') return false;
      if (culture.mycoplasmaResult === 'Never tested') return true;
      if (!culture.lastMycoplasmaTestDate) return true;
      const last = new Date(`${culture.lastMycoplasmaTestDate}T00:00:00`);
      const daysSince = Math.floor((today - last) / (1000 * 60 * 60 * 24));
      return daysSince > 90;
    });

    return {
      weekStart: weekStart.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      weekEnd: weekEnd.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
      completedTasks,
      incompleteTasks,
      newExperiments,
      completedExperiments,
      splitsThisWeek,
      stocksUsed,
      newPapers,
      upcomingSplits,
      mycoOverdue,
    };
  }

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

  async function generateWeeklySummary() {
    setSummaryLoading(true);
    setSummaryError('');
    const weekData = collectWeekData();

    const promptText = `You are a lab assistant helping a neuroscience PhD student 
recap their week. Based on this lab activity data, write a warm, concise weekly 
summary. Respond ONLY with a JSON object (no markdown, no backticks):
{
  "paragraph": "2-3 sentence natural language summary of the week, friendly and encouraging tone",
  "labMeetingLine": "One punchy sentence they could say at lab meeting to summarize their week",
  "weekHighlight": "The single most notable thing they accomplished this week"
}

Lab activity this week (${weekData.weekStart} - ${weekData.weekEnd}):
- Tasks completed: ${weekData.completedTasks.map((task) => task.text).join(', ') || 'none'}
- Tasks incomplete: ${weekData.incompleteTasks.map((task) => task.text).join(', ') || 'none'}
- New experiments: ${weekData.newExperiments.map((experiment) => experiment.title).join(', ') || 'none'}
- Cultures split: ${weekData.splitsThisWeek.map((split) => `${split.name} (P${split.passage})`).join(', ') || 'none'}
- Virus stocks used: ${weekData.stocksUsed.map((stock) => stock.name).join(', ') || 'none'}
- Papers added to library: ${weekData.newPapers.map((paper) => paper.title).join(', ') || 'none'}
- Upcoming splits next week: ${weekData.upcomingSplits.map((split) => split.name).join(', ') || 'none'}
- Mycoplasma overdue: ${weekData.mycoOverdue.map((culture) => culture.name).join(', ') || 'none'}`;

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${import.meta.env.VITE_GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 1000 }
          })
        }
      );
      if (response.status === 429) {
        throw new Error('429');
      }
      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const clean = rawText.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(clean);
      const summary = {
        ...parsed,
        ...weekData,
        generatedAt: new Date().toISOString(),
        weekLabel: `${weekData.weekStart} – ${weekData.weekEnd}`,
      };
      window.localStorage.setItem('benchmind_weekly_summary', JSON.stringify(summary));
      setWeeklySummary(summary);
    } catch (error) {
      if (error.message === '429') {
        setSummaryError('Rate limit reached — wait 30 seconds and try again.');
      } else {
        setSummaryError('Could not generate summary. Try again in a moment.');
      }
    } finally {
      setSummaryLoading(false);
    }
  }

  async function toggleTodayTaskDone(taskId) {
    const task = weeklyTasks.find((t) => t.id === taskId);
    if (!task) return;
    const nextDone = !task.done;

    setWeeklyTasks((current) =>
      current.map((t) => (t.id === taskId ? { ...t, done: nextDone } : t))
    );

    try {
      await supabase
        .from('planner_tasks')
        .update({ completed: nextDone })
        .eq('id', taskId);
    } catch (err) {
      console.error(err);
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
            A smarter way to run your lab. Track cultures, manage virus stocks, log experiments, and calculate anything, all in one place.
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

      <div style={{ marginTop: '24px' }}>
        <ActivityHeatmap tasks={weeklyTasks} />
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '24px',
          marginTop: '24px',
        }}
      >
        <div className="panel" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 style={{ color: 'var(--color-primary)', fontSize: '1rem', margin: 0 }}>
              Weekly Summary
            </h3>
            <button
              type="button"
              className="toolbar-button"
              onClick={generateWeeklySummary}
              disabled={summaryLoading}
              style={{ fontSize: '0.78rem', padding: '4px 10px' }}
            >
              {summaryLoading ? '🧠 Generating...' : weeklySummary ? '↻ Regenerate' : '✨ Generate'}
            </button>
          </div>

          {summaryError ? (
            <p style={{ color: 'var(--color-red, #dc2626)', fontSize: '0.8rem' }}>
              {summaryError}
            </p>
          ) : null}

          {weeklySummary ? (
            <div>
              <p style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
                {weeklySummary.weekLabel}
              </p>

              {weeklySummary.weekHighlight ? (
                <div
                  style={{
                    background: 'var(--color-primary-light)',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    marginBottom: '10px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    color: 'var(--color-primary)',
                  }}
                >
                  ⭐ {weeklySummary.weekHighlight}
                </div>
              ) : null}

              <p style={{ fontSize: '0.84rem', lineHeight: 1.6, marginBottom: '10px' }}>
                {weeklySummary.paragraph}
              </p>

              <div
                style={{
                  borderTop: '1px solid var(--color-border)',
                  paddingTop: '8px',
                  marginTop: '8px',
                }}
              >
                <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginBottom: '4px' }}>
                  💬 Lab meeting line:
                </p>
                <p style={{ fontSize: '0.82rem', fontStyle: 'italic', color: 'var(--color-text)' }}>
                  "{weeklySummary.labMeetingLine}"
                </p>
              </div>

              <div style={{ marginTop: '10px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {weeklySummary.completedTasks?.length > 0 ? (
                  <span style={{ fontSize: '0.72rem', background: '#dcfce7', color: '#059669', padding: '2px 8px', borderRadius: '999px' }}>
                    ✅ {weeklySummary.completedTasks.length} tasks done
                  </span>
                ) : null}
                {weeklySummary.splitsThisWeek?.length > 0 ? (
                  <span style={{ fontSize: '0.72rem', background: '#dbeafe', color: '#2563eb', padding: '2px 8px', borderRadius: '999px' }}>
                    🔬 {weeklySummary.splitsThisWeek.length} splits
                  </span>
                ) : null}
                {weeklySummary.newExperiments?.length > 0 ? (
                  <span style={{ fontSize: '0.72rem', background: '#ede9fe', color: '#7c3aed', padding: '2px 8px', borderRadius: '999px' }}>
                    🧪 {weeklySummary.newExperiments.length} experiments
                  </span>
                ) : null}
                {weeklySummary.newPapers?.length > 0 ? (
                  <span style={{ fontSize: '0.72rem', background: '#fef3c7', color: '#d97706', padding: '2px 8px', borderRadius: '999px' }}>
                    📚 {weeklySummary.newPapers.length} papers
                  </span>
                ) : null}
              </div>

              <p style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', marginTop: '8px' }}>
                Generated {new Date(weeklySummary.generatedAt).toLocaleDateString()}
              </p>
            </div>
          ) : (
            <div
              style={{
                textAlign: 'center',
                padding: '24px 0',
                color: 'var(--color-text-muted)',
                fontSize: '0.84rem',
              }}
            >
              <p>✨ Generate your weekly lab summary</p>
              <p style={{ fontSize: '0.78rem', marginTop: '4px' }}>
                Recaps your experiments, splits, tasks, and more
              </p>
            </div>
          )}
        </div>

        <div>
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
        </div>
      </div>
    </section>
  );
}