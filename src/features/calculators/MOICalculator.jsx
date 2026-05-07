import { useEffect, useMemo, useRef, useState } from 'react';

const titerUnits = ['PFU/mL', 'TCID50/mL', 'TU/mL','gc/ml', 'IU/mL', 'vg/mL'];

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return '';
  }

  if (Math.abs(value) >= 1000 || (Math.abs(value) > 0 && Math.abs(value) < 0.01)) {
    return value.toExponential(3);
  }

  return Number(value.toFixed(4)).toString();
}

export default function MOICalculator() {
  const [cells, setCells] = useState('');
  const [moi, setMoi] = useState('');
  const [titer, setTiter] = useState('');
  const [titerUnit, setTiterUnit] = useState('PFU/mL');
  const [copyLabel, setCopyLabel] = useState('Copy results');
  const copyTimerRef = useRef(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  const result = useMemo(() => {
    const inputs = {
      cells: cells.trim() === '' ? null : Number(cells),
      moi: moi.trim() === '' ? null : Number(moi),
      titer: titer.trim() === '' ? null : Number(titer),
    };

    if (cells.trim() === '' || moi.trim() === '' || titer.trim() === '') {
      return {
        status: 'idle',
        message: 'Enter cells, MOI, and virus stock titer to calculate volume.',
      };
    }

    if (!Number.isFinite(inputs.cells) || !Number.isFinite(inputs.moi) || !Number.isFinite(inputs.titer)) {
      return {
        status: 'error',
        message: 'Use numeric values for all three inputs.',
      };
    }

    if (inputs.cells <= 0 || inputs.moi <= 0 || inputs.titer <= 0) {
      return {
        status: 'error',
        message: 'Values must be greater than zero.',
      };
    }

    const totalUnitsNeeded = inputs.cells * inputs.moi;
    const volumeMl = totalUnitsNeeded / inputs.titer;
    const volumeUl = volumeMl * 1000;

    if (!Number.isFinite(volumeMl) || volumeMl <= 0) {
      return {
        status: 'error',
        message: 'Those inputs do not produce a valid result.',
      };
    }

    return {
      status: 'success',
      totalUnitsNeeded,
      volumeMl,
      volumeUl,
    };
  }, [cells, moi, titer]);

  function handleCopyResults() {
    const lines = ['Formula: Volume = (cells x MOI) / titer'];

    if (result.status === 'success') {
      lines.push(
        `Total viral units needed: ${formatNumber(result.totalUnitsNeeded)} ${titerUnit.split('/')[0]}`,
      );
      lines.push(`Volume to add (µL): ${formatNumber(result.volumeUl)} µL`);
      lines.push(`Volume to add (mL): ${formatNumber(result.volumeMl)} mL of stock at ${titerUnit}`);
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
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>MOI Calculator</h2>
          <p className="panel-copy">
            Estimate how much virus stock to add for a target multiplicity of infection.
          </p>
        </div>
        <span className="status-badge">Active</span>
      </div>

      <div className="calculator-grid">
        <label className="calc-field">
          <span className="calc-field-label">Target cells</span>
          <div className="calc-input-row calc-input-row-single">
            <input
              className="calc-input"
              type="number"
              min="0"
              step="any"
              value={cells}
              onChange={(event) => setCells(event.target.value)}
              placeholder="e.g. 250000"
            />
          </div>
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Desired MOI</span>
          <div className="calc-input-row calc-input-row-single">
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={moi}
              onChange={(event) => setMoi(event.target.value)}
              placeholder="e.g. 5 or 1e1"
            />
          </div>
        </label>

        <label className="calc-field calc-field-full">
          <span className="calc-field-label">Virus stock titer</span>
          <div className="calc-input-row">
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={titer}
              onChange={(event) => setTiter(event.target.value)}
              placeholder="e.g. 1.2e8"
            />
            <select
              className="calc-select"
              value={titerUnit}
              onChange={(event) => setTiterUnit(event.target.value)}
              aria-label="Virus stock titer unit"
            >
              {titerUnits.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>
        </label>
      </div>

      <div className={`result-panel result-${result.status}`}>
        <p className="result-formula">Formula: Volume = (cells x MOI) / titer</p>

        {result.status === 'success' ? (
          <>
            <p className="result-detail">
              Total viral units needed = {formatNumber(result.totalUnitsNeeded)} {titerUnit.split('/')[0]}
            </p>
            <p className="result-value">{formatNumber(result.volumeUl)} µL</p>
            <p className="result-detail">
              Volume to add = {formatNumber(result.volumeMl)} mL of stock at {titerUnit}
            </p>
          </>
        ) : (
          <p className="result-detail">{result.message}</p>
        )}
      </div>

      <button type="button" className="toolbar-button" onClick={handleCopyResults}>
        {copyLabel}
      </button>
    </article>
  );
}
