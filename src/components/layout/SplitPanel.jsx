import CalculatorWorkspace from '../../features/calculators/CalculatorWorkspace';
import CulturesTracker from '../../features/cultures/CulturesTracker';
import LabPage from '../../features/lab/LabPage';
import HomePage from '../../features/home/HomePage';
import ResearchPage from '../../features/research/ResearchPage';
import LabTimers from '../../features/timers/LabTimers';
import VirusStockRegistry from '../../features/virusstocks/VirusStockRegistry';
import { useState } from 'react';

const sections = [
  { id: 'home', label: '🏠 Home' },
  { id: 'calculators', label: '🧮 Calculators' },
  { id: 'lab', label: '📋 Lab' },
  { id: 'timers', label: '⏱️ Lab Timers' },
  { id: 'cultures', label: '🌿 Cultures' },
  { id: 'virus-stocks', label: '🦠 Virus Stocks' },
  { id: 'research', label: '🧠 Research' },
];

export default function SplitPanel({
  panelId,
  onClose,
  timers,
  customTimer,
  customName,
  customMinutes,
  onToggle,
  onReset,
  onUpdateCustom,
}) {
  const [activeSection, setActiveSection] = useState('calculators');

  function renderSection() {
    if (activeSection === 'home') {
      return <HomePage />;
    }

    if (activeSection === 'calculators') {
      return <CalculatorWorkspace />;
    }

    if (activeSection === 'lab') {
      return <LabPage />;
    }

    if (activeSection === 'timers') {
      return (
        <LabTimers
          timers={timers}
          customTimer={customTimer}
          customName={customName}
          customMinutes={customMinutes}
          onToggle={onToggle}
          onReset={onReset}
          onUpdateCustom={onUpdateCustom}
        />
      );
    }

    if (activeSection === 'cultures') {
      return <CulturesTracker />;
    }

    if (activeSection === 'virus-stocks') {
      return <VirusStockRegistry />;
    }

    return <ResearchPage />;
  }

  return (
    <div
      className="split-panel"
      data-panel-id={panelId}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
        borderLeft: '1px solid var(--color-border)',
        background: 'var(--color-surface)',
      }}
    >
      <div
        className="split-panel-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 12px',
          borderBottom: '1px solid var(--color-border)',
          flexShrink: 0,
        }}
      >
        <select
          value={activeSection}
          onChange={(event) => setActiveSection(event.target.value)}
          style={{
            flex: 1,
            fontSize: '0.85rem',
            padding: '4px 8px',
            borderRadius: '6px',
            border: '1px solid var(--color-border)',
            background: 'var(--color-surface)',
            color: 'var(--color-text)',
            cursor: 'pointer',
          }}
        >
          {sections.map((section) => (
            <option key={section.id} value={section.id}>
              {section.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontSize: '1rem',
            color: 'var(--color-text-muted)',
            padding: '4px 8px',
            borderRadius: '4px',
          }}
        >
          ✕
        </button>
      </div>
      <div
        className="split-panel-content"
        style={{
          flex: 1,
          overflow: 'auto',
          padding: '16px',
        }}
      >
        {renderSection()}
      </div>
    </div>
  );
}
