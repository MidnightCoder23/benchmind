import { useEffect, useMemo, useRef, useState } from 'react';

function loadProtocols() {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem('benchmind_protocols');
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function hasRunningTimer(timers, customTimer) {
  return timers.some((timer) => timer.running) || Boolean(customTimer?.running);
}

function hasDoneTimer(timers, customTimer) {
  return [...timers, customTimer].some((timer) => timer?.remainingSeconds === 0 && timer?.done);
}

export default function PipPanel({
  timers,
  customTimer,
  customName,
  customMinutes,
  onToggle,
  onReset,
  onUpdateCustom,
  formatTime,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('protocol');
  const [protocols, setProtocols] = useState(() => loadProtocols());
  const [selectedProtocolId, setSelectedProtocolId] = useState('');
  const [panelPosition, setPanelPosition] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const panelRef = useRef(null);
  const dragRef = useRef({ offsetX: 0, offsetY: 0 });

  const anyRunning = hasRunningTimer(timers, customTimer);
  const anyDone = hasDoneTimer(timers, customTimer);
  const pillStatus = anyRunning ? 'running' : anyDone ? 'done' : null;
  const activeProtocol = useMemo(
    () => protocols.find((protocol) => protocol.id === selectedProtocolId) || protocols[0] || null,
    [protocols, selectedProtocolId],
  );
  const showingPdf = activeTab === 'protocol' && activeProtocol?.fileBase64 && activeProtocol?.fileType === 'application/pdf';

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (anyRunning) {
      setActiveTab('timers');
    }
  }, [anyRunning, isOpen]);

  useEffect(() => {
    function handleStorage(event) {
      if (event.key === 'benchmind_protocols') {
        setProtocols(loadProtocols());
      }
    }

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    if (!isOpen || activeTab !== 'protocol') {
      return;
    }

    setProtocols(loadProtocols());
  }, [activeTab, isOpen]);

  useEffect(() => {
    if (protocols.length === 0) {
      setSelectedProtocolId('');
      return;
    }

    if (!protocols.some((protocol) => protocol.id === selectedProtocolId)) {
      setSelectedProtocolId(protocols[0].id);
    }
  }, [protocols, selectedProtocolId]);

  useEffect(() => {
    if (!isDragging) {
      return;
    }

    function handleMouseMove(event) {
      const rect = panelRef.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }

      const nextLeft = Math.max(16, Math.min(window.innerWidth - rect.width - 16, event.clientX - dragRef.current.offsetX));
      const nextTop = Math.max(16, Math.min(window.innerHeight - rect.height - 16, event.clientY - dragRef.current.offsetY));
      setPanelPosition({ left: nextLeft, top: nextTop });
    }

    function handleMouseUp() {
      setIsDragging(false);
    }

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  useEffect(() => {
    if (!isOpen || !panelRef.current) {
      return;
    }

    const timeout = window.setTimeout(() => {
      if (!panelRef.current) {
        return;
      }

      const rect = panelRef.current.getBoundingClientRect();
      setPanelPosition({ left: rect.left, top: rect.top });
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [isOpen]);

  function openPanel() {
    setIsOpen(true);
    setActiveTab(anyRunning ? 'timers' : 'protocol');
  }

  function closePanel() {
    setIsOpen(false);
    setIsDragging(false);
  }

  function handleMouseDown(event) {
    if (event.button !== 0 || !panelRef.current) {
      return;
    }

    const rect = panelRef.current.getBoundingClientRect();
    dragRef.current = {
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
    };
    setPanelPosition({ left: rect.left, top: rect.top });
    setIsDragging(true);
    event.preventDefault();
  }

  const panelStyle = panelPosition
    ? {
        position: 'fixed',
        left: `${panelPosition.left}px`,
        top: `${panelPosition.top}px`,
        right: 'auto',
        bottom: 'auto',
      }
    : {
        position: 'fixed',
        right: '24px',
        bottom: '80px',
        maxWidth: 'calc(100vw - 64px)',
      };

  return (
    <>
      {!isOpen ? (
        <button
          type="button"
          className="pip-pill"
          onClick={openPanel}
          aria-label="Open Lab Assistant"
        >
          <span className={`pip-pill-dot${pillStatus ? ` pip-pill-dot-${pillStatus}` : ''}`} aria-hidden="true" />
          <span aria-hidden="true">⏱</span>
          <span>Lab</span>
        </button>
      ) : null}

      {isOpen ? (
        <section
          ref={panelRef}
          className="pip-panel"
          style={{
            ...panelStyle,
            height: showingPdf ? '80vh' : undefined,
            maxHeight: showingPdf ? '80vh' : undefined,
            width: showingPdf ? '480px' : '400px',
          }}
          aria-label="Lab Assistant"
        >
          <div className="pip-panel-header" onMouseDown={handleMouseDown}>
            <div>
              <strong>⏱ Lab Assistant</strong>
            </div>
            <button
              type="button"
              className="pip-panel-close"
              onMouseDown={(event) => event.stopPropagation()}
              onClick={closePanel}
              aria-label="Close Lab Assistant"
            >
              ×
            </button>
          </div>

          <div className="pip-panel-tabs">
            <button
              type="button"
              className={activeTab === 'timers' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
              onClick={() => setActiveTab('timers')}
            >
              Timers
            </button>
            <button
              type="button"
              className={activeTab === 'protocol' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
              onClick={() => setActiveTab('protocol')}
            >
              Protocol
            </button>
          </div>

          <div className="pip-panel-body">
            {activeTab === 'timers' ? (
              <div className="pip-timer-list">
                {[...timers, customTimer].map((timer) => {
                  const isRunning = timer.running && timer.remainingSeconds > 0;
                  const isDone = timer.done && timer.remainingSeconds === 0;

                  return (
                    <div key={timer.id} className="pip-timer-row">
                      <div className="pip-timer-meta">
                        <strong>{timer.name}</strong>
                        <span className={isDone ? 'pip-timer-time pip-timer-time-done' : 'pip-timer-time'}>
                          {isDone ? 'Done!' : formatTime(timer.remainingSeconds)}
                        </span>
                      </div>
                      <div className="pip-timer-actions">
                        <button type="button" className="pip-timer-toggle" onClick={() => onToggle(timer.id)}>
                          {isRunning ? 'Pause' : 'Start'}
                        </button>
                        <button type="button" className="pip-timer-reset" onClick={() => onReset(timer.id)}>
                          Reset
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : protocols.length === 0 ? (
              <p className="pip-panel-empty">No protocols saved yet — add one in the Lab tab</p>
            ) : (
              <div className="pip-protocol-view">
                <label className="calc-field">
                  <span className="calc-field-label">Protocol</span>
                  <select
                    className="calc-select"
                    value={selectedProtocolId}
                    onChange={(event) => setSelectedProtocolId(event.target.value)}
                  >
                    {protocols.map((protocol) => (
                      <option key={protocol.id} value={protocol.id}>
                        {protocol.title || 'Untitled protocol'}
                      </option>
                    ))}
                  </select>
                </label>

                {activeProtocol ? (
                  <div className="pip-protocol-content">
                    <div style={{ marginBottom: '8px' }}>
                      <strong style={{ fontSize: '0.85rem', color: '#7c3aed' }}>
                        {activeProtocol.title}
                      </strong>
                      {activeProtocol.category ? (
                        <span
                          style={{
                            marginLeft: '8px',
                            fontSize: '0.72rem',
                            color: '#888',
                            background: '#f3f0ff',
                            padding: '2px 6px',
                            borderRadius: '999px',
                          }}
                        >
                          {activeProtocol.category}
                        </span>
                      ) : null}
                    </div>

                    {activeProtocol.notes ? (
                      <p
                        style={{
                          fontSize: '0.78rem',
                          color: '#555',
                          marginBottom: '8px',
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {activeProtocol.notes}
                      </p>
                    ) : null}

                    {activeProtocol.fileBase64 && activeProtocol.fileType === 'application/pdf' ? (
                      <iframe
                        src={`${activeProtocol.fileBase64}#toolbar=0&zoom=150`}
                        style={{
                          width: '100%',
                          height: 'calc(80vh - 160px)',
                          minHeight: '400px',
                          border: 'none',
                          borderRadius: '8px',
                          background: '#f8fafc',
                        }}
                        title={activeProtocol.fileName || activeProtocol.title}
                      />
                    ) : activeProtocol.fileName ? (
                      <p style={{ fontSize: '0.8rem', color: '#888' }}>
                        📄 {activeProtocol.fileName} — Word docs can't be previewed inline. View it in the Lab → Protocols tab.
                      </p>
                    ) : (
                      <p style={{ fontSize: '0.8rem', color: '#888' }}>
                        No document attached to this protocol.
                      </p>
                    )}

                    {Array.isArray(activeProtocol.comments) && activeProtocol.comments.length > 0 ? (
                      <div>
                        <strong style={{ fontSize: '0.75rem' }}>Comments</strong>
                        {activeProtocol.comments.map((comment, index) => (
                          <div key={index} style={{ fontSize: '0.78rem', marginTop: '6px', borderTop: '1px solid #f0f0f0', paddingTop: '6px' }}>
                            <span style={{ color: '#888', fontSize: '0.72rem' }}>{comment.timestamp}</span>
                            <p style={{ margin: '2px 0 0' }}>{comment.text}</p>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </section>
      ) : null}
    </>
  );
}
