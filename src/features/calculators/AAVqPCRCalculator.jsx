import { useState, useMemo, useRef } from 'react';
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
  BarChart,
  Bar,
  ReferenceLine,
  Cell,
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
  const [activeTab, setActiveTab] = useState('setup');
  const [historyRunToken, setHistoryRunToken] = useState(0);
  const historyRef = useRef(null);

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

  const [geneRows, setGeneRows] = useState([
    {
      id: 1,
      sampleName: '',
      geneCt1: '',
      geneCt2: '',
      geneCt3: '',
      refCt1: '',
      refCt2: '',
      refCt3: '',
      isControl: false,
    },
  ]);
  const [geneTarget, setGeneTarget] = useState('');
  const [refGene, setRefGene] = useState('');
  const [efficiencyTarget, setEfficiencyTarget] = useState('100');
  const [efficiencyRef, setEfficiencyRef] = useState('100');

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
      const vgPerUl = correctedCopies / 2; // Assuming 2uL sample volume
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

  function handlePrintGeneExpression() {
    const printWindow = window.open('', '_blank');
    const date = new Date().toLocaleString();
    const rowsHtml = geneRows.map(row => `
    <tr>
      <td>${row.sampleName || 'Sample'}${row.isControl ? ' (Control)' : ''}</td>
      <td>${avgCt(row.geneCt1, row.geneCt2, row.geneCt3)?.toFixed(3) ?? '--'}</td>
      <td>${avgCt(row.refCt1, row.refCt2, row.refCt3)?.toFixed(3) ?? '--'}</td>
      <td>${calcDeltaCt(row)?.toFixed(3) ?? '--'}</td>
      <td>${calcDeltaDeltaCt(row)?.toFixed(3) ?? '--'}</td>
      <td>${calcFoldChange(row)?.toFixed(3) ?? '--'}</td>
    </tr>
  `).join('');
    const html = `<!DOCTYPE html><html><head><title>Gene Expression — ${date}</title>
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
    <h1>BenchMind — ΔΔCt Gene Expression Analysis</h1>
    <p>${date}</p>
    <div class="meta">
      <div><label>Target Gene</label><strong>${geneTarget || '--'}</strong></div>
      <div><label>Reference Gene</label><strong>${refGene || '--'}</strong></div>
      <div><label>Target Efficiency</label><strong>${efficiencyTarget}%</strong></div>
      <div><label>Reference Efficiency</label><strong>${efficiencyRef}%</strong></div>
    </div>
    <h2>Results</h2>
    <table>
      <thead><tr><th>Sample</th><th>Avg Target Ct</th><th>Avg Ref Ct</th><th>ΔCt</th><th>ΔΔCt</th><th>Fold Change</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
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

  function avgCt(ct1, ct2, ct3) {
    const vals = [ct1, ct2, ct3]
      .map((v) => parseFloat(v))
      .filter((v) => !isNaN(v));
    if (vals.length === 0) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  function calcDeltaCt(row) {
    const gene = avgCt(row.geneCt1, row.geneCt2, row.geneCt3);
    const ref = avgCt(row.refCt1, row.refCt2, row.refCt3);
    if (gene === null || ref === null) return null;
    return gene - ref;
  }

  function getControlDeltaCt() {
    const controlRow = geneRows.find((r) => r.isControl);
    if (!controlRow) return null;
    return calcDeltaCt(controlRow);
  }

  function calcDeltaDeltaCt(row) {
    const dCt = calcDeltaCt(row);
    const controlDCt = getControlDeltaCt();
    if (dCt === null || controlDCt === null) return null;
    return dCt - controlDCt;
  }

  function calcFoldChange(row) {
    const ddCt = calcDeltaDeltaCt(row);
    if (ddCt === null) return null;
    const eff = parseFloat(efficiencyTarget) / 100;
    if (isNaN(eff) || eff <= 0) return null;
    return Math.pow(1 + eff, -ddCt);
  }

  function addGeneRow() {
    setGeneRows((current) => [
      ...current,
      {
        id: Date.now() + current.length,
        sampleName: '',
        geneCt1: '',
        geneCt2: '',
        geneCt3: '',
        refCt1: '',
        refCt2: '',
        refCt3: '',
        isControl: false,
      },
    ]);
  }

  function removeGeneRow(id) {
    setGeneRows((current) => current.filter((row) => row.id !== id));
  }

  function updateGeneRow(id, field, value) {
    setGeneRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  function copyGeneResults() {
    const lines = [
      ['Sample', 'Avg Gene Ct', 'Avg Ref Ct', 'ΔCt', 'ΔΔCt', 'Fold Change'].join('\t'),
      ...geneRows.map((row) => [
        row.sampleName || 'Sample',
        avgCt(row.geneCt1, row.geneCt2, row.geneCt3)?.toFixed(3) ?? '--',
        avgCt(row.refCt1, row.refCt2, row.refCt3)?.toFixed(3) ?? '--',
        calcDeltaCt(row)?.toFixed(3) ?? '--',
        calcDeltaDeltaCt(row)?.toFixed(3) ?? '--',
        calcFoldChange(row)?.toFixed(3) ?? '--',
      ].join('\t')),
    ].join('\n');
    navigator.clipboard?.writeText(lines);
  }

  const geneChartData = geneRows
    .filter((row) => calcFoldChange(row) !== null && !row.isControl)
    .map((row) => ({
      name: row.sampleName || 'Sample',
      foldChange: parseFloat(calcFoldChange(row).toFixed(3)),
    }));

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
      </div>
      <div className="lab-subnav" role="tablist" style={{ marginBottom: '24px' }}>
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
        <button
          type="button"
          className={activeTab === 'gene-expression' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveTab('gene-expression')}
        >
          Gene Expression
        </button>
      </div>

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
                <table className="calc-table" style={{ minWidth: '400px' }}>
                  <thead>
                    <tr>
                      <th>Copies</th>
                      <th>Ct 1</th>
                      <th>Ct 2</th>
                      <th>Ct 3</th>
                      <th>Avg Ct</th>
                      <th>Exclude</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {standards.map((std) => {
                      const avg = averageCt(std.ct1, std.ct2, std.ct3);
                      return (
                        <tr key={std.id} style={{ opacity: std.excluded ? 0.5 : 1 }}>
                          <td><input className="calc-input" type="number" step="any" value={std.copies} onChange={(e) => updateStandard(std.id, 'copies', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
                          <td><input className="calc-input" type="number" step="any" value={std.ct1} onChange={(e) => updateStandard(std.id, 'ct1', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
                          <td><input className="calc-input" type="number" step="any" value={std.ct2} onChange={(e) => updateStandard(std.id, 'ct2', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
                          <td><input className="calc-input" type="number" step="any" value={std.ct3} onChange={(e) => updateStandard(std.id, 'ct3', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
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

            <div style={{ overflowX: 'auto', marginBottom: '16px' }}>
              <table className="calc-table" style={{ minWidth: '800px' }}>
                <thead>
                  <tr>
                    <th>Sample Name</th>
                    <th>Dilution Factor</th>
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
                      const vgPerMl = (corrected / 2) * 1000;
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

      {activeTab === 'gene-expression' && (
        <section className="subsection">
          <div className="subsection-header">
            <h3>ΔΔCt Gene Expression Analysis</h3>
            <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
              Relative quantification using the ΔΔCt method. Mark one sample as the control/reference condition.
              Fold change = (1 + E)^(-ΔΔCt) where E is primer efficiency.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap', marginBottom: '24px' }}>
            <label className="calc-field">
              <span className="calc-field-label">Target gene name</span>
              <input
                className="calc-input"
                type="text"
                value={geneTarget}
                onChange={(e) => setGeneTarget(e.target.value)}
                placeholder="e.g. STXBP1"
              />
            </label>
            <label className="calc-field">
              <span className="calc-field-label">Reference gene name</span>
              <input
                className="calc-input"
                type="text"
                value={refGene}
                onChange={(e) => setRefGene(e.target.value)}
                placeholder="e.g. GAPDH"
              />
            </label>
            <label className="calc-field">
              <span className="calc-field-label">Target primer efficiency (%)</span>
              <input
                className="calc-input"
                type="text"
                inputMode="decimal"
                value={efficiencyTarget}
                onChange={(e) => setEfficiencyTarget(e.target.value)}
              />
            </label>
            <label className="calc-field">
              <span className="calc-field-label">Reference primer efficiency (%)</span>
              <input
                className="calc-input"
                type="text"
                inputMode="decimal"
                value={efficiencyRef}
                onChange={(e) => setEfficiencyRef(e.target.value)}
              />
            </label>
          </div>

          <div style={{ overflowX: 'auto', width: '100%' }}>
            <table className="calc-table">
              <thead>
                <tr>
                  <th>Sample</th>
                  <th>Control?</th>
                  <th>{geneTarget || 'Target'} Ct1</th>
                  <th>{geneTarget || 'Target'} Ct2</th>
                  <th>{geneTarget || 'Target'} Ct3</th>
                  <th>{refGene || 'Ref'} Ct1</th>
                  <th>{refGene || 'Ref'} Ct2</th>
                  <th>{refGene || 'Ref'} Ct3</th>
                  <th>Avg Target Ct</th>
                  <th>Avg Ref Ct</th>
                  <th>ΔCt</th>
                  <th>ΔΔCt</th>
                  <th>Fold Change</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {geneRows.map((row) => {
                  const dCt = calcDeltaCt(row);
                  const ddCt = calcDeltaDeltaCt(row);
                  const fc = calcFoldChange(row);

                  return (
                    <tr key={row.id} style={{ background: row.isControl ? 'var(--color-primary-light)' : undefined }}>
                      <td>
                        <input
                          className="calc-input"
                          type="text"
                          value={row.sampleName}
                          onChange={(e) => updateGeneRow(row.id, 'sampleName', e.target.value)}
                          placeholder="Sample name"
                          style={{ minWidth: '100px' }}
                        />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={row.isControl}
                          onChange={(e) => {
                            setGeneRows((current) =>
                              current.map((entry) => ({
                                ...entry,
                                isControl: entry.id === row.id ? e.target.checked : false,
                              }))
                            );
                          }}
                        />
                      </td>
                      {['geneCt1', 'geneCt2', 'geneCt3', 'refCt1', 'refCt2', 'refCt3'].map((field) => (
                        <td key={field}>
                          <input
                            className="calc-input"
                            type="text"
                            inputMode="decimal"
                            value={row[field]}
                            onChange={(e) => updateGeneRow(row.id, field, e.target.value)}
                            style={{ width: '60px' }}
                          />
                        </td>
                      ))}
                      <td>{avgCt(row.geneCt1, row.geneCt2, row.geneCt3)?.toFixed(3) ?? '--'}</td>
                      <td>{avgCt(row.refCt1, row.refCt2, row.refCt3)?.toFixed(3) ?? '--'}</td>
                      <td>{dCt?.toFixed(3) ?? '--'}</td>
                      <td>{ddCt?.toFixed(3) ?? '--'}</td>
                      <td
                        style={{
                          fontWeight: 700,
                          color:
                            fc !== null
                              ? fc >= 2
                                ? 'var(--color-green)'
                                : fc <= 0.5
                                  ? 'var(--color-red)'
                                  : 'var(--color-text)'
                              : undefined,
                        }}
                      >
                        {fc?.toFixed(3) ?? '--'}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="lab-plate-entry-remove"
                          onClick={() => removeGeneRow(row.id)}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button type="button" className="toolbar-button" onClick={addGeneRow}>
              Add Sample Row
            </button>
            <button type="button" className="toolbar-button" onClick={copyGeneResults}>
              Copy Results
            </button>
            <button type="button" className="toolbar-button" onClick={handlePrintGeneExpression}>
              Print Results
            </button>
          </div>

          {geneChartData.length >= 1 && (
            <div style={{ marginTop: '32px' }}>
              <h4
                style={{
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  marginBottom: '16px',
                  color: 'var(--color-primary)',
                }}
              >
                Fold Change vs Control
              </h4>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={geneChartData} margin={{ top: 16, right: 24, left: 0, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12 }}
                    angle={-30}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis
                    tick={{ fontSize: 12 }}
                    label={{
                      value: 'Fold Change',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fontSize: '0.75rem' },
                    }}
                  />
                  <Tooltip formatter={(value) => [`${value}x`, 'Fold Change']} />
                  <ReferenceLine
                    y={1}
                    stroke="#888"
                    strokeDasharray="4 4"
                    label={{ value: 'baseline', fontSize: 10, fill: '#888' }}
                  />
                  <Bar dataKey="foldChange" radius={[4, 4, 0, 0]}>
                    {geneChartData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={
                          entry.foldChange >= 2
                            ? '#059669'
                            : entry.foldChange <= 0.5
                              ? '#dc2626'
                              : '#94a3b8'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <p
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--color-text-muted)',
                  marginTop: '8px',
                  textAlign: 'center',
                }}
              >
                Green = ≥2x upregulated · Red = ≤0.5x downregulated · Grey = no significant change ·
                Control row excluded from chart
              </p>
            </div>
          )}

          <div
            style={{
              marginTop: '24px',
              padding: '12px 16px',
              background: 'var(--color-surface)',
              borderRadius: '8px',
              fontSize: '0.82rem',
              color: 'var(--color-text-muted)',
            }}
          >
            <strong>Formula:</strong> ΔCt = Ct(target) - Ct(reference) &nbsp;|&nbsp; ΔΔCt = ΔCt(sample) - ΔCt(control) &nbsp;|&nbsp; Fold Change = (1 + E)^(-ΔΔCt)
          </div>
        </section>
      )}
      <CalculatorHistory
        ref={historyRef}
        calculatorId="aavqpcr"
        calculatorName="AAV qPCR Calculator"
        currentInputs={{ setup, standards, samples, ssDnaCorrection, geneRows, geneTarget, refGene, efficiencyTarget, efficiencyRef }}
        inputLabels={{ setup: 'Setup parameters', standards: 'Standards', samples: 'Samples' }}
        onReload={(inputs) => {
          if (!inputs) return;
          if (inputs.setup) setSetup(inputs.setup);
          if (Array.isArray(inputs.standards)) setStandards(inputs.standards);
          if (Array.isArray(inputs.samples)) setSamples(inputs.samples);
          if (inputs.ssDnaCorrection !== undefined) setSsDnaCorrection(inputs.ssDnaCorrection);
          if (Array.isArray(inputs.geneRows)) setGeneRows(inputs.geneRows);
          if (inputs.geneTarget !== undefined) setGeneTarget(inputs.geneTarget);
          if (inputs.refGene !== undefined) setRefGene(inputs.refGene);
          if (inputs.efficiencyTarget !== undefined) setEfficiencyTarget(inputs.efficiencyTarget);
          if (inputs.efficiencyRef !== undefined) setEfficiencyRef(inputs.efficiencyRef);
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
