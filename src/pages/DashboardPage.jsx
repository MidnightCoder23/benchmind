import { useCallback, useState } from 'react';
import DashboardShell from '../components/layout/DashboardShell';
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

  return (
    <DashboardShell activeSection={activeSection} onSectionChange={setActiveSection}>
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
  );
}
