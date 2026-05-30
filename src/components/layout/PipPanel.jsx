import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';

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
  const [protocols, setProtocols] = useState([]);
  const [panelWidth, setPanelWidth] = useState(400);
  const [panelHeight, setPanelHeight] = useState(500);
  const [selectedProtocolId, setSelectedProtocolId] = useState('');
  const [panelPosition, setPanelPosition] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const isResizing = useRef(false);
  const resizeStart = useRef({ x: 0, y: 0, w: 400, h: 500 });
  const panelRef = useRef(null);
  const dragRef = useRef({ offsetX: 0, offsetY: 0 });

  const anyRunning = hasRunningTimer(timers, customTimer);
  const anyDone = hasDoneTimer(timers, customTimer);
  const pillStatus = anyRunning ? 'running' : anyDone ? 'done' : null;
  const activeProtocol = useMemo(
    () => protocols.find((protocol) => protocol.id === selectedProtocolId) || protocols[0] || null,
    [protocols, selectedProtocolId],
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (anyRunning) {
      setActiveTab('timers');
    }
  }, [anyRunning, isOpen]);

  useEffect(() => {
    async function fetchProtocols() {
      const { data, error } = await supabase
        .from('protocols')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        setProtocols(data.map((row) => ({
          id: row.id,
          title: row.title,
          category: row.category || '',
          notes: row.notes || '',
          driveUrl: row.pdf_url || '',
          comments: Array.isArray(row.comments) ? row.comments : [],
        })));
      }
    }
    fetchProtocols();
  }, []);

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
      if (!panelRef.current) return;
      const nextLeft = Math.max(16, Math.min(window.innerWidth - panelWidth - 16, event.clientX - dragRef.current.offsetX));
      const nextTop = Math.max(16, Math.min(window.innerHeight - panelHeight - 16, event.clientY - dragRef.current.offsetY));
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
  }, [isDragging, panelHeight, panelWidth]);

  useEffect(() => {
    function handleResizeMove(event) {
      if (!isResizing.current) return;
      const dx = event.clientX - resizeStart.current.x;
      const dy = event.clientY - resizeStart.current.y;
      setPanelWidth(Math.max(300, Math.min(700, resizeStart.current.w + dx)));
      setPanelHeight(Math.max(300, Math.min(window.innerHeight - 100, resizeStart.current.h + dy)));
    }
    function handleResizeUp() {
      isResizing.current = false;
    }
    window.addEventListener('mousemove', handleResizeMove);
    window.addEventListener('mouseup', handleResizeUp);
    return () => {
      window.removeEventListener('mousemove', handleResizeMove);
      window.removeEventListener('mouseup', handleResizeUp);
    };
  }, []);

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
            width: `${panelWidth}px`,
            height: `${panelHeight}px`,
            overflow: 'hidden',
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

                    {activeProtocol.driveUrl ? (
                      <a
                        href={activeProtocol.driveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-block',
                          marginTop: '8px',
                          padding: '6px 12px',
                          background: '#f3f0ff',
                          color: '#7c3aed',
                          borderRadius: '4px',
                          fontSize: '0.85rem',
                          fontWeight: 600,
                          textDecoration: 'none',
                        }}
                      >
                        Open in Google Drive →
                      </a>
                    ) : (
                      <p style={{ fontSize: '0.8rem', color: '#888' }}>
                        No document linked to this protocol.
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
          <div
            onMouseDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              isResizing.current = true;
              resizeStart.current = {
                x: event.clientX,
                y: event.clientY,
                w: panelWidth,
                h: panelHeight,
              };
            }}
            style={{
              position: 'absolute',
              bottom: 0,
              right: 0,
              width: '16px',
              height: '16px',
              cursor: 'nwse-resize',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: 0.4,
            }}
          >
            <svg width="8" height="8" viewBox="0 0 8 8">
              <path d="M7 1L1 7M7 4L4 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </div>
        </section>
      ) : null}
    </>
  );
}
