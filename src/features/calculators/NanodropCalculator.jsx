import { useState, useMemo, useEffect, useRef } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatNumber(value, decimals = 2) {
  if (!Number.isFinite(value)) return '--';
  return value.toFixed(decimals);
}

export default function NanodropCalculator() {
  const [activeMode, setActiveMode] = useState('dna'); // 'dna', 'rna', 'protein'

  // Common Inputs
  const [sampleName, setSampleName] = useState('');
  const [a260, setA260] = useState('');
  const [a280, setA280] = useState('');
  const [a230, setA230] = useState('');
  const [dilutionFactor, setDilutionFactor] = useState('1');

  // DNA Specific
  const [isDsDna, setIsDsDna] = useState(true);

  // Protein Specific
  const [extCoeff, setExtCoeff] = useState('');
  const [mw, setMw] = useState('');

  // Dilution Helper
  const [targetConc, setTargetConc] = useState('');
  const [totalVol, setTotalVol] = useState('');

  const [copyLabel, setCopyLabel] = useState('Copy Results');
  const copyTimerRef = useRef(null);
  const [historyRunToken, setHistoryRunToken] = useState(0);
  const historyRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const results = useMemo(() => {
    const a26 = toNumber(a260, null);
    const a28 = toNumber(a280, null);
    const a23 = toNumber(a230, null);
    const df = toNumber(dilutionFactor, 1);
    
    let conc = null;
    let concUnits = '';
    let concUm = null;
    let r260_280 = null;
    let r260_230 = null;
    let warnings = [];
    let r28Status = 'neutral';
    let r23Status = 'neutral';

    if (activeMode === 'dna' || activeMode === 'rna') {
      if (a26 !== null) {
        const factor = activeMode === 'dna' ? (isDsDna ? 50 : 33) : 40;
        conc = a26 * factor * df;
        concUnits = 'ng/µL';
      }

      if (a26 !== null && a28 !== null && a28 !== 0) {
        r260_280 = a26 / a28;
        
        if (activeMode === 'dna') {
          if (r260_280 >= 1.8 && r260_280 <= 2.0) {
            r28Status = 'green';
          } else if ((r260_280 >= 1.6 && r260_280 < 1.8) || (r260_280 > 2.0 && r260_280 <= 2.2)) {
            r28Status = 'yellow';
          } else {
            r28Status = 'red';
          }
          if (r260_280 < 1.8) warnings.push('Low 260/280: possible protein contamination.');
        } else if (activeMode === 'rna') {
          if (r260_280 >= 1.9 && r260_280 <= 2.1) {
            r28Status = 'green';
          } else if ((r260_280 >= 1.7 && r260_280 < 1.9) || (r260_280 > 2.1 && r260_280 <= 2.3)) {
            r28Status = 'yellow';
          } else {
            r28Status = 'red';
          }
          if (r260_280 < 1.8) warnings.push('Low 260/280: may indicate DNA or protein contamination.');
        }
      }

      if (a26 !== null && a23 !== null && a23 !== 0) {
        r260_230 = a26 / a23;
        
        if (r260_230 >= 1.8 && r260_230 <= 2.2) {
          r23Status = 'green';
        } else if (r260_230 >= 1.5 && r260_230 < 1.8) {
          r23Status = 'yellow';
        } else {
          r23Status = 'red';
        }
        if (r260_230 < 1.8) warnings.push('Low 260/230: possible phenol or salt contamination.');
      }
    } else if (activeMode === 'protein') {
      const e = toNumber(extCoeff, null);
      const m = toNumber(mw, null);
      concUnits = 'mg/mL';

      if (a28 !== null && e !== null && e !== 0 && m !== null) {
        conc = (a28 / e) * m * 1000 * df;
        concUm = (a28 / e) * 1000000 * df;
      }
    }

    return {
      conc,
      concUnits,
      concUm,
      r260_280,
      r260_230,
      warnings,
      r28Status,
      r23Status,
    };
  }, [activeMode, a260, a280, a230, dilutionFactor, isDsDna, extCoeff, mw]);

  const dilutionResult = useMemo(() => {
    const stock = results.conc;
    const target = toNumber(targetConc, null);
    const vol = toNumber(totalVol, null);

    if (stock === null || stock <= 0 || target === null || vol === null) return null;
    if (target > stock) return { error: 'Target concentration cannot be higher than stock.' };

    const sampleVolume = (target * vol) / stock;
    const waterVolume = vol - sampleVolume;

    return { sampleVolume, waterVolume };
  }, [results.conc, targetConc, totalVol]);

  function handleCopy() {
    const lines = [`Nanodrop Results - ${sampleName || 'Unnamed Sample'}`];
    lines.push(`Mode: ${activeMode.toUpperCase()}`);
    if (results.conc !== null) lines.push(`Concentration: ${formatNumber(results.conc)} ${results.concUnits}`);
    if (results.concUm !== null) lines.push(`Concentration: ${formatNumber(results.concUm)} µM`);
    if (results.r260_280 !== null) lines.push(`260/280 Ratio: ${formatNumber(results.r260_280)}`);
    if (results.r260_230 !== null) lines.push(`260/230 Ratio: ${formatNumber(results.r260_230)}`);
    
    if (results.warnings.length > 0) {
      lines.push('Warnings:');
      results.warnings.forEach(w => lines.push(`- ${w}`));
    }

    if (dilutionResult && !dilutionResult.error) {
      lines.push('\nDilution Helper:');
      lines.push(`Target: ${targetConc} ${results.concUnits} in ${totalVol} µL`);
      lines.push(`Mix: ${formatNumber(dilutionResult.sampleVolume)} µL sample + ${formatNumber(dilutionResult.waterVolume)} µL diluent`);
    }

    window.navigator.clipboard?.writeText(lines.join('\n'));

    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    setCopyLabel('Copied!');
    copyTimerRef.current = window.setTimeout(() => setCopyLabel('Copy Results'), 2000);
    setHistoryRunToken((value) => value + 1);
  }

  function handlePrint() {
    const absorbance260 = a260;
    const absorbance280 = a280;
    const absorbance230 = a230;
    const printWindow = window.open('', '_blank');
    const date = new Date().toLocaleString();
    const resultHtml = results.conc !== null
      ? `<div><label>Concentration</label><strong>${formatNumber(results.conc)} ${results.concUnits}</strong></div>
         ${results.concUm !== null ? `<div><label>Concentration (µM)</label><strong>${formatNumber(results.concUm)} µM</strong></div>` : ''}
         ${results.r260_280 !== null ? `<div><label>260/280 Ratio</label><strong>${formatNumber(results.r260_280)}</strong></div>` : ''}
         ${results.r260_230 !== null ? `<div><label>260/230 Ratio</label><strong>${formatNumber(results.r260_230)}</strong></div>` : ''}`
      : `<div><label>Status</label><strong>No results yet</strong></div>`;
    const dilutionHtml = dilutionResult && !dilutionResult.error
      ? `<h2>Dilution Helper</h2>
         <div class="meta">
           <div><label>Sample Volume</label><strong>${formatNumber(dilutionResult.sampleVolume)} µL</strong></div>
           <div><label>Diluent Volume</label><strong>${formatNumber(dilutionResult.waterVolume)} µL</strong></div>
         </div>` : '';
    const html = `<!DOCTYPE html><html><head><title>Nanodrop Results — ${date}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 32px; color: #111; font-size: 13px; }
      h1 { font-size: 20px; margin-bottom: 4px; }
      h2 { font-size: 15px; margin: 24px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
      p { margin: 4px 0; color: #444; }
      .meta { display: flex; gap: 24px; margin: 12px 0; flex-wrap: wrap; }
      .meta div { background: #f9fafb; padding: 8px 12px; border-radius: 4px; border: 1px solid #e5e7eb; }
      .meta label { font-size: 11px; color: #6b7280; display: block; }
      .meta strong { font-size: 14px; }
      @media print { body { padding: 16px; } }
    </style></head><body>
      <h1>BenchMind — Nanodrop Calculator</h1>
      <p>${date}</p>
      <h2>Inputs</h2>
      <div class="meta">
        <div><label>Sample Name</label><strong>${sampleName || 'Unnamed'}</strong></div>
        <div><label>Mode</label><strong>${activeMode.toUpperCase()}</strong></div>
        <div><label>A260</label><strong>${absorbance260}</strong></div>
        <div><label>A280</label><strong>${absorbance280}</strong></div>
        <div><label>A230</label><strong>${absorbance230}</strong></div>
        <div><label>Dilution Factor</label><strong>${dilutionFactor}</strong></div>
      </div>
      <h2>Results</h2>
      <div class="meta">${resultHtml}</div>
      ${dilutionHtml}
      <p style="margin-top:32px;font-size:11px;color:#9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
    </body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  return (
    <article className="panel panel-feature" style={{ maxWidth: '800px', margin: '0 auto' }}>
      <div className="lab-subnav" role="tablist" style={{ marginBottom: '24px' }}>
        <button
          type="button"
          className={activeMode === 'dna' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveMode('dna')}
        >
          DNA
        </button>
        <button
          type="button"
          className={activeMode === 'rna' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveMode('rna')}
        >
          RNA
        </button>
        <button
          type="button"
          className={activeMode === 'protein' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveMode('protein')}
        >
          Protein
        </button>
      </div>

      <div className="panel-heading">
        <div>
          <h2>Nanodrop Calculator</h2>
          <p className="panel-copy">
            Calculate nucleic acid or protein concentration and plan quick dilutions.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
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
          <span className="status-badge">Active</span>
        </div>
      </div>

      <section className="subsection">
        <div className="subsection-header">
          <h3>Sample Details</h3>
        </div>

        <div className="calc-grid">
          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Sample Name (Optional)</span>
            <input className="calc-input" type="text" value={sampleName} onChange={(e) => setSampleName(e.target.value)} />
          </label>

          {activeMode === 'dna' && (
            <div className="calc-field calc-field-full" style={{ marginBottom: '8px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600 }}>
                <input type="checkbox" checked={isDsDna} onChange={(e) => setIsDsDna(e.target.checked)} />
                Double-stranded DNA (dsDNA)
              </label>
            </div>
          )}

          {(activeMode === 'dna' || activeMode === 'rna') && (
            <>
              <label className="calc-field">
                <span className="calc-field-label">A260</span>
                <input className="calc-input" type="number" step="any" value={a260} onChange={(e) => setA260(e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">A280</span>
                <input className="calc-input" type="number" step="any" value={a280} onChange={(e) => setA280(e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">A230</span>
                <input className="calc-input" type="number" step="any" value={a230} onChange={(e) => setA230(e.target.value)} />
              </label>
            </>
          )}

          {activeMode === 'protein' && (
            <>
              <label className="calc-field">
                <span className="calc-field-label">A280</span>
                <input className="calc-input" type="number" step="any" value={a280} onChange={(e) => setA280(e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Extinction Coeff (M⁻¹cm⁻¹)</span>
                <input className="calc-input" type="number" step="any" value={extCoeff} onChange={(e) => setExtCoeff(e.target.value)} placeholder="e.g. 43824" />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Molecular Weight (kDa)</span>
                <input className="calc-input" type="number" step="any" value={mw} onChange={(e) => setMw(e.target.value)} placeholder="e.g. 66.5" />
              </label>
            </>
          )}

          <label className="calc-field">
            <span className="calc-field-label">Dilution Factor</span>
            <input className="calc-input" type="number" step="any" value={dilutionFactor} onChange={(e) => setDilutionFactor(e.target.value)} />
          </label>
        </div>

        <div className="summary-grid" style={{ marginTop: '24px' }}>
          <div className="summary-item summary-item-full">
            <span className="summary-label">Concentration</span>
            <strong>{results.conc !== null ? `${formatNumber(results.conc)} ${results.concUnits}` : '--'}</strong>
            {activeMode === 'protein' && results.concUm !== null && (
              <span style={{ display: 'block', fontSize: '0.9rem', color: 'var(--color-text-muted)' }}>
                {formatNumber(results.concUm)} µM
              </span>
            )}
          </div>
          
          {(activeMode === 'dna' || activeMode === 'rna') && (
            <>
              <div className="summary-item">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="summary-label">260/280 Ratio</span>
                  {results.r260_280 !== null && (
                    <span className={`status-badge status-${results.r28Status}`} style={{ fontSize: '0.7rem' }}>
                      {results.r28Status === 'green' ? 'Good' : results.r28Status === 'yellow' ? 'Fair' : 'Poor'}
                    </span>
                  )}
                </div>
                <strong>{results.r260_280 !== null ? formatNumber(results.r260_280) : '--'}</strong>
              </div>
              <div className="summary-item">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="summary-label">260/230 Ratio</span>
                  {results.r260_230 !== null && (
                    <span className={`status-badge status-${results.r23Status}`} style={{ fontSize: '0.7rem' }}>
                      {results.r23Status === 'green' ? 'Good' : results.r23Status === 'yellow' ? 'Fair' : 'Poor'}
                    </span>
                  )}
                </div>
                <strong>{results.r260_230 !== null ? formatNumber(results.r260_230) : '--'}</strong>
              </div>
            </>
          )}
        </div>

        {results.warnings.length > 0 && (
          <div style={{ marginTop: '16px', padding: '12px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px' }}>
            <h4 style={{ margin: '0 0 8px', color: '#ef4444', fontSize: '0.9rem' }}>Purity Warnings</h4>
            <ul style={{ margin: 0, paddingLeft: '20px', color: '#b91c1c', fontSize: '0.85rem' }}>
              {results.warnings.map((w, idx) => <li key={idx}>{w}</li>)}
            </ul>
          </div>
        )}
      </section>

      <section className="subsection">
        <div className="subsection-header">
          <h3>Dilution Helper</h3>
          <p className="panel-copy">Use your calculated stock concentration to plan a working solution.</p>
        </div>

        <div className="calc-grid">
          <label className="calc-field">
            <span className="calc-field-label">Target Conc ({results.concUnits})</span>
            <input className="calc-input" type="number" step="any" value={targetConc} onChange={(e) => setTargetConc(e.target.value)} />
          </label>
          <label className="calc-field">
            <span className="calc-field-label">Total Volume (µL)</span>
            <input className="calc-input" type="number" step="any" value={totalVol} onChange={(e) => setTotalVol(e.target.value)} />
          </label>
        </div>

        {dilutionResult && !dilutionResult.error && (
          <div style={{ marginTop: '16px', padding: '16px', background: 'var(--color-primary-light)', borderRadius: '8px', color: 'var(--color-primary)' }}>
            <p style={{ margin: 0, fontWeight: 600 }}>
              Mix <span style={{ fontSize: '1.2rem' }}>{formatNumber(dilutionResult.sampleVolume)} µL</span> sample + <span style={{ fontSize: '1.2rem' }}>{formatNumber(dilutionResult.waterVolume)} µL</span> diluent.
            </p>
          </div>
        )}
        {dilutionResult && dilutionResult.error && (
          <div style={{ marginTop: '16px', padding: '12px', color: '#ef4444', fontWeight: 600 }}>
            {dilutionResult.error}
          </div>
        )}
      </section>

      <div style={{ marginTop: '32px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button type="button" className="toolbar-button" onClick={handleCopy}>
            {copyLabel}
          </button>
          <button type="button" className="toolbar-button" onClick={handlePrint}>
            Print results
          </button>
          <button type="button" className="toolbar-button" onClick={() => historyRef.current?.openSaveModal?.()}>
            Save run
          </button>
        </div>
      </div>

      <CalculatorHistory
        ref={historyRef}
        calculatorId="nanodrop"
        calculatorName="Nanodrop"
        currentInputs={{
          activeMode,
          sampleName,
          a260,
          a280,
          a230,
          dilutionFactor,
          isDsDna,
          extCoeff,
          mw,
          targetConc,
          totalVol,
        }}
        inputLabels={{
          activeMode: 'Mode',
          sampleName: 'Sample name',
          a260: 'A260',
          a280: 'A280',
          a230: 'A230',
          dilutionFactor: 'Dilution factor',
          isDsDna: 'dsDNA',
          extCoeff: 'Extinction coeff',
          mw: 'Molecular weight',
          targetConc: 'Target concentration',
          totalVol: 'Total volume',
        }}
        onReload={(inputs) => {
          if (!inputs) return;
          setActiveMode(inputs.activeMode || 'dna');
          setSampleName(inputs.sampleName ?? '');
          setA260(inputs.a260 ?? '');
          setA280(inputs.a280 ?? '');
          setA230(inputs.a230 ?? '');
          setDilutionFactor(inputs.dilutionFactor ?? '1');
          setIsDsDna(Boolean(inputs.isDsDna));
          setExtCoeff(inputs.extCoeff ?? '');
          setMw(inputs.mw ?? '');
          setTargetConc(inputs.targetConc ?? '');
          setTotalVol(inputs.totalVol ?? '');
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
