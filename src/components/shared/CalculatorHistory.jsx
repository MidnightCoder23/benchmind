import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';

function cloneInputs(value) {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // Fall through to JSON clone.
    }
  }

  return JSON.parse(JSON.stringify(value ?? {}));
}

function loadHistory(storageKey) {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const parsed = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
    return Array.isArray(parsed) ? normalizeRuns(parsed.filter(Boolean)) : [];
  } catch {
    return [];
  }
}

function summarizeValue(value) {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'string') {
    return value.trim();
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '';
    }

    const primitiveItems = value.every((item) => item === null || ['string', 'number', 'boolean'].includes(typeof item));
    if (primitiveItems && value.length <= 3) {
      return value.map((item) => String(item)).join(', ');
    }

    return `${value.length} item${value.length === 1 ? '' : 's'}`;
  }

  if (typeof value === 'object') {
    if (typeof value.name === 'string' && value.name.trim()) {
      return value.name.trim();
    }

    if (typeof value.title === 'string' && value.title.trim()) {
      return value.title.trim();
    }

    const keys = Object.keys(value);
    if (keys.length === 0) {
      return '';
    }

    return `${keys.length} field${keys.length === 1 ? '' : 's'}`;
  }

  return String(value);
}

function summarizeInputs(currentInputs, inputLabels) {
  const keys = Object.keys(inputLabels || currentInputs || {});
  const parts = [];

  keys.forEach((key) => {
    const label = inputLabels?.[key] || key;
    const text = summarizeValue(currentInputs?.[key]);
    if (text) {
      parts.push(`${label}: ${text}`);
    }
  });

  if (parts.length === 0) {
    return 'No inputs';
  }

  return parts.join(' · ');
}

