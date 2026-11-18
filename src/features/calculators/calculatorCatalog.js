import AAVqPCRCalculator from './AAVqPCRCalculator';
import AntibodyCalculator from './AntibodyCalculator';
import BradfordBCACalculator from './BradfordBCACalculator';
import DilutionCalculator from './DilutionCalculator';
import DosingCalculatorV2 from './DosingCalculatorV2';
import FoldDilutionCalculator from './FoldDilutionCalculator';
import GrowthFactorCalculator from './GrowthFactorCalculator';
import MasterMixCalculator from './MasterMixCalculator';
import MatrigelDomeCalculator from './MatrigelDomeCalculator';
import MolarityCalculator from './MolarityCalculator';
import MolecularCloningCalculator from './MolecularCloningCalculator';
import MOICalculator from './MOICalculator';
import NanodropCalculator from './NanodropCalculator';
import PercentSolutionCalculator from './PercentSolutionCalculator';
import ResuspensionCalculator from './ResuspensionCalculator';
import SeedingCalculator from './SeedingCalculator';
import TmCalculator from './TmCalculator';
import ViabilityCalculator from './ViabilityCalculator';
import WBLoadingCalculator from './WBLoadingCalculator';
import GenExpressionCalculator from './GenExpressionCalculator';
export const calculatorCatalog = [
  {
    id: 'antibody',
    icon: '🩸',
    name: 'Antibody',
    description: 'Calculate antibody volumes for flow, IF, or western blot.',
    category: 'protein',
    component: AntibodyCalculator,
  },
  {
    id: 'dilution',
    icon: '🧪',
    name: 'Dilution',
    description: 'Solve C1V1 = C2V2 by entering any three values.',
    category: 'molecular',
    component: DilutionCalculator,
  },
  {
    id: 'percent-solution',
    icon: '💯',
    name: '% Solution',
    description: 'Calculate w/v, v/v, and w/w percent solutions.',
    category: 'molecular',
    component: PercentSolutionCalculator,
  },
  {
    id: 'nanodrop',
    icon: '💧',
    name: 'Nanodrop / Purity',
    description: 'Calculate concentration and evaluate purity ratios for DNA, RNA, and protein.',
    category: 'molecular',
    component: NanodropCalculator,
  },
  {
    id: 'moi',
    icon: '🦠',
    name: 'MOI',
    description: 'Estimate virus stock volume for a target multiplicity of infection.',
    category: 'cell-culture',
    component: MOICalculator,
  },
  {
    id: 'molarity',
    icon: '⚖️',
    name: 'Molarity',
    description: 'Convert between mass, moles, concentration, and volume.',
    category: 'molecular',
    component: MolarityCalculator,
  },
  {
    id: 'resuspension',
    icon: '🧫',
    name: 'Resuspension',
    description: 'Calculate media volume to reach target cell concentration.',
    category: 'cell-culture',
    component: ResuspensionCalculator,
  },
  {
    id: 'fold-dilution',
    icon: '🔁',
    name: 'Serial / Fold Dilution',
    description: 'Plan a serial dilution across any number of steps.',
    category: 'molecular',
    component: FoldDilutionCalculator,
  },
  {
    id: 'dosing-v2',
    icon: '⚗️',
    name: 'Dosing Planner',
    description: 'Plan viral or drug dosing with serial dilution carry-over.',
    category: 'viral-dosing',
    component: DosingCalculatorV2,
  },
  {
    id: 'master-mix',
    icon: '🧬',
    name: 'Master Mix',
    description: 'Scale PCR master mix for any number of reactions.',
    category: 'molecular',
    component: MasterMixCalculator,
  },
  {
    id: 'matrigel-dome',
    icon: '🧠',
    name: 'Matrigel Dome',
    description: 'Plan Matrigel dome preparation for organoid culture.',
    category: 'organoid',
    component: MatrigelDomeCalculator,
  },
  {
    id: 'growth-factors',
    icon: '🌱',
    name: 'Growth Factors',
    description: 'Prepare working solutions of growth factors for cell culture.',
    category: 'organoid',
    component: GrowthFactorCalculator,
  },
  {
    id: 'bradford-bca',
    icon: '📊',
    name: 'Bradford / BCA',
    description: 'Calculate protein concentration from a standard curve.',
    category: 'protein',
    component: BradfordBCACalculator,
  },
  {
    id: 'wb-loading',
    icon: '🫧',
    name: 'WB Loading',
    description: 'Prepare western blot sample loading mixes.',
    category: 'protein',
    component: WBLoadingCalculator,
  },
  {
    id: 'tm',
    icon: '🌡️',
    name: 'Tm',
    description: 'Calculate primer melting temperature and annealing conditions.',
    category: 'molecular',
    component: TmCalculator,
  },
  {
    id: 'seeding',
    icon: '🔬',
    name: 'Seeding',
    description: 'Go from hemocytometer counts to a plate-ready seeding mix.',
    category: 'cell-culture',
    component: SeedingCalculator,
  },
  {
    id: 'viability',
    icon: '💉',
    name: 'Viability',
    description: 'Calculate live cell concentration and viability from trypan blue counts.',
    category: 'cell-culture',
    component: ViabilityCalculator,
  },
  {
    id: 'aav-qpcr',
    icon: '🧬',
    name: 'AAV qPCR / Titration',
    description: 'Calculate standard curves and viral titers with ssDNA correction.',
    category: 'viral-dosing',
    component: AAVqPCRCalculator,
  },
{
  id: 'gene-expression',
  icon: '📈',
  name: 'Gene Expression (ΔΔCt)',
  description: 'Relative quantification using the ΔΔCt method. Calculate fold change vs control with primer efficiency correction.',
  category: 'molecular',
  component: GenExpressionCalculator,
},
  {
    id: 'molecular-cloning',
    icon: '✂️',
    name: 'Molecular Cloning',
    description: 'Plan NEBuilder HiFi DNA assemblies and restriction enzyme digests.',
    category: 'molecular',
    component: MolecularCloningCalculator,
  },
];

export const calculatorById = Object.fromEntries(calculatorCatalog.map((calculator) => [calculator.id, calculator]));

export function getCalculatorById(id) {
  return calculatorById[id] ?? null;
}

export function getCalculatorsByCategory(category) {
  return calculatorCatalog.filter((calculator) => calculator.category === category);
}
