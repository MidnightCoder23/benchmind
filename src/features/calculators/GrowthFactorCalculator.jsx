import { useEffect, useMemo, useRef, useState } from 'react';

const MU_G_PER_ML = 'µg/mL';
const NG_PER_ML = 'ng/mL';
const MU_L = 'µL';
const ML = 'mL';

const reconstitutionOptions = [
  'sterile PBS',
  'sterile water',
  '0.1% BSA in PBS',
  'carrier protein recommended (see datasheet)',
  'custom',
];

const referenceRows = [
  ['BDNF', '10-50 ng/mL', '0.1% BSA in PBS'],
  ['EGF', '10-20 ng/mL', 'sterile PBS'],
  ['FGF-2/bFGF', '10-20 ng/mL', '0.1% BSA in PBS'],
  ['GDNF', '10-50 ng/mL', '0.1% BSA in PBS'],
  ['NT-3', '10-50 ng/mL', '0.1% BSA in PBS'],
  ['IGF-1', '10-100 ng/mL', 'sterile PBS'],
];

function createRow(id, name = `Factor ${id}`) {
  return {
    id,
    name,
    mode: 'lyophilized',
    totalMass: '',
    reconstitutionVolume: '',
    reconstitutionBuffer: reconstitutionOptions[0],
    customBuffer: '',
    stockConcentration: '',
    targetWorkingConc: '',
    workingVolume: '',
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

function calculateRow(row) {
  const targetConc = parseValue(row.targetWorkingConc);
  const workingVolume = parseValue(row.workingVolume);

  if (!Number.isFinite(targetConc) || !Number.isFinite(workingVolume) || targetConc <= 0 || workingVolume <= 0) {
    return {
      stockConcentrationNgMl: null,
      stockConcentrationUgMl: null,
      stockVolumeUl: null,
      mediaVolumeUl: null,
      dilutionFactor: null,
    };
  }

  if (row.mode === 'liquid') {
    const stockConcUgMl = parseValue(row.stockConcentration);
    if (!Number.isFinite(stockConcUgMl) || stockConcUgMl <= 0) {
      return {
        stockConcentrationNgMl: null,
        stockConcentrationUgMl: null,
        stockVolumeUl: null,
        mediaVolumeUl: null,
        dilutionFactor: null,
      };
    }

    const stockConcentrationNgMl = stockConcUgMl * 1000;
    const stockVolumeUl = (targetConc * workingVolume) / stockConcentrationNgMl * 1000;
    const mediaVolumeUl = workingVolume * 1000 - stockVolumeUl;
    const dilutionFactor = stockVolumeUl > 0 ? (workingVolume * 1000) / stockVolumeUl : null;

    return {
      stockConcentrationNgMl,
      stockConcentrationUgMl: stockConcUgMl,
      stockVolumeUl,
      mediaVolumeUl,
      dilutionFactor,
    };
  }

  const totalMass = parseValue(row.totalMass);
  const reconstitutionVolume = parseValue(row.reconstitutionVolume);

  if (!Number.isFinite(totalMass) || !Number.isFinite(reconstitutionVolume) || totalMass <= 0 || reconstitutionVolume <= 0) {
    return {
      stockConcentrationNgMl: null,
      stockConcentrationUgMl: null,
      stockVolumeUl: null,
      mediaVolumeUl: null,
      dilutionFactor: null,
    };
  }

  const stockConcentrationUgMl = totalMass / (reconstitutionVolume / 1000);
  const stockConcentrationNgMl = stockConcentrationUgMl * 1000;
  const stockVolumeUl = (targetConc * workingVolume) / stockConcentrationNgMl * 1000;
  const mediaVolumeUl = workingVolume * 1000 - stockVolumeUl;
  const dilutionFactor = stockVolumeUl > 0 ? (workingVolume * 1000) / stockVolumeUl : null;

  return {
    stockConcentrationNgMl,
    stockConcentrationUgMl,
    stockVolumeUl,
    mediaVolumeUl,
    dilutionFactor,
  };
}

export default function GrowthFactorCalculator() {
  const [rows, setRows] = useState([createRow(1, 'BDNF')]);
  const [showReference, setShowReference] = useState(false);
  const [copyLabel, setCopyLabel] = useState('Copy Results');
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
    
    analysis.forEach((row, index) => {
      const calc = row.calculations;
      if (calc && calc.stockConcentrationUgMl !== null) {
        lines.push(
          `${row.name || `Factor ${index + 1}`} - Stock Conc: ${formatNumber(calc.stockConcentrationUgMl)} µg/mL | Vol to Add: ${formatNumber(calc.stockVolumeUl)} µL | Media Vol: ${formatNumber(calc.mediaVolumeUl)} µL | Dilution Factor: ${formatNumber(calc.dilutionFactor)}x`
        );
      }
    });

    if (lines.length === 0) return;

    void window.navigator.clipboard?.writeText(lines.join('\n'));

    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }

    setCopyLabel('Copied!');
    copyTimerRef.current = window.setTimeout(() => {
      setCopyLabel('Copy Results');
    }, 2000);
  }

  const analysis = useMemo(
    () =>
      rows.map((row) => ({
        ...row,
        calculations: calculateRow(row),
      })),
    [rows],
  );

  function updateRow(id, field, value) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  function addRow() {
    setRows((current) => [...current, createRow(Date.now(), `Factor ${current.length + 1}`)]);
  }

  function removeRow(id) {
    setRows((current) => (current.length > 1 ? current.filter((row) => row.id !== id) : current));
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Growth Factors</h2>
          <p className="panel-copy">
            Prepare working solutions of growth factors from lyophilized or concentrated stocks for cell culture.
          </p>
        </div>
        <span className="status-badge">Active</span>
      </div>

      <div className="subsection">
        <div className="subsection-header antibody-header-row">
          <div>
            <h3>Working solutions</h3>
            <p className="panel-copy">Add one or more growth factors and calculate the stock and dilution needed.</p>
          </div>
          <button type="button" className="toolbar-button" onClick={addRow}>
            Add row
          </button>
        </div>

        <div className="table-wrap">
          <table className="calc-table">
            <thead>
              <tr>
                <th>Factor</th>
                <th>Mode</th>
                <th>Lyophilized / stock input</th>
                <th>Target working conc. (<span style={{ textTransform: 'none' }}>ng/mL</span>)</th>
                <th>Working volume (<span style={{ textTransform: 'none' }}>mL</span>)</th>
                <th>Stock conc. (<span style={{ textTransform: 'none' }}>µg/mL</span>)</th>
                <th>Stock conc. (<span style={{ textTransform: 'none' }}>ng/mL</span>)</th>
                <th>Volume of stock to add (<span style={{ textTransform: 'none' }}>µL</span>)</th>
                <th>Media / buffer to add (<span style={{ textTransform: 'none' }}>µL</span>)</th>
                <th>Dilution factor</th>
                <th>Row</th>
              </tr>
            </thead>
            <tbody>
              {analysis.map((row) => (
                <tr key={row.id}>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      value={row.name}
                      onChange={(event) => updateRow(row.id, 'name', event.target.value)}
                    />
                  </td>
                  <td>
                    <select className="calc-select" value={row.mode} onChange={(event) => updateRow(row.id, 'mode', event.target.value)}>
                      <option value="lyophilized">Lyophilized stock</option>
                      <option value="liquid">Liquid stock</option>
                    </select>
                  </td>
                  <td>
                    {row.mode === 'lyophilized' ? (
                      <div className="calculator-grid">
                        <label className="calc-field">
                          <span className="calc-field-label">Total mass (µg)</span>
                          <input
                            className="calc-input"
                            type="text"
                            inputMode="decimal"
                            value={row.totalMass}
                            onChange={(event) => updateRow(row.id, 'totalMass', event.target.value)}
                          />
                        </label>
                        <label className="calc-field">
                          <span className="calc-field-label">Reconstitution volume ({MU_L})</span>
                          <input
                            className="calc-input"
                            type="text"
                            inputMode="decimal"
                            value={row.reconstitutionVolume}
                            onChange={(event) => updateRow(row.id, 'reconstitutionVolume', event.target.value)}
                          />
                        </label>
                        <label className="calc-field calc-field-full">
                          <span className="calc-field-label">Reconstitution buffer</span>
                          <select
                            className="calc-select"
                            value={row.reconstitutionBuffer}
                            onChange={(event) => updateRow(row.id, 'reconstitutionBuffer', event.target.value)}
                          >
                            {reconstitutionOptions.map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                        </label>
                        {row.reconstitutionBuffer === 'custom' ? (
                          <label className="calc-field calc-field-full">
                            <span className="calc-field-label">Custom buffer</span>
                            <input
                              className="calc-input"
                              type="text"
                              value={row.customBuffer}
                              onChange={(event) => updateRow(row.id, 'customBuffer', event.target.value)}
                            />
                          </label>
                        ) : null}
                      </div>
                    ) : (
                      <label className="calc-field">
                        <span className="calc-field-label">Stock concentration (µg/mL)</span>
                        <input
                          className="calc-input"
                          type="text"
                          inputMode="decimal"
                          value={row.stockConcentration}
                          onChange={(event) => updateRow(row.id, 'stockConcentration', event.target.value)}
                        />
                      </label>
                    )}
                  </td>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      inputMode="decimal"
                      value={row.targetWorkingConc}
                      onChange={(event) => updateRow(row.id, 'targetWorkingConc', event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      inputMode="decimal"
                      value={row.workingVolume}
                      onChange={(event) => updateRow(row.id, 'workingVolume', event.target.value)}
                    />
                  </td>
                  <td>{formatNumber(row.calculations.stockConcentrationUgMl)}</td>
                  <td>{formatNumber(row.calculations.stockConcentrationNgMl)}</td>
                  <td>{formatNumber(row.calculations.stockVolumeUl)}</td>
                  <td>{formatNumber(row.calculations.mediaVolumeUl)}</td>
                  <td>{formatNumber(row.calculations.dilutionFactor)}</td>
                  <td>
                    <button type="button" className="table-row-action" onClick={() => removeRow(row.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="result-panel result-success">
          <p className="result-detail">
            Aliquot reminder: Growth factors degrade with freeze-thaw cycles. Aliquot stock into single-use volumes and store at -80°C.
          </p>
        </div>
      </div>

      <div className="planner-toolbar" style={{ marginTop: '16px' }}>
        <button type="button" className="toolbar-button" onClick={handleCopyResults}>
          {copyLabel}
        </button>
      </div>

      <details className="info-panel">
        <summary>Common growth factors reference</summary>
        <div className="info-panel-body">
          <table className="calc-table">
            <thead>
              <tr>
                <th>Factor</th>
                <th>Typical working conc.</th>
                <th>Common reconstitution</th>
              </tr>
            </thead>
            <tbody>
              {referenceRows.map(([factor, working, reconstitution]) => (
                <tr key={factor}>
                  <td>{factor}</td>
                  <td>{working}</td>
                  <td>{reconstitution}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </article>
  );
}
