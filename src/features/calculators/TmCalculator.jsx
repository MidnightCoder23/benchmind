import { useEffect, useMemo, useRef, useState } from 'react';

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
        <span className="status-badge">Active</span>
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

      <button type="button" className="toolbar-button" onClick={handleCopyResults}>
        {copyLabel}
      </button>
    </article>
  );
}
