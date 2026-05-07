import { useState } from 'react';
import DashboardShell from '../components/layout/DashboardShell';
import CalculatorWorkspace from '../features/calculators/CalculatorWorkspace';
import LabTimers from '../features/timers/LabTimers';

export default function DashboardPage() {
  const [activeSection, setActiveSection] = useState('calculators');

  return (
    <DashboardShell activeSection={activeSection} onSectionChange={setActiveSection}>
      {activeSection === 'calculators' ? <CalculatorWorkspace /> : <LabTimers />}
    </DashboardShell>
  );
}