function formatSavedAt(savedAt) {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (date >= today) {
    return `Today ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  }

  if (date >= yesterday && date < today) {
    return 'Yesterday';
  }

  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString([], sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
}

function getDefaultLabel(calculatorName) {
  const fallbackName = calculatorName || 'Calculator';
  const todayLabel = new Date().toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  return `${fallbackName} — ${todayLabel}`;
}

function normalizeRuns(nextRuns) {
  const named = nextRuns.filter((run) => run?.isNamed);
  const autos = nextRuns.filter((run) => !run?.isNamed).slice(0, 3);
  return [...named, ...autos];
}

function ClockIcon({ open }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
      <path
        d="M9 3.75h6m-8 2.25h10m-8 0v12m6-12v12M5.75 6h12l-.75 13a1.5 1.5 0 0 1-1.5 1.4H8.02a1.5 1.5 0 0 1-1.5-1.4L5.75 6Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const CalculatorHistory = forwardRef(function CalculatorHistory(
  {
    calculatorId,
    calculatorName,
    currentInputs,
    inputLabels,
    onReload,
    runToken,
  },
  ref,
) {
  const storageKey = `benchmind_calc_history_${calculatorId}`;
  const [runs, setRuns] = useState(() => loadHistory(storageKey));
  const [open, setOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveLabel, setSaveLabel] = useState(() => getDefaultLabel(calculatorName));
  const [pendingInputs, setPendingInputs] = useState(() => cloneInputs(currentInputs));
  const didMountRef = useRef(false);
  const panelRef = useRef(null);
  const latestInputsRef = useRef(cloneInputs(currentInputs));
  const runsRef = useRef(runs);
  const isSavingNamedRef = useRef(false);

  useEffect(() => {
    latestInputsRef.current = cloneInputs(currentInputs);
  }, [currentInputs]);

  useEffect(() => {
    runsRef.current = runs;
  }, [runs]);

  useImperativeHandle(
    ref,
    () => ({
      toggleHistory: () => setOpen((value) => !value),
      openHistory: () => setOpen(true),
      closeHistory: () => setOpen(false),
      openSaveModal: handleOpenSaveModal,
    }),
    [calculatorName],
  );

  useEffect(() => {
    const loaded = loadHistory(storageKey);
    setRuns(loaded);
    runsRef.current = loaded;
  }, [storageKey]);

  useEffect(() => {
    if (!saveModalOpen) {
      isSavingNamedRef.current = false;
      setSaveLabel(getDefaultLabel(calculatorName));
    }
  }, [calculatorName, saveModalOpen]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        setSaveModalOpen(false);
      }
    }

    if (saveModalOpen) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }

    return undefined;
  }, [saveModalOpen]);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }

    if (runToken === undefined) {
      return;
    }

    const savedInputs = cloneInputs(latestInputsRef.current);
    const nextRun = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      inputs: savedInputs,
      label: '',
      savedAt: new Date().toISOString(),
      isNamed: false,
    };

    const current = loadHistory(storageKey);
    const named = current.filter((run) => run.isNamed);
    const autos = current.filter((run) => !run.isNamed);
    const nextAutos = [nextRun, ...autos].slice(0, 3);
    persist([...named, ...nextAutos]);
  }, [runToken, storageKey]);

  const sortedRuns = useMemo(() => {
    const named = runs.filter((run) => run.isNamed);
    const autos = runs.filter((run) => !run.isNamed);
    return [...named, ...autos];
  }, [runs]);

  function persist(nextRuns) {
    const normalizedRuns = normalizeRuns(nextRuns);
    runsRef.current = normalizedRuns;
    setRuns(normalizedRuns);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(storageKey, JSON.stringify(normalizedRuns));
    }
  }

  function handleSaveNamedRun() {
    if (isSavingNamedRef.current) {
      return;
    }

    isSavingNamedRef.current = true;
    const label = saveLabel.trim() || getDefaultLabel(calculatorName, currentInputs);
    const nextRun = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      inputs: cloneInputs(pendingInputs),
      label,
      savedAt: new Date().toISOString(),
      isNamed: true,
    };

    const current = runsRef.current;
    const named = current.filter((run) => run.isNamed);
    const autos = current.filter((run) => !run.isNamed);
    persist([nextRun, ...named, ...autos]);

    setSaveModalOpen(false);
  }

  function handleDeleteRun(id) {
    const nextRuns = runsRef.current.filter((run) => run.id !== id);
    persist(nextRuns);
  }

  function handleReloadRun(inputs) {
    if (typeof onReload === 'function') {
      onReload(cloneInputs(inputs));
    }
  }

  function handleOpenSaveModal() {
    setPendingInputs(cloneInputs(latestInputsRef.current));
    setSaveLabel(getDefaultLabel(calculatorName));
    setSaveModalOpen(true);
  }

  return (
    <>
      {open ? (
        <div
          ref={panelRef}
          style={{
            marginTop: '20px',
            paddingTop: '16px',
            borderTop: '1px solid var(--color-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            background: 'var(--color-background-secondary)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '2px' }}>
            <strong style={{ fontSize: '0.85rem', color: 'var(--color-text)' }}>Recent runs</strong>
            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>click any to reload</span>
          </div>
          {sortedRuns.length === 0 ? (
            <div
              style={{
                padding: '12px',
                borderRadius: '12px',
                border: '0.5px solid var(--color-border)',
                background: 'var(--color-surface)',
                color: 'var(--color-text-muted)',
                fontSize: '0.82rem',
              }}
            >
              No recent runs yet.
            </div>
          ) : (
            sortedRuns.map((run) => {
              const summary = summarizeInputs(run.inputs, inputLabels);
              const timestamp = formatSavedAt(run.savedAt);

              return (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => handleReloadRun(run.inputs)}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    width: '100%',
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    border: '0.5px solid var(--color-border)',
                    background: 'var(--color-surface)',
                    color: 'var(--color-text)',
                    cursor: 'pointer',
                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                  }}
                  onMouseEnter={(event) => {
                    event.currentTarget.style.transform = 'translateY(-1px)';
                    event.currentTarget.style.boxShadow = '0 6px 16px rgba(15, 23, 42, 0.08)';
                  }}
                  onMouseLeave={(event) => {
                    event.currentTarget.style.transform = 'translateY(0)';
                    event.currentTarget.style.boxShadow = '0 1px 2px rgba(15, 23, 42, 0.04)';
                  }}
                >
                  <span
                    style={{
                      marginTop: '4px',
                      width: '8px',
                      height: '8px',
                      borderRadius: '999px',
                      flexShrink: 0,
                      background: run.isNamed ? '#d97706' : '#7c3aed',
                      boxShadow: run.isNamed ? '0 0 0 3px rgba(217, 119, 6, 0.12)' : '0 0 0 3px rgba(124, 58, 237, 0.12)',
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {run.isNamed ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '3px' }}>
                        <strong style={{ fontSize: '0.85rem' }}>{run.label}</strong>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '2px 6px',
                            borderRadius: '999px',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            background: 'rgba(217, 119, 6, 0.12)',
                            color: '#b45309',
                          }}
                        >
                          saved
                        </span>
                      </div>
                    ) : null}
                    <div
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--color-text)',
                        lineHeight: 1.4,
                        wordBreak: 'break-word',
                      }}
                    >
                      {summary}
                    </div>
                    <div style={{ marginTop: '4px', fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
                      {timestamp}
                    </div>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flexShrink: 0,
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '2px 6px',
                        borderRadius: '999px',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        background: run.isNamed ? 'rgba(217, 119, 6, 0.12)' : 'rgba(124, 58, 237, 0.12)',
                        color: run.isNamed ? '#b45309' : 'var(--color-primary)',
                      }}
                    >
                      {run.isNamed ? 'saved' : 'auto'}
                    </span>
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label="Delete saved run"
                      onClick={(event) => {
                        event.stopPropagation();
                        handleDeleteRun(run.id);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          event.stopPropagation();
                          handleDeleteRun(run.id);
                        }
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '28px',
                        height: '28px',
                        borderRadius: '999px',
                        border: '1px solid transparent',
                        background: 'transparent',
                        color: 'var(--color-text-muted)',
                        cursor: 'pointer',
                      }}
                    >
                      <TrashIcon />
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      ) : null}

      {saveModalOpen ? (
        <div
          role="presentation"
          onClick={() => setSaveModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.42)',
            backdropFilter: 'blur(4px)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
            style={{
              width: 'min(420px, calc(100vw - 32px))',
              background: 'var(--color-surface)',
              borderRadius: '16px',
              border: '1px solid var(--color-border)',
              boxShadow: '0 18px 60px rgba(15, 23, 42, 0.22)',
              padding: '20px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '14px' }}>
              <strong style={{ color: 'var(--color-text)' }}>Save run</strong>
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                aria-label="Close save dialog"
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '999px',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-surface)',
                  color: 'var(--color-text-muted)',
                  cursor: 'pointer',
                }}
              >
                ×
              </button>
            </div>

            <label style={{ display: 'block' }}>
              <span className="calc-field-label" style={{ marginBottom: '8px' }}>
                Run label
              </span>
              <input
                className="calc-input"
                type="text"
                value={saveLabel}
                onChange={(event) => setSaveLabel(event.target.value)}
                autoFocus
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '18px' }}>
              <button type="button" className="toolbar-button" onClick={() => setSaveModalOpen(false)}>
                Cancel
              </button>
              <button type="button" className="toolbar-button" onClick={handleSaveNamedRun}>
                Save
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
});

export default CalculatorHistory;