import { useCallback, useState } from 'react';
import DashboardShell from '../components/layout/DashboardShell';
import SplitPanel from '../components/layout/SplitPanel';
import CalculatorWorkspace from '../features/calculators/CalculatorWorkspace';
import CulturesTracker from '../features/cultures/CulturesTracker';
import LabPage from '../features/lab/LabPage';
import HomePage from '../features/home/HomePage';
import ResearchPage from '../features/research/ResearchPage';
import LabTimers from '../features/timers/LabTimers';
import VirusStockRegistry from '../features/virusstocks/VirusStockRegistry';

export default function DashboardPage({
  timers,
  customTimer,
  customName,
  customMinutes,
  onToggle,
  onReset,
  onUpdateCustom,
}) {
  const [activeSection, setActiveSection] = useState('home');
  const [requestedCalculatorId, setRequestedCalculatorId] = useState(null);
  const [splitPanels, setSplitPanels] = useState([]);
  const [isSplitOpen, setIsSplitOpen] = useState(false);
  const [splitWidth, setSplitWidth] = useState(42);

  const updateRecentCalculator = useCallback((id) => {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      const raw = window.localStorage.getItem('benchmind_recent');
      const current = raw ? JSON.parse(raw) : [];
      const filtered = Array.isArray(current) ? current.filter((item) => item !== id) : [];
      window.localStorage.setItem('benchmind_recent', JSON.stringify([id, ...filtered].slice(0, 3)));
    } catch {
      // Recent calculators are a convenience only.
    }
  }, []);

  const launchCalculator = useCallback((id) => {
    updateRecentCalculator(id);
    setRequestedCalculatorId(id);
    setActiveSection('calculators');
  }, [updateRecentCalculator]);

  const consumeRequestedCalculator = useCallback(() => {
    setRequestedCalculatorId(null);
  }, []);

  function addSplitPanel() {
    if (splitPanels.length >= 3) return;
    const id = `panel-${Date.now()}`;
    setSplitPanels(current => [...current, id]);
    setIsSplitOpen(true);
  }

  function removeSplitPanel(id) {
    setSplitPanels(current => {
      const next = current.filter(p => p !== id);
      if (next.length === 0) setIsSplitOpen(false);
      return next;
    });
  }

  function closeAllPanels() {
    setSplitPanels([]);
    setIsSplitOpen(false);
  }

  function startResize(e) {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = splitWidth;
    const totalWidth = document.body.clientWidth;

    function onMouseMove(e) {
      const delta = startX - e.clientX;
      const newSplitPercent = Math.min(70, Math.max(25, startWidth + (delta / totalWidth) * 100));
      setSplitWidth(newSplitPercent);
    }

    function onMouseUp() {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    }

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      {/* Main content area */}
      <div style={{ flex: isSplitOpen ? `0 0 ${100 - splitWidth}%` : '1', overflow: 'auto', minWidth: 0 }}>
        <DashboardShell
          activeSection={activeSection}
          onSectionChange={setActiveSection}
          onSplitOpen={addSplitPanel}
          isSplitOpen={isSplitOpen}
        >
          {activeSection === 'home' ? (
            <HomePage onLaunchCalculator={launchCalculator} />
          ) : activeSection === 'calculators' ? (
            <CalculatorWorkspace
              initialCalculatorId={requestedCalculatorId}
              onOpenCalculator={updateRecentCalculator}
              onInitialCalculatorConsumed={consumeRequestedCalculator}
            />
          ) : activeSection === 'lab' ? (
            <LabPage />
          ) : activeSection === 'timers' ? (
            <LabTimers
              timers={timers}
              customTimer={customTimer}
              customName={customName}
              customMinutes={customMinutes}
              onToggle={onToggle}
              onReset={onReset}
              onUpdateCustom={onUpdateCustom}
            />
          ) : activeSection === 'cultures' ? (
            <CulturesTracker />
          ) : activeSection === 'research' ? (
            <ResearchPage />
          ) : (
            <VirusStockRegistry />
          )}
        </DashboardShell>
      </div>

      {/* Drag handle */}
      {isSplitOpen && (
        <div
          onMouseDown={startResize}
          style={{
            width: '5px',
            cursor: 'col-resize',
            background: 'var(--color-border)',
            flexShrink: 0,
            transition: 'background 0.15s',
          }}
          onMouseEnter={e => e.currentTarget.style.background = 'var(--color-primary)'}
          onMouseLeave={e => e.currentTarget.style.background = 'var(--color-border)'}
        />
      )}

      {/* Split panel area */}
      {isSplitOpen && (
        <div style={{ flex: `0 0 ${splitWidth}%`, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
          {/* Split panel toolbar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 12px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)', flexShrink: 0 }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>SPLIT VIEW</span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              {splitPanels.length < 3 && (
                <button
                  type="button"
                  onClick={addSplitPanel}
                  style={{ fontSize: '0.8rem', padding: '3px 10px', borderRadius: '4px', border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-primary)', cursor: 'pointer', fontWeight: 600 }}
                >
                  + Add Panel
                </button>
              )}
              <button
                type="button"
                onClick={closeAllPanels}
                style={{ fontSize: '0.8rem', padding: '3px 10px', borderRadius: '4px', border: 'none', background: 'none', color: 'var(--color-text-muted)', cursor: 'pointer' }}
              >
                Close All
              </button>
            </div>
          </div>

          {/* Panels stacked vertically — height fix: use full flex column */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
            {splitPanels.map((id, index) => (
              <div
                key={id}
                style={{
                  flex: 1,
                  overflow: 'hidden',
                  minHeight: 0,
                  borderTop: index > 0 ? '2px solid var(--color-border)' : 'none',
                }}
              >
                <SplitPanel
                  panelId={id}
                  onClose={() => removeSplitPanel(id)}
                  timers={timers}
                  customTimer={customTimer}
                  customName={customName}
                  customMinutes={customMinutes}
                  onToggle={onToggle}
                  onReset={onReset}
                  onUpdateCustom={onUpdateCustom}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
