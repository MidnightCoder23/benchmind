import { useEffect, useMemo, useRef, useState } from 'react';

const unitDefinitions = {
  x: { category: 'fold', toBase: (value) => value },
  mM: { category: 'molar', toBase: (value) => value * 1e-3 },
  'µM': { category: 'molar', toBase: (value) => value * 1e-6 },
  'ng/µL': { category: 'mass', toBase: (value) => value },
  'U/µL': { category: 'activity', toBase: (value) => value },
};

function createRow(id, name, stockValue, stockUnit, finalValue, finalUnit, overrideVolume = '', mode = 'auto') {
  return {
    id,
    name,
    stockValue,
    stockUnit,
    finalValue,
    finalUnit,
    overrideVolume,
    mode,
  };
}

const defaultRows = [
  createRow(1, '10x Buffer', '10', 'x', '1', 'x'),
  createRow(2, 'dNTPs', '10', 'mM', '0.2', 'mM'),
  createRow(3, 'Forward Primer', '10', 'µM', '0.4', 'µM'),
  createRow(4, 'Reverse Primer', '10', 'µM', '0.4', 'µM'),
  createRow(5, 'Polymerase', '5', 'U/µL', '0.025', 'U/µL'),
  createRow(6, 'Template DNA', '', 'ng/µL', '', 'ng/µL', '1', 'manual'),
  createRow(7, 'Water', '', 'x', '', 'x', '', 'water'),
];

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

function calculateAutoVolume(stockValue, stockUnit, finalValue, finalUnit, reactionVolume) {
  const stockDef = unitDefinitions[stockUnit];
  const finalDef = unitDefinitions[finalUnit];

  if (!stockDef || !finalDef || stockDef.category !== finalDef.category) {
    return null;
  }

  const stockBase = stockDef.toBase(stockValue);
  const finalBase = finalDef.toBase(finalValue);

  if (stockBase <= 0 || finalBase < 0) {
    return null;
  }

  return (finalBase / stockBase) * reactionVolume;
}

