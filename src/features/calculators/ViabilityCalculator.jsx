import { useEffect, useMemo, useRef, useState } from 'react';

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
        <span className="status-badge">Active</span>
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

      <button type="button" className="toolbar-button" onClick={handleCopyResults}>
        {copyLabel}
      </button>
    </article>
  );
}
