import { useEffect, useMemo, useState, useRef } from 'react';
import MediaReagents from './MediaReagents';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LastUpdatedLabel from '../../components/shared/LastUpdatedLabel';

const STORAGE_KEY = 'benchmind_cultures';

const cultureTypes = ['iPSC', 'ESC', 'NPC', 'Organoid', 'HEK293/293T', 'Other'];
const flaskFormats = ['6-well', 'T25', 'T75', 'T175', 'Matrigel-coated', 'AggreWell', 'Ultra-low attachment'];
const statuses = ['Healthy', 'Concerning', 'Contaminated', 'Frozen Down', 'Retired'];
const mycoplasmaResults = ['Negative', 'Positive', 'Pending', 'Never tested'];

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `culture_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function parseDate(value) {
  if (!value) {
    return null;
  }

  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(value) {
  const parsed = parseDate(value);
  if (!parsed) {
    return '--';
  }

  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function daysBetween(start, end) {
  const startDate = parseDate(start);
  const endDate = parseDate(end);
  if (!startDate || !endDate) {
    return null;
  }

  const diff = endDate.getTime() - startDate.getTime();
  return Math.max(0, Math.floor(diff / 86400000));
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeHistory(history, fallbackDate, fallbackPassage) {
  if (Array.isArray(history) && history.length > 0) {
    return history
      .map((entry) => ({
        date: entry.date || fallbackDate || todayIso(),
        passageNumber: toNumber(entry.passageNumber, fallbackPassage),
      }))
      .sort((a, b) => parseDate(b.date) - parseDate(a.date));
  }

  if (!fallbackDate && fallbackPassage === null) {
    return [];
  }

  return [
    {
      date: fallbackDate || todayIso(),
      passageNumber: fallbackPassage ?? 1,
    },
  ];
}

function createCulture(input = {}) {
  const name = (input.name ?? '').trim();
  const passageNumber = toNumber(input.passageNumber, 1);
  const dateOfLastSplit = input.dateOfLastSplit || todayIso();

  return {
    id: input.id || makeId(),
    name,
    type: input.type || 'Other',
    passageNumber,
    dateOfLastSplit,
    splitIntervalDays: toNumber(input.splitIntervalDays, 4),
    flaskFormat: input.flaskFormat || 'T75',
    notes: input.notes || '',
    status: input.status || 'Healthy',
    lastMycoplasmaTestDate: input.lastMycoplasmaTestDate || '',
    mycoplasmaResult: input.mycoplasmaResult || 'Never tested',
    history:
      Array.isArray(input.history) && input.history.length > 0
        ? normalizeHistory(input.history, dateOfLastSplit, passageNumber)
        : [],
  };
}

function emptyCultureForm() {
  return {
    name: '',
    type: 'iPSC',
    passageNumber: '1',
    dateOfLastSplit: todayIso(),
    splitIntervalDays: '4',
    flaskFormat: 'T75',
    notes: '',
    status: 'Healthy',
    lastMycoplasmaTestDate: '',
    mycoplasmaResult: 'Never tested',
  };
}

function loadCultures() {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.map((culture) => createCulture({
      ...culture,
      history: Array.isArray(culture.history) ? culture.history : [],
    }));
  } catch {
    return [];
  }
}

function saveCultures(cultures) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cultures));
}

function cultureRecord(culture, userId) {
  return {
    user_id: userId,
    id: culture.id,
    name: culture.name,
    cell_type: culture.type,
    passage: culture.passageNumber,
    last_split: culture.dateOfLastSplit || null,
    split_interval: culture.splitIntervalDays,
    flask_format: culture.flaskFormat,
    notes: culture.notes,
    status: culture.status,
    myco_last_tested: culture.lastMycoplasmaTestDate || null,
  };
}

async function fetchCulturesFromSupabase() {
  const { data, error } = await supabase
    .from('cultures')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw error;
  }

  const rows = Array.isArray(data) ? data : [];
  const histories = await Promise.all(
    rows.map(async (culture) => {
      const { data: historyData, error: historyError } = await supabase
        .from('passage_history')
        .select('*')
        .eq('culture_id', culture.id);

      if (historyError) {
        throw historyError;
      }

      return [
        culture.id,
        normalizeHistory(
          Array.isArray(historyData)
            ? historyData.map((entry) => ({
                date: entry.date,
                passageNumber: entry.passageNumber ?? entry.passage_number,
              }))
            : [],
          culture.dateOfLastSplit,
          culture.passageNumber,
        ),
      ];
    }),
  );

  const historyMap = new Map(histories);
  return rows.map((culture) =>
    createCulture({
      ...culture,
      history: historyMap.get(culture.id) || [],
    }),
  );
}

function cardTone(culture, daysSinceSplit) {
  if (culture.status === 'Frozen Down' || culture.status === 'Retired') {
    return 'grey';
  }

  if (culture.status === 'Contaminated' || (daysSinceSplit !== null && daysSinceSplit > culture.splitIntervalDays * 2)) {
    return 'red';
  }

  if (culture.mycoplasmaResult === 'Positive') {
    return 'orange';
  }

  if (daysSinceSplit !== null && daysSinceSplit >= culture.splitIntervalDays) {
    return 'yellow';
  }

  if (culture.status === 'Healthy' && daysSinceSplit !== null && daysSinceSplit < culture.splitIntervalDays) {
    return 'green';
  }

  return 'neutral';
}

function mycoplasmaTone(value, status) {
  if (status === 'Frozen Down' || status === 'Retired') {
    return 'grey';
  }

  if (value === 'Negative') {
    return 'green';
  }

  if (value === 'Positive') {
    return 'red';
  }

  return 'yellow';
}

function badgeClass(prefix, tone) {
  return `${prefix} ${prefix}-${tone}`;
}

function exportCsv(rows) {
  const headers = [
    'id',
    'name',
    'type',
    'passage number',
    'date of last split',
    'split interval days',
    'flask format',
    'status',
    'last mycoplasma test date',
    'mycoplasma result',
    'notes',
    'history',
  ];

  const escapeCell = (value) => {
    const text = String(value ?? '');
    if (/[",\n]/.test(text)) {
      return `"${text.replaceAll('"', '""')}"`;
    }
    return text;
  };

  const lines = [headers.join(',')];
  rows.forEach((culture) => {
    const history = culture.history
      .map((entry) => `${entry.date}:P${entry.passageNumber}`)
      .join('; ');
    lines.push(
      [
        escapeCell(culture.id),
        escapeCell(culture.name),
        escapeCell(culture.type),
        escapeCell(culture.passageNumber),
        escapeCell(culture.dateOfLastSplit),
        escapeCell(culture.splitIntervalDays),
        escapeCell(culture.flaskFormat),
        escapeCell(culture.status),
        escapeCell(culture.lastMycoplasmaTestDate || ''),
        escapeCell(culture.mycoplasmaResult),
        escapeCell(culture.notes),
        escapeCell(history),
      ].join(','),
    );
  });

  return lines.join('\n');
}