export default function MasterMixCalculator() {
  const [numberOfReactions, setNumberOfReactions] = useState('1');
  const [includeExtra, setIncludeExtra] = useState(true);
  const [reactionVolume, setReactionVolume] = useState('25');
  const [rows, setRows] = useState(defaultRows);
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

  const summary = useMemo(() => {
    const reactions = parseValue(numberOfReactions);
    const rxnVolume = parseValue(reactionVolume);

    if (reactions === null || rxnVolume === null) {
      return {
        status: 'idle',
        rows: [],
        message: 'Enter the number of reactions and reaction volume.',
      };
    }

    if ([reactions, rxnVolume].some((value) => Number.isNaN(value))) {
      return {
        status: 'error',
        rows: [],
        message: 'Use numeric values for reactions and reaction volume.',
      };
    }

    if (reactions <= 0 || rxnVolume <= 0) {
      return {
        status: 'error',
        rows: [],
        message: 'Reaction count and reaction volume must be above zero.',
      };
    }

    const effectiveReactions = includeExtra ? reactions * 1.1 : reactions;

    const computedRows = rows.map((row) => {
      const override = parseValue(row.overrideVolume);
      const stock = parseValue(row.stockValue);
      const final = parseValue(row.finalValue);

      if (row.mode === 'water') {
        return {
          ...row,
          volumePerReaction: null,
          totalVolume: null,
        };
      }

      if (row.mode === 'manual') {
        return {
          ...row,
          volumePerReaction: override,
          totalVolume: Number.isFinite(override) ? override * effectiveReactions : null,
        };
      }

      const autoVolume =
        Number.isFinite(stock) && Number.isFinite(final)
          ? calculateAutoVolume(stock, row.stockUnit, final, row.finalUnit, rxnVolume)
          : null;

      const volumePerReaction =
        row.overrideVolume.trim() !== ''
          ? override
          : autoVolume;

      return {
        ...row,
        volumePerReaction,
        totalVolume: Number.isFinite(volumePerReaction) ? volumePerReaction * effectiveReactions : null,
      };
    });

    const nonWaterTotal = computedRows
      .filter((row) => row.mode !== 'water' && Number.isFinite(row.volumePerReaction))
      .reduce((sum, row) => sum + row.volumePerReaction, 0);

    const waterVolume = rxnVolume - nonWaterTotal;

    const finalRows = computedRows.map((row) =>
      row.mode === 'water'
        ? {
            ...row,
            volumePerReaction: waterVolume,
            totalVolume: waterVolume * effectiveReactions,
          }
        : row,
    );

    return {
      status: waterVolume < 0 ? 'error' : 'success',
      rows: finalRows,
      effectiveReactions,
      message:
        waterVolume < 0
          ? 'Total reagent volume per reaction exceeds the reaction volume.'
          : 'Water auto-fills the remaining reaction volume.',
    };
  }, [includeExtra, numberOfReactions, reactionVolume, rows]);

  function handleCopyResults() {
    const lines = [
      'Volume per reaction = final concentration / stock concentration × reaction volume',
      `Effective reactions: ${summary.effectiveReactions ? formatNumber(summary.effectiveReactions) : '--'}`,
      `Message: ${summary.message}`,
      'Reagent: Volume / reaction (µL)\tTotal volume (µL)',
    ];

    summary.rows.forEach((row) => {
      lines.push(
        `Reagent: ${row.name}\tVolume / reaction (µL): ${formatNumber(row.volumePerReaction)}\tTotal volume (µL): ${formatNumber(row.totalVolume)}`,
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

  function updateRow(id, field, value) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  function addRow() {
    setRows((current) => [
      ...current.filter((row) => row.mode !== 'water'),
      createRow(Date.now(), 'New Reagent', '', 'mM', '', 'mM'),
      ...current.filter((row) => row.mode === 'water'),
    ]);
  }

  function removeRow(id) {
    setRows((current) => current.filter((row) => row.id !== id || row.mode === 'water'));
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Master Mix Calculator</h2>
          <p className="panel-copy">
            Scale PCR master mix reagents for any number of reactions.
          </p>
        </div>
        <span className="status-badge">Active</span>
      </div>

      <div className="calculator-grid">
        <label className="calc-field">
          <span className="calc-field-label">Number of reactions</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={numberOfReactions}
            onChange={(event) => setNumberOfReactions(event.target.value)}
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Reaction volume (µL)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={reactionVolume}
            onChange={(event) => setReactionVolume(event.target.value)}
          />
        </label>

        <label className="toggle-field calc-field-full">
          <span className="calc-field-label">+10% extra</span>
          <span className="toggle-copy">Adds 10% extra total mix for pipetting loss.</span>
          <button
            type="button"
            className={includeExtra ? 'toggle-button toggle-button-on' : 'toggle-button'}
            onClick={() => setIncludeExtra((current) => !current)}
            aria-pressed={includeExtra}
          >
            <span className="toggle-thumb" aria-hidden="true" />
          </button>
        </label>
      </div>

      <div className="table-wrap">
        <table className="calc-table">
          <thead>
            <tr>
              <th>Reagent</th>
              <th>Stock concentration</th>
              <th>Final concentration</th>
              <th>Volume / reaction (<span style={{ textTransform: 'none' }}>µL</span>)</th>
              <th>Total volume (<span style={{ textTransform: 'none' }}>µL</span>)</th>
              <th>Row</th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.length > 0
              ? summary.rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <input
                        className="calc-input table-input"
                        type="text"
                        value={row.name}
                        onChange={(event) => updateRow(row.id, 'name', event.target.value)}
                        disabled={row.mode === 'water'}
                      />
                    </td>
                    <td>
                      {row.mode === 'manual' || row.mode === 'water' ? (
                        <span className="table-static">{row.mode === 'water' ? 'Auto' : 'Manual'}</span>
                      ) : (
                        <div className="calc-input-row">
                          <input
                            className="calc-input table-input"
                            type="text"
                            inputMode="decimal"
                            value={row.stockValue}
                            onChange={(event) => updateRow(row.id, 'stockValue', event.target.value)}
                          />
                          <select
                            className="calc-select"
                            value={row.stockUnit}
                            onChange={(event) => updateRow(row.id, 'stockUnit', event.target.value)}
                          >
                            {Object.keys(unitDefinitions).map((unit) => (
                              <option key={unit} value={unit}>
                                {unit}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </td>
                    <td>
                      {row.mode === 'manual' || row.mode === 'water' ? (
                        <span className="table-static">{row.mode === 'water' ? 'Auto' : 'Manual'}</span>
                      ) : (
                        <div className="calc-input-row">
                          <input
                            className="calc-input table-input"
                            type="text"
                            inputMode="decimal"
                            value={row.finalValue}
                            onChange={(event) => updateRow(row.id, 'finalValue', event.target.value)}
                          />
                          <select
                            className="calc-select"
                            value={row.finalUnit}
                            onChange={(event) => updateRow(row.id, 'finalUnit', event.target.value)}
                          >
                            {Object.keys(unitDefinitions).map((unit) => (
                              <option key={unit} value={unit}>
                                {unit}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </td>
                    <td>
                      {row.mode === 'water' ? (
                        <span className={row.volumePerReaction < 0 ? 'table-warning-text' : 'table-static'}>
                          {formatNumber(row.volumePerReaction)}
                        </span>
                      ) : (
                        <input
                          className="calc-input table-input"
                          type="text"
                          inputMode="decimal"
                          value={
                            row.overrideVolume.trim() !== ''
                              ? row.overrideVolume
                              : Number.isFinite(row.volumePerReaction)
                                ? formatNumber(row.volumePerReaction)
                                : ''
                          }
                          onChange={(event) => updateRow(row.id, 'overrideVolume', event.target.value)}
                          disabled={row.mode === 'water'}
                        />
                      )}
                    </td>
                    <td className={row.totalVolume < 0 ? 'planner-cell-danger' : ''}>
                      {formatNumber(row.totalVolume)}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="table-row-action"
                        onClick={() => removeRow(row.id)}
                        disabled={row.mode === 'water'}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))
              : null}
          </tbody>
        </table>
      </div>

      <div className="planner-toolbar">
        <button type="button" className="toolbar-button" onClick={addRow}>
          Add reagent
        </button>
        <p className="planner-note">
          Effective reactions = {summary.effectiveReactions ? formatNumber(summary.effectiveReactions) : '--'}
        </p>
      </div>

      <section className="subsection">
        <div className="subsection-header">
          <h3>Summary</h3>
          <p className="panel-copy">Total reagent volumes for the full mix.</p>
        </div>
        <div className={`result-panel result-${summary.status}`}>
          <p className="result-formula">
            Volume per reaction = final concentration / stock concentration × reaction volume
          </p>
          <p className="result-detail">{summary.message}</p>
        </div>

        <div className="table-wrap">
          <table className="calc-table">
            <thead>
              <tr>
                <th>Reagent</th>
                <th>Volume / reaction (<span style={{ textTransform: 'none' }}>µL</span>)</th>
                <th>Total volume (<span style={{ textTransform: 'none' }}>µL</span>)</th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((row) => (
                <tr key={`summary-${row.id}`}>
                  <td>{row.name}</td>
                  <td>{formatNumber(row.volumePerReaction)}</td>
                  <td>{formatNumber(row.totalVolume)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button type="button" className="toolbar-button" onClick={handleCopyResults}>
          {copyLabel}
        </button>
      </section>
    </article>
  );
}
