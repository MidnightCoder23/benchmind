import DashboardShell from '../components/layout/DashboardShell';
import CalculatorWorkspace from '../features/calculators/CalculatorWorkspace';

export default function DashboardPage() {
  return (
    <DashboardShell>
      <CalculatorWorkspace />
    </DashboardShell>
  );
}
