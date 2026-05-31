import { useState } from 'react';
import CalculatorWorkspace from '../../features/calculators/CalculatorWorkspace';
import CulturesTracker from '../../features/cultures/CulturesTracker';
import LabPage from '../../features/lab/LabPage';
import HomePage from '../../features/home/HomePage';
import ResearchPage from '../../features/research/ResearchPage';
import LabTimers from '../../features/timers/LabTimers';
import VirusStockRegistry from '../../features/virusstocks/VirusStockRegistry';

export default function SplitPanel({ panelId, onClose, timers, customTimer, customName, customMinutes, onToggle, onReset, onUpdateCustom }) {
  const [section, setSection] = useState('calculators');

  function renderSection() {
    if (section === 'home') return <HomePage />;
    if (section === 'calculators') return <CalculatorWorkspace />;
    if (section === 'lab') return <LabPage />;
    if (section === 'timers') return <LabTimers timers={timers} customTimer={customTimer} customName={customName} customMinutes={customMinutes} onToggle={onToggle} onReset={onReset} onUpdateCustom={onUpdateCustom} />;
    if (section === 'cultures') return <CulturesTracker />;
    if (section === 'virus-stocks') return <VirusStockRegistry />;
    if (section === 'research') return <ResearchPage />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', minHeight: 0, overflow: 'hidden', borderLeft: '1px solid var(--color-border)', background: 'var(--color-surface)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderBottom: '1px solid var(--color-border)', flexShrink: 0, minHeight: 0 }}>
        <select value={section} onChange={e => setSection(e.target.value)} style={{ flex: 1, fontSize: '0.85rem', padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)', cursor: 'pointer' }}>
          <option value="home">🏠 Home</option>
          <option value="calculators">🧮 Calculators</option>
          <option value="lab">📋 Lab</option>
          <option value="timers">⏱️ Lab Timers</option>
          <option value="cultures">🌿 Cultures</option>
          <option value="virus-stocks">🦠 Virus Stocks</option>
          <option value="research">🧠 Research</option>
        </select>
        <button type="button" onClick={onClose} aria-label="Close panel" style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1rem', color: 'var(--color-text-muted)', padding: '4px 8px', borderRadius: '4px' }}>✕</button>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '16px' }}>
        {renderSection()}
      </div>
    </div>
  );
}