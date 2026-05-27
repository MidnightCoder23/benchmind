import { useEffect, useMemo, useRef, useState } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';
import {
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

function createStandard(id, concentration) {
  return {
    id,
    concentration,
    replicates: ['', '', ''],
  };
}

function createSample(id, name = `Sample ${id}`) {
  return {
    id,
    name,
    replicates: ['', '', ''],
  };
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

function mean(values) {
  const valid = values.filter((value) => Number.isFinite(value));
  if (valid.length === 0) {
    return null;
  }

  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

function solve3x3(matrix, vector) {
  const augmented = matrix.map((row, index) => [...row, vector[index]]);

  for (let pivot = 0; pivot < 3; pivot += 1) {
    let bestRow = pivot;
    for (let row = pivot + 1; row < 3; row += 1) {
      if (Math.abs(augmented[row][pivot]) > Math.abs(augmented[bestRow][pivot])) {
        bestRow = row;
      }
    }

    if (Math.abs(augmented[bestRow][pivot]) < 1e-12) {
      return null;
    }

    if (bestRow !== pivot) {
      [augmented[pivot], augmented[bestRow]] = [augmented[bestRow], augmented[pivot]];
    }

    const pivotValue = augmented[pivot][pivot];
    for (let col = pivot; col < 4; col += 1) {
      augmented[pivot][col] /= pivotValue;
    }

    for (let row = 0; row < 3; row += 1) {
      if (row === pivot) {
        continue;
      }

      const factor = augmented[row][pivot];
      for (let col = pivot; col < 4; col += 1) {
        augmented[row][col] -= factor * augmented[pivot][col];
      }
    }
  }

  return [augmented[0][3], augmented[1][3], augmented[2][3]];
}

function linearRegression(points) {
  const n = points.length;
  if (n < 2) {
    return null;
  }

  const sumX = points.reduce((sum, point) => sum + point.x, 0);
  const sumY = points.reduce((sum, point) => sum + point.y, 0);
  const sumXY = points.reduce((sum, point) => sum + point.x * point.y, 0);
  const sumXX = points.reduce((sum, point) => sum + point.x * point.x, 0);
  const denominator = n * sumXX - sumX * sumX;

  if (Math.abs(denominator) < 1e-12) {
    return null;
  }

  const slope = (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;
  const meanY = sumY / n;
  const ssTot = points.reduce((sum, point) => sum + (point.y - meanY) ** 2, 0);
  const ssRes = points.reduce((sum, point) => sum + (point.y - (slope * point.x + intercept)) ** 2, 0);

  return {
    type: 'linear',
    slope,
    intercept,
    rSquared: ssTot === 0 ? 1 : 1 - ssRes / ssTot,
    predict: (x) => slope * x + intercept,
    equation: `y = ${formatNumber(slope)}x ${intercept >= 0 ? '+ ' : '- '}${formatNumber(Math.abs(intercept))}`,
  };
}

function quadraticRegression(points) {
  if (points.length < 3) {
    return null;
  }

  const n = points.length;
  const sumX = points.reduce((sum, point) => sum + point.x, 0);
  const sumX2 = points.reduce((sum, point) => sum + point.x ** 2, 0);
  const sumX3 = points.reduce((sum, point) => sum + point.x ** 3, 0);
  const sumX4 = points.reduce((sum, point) => sum + point.x ** 4, 0);
  const sumY = points.reduce((sum, point) => sum + point.y, 0);
  const sumXY = points.reduce((sum, point) => sum + point.x * point.y, 0);
  const sumX2Y = points.reduce((sum, point) => sum + point.x ** 2 * point.y, 0);

  const coefficients = solve3x3(
    [
      [sumX4, sumX3, sumX2],
      [sumX3, sumX2, sumX],
      [sumX2, sumX, n],
    ],
    [sumX2Y, sumXY, sumY],
  );

  if (!coefficients) {
    return null;
  }

  const [a, b, c] = coefficients;
  const meanY = sumY / n;
  const ssTot = points.reduce((sum, point) => sum + (point.y - meanY) ** 2, 0);
  const ssRes = points.reduce((sum, point) => sum + (point.y - (a * point.x ** 2 + b * point.x + c)) ** 2, 0);
  const r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;

  console.log('Quadratic coefficients: a=', a, 'b=', b, 'c=', c);
  console.log('R2=', r2);

  return {
    type: 'quadratic',
    a,
    b,
    c,
    rSquared: r2,
    predict: (x) => a * x ** 2 + b * x + c,
    equation: `y = ${formatNumber(a)}x² ${b >= 0 ? '+ ' : '- '}${formatNumber(Math.abs(b))}x ${c >= 0 ? '+ ' : '- '}${formatNumber(Math.abs(c))}`,
  };
}

function evaluateReplicateFlags(replicates) {
  const numeric = replicates.map((value) => parseValue(value));
  const filled = numeric.filter((value) => Number.isFinite(value));

  if (filled.length < 3) {
    return [false, false, false];
  }

  return numeric.map((value, index) => {
    if (!Number.isFinite(value)) {
      return false;
    }

    const others = numeric.filter((_, otherIndex) => otherIndex !== index);
    const otherAverage = mean(others);

    if (!Number.isFinite(otherAverage)) {
      return false;
    }

    if (otherAverage === 0) {
      return Math.abs(value) > 0;
    }

    return Math.abs(value - otherAverage) / Math.abs(otherAverage) > 0.15;
  });
}

function summarizeReplicates(replicates) {
  const numeric = replicates.map((value) => parseValue(value));
  const average = mean(numeric);
  const flags = evaluateReplicateFlags(replicates);

  return {
    numeric,
    average,
    flags,
  };
}

function fitLabel(fit) {
  if (!fit) {
    return '--';
  }

  if (fit.type === 'linear') {
    return `y = ${formatNumber(fit.slope)}x ${fit.intercept >= 0 ? '+ ' : '- '}${formatNumber(Math.abs(fit.intercept))}`;
  }

  return `y = ${formatNumber(fit.a)}x² ${fit.b >= 0 ? '+ ' : '- '}${formatNumber(Math.abs(fit.b))}x ${fit.c >= 0 ? '+ ' : '- '}${formatNumber(Math.abs(fit.c))}`;
}

function makeFitPoints(fit, minX, maxX) {
  if (!fit || !Number.isFinite(minX) || !Number.isFinite(maxX)) {
    return [];
  }

  const span = Math.max(maxX - minX, 0.2);
  const start = Math.max(0, minX - span * 0.08);
  const end = maxX + span * 0.08;
  const steps = 60;
  const points = [];

  for (let index = 0; index <= steps; index += 1) {
    const x = start + ((end - start) * index) / steps;
    points.push({
      absorbance: x,
      fitConcentration: fit.predict(x),
    });
  }

  return points;
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  return (
    <div className="graph-tooltip">
      <p className="graph-tooltip-label">Absorbance: {formatNumber(label)}</p>
      {payload.map((entry) => (
        <p key={entry.dataKey} className="graph-tooltip-line">
          {entry.name}: {formatNumber(entry.value)}
        </p>
      ))}
    </div>
  );
}

const defaultStandards = [
  createStandard(1, '0'),
  createStandard(2, '25'),
  createStandard(3, '125'),
  createStandard(4, '250'),
  createStandard(5, '500'),
  createStandard(6, '750'),
  createStandard(7, '1000'),
  createStandard(8, '1500'),
  createStandard(9, '2000'),
];

export default function BradfordBCACalculator() {
  const [mode, setMode] = useState('BCA');
  const [standards, setStandards] = useState(defaultStandards);
  const [samples, setSamples] = useState([createSample(1)]);
  const [dilutionFactor, setDilutionFactor] = useState('10');
  const [targetMass, setTargetMass] = useState('500');
  const [infoOpen, setInfoOpen] = useState(false);
  const [copyLabel, setCopyLabel] = useState('Copy results');
  const [historyRunToken, setHistoryRunToken] = useState(0);
  const copyTimerRef = useRef(null);
  const historyRef = useRef(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  function handleCopyResults() {
    const lines = [];
    if (analysis.bestFit) {
      lines.push(`Curve Fit: y = ${analysis.bestFit.equation}`);
      lines.push(`R² = ${formatNumber(analysis.bestFit.rSquared)}`);
    }

    analysis.sampleResults.forEach((res) => {
      lines.push(
        `Sample ${res.id} (${res.name}) - Curve Conc: ${formatNumber(res.curveConcentration)} µg/mL | Actual Stock: ${formatNumber(res.actualStockConcentration)} µg/mL | Volume for target: ${formatNumber(res.volumeForTargetMass)} µL`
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
    setHistoryRunToken((value) => value + 1);
  }

  function handlePrint() {
    const printWindow = window.open('', '_blank');
    const date = new Date().toLocaleString();

    const sampleRows = displaySamples
      .map(row => `
        <tr>
          <td>${row.name}</td>
          <td>${formatNumber(row.averageAbsorbance)}</td>
          <td>${formatNumber(row.curveConcentration)}</td>
          <td>${formatNumber(row.actualStockConcentration)}</td>
          <td>${formatNumber(row.stockConcentrationPerUl)}</td>
          <td>${formatNumber(row.volumeForTargetMass)}</td>
        </tr>
      `).join('');

    const standardRows = standards
      .map(row => {
        const s = summarizeReplicates(row.replicates);
        return `<tr>
          <td>${row.concentration}</td>
          <td>${row.replicates[0] || '--'}</td>
          <td>${row.replicates[1] || '--'}</td>
          <td>${row.replicates[2] || '--'}</td>
          <td>${formatNumber(s.average)}</td>
        </tr>`;
      }).join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>BCA / Bradford Results — ${date}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 32px; color: #111; font-size: 13px; }
          h1 { font-size: 20px; margin-bottom: 4px; }
          h2 { font-size: 15px; margin: 24px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
          p { margin: 4px 0; color: #444; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; }
          th { background: #f3f4f6; text-align: left; padding: 6px 8px; font-size: 12px; border: 1px solid #e5e7eb; }
          td { padding: 6px 8px; border: 1px solid #e5e7eb; font-size: 12px; }
          .meta { display: flex; gap: 32px; margin: 12px 0; }
          .meta div { background: #f9fafb; padding: 8px 12px; border-radius: 4px; border: 1px solid #e5e7eb; }
          .meta label { font-size: 11px; color: #6b7280; display: block; }
          .meta strong { font-size: 14px; }
          @media print { body { padding: 16px; } }
        </style>
      </head>
      <body>
        <h1>BenchMind — ${mode} Protein Assay</h1>
        <p>${date}</p>

        <div class="meta">
          <div><label>Assay mode</label><strong>${mode}</strong></div>
          <div><label>Dilution factor</label><strong>1:${dilutionFactor}</strong></div>
          <div><label>Target mass</label><strong>${targetMass} µg</strong></div>
          <div><label>Best fit</label><strong>${bestFitLabel}</strong></div>
          ${analysis.bestFit ? `<div><label>R²</label><strong>${formatNumber(analysis.bestFit.rSquared)}</strong></div>` : ''}
        </div>

        ${analysis.bestFit ? `<p><strong>Equation:</strong> ${analysis.bestFit.equation}</p>` : ''}

        <h2>Standards</h2>
        <table>
          <thead>
            <tr>
              <th>Concentration (µg/mL)</th>
              <th>Rep 1</th>
              <th>Rep 2</th>
              <th>Rep 3</th>
              <th>Average absorbance</th>
            </tr>
          </thead>
          <tbody>${standardRows}</tbody>
        </table>

        <h2>Sample Results</h2>
        <table>
          <thead>
            <tr>
              <th>Sample</th>
              <th>Avg absorbance</th>
              <th>Curve conc. (µg/mL)</th>
              <th>Actual stock (µg/mL)</th>
              <th>Stock (µg/µL)</th>
              <th>Vol for target (µL)</th>
            </tr>
          </thead>
          <tbody>${sampleRows}</tbody>
        </table>

        <p style="margin-top: 32px; font-size: 11px; color: #9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
      </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  const assay = mode === 'Bradford' ? 'OD595' : 'OD562';

  const analysis = useMemo(() => {
    const dilution = parseValue(dilutionFactor);
    const target = parseValue(targetMass);

    if (dilution === null || Number.isNaN(dilution) || dilution <= 0) {
      return {
        status: 'error',
        message: 'Sample dilution factor must be a positive number.',
      };
    }

    if (target === null || Number.isNaN(target) || target <= 0) {
      return {
        status: 'error',
        message: 'Target mass must be a positive number.',
      };
    }

    const standardsParsed = standards
      .map((row) => ({
        id: row.id,
        concentration: parseValue(row.concentration),
        ...summarizeReplicates(row.replicates),
      }))
      .filter((row) => Number.isFinite(row.concentration) && Number.isFinite(row.average));

    const sortedStandards = [...standardsParsed].sort((left, right) => left.concentration - right.concentration);

    if (sortedStandards.length < 2) {
      return {
        status: 'idle',
        message: 'Enter at least two valid standards to fit a curve.',
      };
    }

    const minAbsorbance = Math.min(...sortedStandards.map((row) => row.average));
    const maxAbsorbance = Math.max(...sortedStandards.map((row) => row.average));
    const minConc = Math.min(...sortedStandards.map((row) => row.concentration));
    const maxConc = Math.max(...sortedStandards.map((row) => row.concentration));

    const linear = linearRegression(
      sortedStandards.map((row) => ({ x: row.average, y: row.concentration })),
    );
    const quadratic = quadraticRegression(
      sortedStandards.map((row) => ({ x: row.average, y: row.concentration })),
    );

    const fitCandidates = [linear, quadratic].filter(Boolean);
    const bestFit =
      fitCandidates.length === 0
        ? null
        : fitCandidates.reduce((winner, candidate) =>
            candidate.rSquared > winner.rSquared ? candidate : winner,
          );

    const samplesComputed = samples.map((sample) => {
      const numericReplicates = sample.replicates.map((replicate) => parseValue(replicate));
      const averageAbsorbance = mean(numericReplicates);
      const replicateFlags = evaluateReplicateFlags(sample.replicates);
      const curveConcentration =
        bestFit && Number.isFinite(averageAbsorbance) ? bestFit.predict(averageAbsorbance) : null;
      const actualStockConcentration =
        Number.isFinite(curveConcentration) ? curveConcentration * dilution : null;
      const stockConcentrationPerUl =
        Number.isFinite(actualStockConcentration) ? actualStockConcentration / 1000 : null;
      const volumeForTargetMass =
        Number.isFinite(stockConcentrationPerUl) && stockConcentrationPerUl > 0
          ? target / stockConcentrationPerUl
          : null;
      const outsideStandardRange =
        Number.isFinite(averageAbsorbance) &&
        (averageAbsorbance < minAbsorbance || averageAbsorbance > maxAbsorbance);

      return {
        ...sample,
        numericReplicates,
        replicateFlags,
        averageAbsorbance,
        curveConcentration,
        actualStockConcentration,
        stockConcentrationPerUl,
        volumeForTargetMass,
        outsideStandardRange,
      };
    });

    const bestFitLine = bestFit ? makeFitPoints(bestFit, minAbsorbance, maxAbsorbance) : [];
    const standardPoints = sortedStandards.map((row) => ({
      absorbance: row.average,
      concentration: row.concentration,
    }));
    const samplePoints = samplesComputed
      .filter((sample) => Number.isFinite(sample.averageAbsorbance) && Number.isFinite(sample.curveConcentration))
      .map((sample) => ({
        absorbance: sample.averageAbsorbance,
        concentration: sample.curveConcentration,
        name: sample.name,
      }));

    return {
      status: bestFit && bestFit.rSquared < 0.95 ? 'error' : 'success',
      message:
        bestFit && bestFit.rSquared < 0.95
          ? 'Standard curve quality is poor — rerun standards.'
          : 'Curve fit is suitable for interpolation.',
      dilution,
      target,
      standardsParsed,
      minAbsorbance,
      maxAbsorbance,
      minConc,
      maxConc,
      linear,
      quadratic,
      bestFit,
      bestFitLine,
      standardPoints,
      samplePoints,
      samplesComputed,
    };
  }, [dilutionFactor, samples, standards, targetMass]);

  function updateStandard(id, field, value) {
    setStandards((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  function updateStandardReplicate(id, replicateIndex, value) {
    setStandards((current) =>
      current.map((row) => {
        if (row.id !== id) {
          return row;
        }

        const replicates = [...row.replicates];
        replicates[replicateIndex] = value;
        return { ...row, replicates };
      }),
    );
  }

  function updateSample(id, field, value) {
    setSamples((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  function updateReplicate(id, replicateIndex, value) {
    setSamples((current) =>
      current.map((row) => {
        if (row.id !== id) {
          return row;
        }

        const replicates = [...row.replicates];
        replicates[replicateIndex] = value;
        return { ...row, replicates };
      }),
    );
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

  function renderFitCard(title, fit, isBest) {
    if (!fit) {
      return (
        <section className="fit-card">
          <h4>{title}</h4>
          <p className="panel-copy">Need more standards to calculate this fit.</p>
        </section>
      );
    }

    const poorQuality = fit.rSquared < 0.95;
    const className = isBest
      ? 'fit-card fit-card-best'
      : poorQuality
        ? 'fit-card fit-card-bad'
        : 'fit-card';

    return (
      <section className={className}>
        <h4>{title}</h4>
        <p className="fit-equation">{fit.equation}</p>
        <p className={poorQuality ? 'result-alert' : 'panel-copy'}>R² = {formatNumber(fit.rSquared)}</p>
        {poorQuality ? <p className="result-alert">Standard curve quality is poor — rerun standards.</p> : null}
      </section>
    );
  }

  const bestFitLabel = analysis.bestFit ? (analysis.bestFit.type === 'linear' ? 'Linear' : 'Quadratic') : '--';
  const graphTitle = analysis.bestFit ? analysis.bestFit.equation : 'No fit available';
  const displaySamples =
    analysis.samplesComputed ??
    samples.map((sample) => ({
      ...sample,
      replicateFlags: [false, false, false],
      averageAbsorbance: null,
      curveConcentration: null,
      actualStockConcentration: null,
      stockConcentrationPerUl: null,
      volumeForTargetMass: null,
      outsideStandardRange: false,
    }));
  const displayBestFitLine = analysis.bestFitLine ?? [];
  const displayStandardPoints = analysis.standardPoints ?? [];
  const displaySamplePoints = analysis.samplePoints ?? [];

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Bradford / BCA Calculator</h2>
          <p className="panel-copy">
            Calculate protein concentration from a Bradford or BCA standard curve.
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
            <p className="panel-copy">
              Pre-filled BSA standards span the real BCA kit range. Enter absorbance to build the curve.
            </p>
          </div>
          <button type="button" className="toolbar-button" onClick={addStandard}>
            Add standard
          </button>
        </div>

        <div className="table-wrap">
          <table className="calc-table">
            <thead>
              <tr>
                <th>Concentration (<span style={{ textTransform: 'none' }}>&micro;g/mL</span>)</th>
                <th>Rep 1 ({assay})</th>
                <th>Rep 2 ({assay})</th>
                <th>Rep 3 ({assay})</th>
                <th>Average absorbance</th>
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
                  {row.replicates.map((replicate, index) => (
                    <td key={`${row.id}-replicate-${index}`} className="sample-replicate-cell">
                      <input
                        className={
                          summarizeReplicates(row.replicates).flags[index]
                            ? 'calc-input table-input replicate-warning'
                            : 'calc-input table-input'
                        }
                        type="text"
                        inputMode="decimal"
                        value={replicate}
                        onChange={(event) => updateStandardReplicate(row.id, index, event.target.value)}
                      />
                      {summarizeReplicates(row.replicates).flags[index] ? (
                        <span className="field-note result-alert">Outlier</span>
                      ) : null}
                    </td>
                  ))}
                  <td>{formatNumber(summarizeReplicates(row.replicates).average)}</td>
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
            <h3>Curve Fit</h3>
            <p className="panel-copy">Linear and quadratic regressions are shown side by side. The best fit is highlighted.</p>
          </div>
        </div>

        <div className="fit-grid">
          {renderFitCard('Linear regression', analysis.linear, analysis.bestFit?.type === 'linear')}
          {renderFitCard('Quadratic regression', analysis.quadratic, analysis.bestFit?.type === 'quadratic')}
        </div>
      </section>

      <section className="subsection">
        <div className="subsection-header antibody-header-row">
          <div>
            <h3>Samples</h3>
            <p className="panel-copy">
              Each sample uses triplicate absorbance readings and the shared dilution factor below.
            </p>
          </div>
          <button type="button" className="toolbar-button" onClick={addSample}>
            Add sample
          </button>
        </div>

        <div className="calculator-grid">
          <label className="calc-field">
            <span className="calc-field-label">Sample was diluted 1:X before assay</span>
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={dilutionFactor}
              onChange={(event) => setDilutionFactor(event.target.value)}
            />
          </label>
          <label className="calc-field">
            <span className="calc-field-label">Target mass (&micro;g)</span>
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={targetMass}
              onChange={(event) => setTargetMass(event.target.value)}
            />
          </label>
        </div>

        <div className="table-wrap">
          <table className="calc-table protein-table">
            <thead>
              <tr>
                <th>Sample</th>
                <th>Rep 1 ({assay})</th>
                <th>Rep 2 ({assay})</th>
                <th>Rep 3 ({assay})</th>
                <th>Average absorbance</th>
                <th>Curve conc. (<span style={{ textTransform: 'none' }}>&micro;g/mL</span>)</th>
                <th>Actual stock (<span style={{ textTransform: 'none' }}>&micro;g/mL</span>)</th>
                <th>Stock (<span style={{ textTransform: 'none' }}>&micro;g/&micro;L</span>)</th>
                <th>Volume for target mass (<span style={{ textTransform: 'none' }}>&micro;L</span>)</th>
                <th>Row</th>
              </tr>
            </thead>
            <tbody>
              {displaySamples.map((row) => (
                <tr key={row.id} className={row.outsideStandardRange ? 'planner-row-warn' : ''}>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      value={row.name}
                      onChange={(event) => updateSample(row.id, 'name', event.target.value)}
                    />
                  </td>
                  {row.replicates.map((replicate, index) => (
                    <td key={`${row.id}-${index}`} className="sample-replicate-cell">
                      <input
                        className={row.replicateFlags[index] ? 'calc-input table-input replicate-warning' : 'calc-input table-input'}
                        type="text"
                        inputMode="decimal"
                        value={replicate}
                        onChange={(event) => updateReplicate(row.id, index, event.target.value)}
                      />
                      {row.replicateFlags[index] ? <span className="field-note result-alert">Outlier — check pipetting</span> : null}
                    </td>
                  ))}
                  <td>{formatNumber(row.averageAbsorbance)}</td>
                  <td>{formatNumber(row.curveConcentration)}</td>
                  <td>{formatNumber(row.actualStockConcentration)}</td>
                  <td>{formatNumber(row.stockConcentrationPerUl)}</td>
                  <td>{formatNumber(row.volumeForTargetMass)}</td>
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

      <section className="subsection">
        <div className="subsection-header antibody-header-row">
          <div>
            <h3>Graph</h3>
            <p className="panel-copy">
              Standards are blue, samples are red, and the best fit line is drawn through the standards.
            </p>
          </div>
        </div>

        <div className="graph-meta">
          <div>
            <strong>Best fit:</strong> {bestFitLabel}
          </div>
          <div>
            <strong>Equation:</strong> {graphTitle}
          </div>
          {analysis.bestFit ? (
            <div>
              <strong>R²:</strong> {formatNumber(analysis.bestFit.rSquared)}
            </div>
          ) : null}
        </div>

        <div className="protein-graph">
          <ResponsiveContainer width="100%" height={380}>
            <ComposedChart margin={{ top: 18, right: 24, bottom: 20, left: 12 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                type="number"
                dataKey="absorbance"
                name="Absorbance"
                label={{ value: assay, position: 'insideBottom', offset: -5 }}
              />
              <YAxis
                type="number"
                dataKey="concentration"
                name="Concentration"
                label={{ value: 'Concentration (&micro;g/mL)', angle: -90, position: 'insideLeft' }}
              />
              <Tooltip content={<CustomTooltip />} />
              {displayBestFitLine.length > 0 ? (
                <Line
                  data={displayBestFitLine}
                  type="monotone"
                  dataKey="fitConcentration"
                  name={`${bestFitLabel} fit`}
                  stroke="#2a7a4b"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
              ) : null}
              <Scatter
                data={displayStandardPoints}
                name="Standards"
                fill="#2563eb"
                stroke="#2563eb"
              >
                <LabelList dataKey="concentration" position="top" fill="#2563eb" />
              </Scatter>
              <Scatter
                data={displaySamplePoints}
                name="Samples"
                fill="#dc2626"
                stroke="#dc2626"
              >
                <LabelList dataKey="name" position="top" fill="#dc2626" />
              </Scatter>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className={`result-panel result-${analysis.status}`}>
        <p className="result-formula">protein concentration = (absorbance - intercept) / slope × dilution factor</p>
        {analysis.bestFit ? (
          <>
            <p className="result-detail">Best fit: {bestFitLabel}</p>
            <p className="result-detail">Equation: {analysis.bestFit.equation}</p>
            <p className="result-detail">R² = {formatNumber(analysis.bestFit.rSquared)}</p>
            <p className="result-detail">
              Standard range: {formatNumber(analysis.minAbsorbance)} - {formatNumber(analysis.maxAbsorbance)} {assay}
            </p>
            {analysis.bestFit.rSquared < 0.95 ? (
              <p className="result-alert">Standard curve quality is poor — rerun standards.</p>
            ) : null}
          </>
        ) : null}
        <p className="result-detail">{analysis.message}</p>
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
        calculatorId="bca"
        calculatorName="Bradford / BCA"
        currentInputs={{
          mode,
          standards,
          samples,
          dilutionFactor,
          targetMass,
        }}
        inputLabels={{
          mode: 'Mode',
          standards: 'Standards',
          samples: 'Samples',
          dilutionFactor: 'Dilution factor',
          targetMass: 'Target mass',
        }}
        onReload={(inputs) => {
          if (!inputs) return;
          setMode(inputs.mode || 'BCA');
          setStandards(Array.isArray(inputs.standards) ? inputs.standards.map((row) => ({ ...row, replicates: Array.isArray(row.replicates) ? [...row.replicates] : ['', '', ''] })) : defaultStandards);
          setSamples(Array.isArray(inputs.samples) ? inputs.samples.map((row) => ({ ...row, replicates: Array.isArray(row.replicates) ? [...row.replicates] : ['', '', ''] })) : [createSample(1)]);
          setDilutionFactor(inputs.dilutionFactor ?? '10');
          setTargetMass(inputs.targetMass ?? '500');
        }}
        runToken={historyRunToken}
      />

      <details className="info-panel" open={infoOpen} onToggle={(event) => setInfoOpen(event.currentTarget.open)}>
        <summary>How this works</summary>
        <div className="info-panel-body">
          <p>
            10&micro;L of sample is added to 200&micro;L BCA reagent. The standard curve is built from undiluted BSA standards run under
            identical conditions.
          </p>
          <p>
            The absorbance of your sample is back-calculated from the standard curve to give concentration in the assay context
            (&micro;g/mL at 1:10 dilution).
          </p>
          <p>Multiply by dilution factor (default 10) to get the actual stock concentration in &micro;g/mL.</p>
          <p>Divide by 1000 to convert to &micro;g/&micro;L — this is the working unit for protein preps.</p>
          <p>Volume for target mass = target &micro;g ÷ stock concentration (&micro;g/&micro;L)</p>
          <p>
            Outlier flagging: if one replicate is &gt;15% different from the average of the other two, it is flagged. Consider
            excluding it and re-averaging.
          </p>
          <p>R² &lt; 0.95 indicates poor standard curve quality — rerun your standards before trusting sample values.</p>
        </div>
      </details>
    </article>
  );
}
