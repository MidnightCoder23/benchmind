import { useEffect, useMemo, useRef, useState } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';

const nearestNeighborValues = {
  AA: { h: -7.9, s: -22.2 },
  TT: { h: -7.9, s: -22.2 },
  AT: { h: -7.2, s: -20.4 },
  TA: { h: -7.2, s: -21.3 },
  CA: { h: -8.5, s: -22.7 },
  TG: { h: -8.5, s: -22.7 },
  GT: { h: -8.4, s: -22.4 },
  AC: { h: -8.4, s: -22.4 },
  CT: { h: -7.8, s: -21.0 },
  AG: { h: -7.8, s: -21.0 },
  GA: { h: -8.2, s: -22.2 },
  TC: { h: -8.2, s: -22.2 },
  CG: { h: -10.6, s: -27.2 },
  GC: { h: -9.8, s: -24.4 },
  GG: { h: -8.0, s: -19.9 },
  CC: { h: -8.0, s: -19.9 },
};

const gasConstant = 1.987;

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return '--';
  }

  return Number(value.toFixed(2)).toString();
}

function parseValue(value) {
  if (value.trim() === '') {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function countBases(sequence) {
  const counts = { A: 0, T: 0, G: 0, C: 0 };
  for (const base of sequence) {
    counts[base] += 1;
  }
  return counts;
}

export default function TmCalculator() {
  const [sequenceInput, setSequenceInput] = useState('');
  const [primerConcentration, setPrimerConcentration] = useState('250');
  const [saltConcentration, setSaltConcentration] = useState('50');
  const [method, setMethod] = useState('wallace');
  const [copyLabel, setCopyLabel] = useState('Copy results');
  const copyTimerRef = useRef(null);
  const [historyRunToken, setHistoryRunToken] = useState(0);
  const historyRef = useRef(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  const result = useMemo(() => {
    const sequence = sequenceInput.trim().toUpperCase();
    const concentration = parseValue(primerConcentration);
    const salt = parseValue(saltConcentration);

    if (sequence === '') {
      return { status: 'idle', message: 'Enter a primer sequence to calculate Tm.' };
    }

    if (!/^[ATGC]+$/.test(sequence)) {
      return { status: 'error', message: 'Primer sequence can only contain A, T, G, and C.' };
    }

    if ([concentration, salt].some((value) => value === null || Number.isNaN(value))) {
      return { status: 'error', message: 'Use numeric values for primer and salt concentrations.' };
    }

    if (concentration <= 0 || salt <= 0) {
      return { status: 'error', message: 'Primer concentration and salt concentration must be above zero.' };
    }

    const counts = countBases(sequence);
    const length = sequence.length;
    const gcCount = counts.G + counts.C;
    const atCount = counts.A + counts.T;
    const gcPercent = (gcCount / length) * 100;

    const basicTm = 2 * atCount + 4 * gcCount;
    const wallaceTm = 69.3 + 0.41 * gcPercent - 675 / length;

    let deltaH = 0;
    let deltaS = 0;
    for (let index = 0; index < length - 1; index += 1) {
      const pair = sequence.slice(index, index + 2);
      const values = nearestNeighborValues[pair];
      if (!values) {
        return { status: 'error', message: `Missing nearest-neighbor parameters for ${pair}.` };
      }
      deltaH += values.h;
      deltaS += values.s;
    }

    const firstBase = sequence[0];
    if (firstBase === 'G' || firstBase === 'C') {
      deltaH += 0.1;
      deltaS += -2.8;
    } else {
      deltaH += 2.3;
      deltaS += 4.1;
    }

    const primerConcentrationMolar = concentration / 1e9;
    const nearestBaseTm =
      (1000 * deltaH) /
        (deltaS + gasConstant * Math.log(primerConcentrationMolar / 4)) -
      273.15;
    const saltCorrectedTm = nearestBaseTm + 16.6 * Math.log10(salt / 1000);
    const nearestTm = saltCorrectedTm;

    const methods = {
      basic: basicTm,
      wallace: wallaceTm,
      nearest: nearestTm,
    };

    return {
      status: 'success',
      sequence,
      length,
      gcCount,
      atCount,
      gcPercent,
      methods,
      selectedTm: methods[method],
      annealingTemp: methods[method] - 5,
    };
  }, [method, primerConcentration, saltConcentration, sequenceInput]);

  function handleCopyResults() {
    const lines = ['Basic = 2 x (A+T) + 4 x (G+C); Wallace = 69.3 + 0.41 x %GC - 675/length'];

    if (result.status === 'success') {
      lines.push(`Sequence: ${result.sequence}`);
      lines.push(`Length: ${result.length} bp`);
      lines.push(`GC content: ${formatNumber(result.gcPercent)}%`);
      lines.push(`GC count: ${result.gcCount}`);
      lines.push(`AT count: ${result.atCount}`);
      lines.push(`Basic: ${formatNumber(result.methods.basic)}°C`);
      lines.push(`Wallace: ${formatNumber(result.methods.wallace)}°C`);
      lines.push(`Nearest neighbor: ${formatNumber(result.methods.nearest)}°C`);
      lines.push(`Selected Tm: ${formatNumber(result.selectedTm)}°C`);
      lines.push(`Recommended annealing temperature: ${formatNumber(result.annealingTemp)}°C`);
    } else {
      lines.push(`Message: ${result.message}`);
    }

    void window.navigator.clipboard?.writeText(lines.join('\n'));

    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }

    setCopyLabel('Copied!');
    copyTimerRef.current = window.setTimeout(() => {
      setCopyLabel('Copy results');
    }, 2000);
    setHistoryRunToken((value) => value + 1);
  }

  function handlePrint() {
    const printWindow = window.open('', '_blank');
    const date = new Date().toLocaleString();
    const resultHtml = result.status === 'success'
      ? `<div><label>Sequence</label><strong>${result.sequence}</strong></div>
         <div><label>Length</label><strong>${result.length} bp</strong></div>
         <div><label>GC Content</label><strong>${formatNumber(result.gcPercent)}%</strong></div>
         <div><label>GC Count</label><strong>${result.gcCount}</strong></div>
         <div><label>AT Count</label><strong>${result.atCount}</strong></div>
         <div><label>Basic Tm</label><strong>${formatNumber(result.methods.basic)}°C</strong></div>
         <div><label>Wallace Tm</label><strong>${formatNumber(result.methods.wallace)}°C</strong></div>
         <div><label>Nearest Neighbor Tm</label><strong>${formatNumber(result.methods.nearest)}°C</strong></div>
         <div><label>Selected Tm</label><strong>${formatNumber(result.selectedTm)}°C</strong></div>
         <div><label>Annealing Temperature</label><strong>${formatNumber(result.annealingTemp)}°C</strong></div>`
      : `<div><label>Status</label><strong>${result.message}</strong></div>`;
    const html = `<!DOCTYPE html><html><head><title>Tm Calculator — ${date}</title>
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
      <h1>BenchMind — Tm Calculator</h1>
      <p>${date}</p>
      <h2>Inputs</h2>
      <div class="meta">
        <div><label>Primer Concentration</label><strong>${primerConcentration} nM</strong></div>
        <div><label>Salt Concentration</label><strong>${saltConcentration} mM</strong></div>
        <div><label>Method</label><strong>${method}</strong></div>
      </div>
      <h2>Results</h2>
      <div class="meta">${resultHtml}</div>
      <p style="margin-top:32px;font-size:11px;color:#9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
    </body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Tm Calculator</h2>
          <p className="panel-copy">
            Calculate primer melting temperature and annealing conditions.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={() => historyRef.current?.toggleHistory?.()}
            aria-label="Recent runs"
            title="Recent runs"
            style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: '32px', height: '32px', borderRadius: '999px',
              border: '1px solid var(--color-border)', background: 'var(--color-surface)',
              color: 'var(--color-text-muted)', cursor: 'pointer',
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

      <div className="calculator-grid">
        <label className="calc-field calc-field-full">
          <span className="calc-field-label">Primer sequence</span>
          <input
            className="calc-input"
            type="text"
            value={sequenceInput}
            onChange={(event) => setSequenceInput(event.target.value)}
            placeholder="e.g. ATGCGTACGTTAGC"
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Primer concentration (nM)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={primerConcentration}
            onChange={(event) => setPrimerConcentration(event.target.value)}
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Salt concentration (mM)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={saltConcentration}
            onChange={(event) => setSaltConcentration(event.target.value)}
          />
        </label>

        <label className="calc-field calc-field-full">
          <span className="calc-field-label">Method</span>
          <select className="calc-select" value={method} onChange={(event) => setMethod(event.target.value)}>
            <option value="basic">Basic (for primers under 14bp)</option>
            <option value="wallace">Wallace Rule</option>
            <option value="nearest">Nearest Neighbor (most accurate)</option>
          </select>
        </label>
      </div>

      <div className={`result-panel result-${result.status}`}>
        <p className="result-formula">
          Basic = 2 x (A+T) + 4 x (G+C); Wallace = 69.3 + 0.41 x %GC - 675/length
        </p>
        {result.status === 'success' ? (
          <>
            <div className="tm-sequence">
              {result.sequence.split('').map((base, index) => (
                <span
                  key={`${base}-${index}`}
                  className={base === 'G' || base === 'C' ? 'tm-base-gc' : 'tm-base-at'}
                >
                  {base}
                </span>
              ))}
            </div>
            <div className="tm-stats-grid">
              <div className="summary-item">
                <span className="summary-label">Length</span>
                <strong>{result.length} bp</strong>
              </div>
              <div className="summary-item">
                <span className="summary-label">GC content</span>
                <strong>{formatNumber(result.gcPercent)}%</strong>
              </div>
              <div className="summary-item">
                <span className="summary-label">GC count</span>
                <strong>{result.gcCount}</strong>
              </div>
              <div className="summary-item">
                <span className="summary-label">AT count</span>
                <strong>{result.atCount}</strong>
              </div>
            </div>
            <div className="tm-comparison-grid">
              <div className="summary-item">
                <span className="summary-label">Basic</span>
                <strong>{formatNumber(result.methods.basic)}°C</strong>
              </div>
              <div className="summary-item">
                <span className="summary-label">Wallace</span>
                <strong>{formatNumber(result.methods.wallace)}°C</strong>
              </div>
              <div className="summary-item">
                <span className="summary-label">Nearest neighbor</span>
                <strong>{formatNumber(result.methods.nearest)}°C</strong>
              </div>
            </div>
            <p className="result-detail">
              Note: Nearest Neighbor results may vary ±5°C from other tools due to parameter differences. Wallace Rule recommended for most applications.
            </p>
            <p className="result-value">{formatNumber(result.selectedTm)}°C</p>
            <p className="result-detail">Recommended annealing temperature = {formatNumber(result.annealingTemp)}°C</p>
          </>
        ) : (
          <p className="result-detail">{result.message}</p>
        )}
      </div>

      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap' }}>
        <button type="button" className="toolbar-button" onClick={handleCopyResults}>
          {copyLabel}
        </button>
        <button type="button" className="toolbar-button" onClick={() => historyRef.current?.openSaveModal?.()}>
          Save run
        </button>
        <button type="button" className="toolbar-button" onClick={handlePrint}>
          Print results
        </button>
      </div>
      <CalculatorHistory
        ref={historyRef}
        calculatorId="tm"
        calculatorName="Tm Calculator"
        currentInputs={{ sequenceInput, primerConcentration, saltConcentration, method }}
        inputLabels={{ sequenceInput: 'Primer sequence', primerConcentration: 'Primer concentration (nM)', saltConcentration: 'Salt concentration (mM)', method: 'Method' }}
        onReload={(inputs) => {
          if (!inputs) return;
          setSequenceInput(inputs.sequenceInput ?? '');
          setPrimerConcentration(inputs.primerConcentration ?? '250');
          setSaltConcentration(inputs.saltConcentration ?? '50');
          setMethod(inputs.method ?? 'wallace');
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
