import { useEffect, useMemo, useRef, useState } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';

const massUnits = {
  g: 1,
  mg: 1e-3,
  'µg': 1e-6,
  ng: 1e-9,
};

const moleUnits = {
  mol: 1,
  mmol: 1e-3,
  'µmol': 1e-6,
  nmol: 1e-9,
  pmol: 1e-12,
};

const molarityUnits = {
  M: 1,
  mM: 1e-3,
  'µM': 1e-6,
  nM: 1e-9,
};

const volumeUnits = {
  L: 1,
  mL: 1e-3,
  'µL': 1e-6,
};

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

function concentrationToBase(value, unit, molecularWeight) {
  if (unit === 'mg/mL') {
    return value / molecularWeight;
  }

  if (unit === 'µg/mL') {
    return value / 1000 / molecularWeight;
  }

  return value * molarityUnits[unit];
}

function pickReadable(value, units) {
  const ordered = Object.keys(units).map((unit) => ({
    unit,
    value: value / units[unit],
  }));

  const preferred = ordered.find((entry) => Math.abs(entry.value) >= 1 && Math.abs(entry.value) < 1000);
  return preferred ?? ordered[ordered.length - 1];
}

function pickReadableConcentration(value, family, molecularWeight) {
  if (family === 'mass') {
    const mgPerMl = value * molecularWeight;
    if (Math.abs(mgPerMl) >= 0.001) {
      return { value: mgPerMl, unit: 'mg/mL' };
    }

    return { value: mgPerMl * 1000, unit: 'µg/mL' };
  }

  return pickReadable(value, molarityUnits);
}

