import { useMemo, useState } from 'react';
import AntibodyCalculator from './AntibodyCalculator';
import BradfordBCACalculator from './BradfordBCACalculator';
import DilutionCalculator from './DilutionCalculator';
import DosingCalculatorV2 from './DosingCalculatorV2';
import FoldDilutionCalculator from './FoldDilutionCalculator';
import MasterMixCalculator from './MasterMixCalculator';
import MatrigelDomeCalculator from './MatrigelDomeCalculator';
import MolarityCalculator from './MolarityCalculator';
import MOICalculator from './MOICalculator';
import GrowthFactorCalculator from './GrowthFactorCalculator';
import PercentSolutionCalculator from './PercentSolutionCalculator';
import ResuspensionCalculator from './ResuspensionCalculator';
import SeedingCalculator from './SeedingCalculator';
import WBLoadingCalculator from './WBLoadingCalculator';
import TmCalculator from './TmCalculator';
import ViabilityCalculator from './ViabilityCalculator';

const calculators = [
  {
    id: 'antibody',
    icon: '🩸',
    name: 'Antibody',
    description: 'Calculate antibody volumes for flow, IF, or western blot.',
    component: AntibodyCalculator,
  },
  {
    id: 'dilution',
    icon: '🧪',
    name: 'Dilution',
    description: 'Solve C1V1 = C2V2 by entering any three values.',
    component: DilutionCalculator,
  },
  {
    id: 'percent-solution',
    icon: '💯',
    name: '% Solution',
    description: 'Calculate w/v, v/v, and w/w percent solutions.',
    component: PercentSolutionCalculator,
  },
  {
    id: 'moi',
    icon: '🦠',
    name: 'MOI',
    description: 'Estimate virus stock volume for a target multiplicity of infection.',
    component: MOICalculator,
  },
  {
    id: 'molarity',
    icon: '⚖️',
    name: 'Molarity',
    description: 'Convert between mass, moles, concentration, and volume.',
    component: MolarityCalculator,
  },
  {
    id: 'resuspension',
    icon: '🧫',
    name: 'Resuspension',
    description: 'Calculate media volume to reach target cell concentration.',
    component: ResuspensionCalculator,
  },
  {
    id: 'fold-dilution',
    icon: '🔁',
    name: 'Serial / Fold Dilution',
    description: 'Plan a serial dilution across any number of steps.',
    component: FoldDilutionCalculator,
  },
  {
    id: 'dosing-v2',
    icon: '⚗️',
    name: 'Dosing Planner',
    description: 'Plan viral or drug dosing with serial dilution carry-over.',
    component: DosingCalculatorV2,
  },
  {
    id: 'master-mix',
    icon: '🧬',
    name: 'Master Mix',
    description: 'Scale PCR master mix for any number of reactions.',
    component: MasterMixCalculator,
  },
  {
    id: 'matrigel-dome',
    icon: '🧠',
    name: 'Matrigel Dome',
    description: 'Plan Matrigel dome preparation for organoid culture.',
    component: MatrigelDomeCalculator,
  },
  {
    id: 'growth-factors',
    icon: '🌱',
    name: 'Growth Factors',
    description: 'Prepare working solutions of growth factors for cell culture.',
    component: GrowthFactorCalculator,
  },
  {
    id: 'bradford-bca',
    icon: '📊',
    name: 'Bradford / BCA',
    description: 'Calculate protein concentration from a standard curve.',
    component: BradfordBCACalculator,
  },
  {
    id: 'wb-loading',
    icon: '🫧',
    name: 'WB Loading',
    description: 'Prepare western blot sample loading mixes.',
    component: WBLoadingCalculator,
  },
  {
    id: 'tm',
    icon: '🌡️',
    name: 'Tm',
    description: 'Calculate primer melting temperature and annealing conditions.',
    component: TmCalculator,
  },
  {
    id: 'seeding',
    icon: '🔬',
    name: 'Seeding',
    description: 'Go from hemocytometer counts to a plate-ready seeding mix.',
    component: SeedingCalculator,
  },
  {
    id: 'viability',
    icon: '💉',
    name: 'Viability',
    description: 'Calculate live cell concentration and viability from trypan blue counts.',
    component: ViabilityCalculator,
  },
];

export default function CalculatorWorkspace() {
  const [activeCalculatorId, setActiveCalculatorId] = useState(null);

  const activeCalculator = useMemo(
    () => calculators.find((calculator) => calculator.id === activeCalculatorId) ?? null,
    [activeCalculatorId],
  );

  if (activeCalculator) {
    const ActiveComponent = activeCalculator.component;

    return (
      <section className="calculator-view" aria-label={`${activeCalculator.name} calculator`}>
        <button
          type="button"
          className="back-button"
          onClick={() => setActiveCalculatorId(null)}
        >
          <span aria-hidden="true">←</span>
          Back
        </button>

        <div className="calculator-view-header">
          <div className="calculator-title-row">
            <span className="calculator-emoji" aria-hidden="true">
              {activeCalculator.icon}
            </span>
            <div>
              <h2>{activeCalculator.name} Calculator</h2>
              <p>{activeCalculator.description}</p>
            </div>
          </div>
        </div>

        <div className="calculator-stage">
          <ActiveComponent />
        </div>
      </section>
    );
  }

  return (
    <section className="workspace-home" aria-label="Calculator dashboard">
      <div className="workspace-intro">
        <h2>Calculator Dashboard</h2>
        <p>
          Pick a workflow to open it full screen. Each calculator stays focused
          and easy to return from.
        </p>
      </div>

      <div className="launcher-grid">
        {calculators.map((calculator) => (
          <button
            key={calculator.id}
            type="button"
            className="launcher-card"
            onClick={() => setActiveCalculatorId(calculator.id)}
          >
            <span className="launcher-icon" aria-hidden="true">
              {calculator.icon}
            </span>
            <span className="launcher-name">{calculator.name}</span>
            <span className="launcher-description">{calculator.description}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
