import { useEffect, useMemo, useRef, useState } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return '--';
  }

  if (Math.abs(value) >= 1000 || (Math.abs(value) > 0 && Math.abs(value) < 0.01)) {
    return value.toExponential(3);
  }

  return Number(value.toFixed(4)).toString();
}

function parseValue(value) {
  if (value.trim() === '') {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function getViabilityTone(value) {
  if (value >= 80) {
    return 'good';
  }

  if (value >= 60) {
    return 'warn';
  }

  return 'bad';
}

export default function ViabilityCalculator() {
  const [liveCells, setLiveCells] = useState('');
  const [deadCells, setDeadCells] = useState('');
  const [quadrantsCounted, setQuadrantsCounted] = useState('4');
  const [dilutionFactor, setDilutionFactor] = useState('1');
  const [sampleVolume, setSampleVolume] = useState('');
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
    const live = parseValue(liveCells);
    const dead = parseValue(deadCells);
    const quadrants = parseValue(quadrantsCounted);
    const dilution = parseValue(dilutionFactor);
    const volume = parseValue(sampleVolume);

    if (live === null || dead === null || quadrants === null || dilution === null) {
      return {
        status: 'idle',
        message: 'Enter live and dead counts, quadrants counted, and dilution factor.',
      };
    }

    if ([live, dead, quadrants, dilution].some((value) => Number.isNaN(value)) || Number.isNaN(volume)) {
      return {
        status: 'error',
        message: 'Use numeric values for all filled inputs.',
      };
    }

    if (live < 0 || dead < 0 || quadrants <= 0 || dilution <= 0 || (volume !== null && volume < 0)) {
      return {
        status: 'error',
        message: 'Counts cannot be negative, and quadrants/dilution must be above zero.',
      };
    }

    if (live + dead === 0) {
      return {
        status: 'error',
        message: 'Live and dead counts cannot both be zero.',
      };
    }

    const viability = (live / (live + dead)) * 100;
    const concentration = (live / quadrants) * 10000 * dilution;
    const totalLiveCells = volume === null ? null : (concentration * volume) / 1000;

    return {
      status: 'success',
      viability,
      concentration,
      totalLiveCells,
      tone: getViabilityTone(viability),
    };
  }, [deadCells, dilutionFactor, liveCells, quadrantsCounted, sampleVolume]);

  function handleCopyResults() {
    const lines = [
      'Formula: viability = live / (live + dead) x 100; concentration = (live / quadrants) x 10000 x dilution factor',
    ];

    if (result.status === 'success') {
      lines.push(`Viability: ${formatNumber(result.viability)}% viable`);
      lines.push(`Live cell concentration: ${formatNumber(result.concentration)} cells/mL`);
      if (result.totalLiveCells !== null) {
        lines.push(`Total live cells in sample: ${formatNumber(result.totalLiveCells)}`);
      }
      lines.push(`${formatNumber(result.concentration)} cells/mL, ${formatNumber(result.viability)}% viable`);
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
    printWindow.document.write(`<!DOCTYPE html><html><head><title>Viability Calculator — ${date}</title>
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
    <h1>BenchMind — Viability Calculator</h1>
    <p>${date}</p>
    <h2>Inputs</h2>
    <div class="meta">
      <div><label>Live Cells</label><strong>${liveCells}</strong></div>
      <div><label>Dead Cells</label><strong>${deadCells}</strong></div>
      <div><label>Dilution Factor</label><strong>${dilutionFactor}</strong></div>
      ${sampleVolume ? `<div><label>Total Volume</label><strong>${sampleVolume} µL</strong></div>` : ''}
    </div>
    <h2>Results</h2>
    <div class="meta">
      ${result.status === 'success' ? `
      <div><label>Viability</label><strong>${formatNumber(result.viability)}%</strong></div>
      <div><label>Live Cell Concentration</label><strong>${formatNumber(result.concentration)} cells/mL</strong></div>
      ${result.totalLiveCells !== null ? `<div><label>Total Live Cells</label><strong>${formatNumber(result.totalLiveCells)}</strong></div>` : ''}
      ` : `<div><label>Status</label><strong>${result.message}</strong></div>`}
    </div>
    <p style="margin-top:32px;font-size:11px;color:#9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
  </body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Viability Calculator</h2>
          <p className="panel-copy">
            Calculate live cell concentration and percent viability from trypan blue counts.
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

      <div className="calculator-grid">
        <label className="calc-field">
          <span className="calc-field-label">Live cells counted</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={liveCells}
            onChange={(event) => setLiveCells(event.target.value)}
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Dead cells counted</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={deadCells}
            onChange={(event) => setDeadCells(event.target.value)}
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Number of quadrants counted</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={quadrantsCounted}
            onChange={(event) => setQuadrantsCounted(event.target.value)}
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Dilution factor</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={dilutionFactor}
            onChange={(event) => setDilutionFactor(event.target.value)}
          />
        </label>

        <label className="calc-field calc-field-full">
          <span className="calc-field-label">Total sample volume (µL)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={sampleVolume}
            onChange={(event) => setSampleVolume(event.target.value)}
            placeholder="Optional"
          />
        </label>
      </div>

      <div className={`result-panel result-${result.status === 'success' ? 'success' : result.status}`}>
        <p className="result-formula">
          Formula: viability = live / (live + dead) x 100; concentration = (live / quadrants) x 10000 x dilution factor
        </p>
        {result.status === 'success' ? (
          <>
            <div className={`viability-indicator viability-${result.tone}`}>
              {formatNumber(result.viability)}% viable
            </div>
            <p className="result-value">{formatNumber(result.concentration)} cells/mL</p>
            {result.totalLiveCells !== null ? (
              <p className="result-detail">
                Total live cells in sample = {formatNumber(result.totalLiveCells)}
              </p>
            ) : null}
            <p className="result-detail">
              {formatNumber(result.concentration)} cells/mL, {formatNumber(result.viability)}% viable
            </p>
          </>
        ) : (
          <p className="result-detail">{result.message}</p>
        )}
      </div>

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <button type="button" className="toolbar-button" onClick={handleCopyResults}>
          {copyLabel}
        </button>
        <button type="button" className="toolbar-button" onClick={handlePrint}>
          Print results
        </button>
        <button type="button" className="toolbar-button" onClick={() => historyRef.current?.openSaveModal?.()}>
          Save run
        </button>
      </div>

      <CalculatorHistory
        ref={historyRef}
        calculatorId="viability"
        calculatorName="Viability"
        currentInputs={{
          liveCells,
          deadCells,
          quadrantsCounted,
          dilutionFactor,
          sampleVolume,
        }}
        inputLabels={{
          liveCells: 'Live cells counted',
          deadCells: 'Dead cells counted',
          quadrantsCounted: 'Quadrants counted',
          dilutionFactor: 'Dilution factor',
          sampleVolume: 'Sample volume (µL)',
        }}
        onReload={(inputs) => {
          if (!inputs) return;
          setLiveCells(inputs.liveCells ?? '');
          setDeadCells(inputs.deadCells ?? '');
          setQuadrantsCounted(inputs.quadrantsCounted ?? '4');
          setDilutionFactor(inputs.dilutionFactor ?? '1');
          setSampleVolume(inputs.sampleVolume ?? '');
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