export default function MolarityCalculator() {
  const [molecularWeight, setMolecularWeight] = useState('');
  const [massValue, setMassValue] = useState('');
  const [massUnit, setMassUnit] = useState('mg');
  const [molesValue, setMolesValue] = useState('');
  const [molesUnit, setMolesUnit] = useState('µmol');
  const [concentrationValue, setConcentrationValue] = useState('');
  const [concentrationUnit, setConcentrationUnit] = useState('mM');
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
    const mw = parseValue(molecularWeight);
    const mass = parseValue(massValue);
    const moles = parseValue(molesValue);
    const concentration = parseValue(concentrationValue);
    const volume = parseValue(volumeValue);

    if (mw === null) {
      return { status: 'idle', message: 'Enter a molecular weight and leave one of the four fields blank.' };
    }

    if ([mw, mass, moles, concentration, volume].some((value) => Number.isNaN(value))) {
      return { status: 'error', message: 'Use numeric values for every filled input.' };
    }

    if (mw <= 0) {
      return { status: 'error', message: 'Molecular weight must be greater than zero.' };
    }

    const blanks = [
      mass === null ? 'mass' : null,
      moles === null ? 'moles' : null,
      concentration === null ? 'concentration' : null,
      volume === null ? 'volume' : null,
    ].filter(Boolean);

    if (blanks.length !== 1) {
      return { status: 'idle', message: 'Fill any 3 of the 4 fields and leave exactly one blank to solve it.' };
    }

    const baseMass = mass === null ? null : mass * massUnits[massUnit];
    const baseMoles = moles === null ? null : moles * moleUnits[molesUnit];
    const baseConcentration =
      concentration === null ? null : concentrationToBase(concentration, concentrationUnit, mw);
    const baseVolume = volume === null ? null : volume * volumeUnits[volumeUnit];

    if ([baseMass, baseMoles, baseConcentration, baseVolume].some((value) => value !== null && value <= 0)) {
      return { status: 'error', message: 'All filled values must be greater than zero.' };
    }

    const missing = blanks[0];

    if (missing === 'mass') {
      const solvedMoles = baseMoles ?? baseConcentration * baseVolume;
      const solvedMass = solvedMoles * mw;
      const display = pickReadable(solvedMass, massUnits);

      return {
        status: 'success',
        label: 'Mass',
        value: display.value,
        unit: display.unit,
        formula: baseMoles
          ? 'Mass = moles × molecular weight'
          : 'Mass = concentration × volume × molecular weight',
      };
    }

    if (missing === 'moles') {
      const solvedMoles = baseMass ? baseMass / mw : baseConcentration * baseVolume;
      const display = pickReadable(solvedMoles, moleUnits);

      return {
        status: 'success',
        label: 'Moles',
        value: display.value,
        unit: display.unit,
        formula: baseMass
          ? 'Moles = mass / molecular weight'
          : 'Moles = concentration × volume',
      };
    }

    if (missing === 'concentration') {
      const solvedMoles = baseMoles ?? baseMass / mw;
      const solvedConcentration = solvedMoles / baseVolume;
      const family = concentrationUnit === 'mg/mL' || concentrationUnit === 'µg/mL' ? 'mass' : 'molar';
      const display = pickReadableConcentration(solvedConcentration, family, mw);

      return {
        status: 'success',
        label: 'Concentration',
        value: display.value,
        unit: display.unit,
        formula: baseMoles
          ? 'Concentration = moles / volume'
          : 'Concentration = mass / molecular weight / volume',
      };
    }

    const solvedMoles = baseMoles ?? baseMass / mw;
    const solvedVolume = solvedMoles / baseConcentration;
    const display = pickReadable(solvedVolume, volumeUnits);

    return {
      status: 'success',
      label: 'Volume',
      value: display.value,
      unit: display.unit,
      formula: baseMoles
        ? 'Volume = moles / concentration'
        : 'Volume = mass / molecular weight / concentration',
    };
  }, [
    concentrationUnit,
    concentrationValue,
    massUnit,
    massValue,
    molecularWeight,
    molesUnit,
    molesValue,
    volumeUnit,
    volumeValue,
  ]);

  const solveFor = result?.status === 'success' ? result.label.toLowerCase() : '';
  const mass = massValue;
  const moles = molesValue;
  const concentration = concentrationValue;
  const volume = volumeValue;
  const concUnit = concentrationUnit;
  const volUnit = volumeUnit;

  const setMass = setMassValue;
  const setMoles = setMolesValue;
  const setConcentration = setConcentrationValue;
  const setVolume = setVolumeValue;
  const setConcUnit = setConcentrationUnit;
  const setVolUnit = setVolumeUnit;
  const setSolveFor = () => {};

  function handleCopyResults() {
    const lines = ['Leave one field blank to solve automatically.'];

    if (result.status === 'success') {
      lines.push(`${result.label}: ${formatNumber(result.value)} ${result.unit}`);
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
    ? `<div><label>Result</label><strong>${formatNumber(result.value)} ${result.unit}</strong></div>
       <div><label>Formula</label><strong>${result.formula}</strong></div>`
    : `<div><label>Status</label><strong>${result.message}</strong></div>`;
  const html = `<!DOCTYPE html><html><head><title>Molarity Calculator — ${date}</title>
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
    <h1>BenchMind — Molarity Calculator</h1>
    <p>${date}</p>
    <h2>Inputs</h2>
    <div class="meta">
      <div><label>Solve For</label><strong>${solveFor}</strong></div>
      <div><label>Molecular Weight</label><strong>${molecularWeight} g/mol</strong></div>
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


  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Molarity Calculator</h2>
          <p className="panel-copy">
            Convert between mass, moles, concentration, and volume for any compound.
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
          <span className="calc-field-label">Molecular weight (g/mol)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={molecularWeight}
            onChange={(event) => setMolecularWeight(event.target.value)}
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Mass</span>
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
              {Object.keys(massUnits).map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Moles</span>
          <div className="calc-input-row">
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={molesValue}
              onChange={(event) => setMolesValue(event.target.value)}
              placeholder="Leave blank"
            />
            <select className="calc-select" value={molesUnit} onChange={(event) => setMolesUnit(event.target.value)}>
              {Object.keys(moleUnits).map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Concentration</span>
          <div className="calc-input-row">
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={concentrationValue}
              onChange={(event) => setConcentrationValue(event.target.value)}
              placeholder="Leave blank"
            />
            <select
              className="calc-select"
              value={concentrationUnit}
              onChange={(event) => setConcentrationUnit(event.target.value)}
            >
              {['M', 'mM', 'µM', 'nM', 'µg/mL', 'mg/mL'].map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Volume</span>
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
              {Object.keys(volumeUnits).map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>
        </label>
      </div>

      <div className={`result-panel result-${result.status}`}>
        <p className="result-formula">Leave one field blank to solve automatically.</p>
        {result.status === 'success' ? (
          <>
            <p className="result-value">
              {result.label} = {formatNumber(result.value)} {result.unit}
            </p>
            <p className="result-detail">Used: {result.formula}</p>
          </>
        ) : (
          <p className="result-detail">{result.message}</p>
        )}
      </div>

      <button type="button" className="toolbar-button" onClick={handleCopyResults}>
        {copyLabel}
      </button>
      <button type="button" className="toolbar-button" onClick={() => historyRef.current?.openSaveModal?.()}>
        Save run
      </button>
      <button type="button" className="toolbar-button" onClick={handlePrint}>
        Print results
      </button>
      <CalculatorHistory
        ref={historyRef}
        calculatorId="molarity"
        calculatorName="Molarity Calculator"
        currentInputs={{ solveFor, molecularWeight, mass, moles, concentration, volume, concUnit, volUnit }}
        inputLabels={{ solveFor: 'Solve for', molecularWeight: 'Molecular weight', mass: 'Mass', moles: 'Moles', concentration: 'Concentration', volume: 'Volume' }}
        onReload={(inputs) => {
          if (!inputs) return;
          setSolveFor(inputs.solveFor ?? 'concentration');
          setMolecularWeight(inputs.molecularWeight ?? '');
          setMass(inputs.mass ?? '');
          setMoles(inputs.moles ?? '');
          setConcentration(inputs.concentration ?? '');
          setVolume(inputs.volume ?? '');
          setConcUnit(inputs.concUnit ?? 'mM');
          setVolUnit(inputs.volUnit ?? 'mL');
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