function exportTsv(rows) {
  const headers = [
    'id',
    'name',
    'type',
    'passage number',
    'date of last split',
    'split interval days',
    'flask format',
    'status',
    'last mycoplasma test date',
    'mycoplasma result',
    'notes',
    'history',
  ];

  const lines = [headers.join('\t')];
  rows.forEach((culture) => {
    const history = culture.history
      .map((entry) => `${entry.date}:P${entry.passageNumber}`)
      .join('; ');
    lines.push(
      [
        culture.id,
        culture.name,
        culture.type,
        culture.passageNumber,
        culture.dateOfLastSplit,
        culture.splitIntervalDays,
        culture.flaskFormat,
        culture.status,
        culture.lastMycoplasmaTestDate || '',
        culture.mycoplasmaResult,
        culture.notes,
        history,
      ].join('\t'),
    );
  });

  return lines.join('\n');
}

function CultureModal({ title, initialValue, onClose, onSave }) {
  const [form, setForm] = useState(initialValue);

  useEffect(() => {
    setForm(initialValue);
  }, [initialValue]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    onSave(form);
  }

  return (
    <div className="culture-modal-backdrop" role="presentation" onClick={onClose}>
      <div className="culture-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <div className="culture-modal-header">
          <div>
            <h3>{title}</h3>
            <p>{title === 'Log Split' ? 'Record a new split event.' : 'Track and edit your culture line.'}</p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>
            Close
          </button>
        </div>

        <form className="culture-form" onSubmit={handleSubmit}>
          <label className="calc-field">
            <span className="calc-field-label">Name</span>
            <input className="calc-input" type="text" value={form.name} onChange={(event) => update('name', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Type</span>
            <select className="calc-select" value={form.type} onChange={(event) => update('type', event.target.value)}>
              {cultureTypes.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Passage number</span>
            <input className="calc-input" type="number" min="0" step="1" value={form.passageNumber} onChange={(event) => update('passageNumber', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Date of last split</span>
            <input className="calc-input" type="date" value={form.dateOfLastSplit} onChange={(event) => update('dateOfLastSplit', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Split interval days</span>
            <input className="calc-input" type="number" min="1" step="1" value={form.splitIntervalDays} onChange={(event) => update('splitIntervalDays', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Flask format</span>
            <select className="calc-select" value={form.flaskFormat} onChange={(event) => update('flaskFormat', event.target.value)}>
              {flaskFormats.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Notes</span>
            <textarea className="calc-input culture-textarea" value={form.notes} onChange={(event) => update('notes', event.target.value)} rows={3} />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Status</span>
            <select className="calc-select" value={form.status} onChange={(event) => update('status', event.target.value)}>
              {statuses.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Last mycoplasma test date</span>
            <input className="calc-input" type="date" value={form.lastMycoplasmaTestDate} onChange={(event) => update('lastMycoplasmaTestDate', event.target.value)} />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Mycoplasma result</span>
            <select className="calc-select" value={form.mycoplasmaResult} onChange={(event) => update('mycoplasmaResult', event.target.value)}>
              {mycoplasmaResults.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <div className="culture-modal-actions">
            <button type="button" className="toolbar-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="toolbar-button">
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SplitScheduleChart({ cultures, onBarClick }) {
  const activeCultures = useMemo(() => {
    return cultures.filter(c => c.status !== 'Frozen Down' && c.status !== 'Retired');
  }, [cultures]);

  const todayDate = useMemo(() => parseDate(todayIso()), []);


  const chartData = useMemo(() => {
    return activeCultures.map(culture => {
      const lastSplit = parseDate(culture.dateOfLastSplit) || todayDate;
      const splitInterval = toNumber(culture.splitIntervalDays, 4);
      const daysSince = daysBetween(culture.dateOfLastSplit, todayIso());
      const daysUntil = splitInterval - (daysSince || 0);

      let status = 'healthy';
      let colorFill = '#EAF3DE';
      let colorText = '#3B6D11';

      if (daysUntil < 0) {
        status = 'overdue';
        colorFill = '#F7C1C1';
        colorText = '#A32D2D';
      } else if (daysUntil <= 3) {
        status = 'due-soon';
        colorFill = '#FAEEDA';
        colorText = '#854F0B';
      }

      // calculate bar width percentage: start at 0% and end at dot position
      let barWidthPct;
      if (daysUntil < 0) {
        // overdue: minimal visible bar (4%)
        barWidthPct = 4;
      } else {
        const visualDays = Math.max(0, Math.min(14, daysUntil));
        barWidthPct = (visualDays / 14) * 100;
      }

      const nextSplitDate = new Date(todayDate.getTime() + daysUntil * 86400000);
      const formattedDate = nextSplitDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

      return {
        ...culture,
        daysUntil,
        status,
        colorFill,
        colorText,
        barWidthPct,
        formattedDate,
      };
    }).sort((a, b) => a.daysUntil - b.daysUntil);
  }, [activeCultures, todayDate]);

  // Calculate today line height based on number of rows (chartData length)
  const todayLineHeight = chartData.length * 36 + Math.max(0, (chartData.length - 1) * 16);

  if (cultures.length === 0) {
    return (
      <div className="panel" style={{ marginBottom: '1.5rem', padding: '1.5rem' }}>
        <h3 style={{ margin: '0 0 0.5rem 0' }}>Split Schedule</h3>
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>Add cultures to see your split schedule.</p>
      </div>
    );
  }

  const overdueCount = chartData.filter(c => c.status === 'overdue').length;
  const dueSoonCount = chartData.filter(c => c.status === 'due-soon').length;
  const healthyCount = chartData.filter(c => c.status === 'healthy').length;

  const passages = chartData.map(c => toNumber(c.passageNumber)).filter(p => !isNaN(p));
  const minP = passages.length > 0 ? Math.min(...passages) : 0;
  const maxP = passages.length > 0 ? Math.max(...passages) : 0;

  const dayLabels = [0, 3, 7, 10, 14].map(days => {
    const d = new Date(todayDate.getTime() + days * 86400000);
    return {
      days,
      label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    };
  });

  return (
    <div className="panel" style={{ marginBottom: '1.5rem', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <h3 style={{ margin: 0, color: 'var(--text-primary)' }}>Split Schedule</h3>
      
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <span style={{ padding: '0.25rem 0.75rem', borderRadius: '999px', fontSize: '0.85rem', fontWeight: 600, backgroundColor: '#EAF3DE', color: '#3B6D11' }}>
          Healthy: {healthyCount}
        </span>
        <span style={{ padding: '0.25rem 0.75rem', borderRadius: '999px', fontSize: '0.85rem', fontWeight: 600, backgroundColor: '#FAEEDA', color: '#854F0B' }}>
          Due Soon: {dueSoonCount}
        </span>
        <span style={{ padding: '0.25rem 0.75rem', borderRadius: '999px', fontSize: '0.85rem', fontWeight: 600, backgroundColor: '#F7C1C1', color: '#A32D2D' }}>
          Overdue: {overdueCount}
        </span>
        <span style={{ padding: '0.25rem 0.75rem', borderRadius: '999px', fontSize: '0.85rem', fontWeight: 600, backgroundColor: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}>
          Passage Range: P{minP}–P{maxP}
        </span>
      </div>

      <div style={{ marginTop: '0.5rem' }}>
        <div style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>
          Next 14 days — split schedule
        </div>
        
        <div style={{ position: 'relative', border: '1px solid var(--border-color)', borderRadius: '6px', overflow: 'hidden', backgroundColor: 'var(--bg-primary)' }}>
          <div style={{ display: 'flex', marginLeft: '80px', position: 'relative', height: '32px', borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--bg-secondary)' }}>
            {dayLabels.map(dl => (
              <div key={dl.days} style={{ position: 'absolute', left: `${dl.days / 14 * 100}%`, top: '8px', fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-muted)', transform: dl.days === 0 ? 'none' : dl.days === 14 ? 'translateX(-100%)' : 'translateX(-50%)' }}>
                {dl.days === 0 ? 'Today' : dl.label}
              </div>
            ))}
          </div>
          <div style={{ position: 'relative', padding: '16px 0' }}>
            <div style={{ position: 'absolute', left: '80px', top: '16px', height: `${chartData.length * 36 + (chartData.length - 1) * 16}px`, width: '1px', borderLeft: '1px dashed red', zIndex: 10 }}></div>

            
            {chartData.length === 0 ? (
              <div style={{ padding: '1rem', marginLeft: '80px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>No active cultures.</div>
            ) : null}

            {chartData.map(c => {
              const textStr = c.status === 'overdue' ? `P${c.passageNumber} — overdue` : `P${c.passageNumber} — ${c.formattedDate}`;
              
              return (
                <div 
                  key={c.id} 
                  onClick={() => onBarClick?.(c.id)} 
                  style={{ display: 'flex', alignItems: 'center', height: '36px', marginBottom: '16px', position: 'relative', cursor: 'pointer' }}
                >
                  <div style={{ width: '80px', paddingRight: '12px', textAlign: 'right', fontSize: '0.85rem', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text-primary)' }} title={c.name || 'Untitled'}>
                    {c.name || 'Untitled'}
                  </div>
                  <div style={{ flex: 1, position: 'relative', height: '100%', display: 'flex', alignItems: 'center', marginRight: '12px' }}>
                    <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', transform: 'translateY(-50%)', height: '24px', backgroundColor: 'var(--bg-secondary)', borderRadius: '4px' }}></div>
                    
                    <div style={{ 
                      position: 'absolute', 
                      left: 0, 
                      top: '50%',
                      transform: 'translateY(-50%)',
                      minWidth: 'fit-content',
                      width: `${c.barWidthPct}%`, 
                      maxWidth: '100%',
                      height: '24px', 
                      backgroundColor: c.colorFill, 
                      borderRadius: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      padding: '0 8px',
                      color: c.colorText,
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      zIndex: 2,
                      whiteSpace: 'nowrap'
                    }}>
                      <span style={{ marginRight: '16px' }}>{textStr}</span>
                      <div style={{ position: 'absolute', right: '4px', top: '50%', transform: 'translateY(-50%)', width: '8px', height: '8px', borderRadius: '50%', backgroundColor: c.colorText }}></div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CulturesTracker() {
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState('cell-lines');
  const [cultures, setCultures] = useState([]);
  const [search, setSearch] = useState('');
  const [activeModal, setActiveModal] = useState(null);
  const [editingCultureId, setEditingCultureId] = useState(null);
  const [openHistoryIds, setOpenHistoryIds] = useState([]);
  const [loadingCultures, setLoadingCultures] = useState(true);
  const [usingLocalFallback, setUsingLocalFallback] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [highlightedCultureId, setHighlightedCultureId] = useState(null);
  const cultureCardRefs = useRef({});

  useEffect(() => {
    let active = true;

    async function loadInitialCultures() {
      setLoadingCultures(true);

      try {
        const loadedCultures = await fetchCulturesFromSupabase();
        if (!active) {
          return;
        }

        setCultures(loadedCultures);
        saveCultures(loadedCultures);
        setUsingLocalFallback(false);
        setLastUpdatedAt(new Date());
      } catch (error) {
        if (!active) {
          return;
        }

        console.warn('Falling back to localStorage for cultures:', error);
        setCultures(loadCultures());
        setUsingLocalFallback(true);
        setLastUpdatedAt(null);
      } finally {
        if (active) {
          setLoadingCultures(false);
        }
      }
    }

    void loadInitialCultures();

    return () => {
      active = false;
    };
  }, []);

  const filteredCultures = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return cultures;
    }

    return cultures.filter((culture) => {
      return [culture.name, culture.type, culture.status].some((field) =>
        String(field).toLowerCase().includes(query),
      );
    });
  }, [cultures, search]);

  function openAddModal() {
    setEditingCultureId(null);
    setActiveModal({
      mode: 'add',
      initialValue: emptyCultureForm(),
    });
  }

  function openEditModal(culture) {
    setEditingCultureId(culture.id);
    setActiveModal({
      mode: 'edit',
      initialValue: {
        name: culture.name,
        type: culture.type,
        passageNumber: String(culture.passageNumber),
        dateOfLastSplit: culture.dateOfLastSplit,
        splitIntervalDays: String(culture.splitIntervalDays),
        flaskFormat: culture.flaskFormat,
        notes: culture.notes,
        status: culture.status,
        lastMycoplasmaTestDate: culture.lastMycoplasmaTestDate,
        mycoplasmaResult: culture.mycoplasmaResult,
      },
    });
  }

  function openLogSplitModal(culture) {
    setEditingCultureId(culture.id);
    setActiveModal({
      mode: 'log',
      initialValue: {
        name: culture.name,
        type: culture.type,
        passageNumber: String(culture.passageNumber + 1),
        dateOfLastSplit: todayIso(),
        splitIntervalDays: String(culture.splitIntervalDays),
        flaskFormat: culture.flaskFormat,
        notes: culture.notes,
        status: culture.status,
        lastMycoplasmaTestDate: culture.lastMycoplasmaTestDate,
        mycoplasmaResult: culture.mycoplasmaResult,
      },
    });
  }

  function closeModal() {
    setActiveModal(null);
    setEditingCultureId(null);
  }

  function scrollToCulture(id) {
    setHighlightedCultureId(id);
    const el = cultureCardRefs.current[id];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setTimeout(() => setHighlightedCultureId(null), 2000);
  }

  function commitCultures(updater) {
    setCultures((current) => {
      const next = typeof updater === 'function' ? updater(current) : updater;
      saveCultures(next);
      return next;
    });
  }

  async function upsertCulture(form) {
    const newCulture = createCulture(form);
    const mode = activeModal?.mode;

    if (mode === 'add') {
      const nextEntry = {
        date: newCulture.dateOfLastSplit,
        passageNumber: newCulture.passageNumber,
      };

      try {
        console.log('Attempting Supabase insert:', newCulture);
        const { data, error } = await supabase.from('cultures').insert([cultureRecord(newCulture, user?.id)]);
        console.log('Supabase insert result:', data, error);
        if (error) {
          throw error;
        }

        const { error: historyError } = await supabase.from('passage_history').insert([
          {
            culture_id: newCulture.id,
            split_date: nextEntry.date,
            passage_number: nextEntry.passageNumber,
            user_id: user?.id,
          },
        ]);

        if (historyError) {
          throw historyError;
        }

        commitCultures((current) => [
          { ...newCulture, history: normalizeHistory([], newCulture.dateOfLastSplit, newCulture.passageNumber) },
          ...current,
        ]);
        closeModal();
        return;
      } catch (error) {
        console.warn('Falling back to localStorage for cultures:', error);
        setUsingLocalFallback(true);
      }

      commitCultures((current) => [
        { ...newCulture, history: normalizeHistory([], newCulture.dateOfLastSplit, newCulture.passageNumber) },
        ...current,
      ]);
      closeModal();
      return;
    }

    if (!usingLocalFallback) {
      try {
        const { error: updateError } = await supabase
          .from('cultures')
          .update(cultureRecord({ ...newCulture, id: editingCultureId }, user?.id))
          .eq('id', editingCultureId);

        if (updateError) {
          throw updateError;
        }

        commitCultures((current) =>
          current.map((culture) =>
            culture.id === editingCultureId
              ? {
                  ...culture,
                  ...newCulture,
                  id: culture.id,
                  history: culture.history,
                }
              : culture,
          ),
        );
        closeModal();
        return;
      } catch (error) {
        console.warn('Falling back to localStorage for cultures:', error);
        setUsingLocalFallback(true);
      }
    }

    commitCultures((current) =>
      current.map((culture) =>
        culture.id === editingCultureId
          ? {
              ...culture,
              ...newCulture,
              id: culture.id,
              history: culture.history,
            }
          : culture,
      ),
    );
    closeModal();
  }

  async function saveSplit(form) {
    const newEntry = {
      date: form.dateOfLastSplit || todayIso(),
      passageNumber: toNumber(form.passageNumber, 1),
    };

    if (!usingLocalFallback) {
      try {
        const { error: updateError } = await supabase
          .from('cultures')
          .update({
            passage: newEntry.passageNumber,
            last_split: newEntry.date || null,
            split_interval: toNumber(form.splitIntervalDays, 4),
            flask_format: form.flaskFormat,
            notes: form.notes,
            status: form.status,
            myco_last_tested: form.lastMycoplasmaTestDate || null,

          })
          .eq('id', editingCultureId);

        if (updateError) {
          throw updateError;
        }

        const { error: historyError } = await supabase.from('passage_history').insert([
          {
            culture_id: editingCultureId,
            split_date: newEntry.date,
            passage_number: newEntry.passageNumber,
            user_id: user?.id,
          },
        ]);

        if (historyError) {
          throw historyError;
        }

        commitCultures((current) =>
          current.map((culture) => {
            if (culture.id !== editingCultureId) {
              return culture;
            }

            const updated = createCulture({
              ...culture,
              ...form,
              dateOfLastSplit: newEntry.date,
              passageNumber: newEntry.passageNumber,
            });

            return {
              ...culture,
              ...updated,
              id: culture.id,
              history: [newEntry, ...(culture.history || []).filter((entry) => entry.date !== newEntry.date || entry.passageNumber !== newEntry.passageNumber)],
            };
          }),
        );
        closeModal();
        return;
      } catch (error) {
        console.warn('Falling back to localStorage for cultures:', error);
        setUsingLocalFallback(true);
      }
    }

    commitCultures((current) =>
      current.map((culture) => {
        if (culture.id !== editingCultureId) {
          return culture;
        }

        const updated = createCulture({
          ...culture,
          ...form,
          dateOfLastSplit: newEntry.date,
          passageNumber: newEntry.passageNumber,
        });

        return {
          ...culture,
          ...updated,
          id: culture.id,
          history: [newEntry, ...(culture.history || []).filter((entry) => entry.date !== newEntry.date || entry.passageNumber !== newEntry.passageNumber)],
        };
      }),
    );

    closeModal();
  }

  async function handleModalSave(form) {
    if (activeModal?.mode === 'log') {
      await saveSplit(form);
      return;
    }

    await upsertCulture(form);
  }

  async function deleteCulture(id) {
    if (!usingLocalFallback) {
      try {
        const { error } = await supabase.from('cultures').delete().eq('id', id);
        if (error) {
          throw error;
        }

        commitCultures((current) => current.filter((culture) => culture.id !== id));
        return;
      } catch (error) {
        console.warn('Falling back to localStorage for cultures:', error);
        setUsingLocalFallback(true);
      }
    }

    commitCultures((current) => current.filter((culture) => culture.id !== id));
  }

  function handleExportCsv() {
    const csv = exportCsv(cultures);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'benchmind_cultures.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyAll() {
    const text = exportTsv(cultures);
    await window.navigator.clipboard?.writeText(text);
  }

  return (
    <section className="cultures-page" aria-label="Culture tracker">
      <div className="workspace-intro">
        <h2>Culture Tracker</h2>
        <p>Track cell lines, passage history, split timing, mycoplasma status, and media recipes in one place.</p>
        <LastUpdatedLabel timestamp={lastUpdatedAt} />
      </div>

      {loadingCultures ? <p>Loading cultures...</p> : null}

      <div className="lab-subnav" role="tablist" aria-label="Cultures sections">
        <button
          type="button"
          className={activeSection === 'cell-lines' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveSection('cell-lines')}
        >
          Cell Lines
        </button>
        <button
          type="button"
          className={activeSection === 'media' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveSection('media')}
        >
          Media & Reagents
        </button>
      </div>

      {!loadingCultures && activeSection === 'cell-lines' ? (
        <>
          <SplitScheduleChart cultures={cultures} onBarClick={scrollToCulture} />
          
          <div className="cultures-toolbar">
            <div className="cultures-toolbar-actions">
              <button type="button" className="toolbar-button" onClick={openAddModal}>
                Add Culture
              </button>
              <button type="button" className="toolbar-button" onClick={handleExportCsv}>
                Export CSV
              </button>
              <button type="button" className="toolbar-button" onClick={handleCopyAll}>
                Copy All
              </button>
            </div>

            <label className="cultures-search">
              <span className="sr-only">Search cultures</span>
              <input
                className="calc-input"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name, type, or status"
              />
            </label>
          </div>

      {filteredCultures.length === 0 ? (
        <div className="panel">
          <p className="panel-copy">No cultures yet — add your first line to get started</p>
        </div>
      ) : (
        <div className="culture-grid">
          {filteredCultures.map((culture) => {
            const daysSinceSplit = daysBetween(culture.dateOfLastSplit, todayIso());
            const tone = cardTone(culture, daysSinceSplit);
            const mycoTone = mycoplasmaTone(culture.mycoplasmaResult, culture.status);
            const warningDays =
              culture.mycoplasmaResult === 'Never tested'
                ? true
                : daysBetween(culture.lastMycoplasmaTestDate, todayIso()) > 90;
            const historyId = `history-${culture.id}`;
            const isHistoryOpen = openHistoryIds.includes(culture.id);

            return (
              <article
                key={culture.id}
                ref={el => { cultureCardRefs.current[culture.id] = el; }}
                className={`culture-card culture-card-${tone}`}
                style={highlightedCultureId === culture.id ? { outline: '2px solid var(--color-primary)', transition: 'outline 0.3s' } : {}}
              >
                <div className="culture-card-header">
                  <div>
                    <h3>{culture.name || 'Untitled culture'}</h3>
                    <div className="culture-badges">
                      <span className={badgeClass('culture-badge', tone)}>{culture.type}</span>
                      <span className="culture-badge culture-badge-neutral">P{culture.passageNumber}</span>
                    </div>
                  </div>
                  <div className="culture-card-metadata">
                    <span className={badgeClass('culture-badge', tone)}>{daysSinceSplit === null ? '--' : `${daysSinceSplit} days`}</span>
                    <span className={badgeClass('culture-badge', mycoTone)}>{culture.mycoplasmaResult}</span>
                  </div>
                </div>

                <div className="culture-card-body">
                  <div className="culture-card-row">
                    <span className="summary-label">Status</span>
                    <strong>{culture.status}</strong>
                  </div>
                  <div className="culture-card-row">
                    <span className="summary-label">Last split</span>
                    <strong>{formatDate(culture.dateOfLastSplit)}</strong>
                  </div>
                  <div className="culture-card-row">
                    <span className="summary-label">Split interval</span>
                    <strong>{culture.splitIntervalDays} days</strong>
                  </div>
                  <div className="culture-card-row">
                    <span className="summary-label">Flask format</span>
                    <strong>{culture.flaskFormat}</strong>
                  </div>
                  <div className="culture-card-row">
                    <span className="summary-label">Mycoplasma test</span>
                    <strong>{culture.lastMycoplasmaTestDate ? formatDate(culture.lastMycoplasmaTestDate) : '--'}</strong>
                  </div>
                  <div className="culture-card-row">
                    <span className="summary-label">Notes</span>
                    <strong className="culture-notes-preview">{culture.notes || 'No notes'}</strong>
                  </div>
                </div>

                <div className="culture-card-flags">
                  {culture.status === 'Frozen Down' || culture.status === 'Retired' ? (
                    <span className="culture-flag culture-flag-grey">Inactive</span>
                  ) : null}
                  {culture.status === 'Contaminated' || (daysSinceSplit !== null && daysSinceSplit > culture.splitIntervalDays * 2) ? (
                    <span className="culture-flag culture-flag-red">Urgent</span>
                  ) : null}
                  {culture.mycoplasmaResult === 'Positive' ? (
                    <span className="culture-flag culture-flag-orange">Mycoplasma positive</span>
                  ) : null}
                  {warningDays ? <span className="culture-flag culture-flag-yellow">Mycoplasma review due</span> : null}
                  {daysSinceSplit !== null && daysSinceSplit >= culture.splitIntervalDays ? (
                    <span className="culture-flag culture-flag-yellow">Due for split</span>
                  ) : null}
                </div>

                <div className="culture-card-actions">
                  <button type="button" className="toolbar-button" onClick={() => openLogSplitModal(culture)}>
                    Log Split
                  </button>
                  <button type="button" className="toolbar-button" onClick={() => openEditModal(culture)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="toolbar-button"
                    onClick={() => deleteCulture(culture.id)}
                  >
                    Delete
                  </button>
                </div>

                <details
                  className="culture-history"
                  open={isHistoryOpen}
                  onToggle={(event) => {
                    const isOpen = event.currentTarget.open;
                    setOpenHistoryIds((current) => {
                      const open = isOpen;
                      if (open) {
                        return current.includes(culture.id) ? current : [...current, culture.id];
                      }
                      return current.filter((id) => id !== culture.id);
                    });
                  }}
                >
                  <summary>Passage history</summary>
                    {Array.isArray(culture.history) && culture.history.length > 0 ? (
                      <div className="table-wrap culture-history-table-wrap">
                        <table className="calc-table">
                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Passage number</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(culture.history || []).map((entry) => (
                              <tr key={`${culture.id}-${entry.date}-${entry.passageNumber}`}>
                                <td>{formatDate(entry.date)}</td>
                                <td>P{entry.passageNumber}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p style={{ padding: '0.5rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>No splits logged yet.</p>
                    )}
                  </details>
              </article>
            );
          })}
        </div>
      )}

      {activeModal ? (
          <CultureModal
            title={activeModal.mode === 'log' ? 'Log Split' : editingCultureId ? 'Edit Culture' : 'Add Culture'}
            initialValue={activeModal.initialValue}
            onClose={closeModal}
            onSave={handleModalSave}
          />
        ) : null}
        </>
      ) : !loadingCultures ? (
        <MediaReagents />
      ) : null}
    </section>
  );
}
