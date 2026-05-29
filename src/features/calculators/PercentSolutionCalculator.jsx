import { useEffect, useMemo, useRef, useState } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';

const massUnits = {
  g: 1,
  mg: 1e-3,
  'µg': 1e-6,
  kg: 1000,
};

const volumeUnits = {
  L: 1000,
  mL: 1,
  'µL': 1e-3,
};

function parseValue(value) {
  if (value.trim() === '') {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return '--';
  }

  if (Math.abs(value) >= 1000 || (Math.abs(value) > 0 && Math.abs(value) < 0.01)) {
    return value.toExponential(3);
  }

  return Number(value.toFixed(4)).toString();
}

export default function PercentSolutionCalculator() {
  const [mode, setMode] = useState('w/v');
  const [percentValue, setPercentValue] = useState('');
  const [massValue, setMassValue] = useState('');
  const [massUnit, setMassUnit] = useState('g');
  const [volumeValue, setVolumeValue] = useState('');
  const [volumeUnit, setVolumeUnit] = useState('mL');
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
    const percent = parseValue(percentValue);
    const mass = parseValue(massValue);
    const volume = parseValue(volumeValue);

    if ([percent, mass, volume].some((value) => Number.isNaN(value))) {
      return {
        status: 'error',
        message: 'Use numeric values for each filled field.',
      };
    }

    const blanks = [
      percent === null ? 'percent' : null,
      mass === null ? 'mass' : null,
      volume === null ? 'volume' : null,
    ].filter(Boolean);

    if (blanks.length !== 1) {
      return {
        status: 'idle',
        message: 'Leave exactly one field blank to solve it automatically.',
      };
    }

    const missing = blanks[0];

    if (mode === 'w/v') {
      const baseMassG = mass === null ? null : mass * massUnits[massUnit];
      const baseVolumeMl = volume === null ? null : volume * volumeUnits[volumeUnit];

      if ([baseMassG, baseVolumeMl, percent].some((value) => value !== null && value <= 0)) {
        return { status: 'error', message: 'Filled values must be greater than zero.' };
      }

      if (missing === 'percent') {
        const solved = (baseMassG / baseVolumeMl) * 100;
        return {
          status: 'success',
          label: '% w/v',
          value: formatNumber(solved),
          unit: '%',
          formula: '% w/v = (mass in g / volume in mL) × 100',
        };
      }

      if (missing === 'mass') {
        const solvedG = (percent / 100) * baseVolumeMl;
        const solved = solvedG / massUnits[massUnit];
        return {
          status: 'success',
          label: 'Mass',
          value: formatNumber(solved),
          unit: massUnit,
          formula: 'mass in g = (% w/v / 100) × volume in mL',
        };
      }

      const solvedMl = baseMassG / (percent / 100);
      const solved = solvedMl / volumeUnits[volumeUnit];
      return {
        status: 'success',
        label: 'Volume',
        value: formatNumber(solved),
        unit: volumeUnit,
        formula: 'volume in mL = mass in g / (% w/v / 100)',
      };
    }

    if (mode === 'v/v') {
      const baseSoluteMl = mass === null ? null : mass * volumeUnits[massUnit];
      const baseTotalMl = volume === null ? null : volume * volumeUnits[volumeUnit];

      if ([baseSoluteMl, baseTotalMl, percent].some((value) => value !== null && value <= 0)) {
        return { status: 'error', message: 'Filled values must be greater than zero.' };
      }

      if (missing === 'percent') {
        const solved = (baseSoluteMl / baseTotalMl) * 100;
        return {
          status: 'success',
          label: '% v/v',
          value: formatNumber(solved),
          unit: '%',
          formula: '% v/v = (solute volume / total volume) × 100',
        };
      }

      if (missing === 'mass') {
        const solvedMl = (percent / 100) * baseTotalMl;
        const solved = solvedMl / volumeUnits[massUnit];
        return {
          status: 'success',
          label: 'Solute volume',
          value: formatNumber(solved),
          unit: massUnit,
          formula: 'solute volume = (% v/v / 100) × total volume',
        };
      }

      const solvedMl = baseSoluteMl / (percent / 100);
      const solved = solvedMl / volumeUnits[volumeUnit];
      return {
        status: 'success',
        label: 'Total volume',
        value: formatNumber(solved),
        unit: volumeUnit,
        formula: 'total volume = solute volume / (% v/v / 100)',
      };
    }

    const baseSoluteMassG = mass === null ? null : mass * massUnits[massUnit];
    const baseTotalMassG = volume === null ? null : volume * massUnits[volumeUnit];

    if ([baseSoluteMassG, baseTotalMassG, percent].some((value) => value !== null && value <= 0)) {
      return { status: 'error', message: 'Filled values must be greater than zero.' };
    }

    if (missing === 'percent') {
      const solved = (baseSoluteMassG / baseTotalMassG) * 100;
      return {
        status: 'success',
        label: '% w/w',
        value: formatNumber(solved),
        unit: '%',
        formula: '% w/w = (solute mass / total mass) × 100',
      };
    }

    if (missing === 'mass') {
      const solvedG = (percent / 100) * baseTotalMassG;
      const solved = solvedG / massUnits[massUnit];
      return {
        status: 'success',
        label: 'Solute mass',
        value: formatNumber(solved),
        unit: massUnit,
        formula: 'solute mass = (% w/w / 100) × total mass',
      };
    }

    const solvedG = baseSoluteMassG / (percent / 100);
    const solved = solvedG / massUnits[volumeUnit];
    return {
      status: 'success',
      label: 'Total mass',
      value: formatNumber(solved),
      unit: volumeUnit,
      formula: 'total mass = solute mass / (% w/w / 100)',
    };
  }, [massUnit, massValue, mode, percentValue, volumeUnit, volumeValue]);

  function handleCopyResults() {
    const lines = [
      mode === 'w/v'
        ? 'Example: 10g NaCl in 100mL = 10% w/v'
        : mode === 'v/v'
          ? 'Example: 5mL ethanol in 100mL = 5% v/v'
          : '% w/w = (mass solute / total mass) × 100',
    ];

    if (result.status === 'success') {
      lines.push(`${result.label}: ${result.value} ${result.unit}`);
      lines.push(`Used: ${result.formula}`);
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
      ? `<div><label>${result.label}</label><strong>${result.value} ${result.unit}</strong></div>
         <div><label>Formula Used</label><strong>${result.formula}</strong></div>`
      : `<div><label>Status</label><strong>${result.message}</strong></div>`;
    const html = `<!DOCTYPE html><html><head><title>Percent Solution Calculator — ${date}</title>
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
      <h1>BenchMind — Percent Solution Calculator</h1>
      <p>${date}</p>
      <h2>Inputs</h2>
      <div class="meta">
        <div><label>Mode</label><strong>${mode}</strong></div>
        <div><label>${firstFieldLabel}</label><strong>${massValue || '--'} ${massUnit}</strong></div>
        <div><label>${secondFieldLabel}</label><strong>${volumeValue || '--'} ${volumeUnit}</strong></div>
        <div><label>Target %</label><strong>${percentValue || '--'}</strong></div>
      </div>
      <h2>Result</h2>
      <div class="meta">${resultHtml}</div>
      <p style="margin-top:32px;font-size:11px;color:#9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
    </body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  const firstFieldLabel =
    mode === 'v/v' ? 'Solute volume' : mode === 'w/w' ? 'Solute mass' : 'Mass';
  const secondFieldLabel =
    mode === 'v/v' ? 'Total volume' : mode === 'w/w' ? 'Total mass' : 'Volume';
  const firstUnits = mode === 'v/v' ? Object.keys(volumeUnits) : Object.keys(massUnits);
  const secondUnits = mode === 'w/w' ? ['g', 'mg', 'kg'] : Object.keys(volumeUnits);

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Percent Solution Calculator</h2>
          <p className="panel-copy">
            Calculate w/v, v/v, and w/w percent solutions and solve one missing field.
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

      <div className="mode-toggle" role="tablist" aria-label="Percent solution mode">
        {['w/v', 'v/v', 'w/w'].map((option) => (
          <button
            key={option}
            type="button"
            className={mode === option ? 'mode-chip mode-chip-active' : 'mode-chip'}
            onClick={() => setMode(option)}
          >
            {option}
          </button>
        ))}
      </div>

      <div className="calculator-grid">
        <label className="calc-field">
          <span className="calc-field-label">{firstFieldLabel}</span>
          <div className="calc-input-row">
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={massValue}
              onChange={(event) => setMassValue(event.target.value)}
              placeholder="Leave blank"
            />
            <select className="calc-select" value={massUnit} onChange={(event) => setMassUnit(event.target.value)}>
              {firstUnits.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>
        </label>

        <label className="calc-field">
          <span className="calc-field-label">{secondFieldLabel}</span>
          <div className="calc-input-row">
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={volumeValue}
              onChange={(event) => setVolumeValue(event.target.value)}
              placeholder="Leave blank"
            />
            <select className="calc-select" value={volumeUnit} onChange={(event) => setVolumeUnit(event.target.value)}>
              {secondUnits.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>
        </label>

        <label className="calc-field calc-field-full">
          <span className="calc-field-label">Target %</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={percentValue}
            onChange={(event) => setPercentValue(event.target.value)}
            placeholder="Leave blank"
          />
        </label>
      </div>

      <div className={`result-panel result-${result.status}`}>
        <p className="result-formula">
          {mode === 'w/v'
            ? 'Example: 10g NaCl in 100mL = 10% w/v'
            : mode === 'v/v'
              ? 'Example: 5mL ethanol in 100mL = 5% v/v'
              : '% w/w = (mass solute / total mass) × 100'}
        </p>
        {result.status === 'success' ? (
          <>
            <p className="result-value">
              {result.label} = {result.value} {result.unit}
            </p>
            <p className="result-detail">Used: {result.formula}</p>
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
        calculatorId="percentsolution"
        calculatorName="Percent Solution Calculator"
        currentInputs={{ mode, percentValue, massValue, massUnit, volumeValue, volumeUnit }}
        inputLabels={{ mode: 'Mode', percentValue: 'Target %', massValue: 'Mass/solute value', volumeValue: 'Volume value' }}
        onReload={(inputs) => {
          if (!inputs) return;
          setMode(inputs.mode ?? 'w/v');
          setPercentValue(inputs.percentValue ?? '');
          setMassValue(inputs.massValue ?? '');
          setMassUnit(inputs.massUnit ?? 'g');
          setVolumeValue(inputs.volumeValue ?? '');
          setVolumeUnit(inputs.volumeUnit ?? 'mL');
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
