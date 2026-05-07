import { useState } from 'react';
import DashboardShell from '../components/layout/DashboardShell';
import CalculatorWorkspace from '../features/calculators/CalculatorWorkspace';
import CulturesTracker from '../features/cultures/CulturesTracker';
import LabTimers from '../features/timers/LabTimers';
import VirusStockRegistry from '../features/virusstocks/VirusStockRegistry';

export default function DashboardPage() {
  const [activeSection, setActiveSection] = useState('calculators');

  return (
    <DashboardShell activeSection={activeSection} onSectionChange={setActiveSection}>
      {activeSection === 'calculators' ? (
        <CalculatorWorkspace />
      ) : activeSection === 'timers' ? (
        <LabTimers />
      ) : activeSection === 'cultures' ? (
        <CulturesTracker />
      ) : (
        <VirusStockRegistry />
      )}
    </DashboardShell>
  );
}
