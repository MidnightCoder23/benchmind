import { useEffect, useMemo, useState } from 'react';
import MediaReagents from './MediaReagents';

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

export default function CulturesTracker() {
  const [activeSection, setActiveSection] = useState('cell-lines');
  const [cultures, setCultures] = useState(() => loadCultures());
  const [search, setSearch] = useState('');
  const [activeModal, setActiveModal] = useState(null);
  const [editingCultureId, setEditingCultureId] = useState(null);
  const [openHistoryIds, setOpenHistoryIds] = useState([]);

  useEffect(() => {
    saveCultures(cultures);
  }, [cultures]);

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

  function upsertCulture(form) {
    const next = createCulture(form);
    const mode = activeModal?.mode;
    setCultures((current) => {
      if (mode === 'add') {
        return [{ ...next, history: normalizeHistory([], next.dateOfLastSplit, next.passageNumber) }, ...current];
      }

      return current.map((culture) =>
        culture.id === editingCultureId
          ? {
              ...culture,
              ...next,
              id: culture.id,
              history: culture.history,
            }
          : culture,
      );
    });

    closeModal();
  }

  function saveSplit(form) {
    const newEntry = {
      date: form.dateOfLastSplit || todayIso(),
      passageNumber: toNumber(form.passageNumber, 1),
    };

    setCultures((current) =>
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

  function handleModalSave(form) {
    if (activeModal?.mode === 'log') {
      saveSplit(form);
      return;
    }

    upsertCulture(form);
  }

  function deleteCulture(id) {
    setCultures((current) => current.filter((culture) => culture.id !== id));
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
      </div>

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

      {activeSection === 'cell-lines' ? (
        <>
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
              <article key={culture.id} className={`culture-card culture-card-${tone}`}>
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
      ) : (
        <MediaReagents />
      )}
    </section>
  );
}
