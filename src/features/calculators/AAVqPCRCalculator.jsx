import { useState, useMemo, useRef } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import DriveFolderPicker from '../../components/shared/DriveFolderPicker';
import { createSpreadsheet, writeSheetData, addSheetAndWrite } from '../../lib/driveService';
import CalculatorHistory from '../../components/shared/CalculatorHistory';
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ComposedChart,
  Line,
} from 'recharts';

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `row_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function averageCt(ct1, ct2, ct3) {
  const values = [Number(ct1), Number(ct2), Number(ct3)].filter((v) => Number.isFinite(v) && v > 0);
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return sum / values.length;
}

export default function AAVqPCRCalculator() {
  const { googleToken, connectGoogle } = useAuth();
  const [folderPickerOpen, setFolderPickerOpen] = useState(false);
  const [savingToDrive, setSavingToDrive] = useState(false);
  const [driveMessage, setDriveMessage] = useState('');
  const [activeTab, setActiveTab] = useState('standard-prep');
  const [protocol, setProtocol] = useState('shtrahman'); // 'shtrahman' | 'addgene'
  const [historyRunToken, setHistoryRunToken] = useState(0);
  const historyRef = useRef(null);
  const [stdPrep, setStdPrep] = useState({
    plasmidName: '',
    plasmidSizeBp: '',
    nanodropNgUl: '',
    targetCopies: '1e10',
    targetVolumeUl: '100',
  });

  // SETUP STATE
  const [setup, setSetup] = useState({
    reactionVol: '20',
    masterMixVol: '10', // auto = reactionVol / 2
    assayVol: '1',
    sampleVol: '2',
    standardsCount: '8',
    standardsReps: '3',
    samplesCount: '3',
    sampleDilutions: '3',
    sampleReps: '3',
    ntcReps: '3',
    safetyFactor: '1.1',
  });

  function updateSetup(field, value) {
    setSetup((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'reactionVol') {
        next.masterMixVol = String(toNumber(value) / 2);
      }
      return next;
    });
  }

  const setupMath = useMemo(() => {
    const rVol = toNumber(setup.reactionVol);
    const mmVol = toNumber(setup.masterMixVol);
    const aVol = toNumber(setup.assayVol);
    const sVol = toNumber(setup.sampleVol);
    const waterVol = rVol - mmVol - aVol - sVol;

    const stds = toNumber(setup.standardsCount) * toNumber(setup.standardsReps);
    const samps = toNumber(setup.samplesCount) * toNumber(setup.sampleDilutions) * toNumber(setup.sampleReps);
    const ntcs = toNumber(setup.ntcReps);
    const totalReactions = stds + samps + ntcs;
    const sf = toNumber(setup.safetyFactor, 1);

    const scale = totalReactions * sf;

    return {
      waterVol,
      totalReactions,
      scale,
      mmTotal: mmVol * scale,
      assayTotal: aVol * scale,
      waterTotal: waterVol * scale,
    };
  }, [setup]);

  // ANALYSIS STATE - STANDARDS
  const [standards, setStandards] = useState(() => {
    return Array.from({ length: 8 }).map((_, i) => ({
      id: makeId(),
      copies: String(Math.pow(10, 10 - i)),
      ct1: '',
      ct2: '',
      ct3: '',
      excluded: false,
    }));
  });

  function updateStandard(id, field, value) {
    setStandards((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)));
  }

  function toggleExcludeStandard(id) {
    setStandards((prev) => prev.map((s) => (s.id === id ? { ...s, excluded: !s.excluded } : s)));
  }

  function addStandard() {
    setStandards((prev) => [...prev, { id: makeId(), copies: '', ct1: '', ct2: '', ct3: '', excluded: false }]);
  }

  function removeStandard(id) {
    setStandards((prev) => prev.filter((s) => s.id !== id));
  }

  // ANALYSIS MATH - LINEAR REGRESSION
  const regressionStats = useMemo(() => {
    const validPoints = standards
      .filter((s) => !s.excluded && Number(s.copies) > 0)
      .map((s) => ({
        x: Math.log10(Number(s.copies)),
        y: averageCt(s.ct1, s.ct2, s.ct3),
      }))
      .filter((p) => p.y !== null);

    if (validPoints.length < 2) return null;

    const n = validPoints.length;
    const sumX = validPoints.reduce((acc, p) => acc + p.x, 0);
    const sumY = validPoints.reduce((acc, p) => acc + p.y, 0);
    const sumXY = validPoints.reduce((acc, p) => acc + p.x * p.y, 0);
    const sumXX = validPoints.reduce((acc, p) => acc + p.x * p.x, 0);
    const sumYY = validPoints.reduce((acc, p) => acc + p.y * p.y, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    // R^2 calculation
    const meanY = sumY / n;
    const ssTot = validPoints.reduce((acc, p) => acc + Math.pow(p.y - meanY, 2), 0);
    const ssRes = validPoints.reduce((acc, p) => acc + Math.pow(p.y - (slope * p.x + intercept), 2), 0);
    const rSquared = ssTot === 0 ? 1 : 1 - ssRes / ssTot;

    const efficiency = (Math.pow(10, -1 / slope) - 1) * 100;

    return { slope, intercept, rSquared, efficiency, validPoints };
  }, [standards]);

  // ANALYSIS STATE - SAMPLES
  const [ssDnaCorrection, setSsDnaCorrection] = useState(true);
  const [samples, setSamples] = useState(() => {
    return Array.from({ length: 3 }).map((_, i) => ({
      id: makeId(),
      name: `Sample ${i + 1}`,
      dilutionFactor: '10000',
      ct1: '',
      ct2: '',
      ct3: '',
      excluded: false,
    }));
  });
  const [sampleDilutionInputs, setSampleDilutionInputs] = useState([
    { id: 1, name: 'Sample 1', estimatedTiterVgMl: '' },
  ]);

  function updateSample(id, field, value) {
    setSamples((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)));
  }

  function toggleExcludeSample(id) {
    setSamples((prev) => prev.map((s) => (s.id === id ? { ...s, excluded: !s.excluded } : s)));
  }

  function addSample() {
    setSamples((prev) => [...prev, { id: makeId(), name: '', dilutionFactor: '', ct1: '', ct2: '', ct3: '', excluded: false }]);
  }

  function removeSample(id) {
    setSamples((prev) => prev.filter((s) => s.id !== id));
  }

  // ANALYSIS MATH - SAMPLES
  const sampleResults = useMemo(() => {
    if (!regressionStats) return [];

    const { slope, intercept } = regressionStats;
    const ssMult = ssDnaCorrection ? 2 : 1;

    const results = samples.map((samp) => {
      const avg = averageCt(samp.ct1, samp.ct2, samp.ct3);
      if (avg === null) return { ...samp, avgCt: null, vgPerMl: null };

      const copiesPer2uL = Math.pow(10, (avg - intercept) / slope);
      const originalCopiesPer2uL = copiesPer2uL * toNumber(samp.dilutionFactor, 1);
      const correctedCopies = originalCopiesPer2uL * ssMult;
      const vgPerUl = correctedCopies / toNumber(setup.sampleVol, 2);
      const vgPerMl = vgPerUl * 1000;

      return {
        ...samp,
        avgCt: avg,
        copiesPer2uL,
        vgPerMl,
      };
    });

    // Grouping
    const grouped = {};
    results.forEach((res) => {
      if (!grouped[res.name]) grouped[res.name] = { rows: [], sum: 0, count: 0 };
      grouped[res.name].rows.push(res);
      if (!res.excluded && res.vgPerMl !== null) {
        grouped[res.name].sum += res.vgPerMl;
        grouped[res.name].count += 1;
      }
    });

    return Object.values(grouped).map((group) => ({
      ...group,
      avgVgPerMl: group.count > 0 ? group.sum / group.count : null,
    }));
  }, [samples, regressionStats, ssDnaCorrection]);

  // UI HELPERS
  function copySetupTable() {
    const text = [
      'Component\tVolume per rxn (µL)\tTotal Mix (µL)',
      `2x Master Mix\t${setup.masterMixVol}\t${setupMath.mmTotal.toFixed(2)}`,
      `20x Assay\t${setup.assayVol}\t${setupMath.assayTotal.toFixed(2)}`,
      `Water\t${setupMath.waterVol.toFixed(2)}\t${setupMath.waterTotal.toFixed(2)}`,
      `Sample\t${setup.sampleVol}\t--`,
      `Total\t${setup.reactionVol}\t--`
    ].join('\n');
    window.navigator.clipboard?.writeText(text);
  }

  function handlePrintSetup() {
    const printWindow = window.open('', '_blank');
    const date = new Date().toLocaleString();
    const html = `<!DOCTYPE html><html><head><title>AAV qPCR Setup — ${date}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 32px; color: #111; font-size: 13px; }
    h1 { font-size: 20px; margin-bottom: 4px; }
    h2 { font-size: 15px; margin: 24px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
    p { margin: 4px 0; color: #444; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th { background: #f3f4f6; text-align: left; padding: 6px 8px; font-size: 12px; border: 1px solid #e5e7eb; }
    td { padding: 6px 8px; border: 1px solid #e5e7eb; font-size: 12px; }
    .meta { display: flex; gap: 24px; margin: 12px 0; flex-wrap: wrap; }
    .meta div { background: #f9fafb; padding: 8px 12px; border-radius: 4px; border: 1px solid #e5e7eb; }
    .meta label { font-size: 11px; color: #6b7280; display: block; }
    .meta strong { font-size: 14px; }
    @media print { body { padding: 16px; } }
  </style></head><body>
    <h1>BenchMind — AAV qPCR Setup</h1>
    <p>${date}</p>
    <h2>Reaction Parameters</h2>
    <div class="meta">
      <div><label>Reaction Vol</label><strong>${setup.reactionVol} µL</strong></div>
      <div><label>Master Mix</label><strong>${setup.masterMixVol} µL</strong></div>
      <div><label>Assay Vol</label><strong>${setup.assayVol} µL</strong></div>
      <div><label>Sample Vol</label><strong>${setup.sampleVol} µL</strong></div>
      <div><label>Water</label><strong>${setupMath.waterVol.toFixed(2)} µL</strong></div>
      <div><label>Total Reactions</label><strong>${setupMath.totalReactions}</strong></div>
      <div><label>Preparing for</label><strong>${setupMath.scale.toFixed(1)} reactions</strong></div>
    </div>
    <h2>Master Mix Table</h2>
    <table>
      <thead><tr><th>Component</th><th>Per rxn (µL)</th><th>Total Mix (µL)</th></tr></thead>
      <tbody>
        <tr><td>2x Master Mix</td><td>${setup.masterMixVol}</td><td>${setupMath.mmTotal.toFixed(2)}</td></tr>
        <tr><td>20x Assay</td><td>${setup.assayVol}</td><td>${setupMath.assayTotal.toFixed(2)}</td></tr>
        <tr><td>Water</td><td>${setupMath.waterVol.toFixed(2)}</td><td>${setupMath.waterTotal.toFixed(2)}</td></tr>
      </tbody>
    </table>
    <p style="margin-top:32px;font-size:11px;color:#9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
  </body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  function handlePrintAnalysis() {
    const printWindow = window.open('', '_blank');
    const date = new Date().toLocaleString();
    const statsHtml = regressionStats ? `
    <div class="meta">
      <div><label>Slope</label><strong>${regressionStats.slope.toFixed(3)}</strong></div>
      <div><label>Intercept</label><strong>${regressionStats.intercept.toFixed(3)}</strong></div>
      <div><label>R²</label><strong>${regressionStats.rSquared.toFixed(4)}</strong></div>
      <div><label>PCR Efficiency</label><strong>${regressionStats.efficiency.toFixed(1)}%</strong></div>
    </div>` : '<p>No regression data available.</p>';
    const resultsHtml = sampleResults.map(res => `
    <tr>
      <td>${res.rows[0].name}</td>
      <td>${res.count} of ${res.rows.length}</td>
      <td>${res.avgVgPerMl !== null ? res.avgVgPerMl.toExponential(2) : '--'}</td>
    </tr>
  `).join('');
    const html = `<!DOCTYPE html><html><head><title>AAV qPCR Analysis — ${date}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 32px; color: #111; font-size: 13px; }
    h1 { font-size: 20px; margin-bottom: 4px; }
    h2 { font-size: 15px; margin: 24px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
    p { margin: 4px 0; color: #444; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th { background: #f3f4f6; text-align: left; padding: 6px 8px; font-size: 12px; border: 1px solid #e5e7eb; }
    td { padding: 6px 8px; border: 1px solid #e5e7eb; font-size: 12px; }
    .meta { display: flex; gap: 24px; margin: 12px 0; flex-wrap: wrap; }
    .meta div { background: #f9fafb; padding: 8px 12px; border-radius: 4px; border: 1px solid #e5e7eb; }
    .meta label { font-size: 11px; color: #6b7280; display: block; }
    .meta strong { font-size: 14px; }
    @media print { body { padding: 16px; } }
  </style></head><body>
    <h1>BenchMind — AAV qPCR Analysis</h1>
    <p>${date}</p>
    <h2>Standard Curve</h2>
    ${statsHtml}
    <h2>Sample Results</h2>
    <table>
      <thead><tr><th>Sample</th><th>Dilutions</th><th>Average vg/mL</th></tr></thead>
      <tbody>${resultsHtml}</tbody>
    </table>
    <p style="margin-top:32px;font-size:11px;color:#9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
  </body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  function handlePrintAll() {
    const printWindow = window.open('', '_blank');
    const date = new Date().toLocaleString();

    const stdRows = protocol === 'shtrahman' ? `
      <tr><td>S1</td><td>1×10¹⁰</td><td>10 µL DNA + 89.35 µL H₂O</td></tr>
      <tr><td>S2</td><td>1×10⁹</td><td>10 µL S1 + 90 µL H₂O</td></tr>
      <tr><td>S3</td><td>1×10⁸</td><td>10 µL S2 + 90 µL H₂O</td></tr>
      <tr><td>S4</td><td>1×10⁷</td><td>10 µL S3 + 90 µL H₂O</td></tr>
    ` : `
      <tr><td>Std 1</td><td>2×10⁸</td><td>10 µL stock + 90 µL H₂O</td></tr>
      <tr><td>Std 2</td><td>2×10⁷</td><td>10 µL Std1 + 90 µL H₂O</td></tr>
      <tr><td>Std 3</td><td>2×10⁶</td><td>10 µL Std2 + 90 µL H₂O</td></tr>
      <tr><td>Std 4</td><td>2×10⁵</td><td>10 µL Std3 + 90 µL H₂O</td></tr>
      <tr><td>Std 5</td><td>2×10⁴</td><td>10 µL Std4 + 90 µL H₂O</td></tr>
      <tr><td>Std 6</td><td>2×10³</td><td>10 µL Std5 + 90 µL H₂O</td></tr>
    `;

    const dnaseRows = protocol === 'shtrahman' ? `
      <tr><td>AAV sample</td><td>2 µL</td></tr>
      <tr><td>10× DNase buffer</td><td>1 µL</td></tr>
      <tr><td>DNase I (1 U/µL)</td><td>1 µL</td></tr>
      <tr><td>Nuclease-free H₂O</td><td>6 µL</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>10 µL</strong></td></tr>
    ` : `
      <tr><td>AAV sample</td><td>5 µL</td></tr>
      <tr><td>Nuclease-free H₂O</td><td>39 µL</td></tr>
      <tr><td>10× DNase buffer</td><td>5 µL</td></tr>
      <tr><td>DNase</td><td>1 µL</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>50 µL</strong></td></tr>
    `;

    const statsHtml = regressionStats ? `
      <div class="meta">
        <div><label>Slope</label><strong>${regressionStats.slope.toFixed(3)}</strong></div>
        <div><label>Intercept</label><strong>${regressionStats.intercept.toFixed(3)}</strong></div>
        <div><label>R²</label><strong>${regressionStats.rSquared.toFixed(4)}</strong></div>
        <div><label>PCR Efficiency</label><strong>${regressionStats.efficiency.toFixed(1)}%</strong></div>
      </div>
      <p><strong>QC:</strong> R² ${regressionStats.rSquared >= 0.99 ? '✅' : '⚠️'} | Efficiency ${regressionStats.efficiency >= 90 && regressionStats.efficiency <= 110 ? '✅' : '⚠️'} | Slope ~3.3 ${Math.abs(Math.abs(regressionStats.slope) - 3.322) <= 0.3 ? '✅' : '⚠️'}</p>
    ` : '<p>No regression data.</p>';

    const resultsHtml = sampleResults.map(res => `
      <tr>
        <td>${res.rows[0].name}</td>
        <td>${res.count} of ${res.rows.length}</td>
        <td><strong>${res.avgVgPerMl !== null ? res.avgVgPerMl.toExponential(2) : '--'}</strong></td>
      </tr>
    `).join('');

    const html = `<!DOCTYPE html><html><head><title>AAV Titration by qPCR — ${date}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 32px; color: #111; font-size: 13px; }
      h1 { font-size: 20px; margin-bottom: 4px; }
      h2 { font-size: 15px; margin: 24px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
      p { margin: 4px 0; color: #444; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; }
      th { background: #f3f4f6; text-align: left; padding: 6px 8px; font-size: 12px; border: 1px solid #e5e7eb; }
      td { padding: 6px 8px; border: 1px solid #e5e7eb; font-size: 12px; }
      .meta { display: flex; gap: 24px; margin: 12px 0; flex-wrap: wrap; }
      .meta div { background: #f9fafb; padding: 8px 12px; border-radius: 4px; border: 1px solid #e5e7eb; }
      .meta label { font-size: 11px; color: #6b7280; display: block; }
      .meta strong { font-size: 14px; }
      .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
      @media print { body { padding: 16px; } }
    </style></head><body>
      <h1>BenchMind — AAV Titration by qPCR</h1>
      <p>${date} · Protocol: <strong>${protocol === 'shtrahman' ? 'Shtrahman Lab' : 'Addgene'}</strong></p>

      <h2>1. Standard Preparation</h2>
      <table>
        <thead><tr><th>Standard</th><th>Copies (in 2µL)</th><th>Preparation</th></tr></thead>
        <tbody>${stdRows}</tbody>
      </table>

      <h2>2. DNase Treatment</h2>
      <table>
        <thead><tr><th>Reagent</th><th>Volume</th></tr></thead>
        <tbody>${dnaseRows}</tbody>
      </table>
      ${protocol === 'shtrahman' ? '<p>37°C 30min → +1µL 50mM EDTA → 65°C 10min · Then alkaline digestion: 98°C 8min → neutralize → 200µL total (100× dilution)</p>' : '<p>Gently mix · 37°C 30min · Transfer to ice</p>'}

      <h2>3. Setup</h2>
      <div class="meta">
        <div><label>Reaction Vol</label><strong>${setup.reactionVol} µL</strong></div>
        <div><label>Sample Vol</label><strong>${setup.sampleVol} µL</strong></div>
        <div><label>Master Mix</label><strong>${setup.masterMixVol} µL</strong></div>
        <div><label>Total Reactions</label><strong>${setupMath.totalReactions}</strong></div>
      </div>

      <h2>4. Standard Curve & QC</h2>
      ${statsHtml}

      <h2>5. Sample Results</h2>
      <table>
        <thead><tr><th>Sample</th><th>Dilutions used</th><th>Average vg/mL</th></tr></thead>
        <tbody>${resultsHtml}</tbody>
      </table>

      <p style="margin-top:32px;font-size:11px;color:#9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
    </body></html>`;

    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  function copyResults() {
    const lines = ['Sample\tDilution\tAvg Ct\tvg/mL\tExcluded?'];
    sampleResults.forEach(group => {
      group.rows.forEach(r => {
        lines.push(`${r.name}\t${r.dilutionFactor}\t${r.avgCt !== null ? r.avgCt.toFixed(2) : '--'}\t${r.vgPerMl !== null ? r.vgPerMl.toExponential(2) : '--'}\t${r.excluded ? 'Yes' : 'No'}`);
      });
      if (group.avgVgPerMl !== null) {
        lines.push(`${group.rows[0].name} (Average)\t--\t--\t${group.avgVgPerMl.toExponential(2)}\t--`);
      }
    });
    window.navigator.clipboard?.writeText(lines.join('\n'));
  }

  const handleSaveToDrive = async (folder) => {
    if (!googleToken) return;
    setSavingToDrive(true);
    setFolderPickerOpen(false);
    try {
      const timestamp = new Date().toISOString().replace(/T/, '_').substring(0, 19).replace(/:/g, '-');
      const runName = `AAV_qPCR_${timestamp}`;

      const summaryRows = [
        ['AAV qPCR Calculator Run Export', ''],
        ['Date/Time', new Date().toLocaleString()],
        ['Protocol', protocol === 'shtrahman' ? 'Shtrahman Lab' : 'Addgene'],
        ['ssDNA Correction (x2)', ssDnaCorrection ? 'Yes' : 'No'],
        ['', ''],
        ['SETUP PARAMETERS', ''],
        ['Plasmid Name', stdPrep.plasmidName || ''],
        ['Plasmid Size (bp)', stdPrep.plasmidSizeBp || ''],
        ['Nanodrop concentration (ng/µL)', stdPrep.nanodropNgUl || ''],
        ['Target copies for S1', protocol === 'shtrahman' ? stdPrep.targetCopies : 'N/A'],
        ['Stock volume (µL)', protocol === 'shtrahman' ? stdPrep.targetVolumeUl : 'N/A'],
        ['Reaction Vol (µL)', setup.reactionVol || ''],
        ['2x Master Mix (µL)', setup.masterMixVol || ''],
        ['20x Assay (µL)', setup.assayVol || ''],
        ['Sample Vol (µL)', setup.sampleVol || ''],
        ['Water Vol (µL)', setupMath.waterVol.toFixed(2)],
        ['Safety Factor', setup.safetyFactor || ''],
        ['Total Reactions', setupMath.totalReactions],
        ['Scale (Reactions prepared)', setupMath.scale.toFixed(1)],
        ['', ''],
        ['REGRESSION STATISTICS', ''],
        ['Slope', regressionStats ? regressionStats.slope.toFixed(3) : 'N/A'],
        ['Intercept', regressionStats ? regressionStats.intercept.toFixed(3) : 'N/A'],
        ['R²', regressionStats ? regressionStats.rSquared.toFixed(4) : 'N/A'],
        ['PCR Efficiency (%)', regressionStats ? `${regressionStats.efficiency.toFixed(1)}%` : 'N/A'],
        ['QC Check: R² ≥ 0.99', regressionStats ? (regressionStats.rSquared >= 0.99 ? 'PASS' : 'FAIL') : 'N/A'],
        ['QC Check: Efficiency 90–110%', regressionStats ? (regressionStats.efficiency >= 90 && regressionStats.efficiency <= 110 ? 'PASS' : 'FAIL') : 'N/A'],
        ['QC Check: Slope ~3.3', regressionStats ? (Math.abs(Math.abs(regressionStats.slope) - 3.322) <= 0.3 ? 'PASS' : 'FAIL') : 'N/A'],
        ['', ''],
        ['AVERAGED RESULTS', ''],
        ['Sample Name', 'Dilutions Analyzed', 'Average vg/mL']
      ];

      sampleResults.forEach(res => {
        summaryRows.push([
          res.rows[0].name || '',
          `${res.count} of ${res.rows.length}`,
          res.avgVgPerMl !== null ? res.avgVgPerMl.toExponential(2) : '--'
        ]);
      });

      const { spreadsheetId } = await createSpreadsheet(googleToken, runName, folder.id);

      await writeSheetData(googleToken, spreadsheetId, 'Summary', ['Field', 'Value'], summaryRows);

      const standardsHeaders = ['Standard Copies', 'Ct 1', 'Ct 2', 'Ct 3', 'Average Ct', 'Excluded?'];
      const standardsRows = standards.map(std => {
        const avg = averageCt(std.ct1, std.ct2, std.ct3);
        return [
          Number(std.copies) > 0 ? Number(std.copies).toExponential(0) : std.copies,
          std.ct1 || '',
          std.ct2 || '',
          std.ct3 || '',
          avg !== null ? avg.toFixed(2) : '--',
          std.excluded ? 'Yes' : 'No'
        ];
      });
      await addSheetAndWrite(googleToken, spreadsheetId, 'Standards', [standardsHeaders, ...standardsRows]);

      const samplesHeaders = ['Sample Name', 'Dilution Factor', 'Ct 1', 'Ct 2', 'Ct 3', 'Average Ct', 'vg/mL', 'Excluded?'];
      const samplesRows = samples.map(samp => {
        const avg = averageCt(samp.ct1, samp.ct2, samp.ct3);
        let vgPerMlDisplay = '--';
        if (regressionStats && avg !== null) {
          const copiesPer2uL = Math.pow(10, (avg - regressionStats.intercept) / regressionStats.slope);
          const original = copiesPer2uL * toNumber(samp.dilutionFactor, 1);
          const corrected = original * (ssDnaCorrection ? 2 : 1);
          const vgPerMl = (corrected / toNumber(setup.sampleVol, 2)) * 1000;
          vgPerMlDisplay = vgPerMl.toExponential(2);
        }
        return [
          samp.name || '',
          samp.dilutionFactor || '',
          samp.ct1 || '',
          samp.ct2 || '',
          samp.ct3 || '',
          avg !== null ? avg.toFixed(2) : '--',
          vgPerMlDisplay,
          samp.excluded ? 'Yes' : 'No'
        ];
      });
      await addSheetAndWrite(googleToken, spreadsheetId, 'Samples', [samplesHeaders, ...samplesRows]);

      setDriveMessage('✅ Saved to Drive!');
      localStorage.setItem('benchmind_last_drive_sync', new Date().toISOString());
      setTimeout(() => setDriveMessage(''), 3000);
    } catch (err) {
      console.error(err);
      setDriveMessage('❌ Error saving to Drive');
      setTimeout(() => setDriveMessage(''), 3000);
    }
    setSavingToDrive(false);
  };

  // CHART DATA
  const chartData = useMemo(() => {
    if (!regressionStats) return [];

    // Get all standard points mapped properly
    const data = standards
      .map(s => {
        const y = averageCt(s.ct1, s.ct2, s.ct3);
        if (y === null || Number(s.copies) <= 0) return null;
        return {
          copies: Number(s.copies),
          logCopies: Math.log10(Number(s.copies)),
          avgCt: y,
          excluded: s.excluded
        };
      })
      .filter(Boolean);

    // Sort by logCopies to draw the line correctly
    data.sort((a, b) => a.logCopies - b.logCopies);

    // Calculate the fitted line points
    return data.map(d => ({
      ...d,
      fittedY: regressionStats.slope * d.logCopies + regressionStats.intercept
    }));
  }, [standards, regressionStats]);

  return (
    <article className="panel panel-feature" style={{ maxWidth: '1000px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginBottom: '8px' }}>
        <button
          type="button"
          onClick={() => historyRef.current?.toggleHistory?.()}
          aria-label="Recent runs"
          title="Recent runs"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '32px',
            height: '32px',
            borderRadius: '999px',
            border: '1px solid var(--color-border)',
            background: 'var(--color-surface)',
            color: 'var(--color-text-muted)',
            cursor: 'pointer',
          }}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M12 7.5v4.8l3 1.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button type="button" className="toolbar-button" onClick={() => { historyRef.current?.openSaveModal?.(); setHistoryRunToken((v) => v + 1); }}>
          Save run
        </button>
        {googleToken ? (
          <button
            type="button"
            className="toolbar-button"
            onClick={() => setFolderPickerOpen(true)}
            disabled={savingToDrive}
          >
            {savingToDrive ? 'Saving...' : '📊 Save to Drive'}
          </button>
        ) : (
          <button
            type="button"
            className="toolbar-button"
            onClick={connectGoogle}
          >
            🔌 Connect Drive to Save
          </button>
        )}
        <button type="button" className="toolbar-button" onClick={handlePrintAll}>
          Print All
        </button>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px', padding: '10px 16px', background: 'var(--color-surface)', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-text-muted)' }}>PROTOCOL:</span>
        <button
          type="button"
          onClick={() => setProtocol('shtrahman')}
          style={{ padding: '4px 14px', borderRadius: '999px', border: '1px solid var(--color-border)', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', background: protocol === 'shtrahman' ? 'var(--color-primary)' : 'var(--color-surface)', color: protocol === 'shtrahman' ? '#fff' : 'var(--color-text-muted)' }}
        >
          Shtrahman Lab
        </button>
        <button
          type="button"
          onClick={() => setProtocol('addgene')}
          style={{ padding: '4px 14px', borderRadius: '999px', border: '1px solid var(--color-border)', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', background: protocol === 'addgene' ? 'var(--color-primary)' : 'var(--color-surface)', color: protocol === 'addgene' ? '#fff' : 'var(--color-text-muted)' }}
        >
          Addgene
        </button>
        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginLeft: '8px' }}>
          {protocol === 'shtrahman' ? 'NEBioCalculator standard prep · 2µL sample · alkaline digestion · 4-point curve' : 'Formula-based standard prep · 5µL sample · no alkaline digestion · 6-point curve'}
        </span>
      </div>

      <div className="lab-subnav" role="tablist" style={{ marginBottom: '24px' }}>
        <button
          type="button"
          className={activeTab === 'standard-prep' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveTab('standard-prep')}
        >
          Standard Prep
        </button>
        <button
          type="button"
          className={activeTab === 'dnase' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveTab('dnase')}
        >
          DNase Treatment
        </button>
        <button
          type="button"
          className={activeTab === 'dilutions' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveTab('dilutions')}
        >
          Dilutions
        </button>
        <button
          type="button"
          className={activeTab === 'setup' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveTab('setup')}
        >
          Setup
        </button>
        <button
          type="button"
          className={activeTab === 'analysis' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveTab('analysis')}
        >
          Analysis
        </button>
      </div>

      {activeTab === 'standard-prep' && (
        <section className="subsection">
          <div className="subsection-header">
            <h3>Standard Preparation</h3>
            <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
              {protocol === 'shtrahman'
                ? 'Calculate how much linearized plasmid to use for your standard stock using NEBioCalculator output.'
                : 'Calculate dilution of plasmid stock to reach 2×10⁹ molecules/µL using molecular weight formula.'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '32px', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 300px' }}>
              <div className="calc-grid">
                <label className="calc-field">
                  <span className="calc-field-label">Plasmid name</span>
                  <input className="calc-input" type="text" value={stdPrep.plasmidName}
                    onChange={e => setStdPrep(p => ({ ...p, plasmidName: e.target.value }))}
                    placeholder="e.g. dBC-ITR" />
                </label>
                <label className="calc-field">
                  <span className="calc-field-label">Plasmid size (bp)</span>
                  <input className="calc-input" type="number" step="any" value={stdPrep.plasmidSizeBp}
                    onChange={e => setStdPrep(p => ({ ...p, plasmidSizeBp: e.target.value }))}
                    placeholder={protocol === 'shtrahman' ? 'e.g. 2825' : 'e.g. 6208'} />
                </label>
                <label className="calc-field">
                  <span className="calc-field-label">Nanodrop concentration (ng/µL)</span>
                  <input className="calc-input" type="number" step="any" value={stdPrep.nanodropNgUl}
                    onChange={e => setStdPrep(p => ({ ...p, nanodropNgUl: e.target.value }))}
                    placeholder={protocol === 'shtrahman' ? 'e.g. 135.7' : 'e.g. 1070'} />
                </label>
                {protocol === 'shtrahman' && (
                  <>
                    <label className="calc-field">
                      <span className="calc-field-label">Target copies for S1</span>
                      <input className="calc-input" type="text" value={stdPrep.targetCopies}
                        onChange={e => setStdPrep(p => ({ ...p, targetCopies: e.target.value }))}
                        placeholder="e.g. 1e10" />
                    </label>
                    <label className="calc-field">
                      <span className="calc-field-label">Stock volume (µL)</span>
                      <input className="calc-input" type="number" step="any" value={stdPrep.targetVolumeUl}
                        onChange={e => setStdPrep(p => ({ ...p, targetVolumeUl: e.target.value }))}
                        placeholder="100" />
                    </label>
                  </>
                )}
              </div>
            </div>

            <div style={{ flex: '1 1 300px' }}>
              {(() => {
                const bp = parseFloat(stdPrep.plasmidSizeBp);
                const ngUl = parseFloat(stdPrep.nanodropNgUl);
                const volUl = parseFloat(stdPrep.targetVolumeUl) || 100;

                if (protocol === 'shtrahman') {
                  const targetCopies = parseFloat(stdPrep.targetCopies) || 1e10;
                  if (!bp || !ngUl) return <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Enter plasmid size and concentration to calculate.</div>;
                  const mw = bp * 650;
                  const molesPerUl = (ngUl * 1e-9) / (mw);
                  const moleculesPerUl = molesPerUl * 6.022e23;
                  const ulDnaNeeded = (targetCopies * volUl) / (moleculesPerUl);
                  const ulWaterNeeded = volUl - ulDnaNeeded;

                  const dilutionTable = [
                    { std: 'S1', copies: targetCopies, dnaVol: 10, waterVol: 90, note: 'to make S2' },
                    { std: 'S2', copies: targetCopies / 10, dnaVol: 10, waterVol: 90, note: 'to make S3' },
                    { std: 'S3', copies: targetCopies / 100, dnaVol: 10, waterVol: 90, note: 'to make S4' },
                    { std: 'S4', copies: targetCopies / 1000, dnaVol: null, waterVol: null, note: '' },
                  ];

                  return (
                    <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
                      <h4 style={{ color: 'var(--color-primary)', fontSize: '0.9rem', marginBottom: '12px' }}>Calculated Results</h4>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>Molecules/µL in stock</span><div style={{ fontWeight: 700 }}>{moleculesPerUl.toExponential(2)}</div></div>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>µL DNA needed for S1 stock</span><div style={{ fontWeight: 700 }}>{ulDnaNeeded.toFixed(3)} µL</div></div>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>µL water to add</span><div style={{ fontWeight: 700 }}>{ulWaterNeeded.toFixed(3)} µL</div></div>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>Final stock volume</span><div style={{ fontWeight: 700 }}>{volUl} µL</div></div>
                      </div>
                      <h4 style={{ color: 'var(--color-primary)', fontSize: '0.9rem', marginBottom: '8px' }}>Serial Dilution Table (store at −80°C)</h4>
                      <table className="calc-table">
                        <thead><tr><th>Std</th><th>Copies (in 2µL)</th><th>DNA vol (µL)</th><th>H₂O vol (µL)</th><th>Note</th></tr></thead>
                        <tbody>
                          {dilutionTable.map(row => (
                            <tr key={row.std}>
                              <td><strong>{row.std}</strong></td>
                              <td>{row.copies.toExponential(2)}</td>
                              <td>{row.dnaVol ?? '—'}</td>
                              <td>{row.waterVol ?? '—'}</td>
                              <td style={{ color: 'var(--color-text-muted)', fontSize: '0.8rem' }}>{row.note}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '8px' }}>Use ultra-pure/nuclease-free water. Store in DNA LoBind tubes at −80°C.</p>
                    </div>
                  );
                } else {
                  if (!bp || !ngUl) return <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Enter plasmid size and concentration to calculate.</div>;
                  const mw = bp * 650;
                  const molesPerUl = (ngUl * 1e-9) / mw;
                  const moleculesPerUl = molesPerUl * 6.022e23;
                  const targetStock = 2e9;
                  const dilutionFactor = moleculesPerUl / targetStock;
                  const ulIn100 = 100 / dilutionFactor;
                  const ulWater = 100 - ulIn100;

                  const dilutionTable = [
                    { vol: '10 of 2×10⁹ stock', water: 90, result: '2×10⁸' },
                    { vol: '10 of 2×10⁸', water: 90, result: '2×10⁷' },
                    { vol: '10 of 2×10⁷', water: 90, result: '2×10⁶' },
                    { vol: '10 of 2×10⁶', water: 90, result: '2×10⁵' },
                    { vol: '10 of 2×10⁵', water: 90, result: '2×10⁴' },
                    { vol: '10 of 2×10⁴', water: 90, result: '2×10³' },
                  ];

                  return (
                    <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
                      <h4 style={{ color: 'var(--color-primary)', fontSize: '0.9rem', marginBottom: '12px' }}>Calculated Results</h4>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>Molecules/µL in stock</span><div style={{ fontWeight: 700 }}>{moleculesPerUl.toExponential(2)}</div></div>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>Dilution factor to 2×10⁹</span><div style={{ fontWeight: 700 }}>{dilutionFactor.toFixed(1)}×</div></div>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>µL stock into 100µL</span><div style={{ fontWeight: 700 }}>{ulIn100.toFixed(2)} µL</div></div>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>µL water to add</span><div style={{ fontWeight: 700 }}>{ulWater.toFixed(2)} µL</div></div>
                      </div>
                      <h4 style={{ color: 'var(--color-primary)', fontSize: '0.9rem', marginBottom: '8px' }}>6-Point Serial Dilution Table</h4>
                      <table className="calc-table">
                        <thead><tr><th>Volume of prev. dilution (µL)</th><th>H₂O (µL)</th><th>Molecules/µL</th></tr></thead>
                        <tbody>
                          {dilutionTable.map((row, i) => (
                            <tr key={i}><td>{row.vol}</td><td>{row.water}</td><td>{row.result}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }
              })()}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'dnase' && (
        <section className="subsection">
          <div className="subsection-header">
            <h3>DNase Treatment</h3>
            <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
              Eliminates contaminating plasmid DNA. Do NOT treat your plasmid standards with DNase.
            </p>
          </div>

          {protocol === 'shtrahman' ? (
            <div style={{ display: 'flex', gap: '32px', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 300px' }}>
                <h4 style={{ color: 'var(--color-primary)', fontSize: '0.9rem', marginBottom: '12px' }}>Step 1 — DNase Reaction (per sample)</h4>
                <table className="calc-table">
                  <thead><tr><th>Reagent</th><th>Volume (µL)</th></tr></thead>
                  <tbody>
                    <tr><td>AAV sample</td><td>2</td></tr>
                    <tr><td>10× DNase buffer</td><td>1</td></tr>
                    <tr><td>DNase I (1 U/µL)</td><td>1</td></tr>
                    <tr><td>Nuclease-free H₂O</td><td>6</td></tr>
                    <tr style={{ fontWeight: 700 }}><td>Total</td><td>10</td></tr>
                  </tbody>
                </table>
                <div style={{ marginTop: '12px', padding: '10px 14px', background: 'var(--color-primary-light)', borderRadius: '8px', fontSize: '0.82rem' }}>
                  <div>① Incubate <strong>37°C, 30 min</strong></div>
                  <div style={{ marginTop: '4px' }}>② Add <strong>1 µL 50mM EDTA</strong>, incubate <strong>65°C, 10 min</strong> to inactivate</div>
                </div>
              </div>

              <div style={{ flex: '1 1 300px' }}>
                <h4 style={{ color: 'var(--color-primary)', fontSize: '0.9rem', marginBottom: '12px' }}>Step 2 — Alkaline Digestion</h4>
                <table className="calc-table">
                  <thead><tr><th>Step</th><th>Action</th></tr></thead>
                  <tbody>
                    <tr><td>a</td><td>Add <strong>10 µL</strong> DNase-treated sample to <strong>90 µL</strong> AAV alkaline digestion buffer. Mix well.</td></tr>
                    <tr><td>b</td><td>Incubate <strong>98°C, 8 min</strong></td></tr>
                    <tr><td>c</td><td>Move to ice</td></tr>
                    <tr><td>d</td><td>Add <strong>90 µL</strong> AAV neutralization buffer. Mix well.</td></tr>
                    <tr><td>e</td><td>Add <strong>10 µL H₂O</strong> → total = <strong>200 µL</strong></td></tr>
                  </tbody>
                </table>
                <div style={{ marginTop: '12px', padding: '10px 14px', background: '#fef3c7', borderRadius: '8px', fontSize: '0.82rem', color: '#92400e' }}>
                  ⚠️ Final volume = 200 µL from original 2 µL sample = <strong>100× dilution</strong>. This is your D0 for the dilution series.
                </div>
              </div>
            </div>
          ) : (
            <div style={{ flex: '1 1 300px' }}>
              <h4 style={{ color: 'var(--color-primary)', fontSize: '0.9rem', marginBottom: '12px' }}>DNase Reaction (per sample)</h4>
              <table className="calc-table">
                <thead><tr><th>Reagent</th><th>Volume (µL)</th></tr></thead>
                <tbody>
                  <tr><td>AAV sample</td><td>5</td></tr>
                  <tr><td>Nuclease-free H₂O</td><td>39</td></tr>
                  <tr><td>10× DNase buffer</td><td>5</td></tr>
                  <tr><td>RNase-free DNase</td><td>1</td></tr>
                  <tr style={{ fontWeight: 700 }}><td>Total</td><td>50</td></tr>
                </tbody>
              </table>
              <div style={{ marginTop: '12px', padding: '10px 14px', background: 'var(--color-primary-light)', borderRadius: '8px', fontSize: '0.82rem' }}>
                <div>① Gently mix (do not vortex)</div>
                <div style={{ marginTop: '4px' }}>② Incubate <strong>37°C, 30 min</strong></div>
                <div style={{ marginTop: '4px' }}>③ Transfer to ice</div>
              </div>
              <div style={{ marginTop: '10px', padding: '10px 14px', background: '#fef3c7', borderRadius: '8px', fontSize: '0.82rem', color: '#92400e' }}>
                ⚠️ Do NOT treat plasmid standards with DNase.
              </div>
            </div>
          )}
        </section>
      )}

      {activeTab === 'dilutions' && (
        <section className="subsection">
          <div className="subsection-header">
            <h3>Sample Dilution Series</h3>
            <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
              {protocol === 'shtrahman'
                ? 'Starting from 100× (post-alkaline digestion), make 7 additional 10-fold dilutions. Use 3 dilutions for qPCR.'
                : 'Make 8 dilutions with mixed factors. Dilutions 3–6 are typically loaded on plate.'}
            </p>
          </div>

          <div style={{ marginBottom: '20px' }}>
            {sampleDilutionInputs.map((samp, idx) => (
              <div key={samp.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                <input className="calc-input" type="text" value={samp.name}
                  onChange={e => setSampleDilutionInputs(prev => prev.map(s => s.id === samp.id ? { ...s, name: e.target.value } : s))}
                  placeholder={`Sample ${idx + 1}`} style={{ width: '140px' }} />
                <label style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>Est. titer (vg/mL):</label>
                <input className="calc-input" type="text" value={samp.estimatedTiterVgMl}
                  onChange={e => setSampleDilutionInputs(prev => prev.map(s => s.id === samp.id ? { ...s, estimatedTiterVgMl: e.target.value } : s))}
                  placeholder="e.g. 1e13" style={{ width: '120px' }} />
                {sampleDilutionInputs.length > 1 && (
                  <button type="button" onClick={() => setSampleDilutionInputs(prev => prev.filter(s => s.id !== samp.id))}
                    style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '1rem' }}>✕</button>
                )}
              </div>
            ))}
            <button type="button" className="toolbar-button" style={{ marginTop: '4px' }}
              onClick={() => setSampleDilutionInputs(prev => [...prev, { id: Date.now(), name: '', estimatedTiterVgMl: '' }])}>
              + Add Sample
            </button>
          </div>

          {sampleDilutionInputs.map(samp => {
            const titer = parseFloat(samp.estimatedTiterVgMl);

            if (protocol === 'shtrahman') {
              const baseConc = titer ? titer / 1000 : null;
              const rows = [
                { label: 'D0 (post-alkaline)', factor: 100, cumulative: 100 },
                { label: 'D1', factor: 10, cumulative: 1e3 },
                { label: 'D2', factor: 10, cumulative: 1e4 },
                { label: 'D3', factor: 10, cumulative: 1e5 },
                { label: 'D4', factor: 10, cumulative: 1e6 },
                { label: 'D5', factor: 10, cumulative: 1e7 },
                { label: 'D6', factor: 10, cumulative: 1e8 },
                { label: 'D7', factor: 10, cumulative: 1e9 },
              ];
              return (
                <div key={samp.id} style={{ marginBottom: '24px' }}>
                  <h4 style={{ color: 'var(--color-primary)', fontSize: '0.9rem', marginBottom: '8px' }}>{samp.name || 'Sample'}</h4>
                  <div style={{ overflowX: 'auto' }}>
                    <table className="calc-table">
                      <thead>
                        <tr>
                          <th>Dilution</th>
                          <th>Cumulative factor</th>
                          <th>Vol sample (µL)</th>
                          <th>Vol H₂O (µL)</th>
                          {baseConc ? <th>Est. copies/2µL</th> : null}
                          <th>Use for qPCR?</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, i) => {
                          const estCopies = baseConc ? (baseConc / row.cumulative) * 2 : null;
                          const inRange = estCopies ? estCopies >= 1e6 && estCopies <= 1e10 : false;
                          return (
                            <tr key={row.label} style={{ background: inRange ? '#f0fdf4' : undefined }}>
                              <td><strong>{row.label}</strong></td>
                              <td>{row.cumulative.toExponential(0)}×</td>
                              <td>{i === 0 ? '10 µL sample' : '10 µL prev'}</td>
                              <td>{i === 0 ? '90 µL buffer/neutralization' : '90 µL H₂O'}</td>
                              {baseConc ? <td style={{ fontWeight: inRange ? 700 : undefined, color: inRange ? '#059669' : undefined }}>{estCopies.toExponential(2)}</td> : null}
                              <td>{inRange ? '✅ In range' : ''}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            } else {
              const rows = [
                { label: 'Dil 1 (DNase step)', sVol: '5 µL AAV stock', wVol: '45 µL', factor: 10, cumulative: 10 },
                { label: 'Dil 2', sVol: '5 µL Dil 1', wVol: '95 µL', factor: 20, cumulative: 200 },
                { label: 'Dil 3', sVol: '20 µL Dil 2', wVol: '80 µL', factor: 5, cumulative: 1000 },
                { label: 'Dil 4', sVol: '20 µL Dil 3', wVol: '80 µL', factor: 5, cumulative: 5000 },
                { label: 'Dil 5', sVol: '20 µL Dil 4', wVol: '80 µL', factor: 5, cumulative: 25000 },
                { label: 'Dil 6', sVol: '20 µL Dil 5', wVol: '80 µL', factor: 5, cumulative: 125000 },
                { label: 'Dil 7', sVol: '20 µL Dil 6', wVol: '80 µL', factor: 5, cumulative: 625000 },
                { label: 'Dil 8', sVol: '20 µL Dil 7', wVol: '80 µL', factor: 5, cumulative: 3125000 },
              ];
              const baseConc = titer ? titer / 1000 : null;
              return (
                <div key={samp.id} style={{ marginBottom: '24px' }}>
                  <h4 style={{ color: 'var(--color-primary)', fontSize: '0.9rem', marginBottom: '8px' }}>{samp.name || 'Sample'}</h4>
                  <div style={{ overflowX: 'auto' }}>
                    <table className="calc-table">
                      <thead>
                        <tr>
                          <th>Dilution</th>
                          <th>Vol sample</th>
                          <th>Vol H₂O</th>
                          <th>Cumulative factor</th>
                          {baseConc ? <th>Est. vg/µL</th> : null}
                          <th>Recommended?</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, i) => {
                          const estVgUl = baseConc ? baseConc / row.cumulative : null;
                          const recommended = i >= 2 && i <= 5;
                          return (
                            <tr key={row.label} style={{ background: recommended ? '#f0fdf4' : undefined }}>
                              <td><strong>{row.label}</strong></td>
                              <td>{row.sVol}</td>
                              <td>{row.wVol}</td>
                              <td>{row.cumulative.toLocaleString()}×</td>
                              {baseConc ? <td style={{ fontWeight: recommended ? 700 : undefined, color: recommended ? '#059669' : undefined }}>{estVgUl.toExponential(2)}</td> : null}
                              <td>{recommended ? '✅ Load on plate' : ''}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '6px' }}>
                    Titer &lt;1×10¹² GC/mL → use Dil 3–6 · Titer &gt;3×10¹³ GC/mL → use Dil 5–8
                  </p>
                </div>
              );
            }
          })}
        </section>
      )}

      {activeTab === 'setup' && (
        <section className="subsection" style={{ display: 'flex', gap: '32px', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 300px' }}>
            <div className="subsection-header">
              <h3>Reaction Parameters</h3>
            </div>
            <div className="calc-grid">
              <label className="calc-field">
                <span className="calc-field-label">Reaction Vol (µL)</span>
                <input className="calc-input" type="number" step="any" value={setup.reactionVol} onChange={(e) => updateSetup('reactionVol', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">2x Master Mix (µL)</span>
                <input className="calc-input" type="number" step="any" value={setup.masterMixVol} onChange={(e) => updateSetup('masterMixVol', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">20x Assay (µL)</span>
                <input className="calc-input" type="number" step="any" value={setup.assayVol} onChange={(e) => updateSetup('assayVol', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Sample Vol (µL)</span>
                <input className="calc-input" type="number" step="any" value={setup.sampleVol} onChange={(e) => updateSetup('sampleVol', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Water (µL)</span>
                <input className="calc-input" type="text" value={setupMath.waterVol.toFixed(2)} readOnly style={{ background: 'var(--color-surface)' }} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Safety Factor</span>
                <input className="calc-input" type="number" step="0.1" value={setup.safetyFactor} onChange={(e) => updateSetup('safetyFactor', e.target.value)} />
              </label>
            </div>

            <div className="subsection-header" style={{ marginTop: '32px' }}>
              <h3>Plate Layout</h3>
            </div>
            <div className="calc-grid">
              <label className="calc-field">
                <span className="calc-field-label">Standards</span>
                <input className="calc-input" type="number" step="1" value={setup.standardsCount} onChange={(e) => updateSetup('standardsCount', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Std Reps</span>
                <input className="calc-input" type="number" step="1" value={setup.standardsReps} onChange={(e) => updateSetup('standardsReps', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Samples</span>
                <input className="calc-input" type="number" step="1" value={setup.samplesCount} onChange={(e) => updateSetup('samplesCount', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Dilutions / Sample</span>
                <input className="calc-input" type="number" step="1" value={setup.sampleDilutions} onChange={(e) => updateSetup('sampleDilutions', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Sample Reps</span>
                <input className="calc-input" type="number" step="1" value={setup.sampleReps} onChange={(e) => updateSetup('sampleReps', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">NTC Reps</span>
                <input className="calc-input" type="number" step="1" value={setup.ntcReps} onChange={(e) => updateSetup('ntcReps', e.target.value)} />
              </label>
            </div>
          </div>

          <div style={{ flex: '1 1 300px' }}>
            <div className="subsection-header">
              <h3>Master Mix Table</h3>
            </div>
            <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
              <p style={{ margin: '0 0 16px', fontSize: '0.9rem', fontWeight: 600 }}>
                Total Reactions: {setupMath.totalReactions} (Preparing for {setupMath.scale.toFixed(1)})
              </p>
              <table className="calc-table">
                <thead>
                  <tr>
                    <th>Component</th>
                    <th>Per rxn (µL)</th>
                    <th>Total Mix (µL)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>2x Master Mix</td>
                    <td>{setup.masterMixVol}</td>
                    <td><strong>{setupMath.mmTotal.toFixed(2)}</strong></td>
                  </tr>
                  <tr>
                    <td>20x Assay</td>
                    <td>{setup.assayVol}</td>
                    <td><strong>{setupMath.assayTotal.toFixed(2)}</strong></td>
                  </tr>
                  <tr>
                    <td>Water</td>
                    <td>{setupMath.waterVol.toFixed(2)}</td>
                    <td><strong>{setupMath.waterTotal.toFixed(2)}</strong></td>
                  </tr>
                </tbody>
              </table>
              <button type="button" className="toolbar-button" onClick={copySetupTable} style={{ marginTop: '16px' }}>
                Copy Table
              </button>
              <button type="button" className="toolbar-button" onClick={handlePrintSetup} style={{ marginTop: '16px' }}>
                Print Setup
              </button>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'analysis' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>

          <section className="subsection">
            <div className="subsection-header">
              <h3>Section 1: Standard Curve</h3>
            </div>
            <div style={{ display: 'flex', gap: '32px', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 400px', overflowX: 'auto' }}>
                <table className="calc-table" style={{ minWidth: '600px' }}>
                  <thead>
                    <tr>
                      <th style={{ width: '130px' }}>Copies</th>
                      <th style={{ width: '80px' }}>Ct 1</th>
                      <th style={{ width: '80px' }}>Ct 2</th>
                      <th style={{ width: '80px' }}>Ct 3</th>
                      <th style={{ width: '80px' }}>Avg Ct</th>
                      <th>Exclude</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {standards.map((std) => {
                      const avg = averageCt(std.ct1, std.ct2, std.ct3);
                      return (
                        <tr key={std.id} style={{ opacity: std.excluded ? 0.5 : 1 }}>
                          <td><input className="calc-input" type="number" step="any" value={Number(std.copies) > 0 ? Number(std.copies).toExponential(0) : std.copies} onChange={(e) => updateStandard(std.id, 'copies', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem', width: '120px' }} /></td>
                          <td><input className="calc-input" type="number" step="any" value={std.ct1} onChange={(e) => updateStandard(std.id, 'ct1', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem', width: '80px' }} /></td>
                          <td><input className="calc-input" type="number" step="any" value={std.ct2} onChange={(e) => updateStandard(std.id, 'ct2', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem', width: '80px' }} /></td>
                          <td><input className="calc-input" type="number" step="any" value={std.ct3} onChange={(e) => updateStandard(std.id, 'ct3', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem', width: '80px' }} /></td>
                          <td>{avg !== null ? avg.toFixed(2) : '--'}</td>
                          <td style={{ textAlign: 'center' }}><input type="checkbox" checked={std.excluded} onChange={() => toggleExcludeStandard(std.id)} /></td>
                          <td><button type="button" onClick={() => removeStandard(std.id)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}>✕</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <button type="button" className="toolbar-button" onClick={addStandard} style={{ marginTop: '12px' }}>
                  Add Standard
                </button>
              </div>

              <div style={{ flex: '1 1 350px' }}>
                {regressionStats ? (
                  <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid var(--color-border)', height: '100%' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '24px' }}>
                      <div>
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Slope</span>
                        <div style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{regressionStats.slope.toFixed(3)}</div>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Intercept</span>
                        <div style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{regressionStats.intercept.toFixed(3)}</div>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>R²</span>
                        <div style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{regressionStats.rSquared.toFixed(4)}</div>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>PCR Efficiency</span>
                        <div style={{ fontWeight: 'bold', fontSize: '1.1rem', color: regressionStats.efficiency >= 90 && regressionStats.efficiency <= 110 ? 'var(--color-green)' : 'var(--color-red)' }}>
                          {regressionStats.efficiency.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: '2px' }}>QC CHECKS</div>
                      {[
                        {
                          label: 'R² ≥ 0.99',
                          pass: regressionStats.rSquared >= 0.99,
                          value: regressionStats.rSquared.toFixed(4),
                        },
                        {
                          label: 'PCR efficiency 90–110%',
                          pass: regressionStats.efficiency >= 90 && regressionStats.efficiency <= 110,
                          value: `${regressionStats.efficiency.toFixed(1)}%`,
                        },
                        {
                          label: '~3.3 Ct per 10-fold dilution',
                          pass: Math.abs(Math.abs(regressionStats.slope) - 3.322) <= 0.3,
                          value: `slope ${regressionStats.slope.toFixed(3)}`,
                        },
                      ].map(qc => (
                        <div key={qc.label} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem' }}>
                          <span style={{ fontSize: '0.9rem' }}>{qc.pass ? '✅' : '⚠️'}</span>
                          <span style={{ color: qc.pass ? '#059669' : '#d97706', fontWeight: 600 }}>{qc.label}</span>
                          <span style={{ color: 'var(--color-text-muted)' }}>({qc.value})</span>
                        </div>
                      ))}
                    </div>

                    <div style={{ width: '100%', height: '200px' }}>
                      <ResponsiveContainer>
                        <ComposedChart data={chartData} margin={{ top: 10, right: 10, bottom: 20, left: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis
                            dataKey="logCopies"
                            type="number"
                            domain={['dataMin - 0.5', 'dataMax + 0.5']}
                            label={{ value: 'log10(Copies)', position: 'insideBottom', offset: -10, style: { fontSize: 12 } }}
                            tick={{ fontSize: 12 }}
                          />
                          <YAxis
                            dataKey="avgCt"
                            type="number"
                            domain={['auto', 'auto']}
                            label={{ value: 'Ct', angle: -90, position: 'insideLeft', style: { fontSize: 12 } }}
                            tick={{ fontSize: 12 }}
                          />
                          <Tooltip
                            formatter={(value, name) => [value.toFixed(2), name === 'avgCt' ? 'Ct' : name]}
                            labelFormatter={(label) => `log10: ${label.toFixed(2)}`}
                          />
                          <Scatter name="Excluded" data={chartData.filter(d => d.excluded)} fill="#ef4444" dataKey="avgCt" />
                          <Scatter name="Valid" data={chartData.filter(d => !d.excluded)} fill="var(--color-primary)" dataKey="avgCt" />
                          <Line type="linear" dataKey="fittedY" stroke="var(--color-primary)" strokeWidth={2} dot={false} activeDot={false} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid var(--color-border)', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)' }}>
                    Need at least 2 valid standards to calculate regression.
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="subsection">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div className="subsection-header" style={{ marginBottom: 0 }}>
                <h3>Section 2: Sample Analysis</h3>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>
                <input type="checkbox" checked={ssDnaCorrection} onChange={(e) => setSsDnaCorrection(e.target.checked)} />
                AAV ssDNA correction (×2)
              </label>
            </div>

            {/* Yellow info box (only for Shtrahman protocol) */}
            {protocol === 'shtrahman' && (
              <div style={{ padding: '10px 14px', background: '#fef3c7', borderRadius: '8px', fontSize: '0.82rem', color: '#92400e', marginBottom: '12px' }}>
                ⚠️ <strong>Dilution factor note (Shtrahman):</strong> Enter the dilution from the <strong>post-alkaline series only</strong> — not the cumulative dilution. The 100× from alkaline digestion is already accounted for in the standard curve. D1 = 1e3, D2 = 1e4, D3 = 1e5.
              </div>
            )}

            <div style={{ overflowX: 'auto', marginBottom: '16px' }}>
              <table className="calc-table" style={{ minWidth: '800px' }}>
                <thead>
                  <tr>
                    <th>Sample Name</th>
                    <th>
                      Dilution Factor
                      <div style={{ fontSize: '0.68rem', fontWeight: 400, color: 'var(--color-text-muted)', marginTop: '2px' }}>
                        {protocol === 'shtrahman' 
                          ? 'Post-alkaline series only (D1=1e3, D2=1e4, D3=1e5)' 
                          : 'Cumulative from stock'}
                      </div>
                    </th>
                    <th>Ct 1</th>
                    <th>Ct 2</th>
                    <th>Ct 3</th>
                    <th>Avg Ct</th>
                    <th>vg/mL</th>
                    <th>Exclude</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {samples.map((samp) => {
                    const avg = averageCt(samp.ct1, samp.ct2, samp.ct3);

                    let vgPerMlDisplay = '--';
                    if (regressionStats && avg !== null) {
                      const copiesPer2uL = Math.pow(10, (avg - regressionStats.intercept) / regressionStats.slope);
                      const original = copiesPer2uL * toNumber(samp.dilutionFactor, 1);
                      const corrected = original * (ssDnaCorrection ? 2 : 1);
                      const vgPerMl = (corrected / toNumber(setup.sampleVol, 2)) * 1000;
                      vgPerMlDisplay = vgPerMl.toExponential(2);
                    }

                    return (
                      <tr key={samp.id} style={{ opacity: samp.excluded ? 0.5 : 1 }}>
                        <td><input className="calc-input" type="text" value={samp.name} onChange={(e) => updateSample(samp.id, 'name', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
                        <td><input className="calc-input" type="number" step="any" value={samp.dilutionFactor} onChange={(e) => updateSample(samp.id, 'dilutionFactor', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
                        <td><input className="calc-input" type="number" step="any" value={samp.ct1} onChange={(e) => updateSample(samp.id, 'ct1', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem', width: '70px' }} /></td>
                        <td><input className="calc-input" type="number" step="any" value={samp.ct2} onChange={(e) => updateSample(samp.id, 'ct2', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem', width: '70px' }} /></td>
                        <td><input className="calc-input" type="number" step="any" value={samp.ct3} onChange={(e) => updateSample(samp.id, 'ct3', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem', width: '70px' }} /></td>
                        <td>{avg !== null ? avg.toFixed(2) : '--'}</td>
                        <td style={{ fontWeight: 'bold' }}>{vgPerMlDisplay}</td>
                        <td style={{ textAlign: 'center' }}><input type="checkbox" checked={samp.excluded} onChange={() => toggleExcludeSample(samp.id)} /></td>
                        <td><button type="button" onClick={() => removeSample(samp.id)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}>✕</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <button type="button" className="toolbar-button" onClick={addSample} style={{ marginBottom: '32px' }}>
              Add Sample Row
            </button>

            {sampleResults.length > 0 && (
              <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                  <div className="subsection-header" style={{ marginBottom: 0 }}>
                    <h3 style={{ margin: 0 }}>Averaged Results</h3>
                  </div>
                  <button type="button" className="toolbar-button" onClick={copyResults}>
                    Copy TSV
                  </button>
                  <button type="button" className="toolbar-button" onClick={handlePrintAnalysis}>
                    Print Results
                  </button>
                </div>
                <table className="calc-table">
                  <thead>
                    <tr>
                      <th>Sample Name</th>
                      <th>Dilutions Analyzed</th>
                      <th>Average vg/mL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sampleResults.map((res) => (
                      <tr key={res.rows[0].name}>
                        <td>{res.rows[0].name}</td>
                        <td>{res.count} of {res.rows.length}</td>
                        <td style={{ fontWeight: 'bold', color: 'var(--color-primary)', fontSize: '1.1rem' }}>
                          {res.avgVgPerMl !== null ? res.avgVgPerMl.toExponential(2) : '--'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      <CalculatorHistory
        ref={historyRef}
        calculatorId="aavqpcr"
        calculatorName="AAV qPCR Calculator"
        currentInputs={{ protocol, stdPrep, sampleDilutionInputs, setup, standards, samples, ssDnaCorrection }}
        inputLabels={{ protocol: 'Protocol', stdPrep: 'Standard prep', sampleDilutionInputs: 'Sample dilutions', setup: 'Setup parameters', standards: 'Standards', samples: 'Samples' }}
        onReload={(inputs) => {
          if (!inputs) return;
          if (inputs.protocol) setProtocol(inputs.protocol);
          if (inputs.stdPrep) setStdPrep(inputs.stdPrep);
          if (Array.isArray(inputs.sampleDilutionInputs)) setSampleDilutionInputs(inputs.sampleDilutionInputs);
          if (inputs.setup) setSetup(inputs.setup);
          if (Array.isArray(inputs.standards)) setStandards(inputs.standards);
          if (Array.isArray(inputs.samples)) setSamples(inputs.samples);
          if (inputs.ssDnaCorrection !== undefined) setSsDnaCorrection(inputs.ssDnaCorrection);
        }}
        runToken={historyRunToken}
      />

      {driveMessage && <div className="fixed bottom-4 right-4 bg-gray-800 text-white px-4 py-2 rounded-lg shadow-lg z-50">{driveMessage}</div>}
      <DriveFolderPicker
        isOpen={folderPickerOpen}
        onClose={() => setFolderPickerOpen(false)}
        onSelect={handleSaveToDrive}
        accessToken={googleToken}
        title="Choose folder for AAV qPCR run"
      />
    </article>
  );
}