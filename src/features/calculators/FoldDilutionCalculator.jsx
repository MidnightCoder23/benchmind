import { useEffect, useMemo, useRef, useState } from 'react';

const unitOptions = [
  'M',
  'mM',
  'µM',
  'nM',
  'mg/mL',
  'µg/mL',
  'ng/mL',
  'cells/mL',
  'PFU/mL',
  'custom',
];

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return '';
  }

  if (Math.abs(value) >= 1000 || (Math.abs(value) > 0 && Math.abs(value) < 0.01)) {
    return value.toExponential(3);
  }

  return Number(value.toFixed(4)).toString();
}

export default function FoldDilutionCalculator() {
  const [startingConcentration, setStartingConcentration] = useState('');
  const [concentrationUnit, setConcentrationUnit] = useState('mM');
  const [customUnit, setCustomUnit] = useState('');
  const [dilutionFactor, setDilutionFactor] = useState('10');
  const [numberOfSteps, setNumberOfSteps] = useState('6');
  const [volumePerStep, setVolumePerStep] = useState('100');
  const [deadVolumeEnabled, setDeadVolumeEnabled] = useState(false);
  const [copyLabel, setCopyLabel] = useState('Copy results');
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  function handleCopyResults() {
    const lines = [];
    const currentUnit = concentrationUnit === 'custom' ? customUnit.trim() || 'custom units' : concentrationUnit;

    result.rows.forEach((row) => {
      lines.push(
        `Step ${row.stepNumber} - Dilution Factor: ${row.dilutionRatio} | Volume: ${formatNumber(row.transferVolume + row.diluentVolume)} µL | Concentration: ${formatNumber(row.concentration)} ${currentUnit}`
      );
    });

    void window.navigator.clipboard?.writeText(lines.join('\n'));

    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }

    setCopyLabel('Copied!');
    copyTimerRef.current = window.setTimeout(() => {
      setCopyLabel('Copy results');
    }, 2000);
  }

  const result = useMemo(() => {
    const start = startingConcentration.trim() === '' ? null : Number(startingConcentration);
    const fold = dilutionFactor.trim() === '' ? null : Number(dilutionFactor);
    const steps = numberOfSteps.trim() === '' ? null : Number(numberOfSteps);
    const volume = volumePerStep.trim() === '' ? null : Number(volumePerStep);

    if ([start, fold, steps, volume].some((value) => value === null)) {
      return {
        status: 'idle',
        message: 'Enter a starting concentration, fold factor, step count, and volume per step.',
        rows: [],
      };
    }

    if ([start, fold, steps, volume].some((value) => !Number.isFinite(value))) {
      return {
        status: 'error',
        message: 'Use numeric values for concentration, factor, steps, and volume.',
        rows: [],
      };
    }

    if (start <= 0 || fold <= 1 || steps < 1 || steps > 12 || volume <= 0) {
      return {
        status: 'error',
        message: 'Concentration and volume must be above zero, factor must be greater than 1, and steps must stay between 1 and 12.',
        rows: [],
      };
    }

    if (!Number.isInteger(steps)) {
      return {
        status: 'error',
        message: 'Number of steps must be a whole number between 1 and 12.',
        rows: [],
      };
    }

    const adjustedVolume = deadVolumeEnabled ? volume * 1.1 : volume;
    const transferVolume = adjustedVolume / fold;
    const diluentVolume = adjustedVolume - transferVolume;

    const rows = Array.from({ length: steps }, (_, index) => {
      const stepNumber = index + 1;
      const ratioValue = fold ** stepNumber;
      const concentration = start / ratioValue;

      return {
        stepNumber,
        dilutionRatio: `1:${formatNumber(ratioValue)}`,
        concentration,
        transferVolume,
        diluentVolume,
      };
    });

    return {
      status: 'success',
      adjustedVolume,
      rows,
    };
  }, [deadVolumeEnabled, dilutionFactor, numberOfSteps, startingConcentration, volumePerStep]);

  const displayUnit = concentrationUnit === 'custom' ? customUnit.trim() || 'custom units' : concentrationUnit;

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Serial / Fold Dilution Calculator</h2>
          <p className="panel-copy">
            Plan a serial dilution series with transfer volumes and step-by-step concentrations.
          </p>
        </div>
        <span className="status-badge">Active</span>
      </div>

      <div className="calculator-grid">
        <label className="calc-field">
          <span className="calc-field-label">Starting concentration</span>
          <div className="calc-input-row">
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={startingConcentration}
              onChange={(event) => setStartingConcentration(event.target.value)}
              placeholder="e.g. 10"
            />
            <select
              className="calc-select"
              value={concentrationUnit}
              onChange={(event) => setConcentrationUnit(event.target.value)}
              aria-label="Starting concentration unit"
            >
              {unitOptions.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Dilution factor</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={dilutionFactor}
            onChange={(event) => setDilutionFactor(event.target.value)}
            placeholder="e.g. 10"
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Number of steps</span>
          <input
            className="calc-input"
            type="text"
            inputMode="numeric"
            value={numberOfSteps}
            onChange={(event) => setNumberOfSteps(event.target.value)}
            placeholder="1-12"
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Volume per step (µL)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={volumePerStep}
            onChange={(event) => setVolumePerStep(event.target.value)}
          />
        </label>

        {concentrationUnit === 'custom' ? (
          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Custom unit label</span>
            <input
              className="calc-input"
              type="text"
              value={customUnit}
              onChange={(event) => setCustomUnit(event.target.value)}
              placeholder="e.g. AU/mL"
            />
          </label>
        ) : null}

        <label className="toggle-field calc-field-full">
          <span className="calc-field-label">Dead volume</span>
          <span className="toggle-copy">Add 10% extra to each step for pipetting loss.</span>
          <button
            type="button"
            className={deadVolumeEnabled ? 'toggle-button toggle-button-on' : 'toggle-button'}
            onClick={() => setDeadVolumeEnabled((current) => !current)}
            aria-pressed={deadVolumeEnabled}
          >
            <span className="toggle-thumb" aria-hidden="true" />
          </button>
        </label>
      </div>

      <div className={`result-panel result-${result.status}`}>
        <p className="result-formula">
          Formula: stock to take = final volume / fold factor, diluent = final volume - stock to take
        </p>
        {result.status === 'success' ? (
          <p className="result-detail">
            Concentration at step N = starting concentration / (fold factor^N). Final step volume used here: {formatNumber(result.adjustedVolume)} µL.
          </p>
        ) : (
          <p className="result-detail">{result.message}</p>
        )}
      </div>

      {result.rows.length > 0 ? (
        <div className="table-wrap">
          <table className="calc-table">
            <thead>
              <tr>
                <th>Step</th>
                <th>Dilution ratio</th>
                <th>Concentration</th>
                <th>Take from previous (µL)</th>
                <th>Diluent to add (µL)</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row) => (
                <tr key={row.stepNumber}>
                  <td>{row.stepNumber}</td>
                  <td>{row.dilutionRatio}</td>
                  <td>
                    {formatNumber(row.concentration)} {displayUnit}
                  </td>
                  <td>{formatNumber(row.transferVolume)}</td>
                  <td>{formatNumber(row.diluentVolume)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {result.status === 'success' ? (
        <div className="planner-toolbar" style={{ marginTop: '16px' }}>
          <button type="button" className="toolbar-button" onClick={handleCopyResults}>
            {copyLabel}
          </button>
        </div>
      ) : null}
    </article>
  );
}
