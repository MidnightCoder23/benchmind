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

export default function ResuspensionCalculator() {
  const [totalCells, setTotalCells] = useState('');
  const [targetConcentration, setTargetConcentration] = useState('');
  const [currentVolume, setCurrentVolume] = useState('0');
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
    const cells = parseValue(totalCells);
    const concentration = parseValue(targetConcentration);
    const volume = parseValue(currentVolume);

    if (cells === null || concentration === null || volume === null) {
      return {
        status: 'idle',
        message: 'Enter total cells, target concentration, and current tube volume.',
      };
    }

    if ([cells, concentration, volume].some((value) => Number.isNaN(value))) {
      return {
        status: 'error',
        message: 'Use numeric values for all inputs.',
      };
    }

    if (cells <= 0 || concentration <= 0 || volume < 0) {
      return {
        status: 'error',
        message: 'Cells and target concentration must be above zero. Current volume cannot be negative.',
      };
    }

    const totalVolumeUl = (cells / concentration) * 1000;
    const mediaToAddUl = totalVolumeUl - volume;

    return {
      status: mediaToAddUl < 0 ? 'error' : 'success',
      totalVolumeUl,
      totalVolumeMl: totalVolumeUl / 1000,
      mediaToAddUl,
      mediaToAddMl: mediaToAddUl / 1000,
      message:
        mediaToAddUl < 0
          ? 'Current volume already exceeds the target resuspension volume.'
          : `Resuspend pellet in ${formatNumber(mediaToAddUl)} µL of media`,
    };
  }, [currentVolume, targetConcentration, totalCells]);

  function handleCopyResults() {
    const lines = ['Formula: total volume = total cells / target concentration x 1000'];

    if (result.status === 'success' || result.status === 'error') {
      lines.push(
        `Total volume needed: ${formatNumber(result.totalVolumeUl)} µL (${formatNumber(result.totalVolumeMl)} mL)`,
      );
      lines.push(
        `Volume of media to add: ${formatNumber(result.mediaToAddUl)} µL (${formatNumber(result.mediaToAddMl)} mL)`,
      );
      lines.push(`Message: ${result.message}`);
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
      ? `<div><label>Total Volume Needed</label><strong>${formatNumber(result.totalVolumeUl)} µL (${formatNumber(result.totalVolumeMl)} mL)</strong></div>
         <div><label>Media to Add</label><strong>${formatNumber(result.mediaToAddUl)} µL (${formatNumber(result.mediaToAddMl)} mL)</strong></div>`
      : `<div><label>Status</label><strong>${result.message}</strong></div>`;
    const html = `<!DOCTYPE html><html><head><title>Resuspension Calculator — ${date}</title>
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
      <h1>BenchMind — Resuspension Calculator</h1>
      <p>${date}</p>
      <h2>Inputs</h2>
      <div class="meta">
        <div><label>Total Cells</label><strong>${totalCells}</strong></div>
        <div><label>Target Concentration</label><strong>${targetConcentration} cells/mL</strong></div>
        <div><label>Current Volume</label><strong>${currentVolume} µL</strong></div>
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
          <h2>Resuspension Calculator</h2>
          <p className="panel-copy">
            Calculate how much media to add to a cell pellet to reach a target concentration.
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
        <label className="calc-field">
          <span className="calc-field-label">Total cells</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={totalCells}
            onChange={(event) => setTotalCells(event.target.value)}
            placeholder="e.g. 1e6"
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Target concentration (cells/mL)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={targetConcentration}
            onChange={(event) => setTargetConcentration(event.target.value)}
            placeholder="e.g. 2e6"
          />
          <span className="field-note">Output volume will be shown in µL.</span>
        </label>

        <label className="calc-field calc-field-full">
          <span className="calc-field-label">Current volume in tube (µL)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={currentVolume}
            onChange={(event) => setCurrentVolume(event.target.value)}
          />
        </label>
      </div>

      <div className={`result-panel result-${result.status}`}>
        <p className="result-formula">
          Formula: total volume = total cells / target concentration x 1000
        </p>
        {result.status === 'success' || result.status === 'error' ? (
          <>
            <p className="result-value">
              Total volume needed = {formatNumber(result.totalVolumeUl)} µL ({formatNumber(result.totalVolumeMl)} mL)
            </p>
            <p className="result-detail">
              Volume of media to add = {formatNumber(result.mediaToAddUl)} µL ({formatNumber(result.mediaToAddMl)} mL)
            </p>
            <p className="result-detail">{result.message}</p>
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
        calculatorId="resuspension"
        calculatorName="Resuspension Calculator"
        currentInputs={{ totalCells, targetConcentration, currentVolume }}
        inputLabels={{ totalCells: 'Total cells', targetConcentration: 'Target concentration', currentVolume: 'Current volume (µL)' }}
        onReload={(inputs) => {
          if (!inputs) return;
          setTotalCells(inputs.totalCells ?? '');
          setTargetConcentration(inputs.targetConcentration ?? '');
          setCurrentVolume(inputs.currentVolume ?? '0');
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
