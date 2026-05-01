import { useMemo, useState } from 'react';

function createStandard(id, concentration, absorbance = '') {
  return { id, concentration, absorbance };
}

function createSample(id, name = 'Sample', absorbance = '') {
  return { id, name, absorbance };
}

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

const defaultStandards = [
  createStandard(1, '0'),
  createStandard(2, '125'),
  createStandard(3, '250'),
  createStandard(4, '500'),
  createStandard(5, '750'),
  createStandard(6, '1000'),
];

export default function BradfordBCACalculator() {
  const [mode, setMode] = useState('Bradford');
  const [standards, setStandards] = useState(defaultStandards);
  const [samples, setSamples] = useState([createSample(1, 'Sample 1')]);
  const [dilutionFactor, setDilutionFactor] = useState('1');

  const summary = useMemo(() => {
    const dilution = parseValue(dilutionFactor);

    if (dilution === null || Number.isNaN(dilution) || dilution <= 0) {
      return {
        status: 'error',
        slope: null,
        intercept: null,
        rSquared: null,
        samples: [],
        message: 'Use a valid positive dilution factor.',
      };
    }

    const validStandards = standards
      .map((row) => ({
        concentration: parseValue(row.concentration),
        absorbance: parseValue(row.absorbance),
      }))
      .filter((row) => Number.isFinite(row.concentration) && Number.isFinite(row.absorbance));

    if (validStandards.length < 2) {
      return {
        status: 'idle',
        slope: null,
        intercept: null,
        rSquared: null,
        samples: [],
        message: 'Enter at least two valid standards to fit a curve.',
      };
    }

    const n = validStandards.length;
    const sumX = validStandards.reduce((sum, row) => sum + row.concentration, 0);
    const sumY = validStandards.reduce((sum, row) => sum + row.absorbance, 0);
    const sumXY = validStandards.reduce((sum, row) => sum + row.concentration * row.absorbance, 0);
    const sumXX = validStandards.reduce((sum, row) => sum + row.concentration * row.concentration, 0);
    const slopeDenominator = n * sumXX - sumX * sumX;

    if (slopeDenominator === 0) {
      return {
        status: 'error',
        slope: null,
        intercept: null,
        rSquared: null,
        samples: [],
        message: 'Standard concentrations must not all be identical.',
      };
    }

    const slope = (n * sumXY - sumX * sumY) / slopeDenominator;
    const intercept = (sumY - slope * sumX) / n;
    const meanY = sumY / n;
    const ssTot = validStandards.reduce((sum, row) => sum + (row.absorbance - meanY) ** 2, 0);
    const ssRes = validStandards.reduce(
      (sum, row) => sum + (row.absorbance - (slope * row.concentration + intercept)) ** 2,
      0,
    );
    const rSquared = ssTot === 0 ? 1 : 1 - ssRes / ssTot;

    const minConc = Math.min(...validStandards.map((row) => row.concentration));
    const maxConc = Math.max(...validStandards.map((row) => row.concentration));

    const computedSamples = samples.map((sample) => {
      const absorbance = parseValue(sample.absorbance);
      if (!Number.isFinite(absorbance) || slope === 0) {
        return {
          ...sample,
          concentration: null,
          outsideRange: false,
        };
      }

      const concentration = ((absorbance - intercept) / slope) * dilution;
      return {
        ...sample,
        concentration,
        outsideRange: concentration < minConc || concentration > maxConc,
      };
    });

    return {
      status: rSquared < 0.95 ? 'error' : 'success',
      slope,
      intercept,
      rSquared,
      minConc,
      maxConc,
      samples: computedSamples,
      message:
        rSquared < 0.95
          ? 'Standard curve quality is poor — rerun standards'
          : 'Curve fit looks reasonable for interpolation.',
    };
  }, [dilutionFactor, samples, standards]);

  function updateStandard(id, field, value) {
    setStandards((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  function updateSample(id, field, value) {
    setSamples((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  function addStandard() {
    setStandards((current) => [...current, createStandard(Date.now(), '')]);
  }

  function removeStandard(id) {
    setStandards((current) => (current.length > 2 ? current.filter((row) => row.id !== id) : current));
  }

  function addSample() {
    setSamples((current) => [...current, createSample(Date.now(), `Sample ${current.length + 1}`)]);
  }

  function removeSample(id) {
    setSamples((current) => (current.length > 1 ? current.filter((row) => row.id !== id) : current));
  }

  const absorbanceLabel = mode === 'Bradford' ? 'OD595' : 'OD562';

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Bradford / BCA Calculator</h2>
          <p className="panel-copy">
            Calculate protein concentration from a Bradford or BCA standard curve.
          </p>
        </div>
        <span className="status-badge">Active</span>
      </div>

      <div className="mode-toggle" role="tablist" aria-label="Protein assay mode">
        {['Bradford', 'BCA'].map((option) => (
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

      <section className="subsection">
        <div className="subsection-header antibody-header-row">
          <div>
            <h3>Standards</h3>
            <p className="panel-copy">Enter BSA standards and absorbance readings to fit the curve.</p>
          </div>
          <button type="button" className="toolbar-button" onClick={addStandard}>
            Add standard
          </button>
        </div>

        <div className="table-wrap">
          <table className="calc-table">
            <thead>
              <tr>
                <th>Concentration (µg/mL)</th>
                <th>{absorbanceLabel}</th>
                <th>Row</th>
              </tr>
            </thead>
            <tbody>
              {standards.map((row) => (
                <tr key={row.id}>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      inputMode="decimal"
                      value={row.concentration}
                      onChange={(event) => updateStandard(row.id, 'concentration', event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      inputMode="decimal"
                      value={row.absorbance}
                      onChange={(event) => updateStandard(row.id, 'absorbance', event.target.value)}
                    />
                  </td>
                  <td>
                    <button type="button" className="table-row-action" onClick={() => removeStandard(row.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="subsection">
        <div className="subsection-header antibody-header-row">
          <div>
            <h3>Samples</h3>
            <p className="panel-copy">Add one or more samples and a shared dilution factor.</p>
          </div>
          <button type="button" className="toolbar-button" onClick={addSample}>
            Add sample
          </button>
        </div>

        <div className="calculator-grid">
          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Dilution factor</span>
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={dilutionFactor}
              onChange={(event) => setDilutionFactor(event.target.value)}
            />
          </label>
        </div>

        <div className="table-wrap">
          <table className="calc-table">
            <thead>
              <tr>
                <th>Sample</th>
                <th>{absorbanceLabel}</th>
                <th>Protein concentration (µg/mL)</th>
                <th>Row</th>
              </tr>
            </thead>
            <tbody>
              {summary.samples.length > 0
                ? summary.samples.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <input
                          className="calc-input table-input"
                          type="text"
                          value={row.name}
                          onChange={(event) => updateSample(row.id, 'name', event.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          className="calc-input table-input"
                          type="text"
                          inputMode="decimal"
                          value={row.absorbance}
                          onChange={(event) => updateSample(row.id, 'absorbance', event.target.value)}
                        />
                      </td>
                      <td className={row.outsideRange ? 'planner-cell-warn' : ''}>
                        {formatNumber(row.concentration)}
                      </td>
                      <td>
                        <button type="button" className="table-row-action" onClick={() => removeSample(row.id)}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))
                : samples.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <input
                          className="calc-input table-input"
                          type="text"
                          value={row.name}
                          onChange={(event) => updateSample(row.id, 'name', event.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          className="calc-input table-input"
                          type="text"
                          inputMode="decimal"
                          value={row.absorbance}
                          onChange={(event) => updateSample(row.id, 'absorbance', event.target.value)}
                        />
                      </td>
                      <td>--</td>
                      <td>
                        <button type="button" className="table-row-action" onClick={() => removeSample(row.id)}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className={`result-panel result-${summary.status}`}>
        <p className="result-formula">protein concentration = (absorbance - intercept) / slope × dilution factor</p>
        {summary.slope !== null ? (
          <>
            <p className="result-detail">Slope = {formatNumber(summary.slope)}</p>
            <p className="result-detail">Intercept = {formatNumber(summary.intercept)}</p>
            <p className="result-detail">R² = {formatNumber(summary.rSquared)}</p>
            <pre className="curve-ascii">
{`${absorbanceLabel} = ${formatNumber(summary.slope)} × concentration + ${formatNumber(summary.intercept)}
Range: ${formatNumber(summary.minConc)} - ${formatNumber(summary.maxConc)} µg/mL`}
            </pre>
          </>
        ) : null}
        <p className="result-detail">{summary.message}</p>
      </div>
    </article>
  );
}
