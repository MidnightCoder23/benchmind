import { useState, useRef } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Cell,
} from 'recharts';

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `row_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function avgCt(ct1, ct2, ct3) {
  const vals = [ct1, ct2, ct3].map(v => parseFloat(v)).filter(v => !isNaN(v));
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export default function GenExpressionCalculator() {
  const [historyRunToken, setHistoryRunToken] = useState(0);
  const historyRef = useRef(null);

  const [geneTarget, setGeneTarget] = useState('');
  const [refGene, setRefGene] = useState('');
  const [efficiencyTarget, setEfficiencyTarget] = useState('100');
  const [efficiencyRef, setEfficiencyRef] = useState('100');
  const [geneRows, setGeneRows] = useState([{
    id: makeId(), sampleName: '', geneCt1: '', geneCt2: '', geneCt3: '',
    refCt1: '', refCt2: '', refCt3: '', isControl: false,
  }]);

  function calcDeltaCt(row) {
    const gene = avgCt(row.geneCt1, row.geneCt2, row.geneCt3);
    const ref = avgCt(row.refCt1, row.refCt2, row.refCt3);
    if (gene === null || ref === null) return null;
    return gene - ref;
  }

  function getControlDeltaCt() {
    const controlRow = geneRows.find(r => r.isControl);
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
    setGeneRows(current => [...current, {
      id: makeId(), sampleName: '', geneCt1: '', geneCt2: '', geneCt3: '',
      refCt1: '', refCt2: '', refCt3: '', isControl: false,
    }]);
  }

  function removeGeneRow(id) {
    setGeneRows(current => current.filter(row => row.id !== id));
  }

  function updateGeneRow(id, field, value) {
    setGeneRows(current => current.map(row => row.id === id ? { ...row, [field]: value } : row));
  }

  function copyGeneResults() {
    const lines = [
      ['Sample', 'Avg Target Ct', 'Avg Ref Ct', 'ΔCt', 'ΔΔCt', 'Fold Change'].join('\t'),
      ...geneRows.map(row => [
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

  function handlePrint() {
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
    const html = `<!DOCTYPE html><html><head><title>ΔΔCt Gene Expression — ${date}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 32px; font-size: 13px; }
      h1 { font-size: 20px; margin-bottom: 4px; }
      h2 { font-size: 15px; margin: 24px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; }
      th { background: #f3f4f6; text-align: left; padding: 6px 8px; font-size: 12px; border: 1px solid #e5e7eb; }
      td { padding: 6px 8px; border: 1px solid #e5e7eb; font-size: 12px; }
      .meta { display: flex; gap: 24px; margin: 12px 0; flex-wrap: wrap; }
      .meta div { background: #f9fafb; padding: 8px 12px; border-radius: 4px; border: 1px solid #e5e7eb; }
      .meta label { font-size: 11px; color: #6b7280; display: block; }
      .meta strong { font-size: 14px; }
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

  const geneChartData = geneRows
    .filter(row => calcFoldChange(row) !== null && !row.isControl)
    .map(row => ({
      name: row.sampleName || 'Sample',
      foldChange: parseFloat(calcFoldChange(row).toFixed(3)),
    }));

  return (
    <article className="panel panel-feature" style={{ maxWidth: '1000px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginBottom: '8px' }}>
        <button type="button" onClick={() => historyRef.current?.toggleHistory?.()}
          aria-label="Recent runs"
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', borderRadius: '999px', border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text-muted)', cursor: 'pointer' }}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M12 7.5v4.8l3 1.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button type="button" className="toolbar-button"
          onClick={() => { historyRef.current?.openSaveModal?.(); setHistoryRunToken(v => v + 1); }}>
          Save run
        </button>
      </div>

      <section className="subsection">
        <div className="subsection-header">
          <h3>ΔΔCt Gene Expression Analysis</h3>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
            Relative quantification using the ΔΔCt method. Mark one sample as the control/reference condition.
            Fold change = (1 + E)^(−ΔΔCt) where E is primer efficiency.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap', marginBottom: '24px' }}>
          <label className="calc-field">
            <span className="calc-field-label">Target gene name</span>
            <input className="calc-input" type="text" value={geneTarget}
              onChange={e => setGeneTarget(e.target.value)} placeholder="e.g. STXBP1" />
          </label>
          <label className="calc-field">
            <span className="calc-field-label">Reference gene name</span>
            <input className="calc-input" type="text" value={refGene}
              onChange={e => setRefGene(e.target.value)} placeholder="e.g. GAPDH" />
          </label>
          <label className="calc-field">
            <span className="calc-field-label">Target primer efficiency (%)</span>
            <input className="calc-input" type="text" inputMode="decimal"
              value={efficiencyTarget} onChange={e => setEfficiencyTarget(e.target.value)} />
          </label>
          <label className="calc-field">
            <span className="calc-field-label">Reference primer efficiency (%)</span>
            <input className="calc-input" type="text" inputMode="decimal"
              value={efficiencyRef} onChange={e => setEfficiencyRef(e.target.value)} />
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
              {geneRows.map(row => {
                const dCt = calcDeltaCt(row);
                const ddCt = calcDeltaDeltaCt(row);
                const fc = calcFoldChange(row);
                return (
                  <tr key={row.id} style={{ background: row.isControl ? 'var(--color-primary-light)' : undefined }}>
                    <td>
                      <input className="calc-input" type="text" value={row.sampleName}
                        onChange={e => updateGeneRow(row.id, 'sampleName', e.target.value)}
                        placeholder="Sample name" style={{ minWidth: '100px' }} />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input type="checkbox" checked={row.isControl}
                        onChange={e => setGeneRows(current => current.map(entry => ({
                          ...entry, isControl: entry.id === row.id ? e.target.checked : false,
                        })))} />
                    </td>
                    {['geneCt1', 'geneCt2', 'geneCt3', 'refCt1', 'refCt2', 'refCt3'].map(field => (
                      <td key={field}>
                        <input className="calc-input" type="text" inputMode="decimal"
                          value={row[field]} onChange={e => updateGeneRow(row.id, field, e.target.value)}
                          style={{ width: '60px' }} />
                      </td>
                    ))}
                    <td>{avgCt(row.geneCt1, row.geneCt2, row.geneCt3)?.toFixed(3) ?? '--'}</td>
                    <td>{avgCt(row.refCt1, row.refCt2, row.refCt3)?.toFixed(3) ?? '--'}</td>
                    <td>{dCt?.toFixed(3) ?? '--'}</td>
                    <td>{ddCt?.toFixed(3) ?? '--'}</td>
                    <td style={{ fontWeight: 700, color: fc !== null ? fc >= 2 ? 'var(--color-green)' : fc <= 0.5 ? 'var(--color-red)' : 'var(--color-text)' : undefined }}>
                      {fc?.toFixed(3) ?? '--'}
                    </td>
                    <td>
                      <button type="button" onClick={() => removeGeneRow(row.id)}
                        style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}>×</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
          <button type="button" className="toolbar-button" onClick={addGeneRow}>Add Sample Row</button>
          <button type="button" className="toolbar-button" onClick={copyGeneResults}>Copy Results</button>
          <button type="button" className="toolbar-button" onClick={handlePrint}>Print Results</button>
        </div>

        {geneChartData.length >= 1 && (
          <div style={{ marginTop: '32px' }}>
            <h4 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '16px', color: 'var(--color-primary)' }}>
              Fold Change vs Control
            </h4>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={geneChartData} margin={{ top: 16, right: 24, left: 0, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} angle={-30} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 12 }} label={{ value: 'Fold Change', angle: -90, position: 'insideLeft', style: { fontSize: '0.75rem' } }} />
                <Tooltip formatter={value => [`${value}x`, 'Fold Change']} />
                <ReferenceLine y={1} stroke="#888" strokeDasharray="4 4" label={{ value: 'baseline', fontSize: 10, fill: '#888' }} />
                <Bar dataKey="foldChange" radius={[4, 4, 0, 0]}>
                  {geneChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`}
                      fill={entry.foldChange >= 2 ? '#059669' : entry.foldChange <= 0.5 ? '#dc2626' : '#94a3b8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '8px', textAlign: 'center' }}>
              Green = ≥2× upregulated · Red = ≤0.5× downregulated · Grey = no significant change · Control excluded from chart
            </p>
          </div>
        )}

        <div style={{ marginTop: '24px', padding: '12px 16px', background: 'var(--color-surface)', borderRadius: '8px', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
          <strong>Formula:</strong> ΔCt = Ct(target) − Ct(reference) &nbsp;|&nbsp; ΔΔCt = ΔCt(sample) − ΔCt(control) &nbsp;|&nbsp; Fold Change = (1 + E)^(−ΔΔCt)
        </div>
      </section>

      <CalculatorHistory
        ref={historyRef}
        calculatorId="gene-expression"
        calculatorName="Gene Expression (ΔΔCt)"
        currentInputs={{ geneRows, geneTarget, refGene, efficiencyTarget, efficiencyRef }}
        inputLabels={{ geneTarget: 'Target gene', refGene: 'Reference gene' }}
        onReload={inputs => {
          if (!inputs) return;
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
