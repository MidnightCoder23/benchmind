import { useEffect, useMemo, useRef, useState } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';

const MAX_ROWS = 10;

function readStoredArray(key) {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function uniqueNames(rows) {
  return [...new Set(rows.map((row) => String(row?.name ?? '').trim()).filter(Boolean))];
}

function loadCellLineOptions() {
  const cultures = readStoredArray('benchmind_cultures');
  return uniqueNames(
    cultures.filter((culture) => {
      const status = String(culture?.status ?? '').trim();
      return status !== 'Frozen Down' && status !== 'Retired';
    }),
  );
}

function loadVirusStockOptions() {
  return uniqueNames(readStoredArray('benchmind_virus_stocks'));
}

function createRow(id) {
  return {
    id,
    cellLineChoice: '',
    cellLineManual: '',
    virusStockChoice: '',
    virusStockManual: '',
    desiredMoi: '',
    desiredStockConcentration: '',
    desiredWellConcentration: '',
    cellsPerWell: '',
    prepVolume: '',
    numberOfWells: '1',
    volumeToAddPerWell: '',
    safety: '1',
    stockConcentration: '',
    volumeRemoved: '',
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

  if (Math.abs(value) >= 1000 || (Math.abs(value) > 0 && Math.abs(value) <= 0.001)) {
    return value.toExponential(3);
  }

  return Number(value.toFixed(4)).toString();
}

export default function DosingCalculatorV2() {
  const [mode, setMode] = useState('viral');
  const [rows, setRows] = useState([createRow(1), createRow(2), createRow(3)]);
  const [copyLabel, setCopyLabel] = useState('Copy results');
  const copyTimerRef = useRef(null);
  const [historyRunToken, setHistoryRunToken] = useState(0);
  const historyRef = useRef(null);
  const cellLineOptions = loadCellLineOptions();
  const virusStockOptions = loadVirusStockOptions();
  const [globalCellLineChoice, setGlobalCellLineChoice] = useState('');
  const [globalCellLineManual, setGlobalCellLineManual] = useState('');
  const [globalVirusStockChoice, setGlobalVirusStockChoice] = useState('');
  const [globalVirusStockManual, setGlobalVirusStockManual] = useState('');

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
    calculations.forEach((calc, index) => {
      if (calc.status === 'success') {
        const finalConcOrMoi = mode === 'viral' ? `Final MOI: ${formatNumber(calc.finalMoi)}` : `Final Conc in well: ${formatNumber(calc.desiredConcentrationInWell)} µM`;
        const finalConcInTube = mode === 'viral' ? `Final Conc: ${formatNumber(calc.finalConcentration)} gc/µL` : `Final Conc: ${formatNumber(calc.finalConcentration)} µM`;
        lines.push(
          `Row ${index + 1} - Vol Stock: ${formatNumber(calc.stockVolume)} µL | Vol Media: ${formatNumber(calc.mediaVolume)} µL | ${finalConcInTube} | ${finalConcOrMoi} | Wells: ${Math.floor(calc.wellsThisCanTreat)}`
        );
      }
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
    const rowsHtml = calculations.map((calc, index) => `
      <tr>
        <td>Row ${index + 1}</td>
        <td>${calc.status === 'success' ? formatNumber(calc.stockVolume) : '--'} µL</td>
        <td>${calc.status === 'success' ? formatNumber(calc.mediaVolume) : '--'} µL</td>
        <td>${calc.status === 'success' ? formatNumber(calc.finalConcentrationBase) : '--'}</td>
        <td>${calc.status === 'success' ? formatNumber(calc.finalTargetInWell) : '--'}</td>
        <td>${calc.status === 'success' ? formatNumber(calc.wellsThisCanTreat) : '--'}</td>
      </tr>
    `).join('');
    const html = `<!DOCTYPE html><html><head><title>Dosing Planner — ${date}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 32px; color: #111; font-size: 13px; }
      h1 { font-size: 20px; margin-bottom: 4px; }
      h2 { font-size: 15px; margin: 24px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
      p { margin: 4px 0; color: #444; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; }
      th { background: #f3f4f6; text-align: left; padding: 6px 8px; font-size: 12px; border: 1px solid #e5e7eb; }
      td { padding: 6px 8px; border: 1px solid #e5e7eb; font-size: 12px; }
      .meta { display: flex; gap: 24px; margin: 12px 0; flex-wrap: wrap; }
      .meta div { background: #f9fafb; padding: 8px 12px; border-radius: 4px; border: 1px solid #e5e7eb; }
      .meta label { font-size: 11px; color: #6b7280; display: block; }
      .meta strong { font-size: 14px; }
      @media print { body { padding: 16px; } }
    </style></head><body>
      <h1>BenchMind — Dosing & Serial Dilution Planner</h1>
      <p>${date}</p>
      <div class="meta">
        <div><label>Mode</label><strong>${mode}</strong></div>
      </div>
      <h2>Results</h2>
      <table>
        <thead>
          <tr>
            <th>Row</th>
            <th>Vol Stock (µL)</th>
            <th>Vol Media (µL)</th>
            <th>Final Conc (base)</th>
            <th>Final Conc (well)</th>
            <th>Wells Treated</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <p style="margin-top:32px;font-size:11px;color:#9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
    </body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  const calculations = useMemo(() => {
    const baseRows = rows.map((row) => {
      const numberOfWells = parseValue(row.numberOfWells);
      const volumeToAddPerWell = parseValue(row.volumeToAddPerWell);
      const stockConcentration = parseValue(row.stockConcentration);
      const volumeRemovedInput = parseValue(row.volumeRemoved);

      if (mode === 'viral') {
        const desiredMoi = parseValue(row.desiredMoi);
        const cellsPerWell = parseValue(row.cellsPerWell);
        const prepVolume = parseValue(row.prepVolume);
        const safety = parseValue(row.safety);

        const values = [
          desiredMoi,
          cellsPerWell,
          prepVolume,
          numberOfWells,
          volumeToAddPerWell,
          safety,
          stockConcentration,
        ];

        if (values.some((value) => Number.isNaN(value)) || Number.isNaN(volumeRemovedInput)) {
          return { rowId: row.id, status: 'error', message: 'Use numeric values for every filled viral input.' };
        }

        if (values.some((value) => value === null)) {
          return { rowId: row.id, status: 'idle', message: 'Fill the viral inputs to calculate this row.' };
        }

        if (
          desiredMoi <= 0 ||
          cellsPerWell <= 0 ||
          prepVolume <= 0 ||
          numberOfWells <= 0 ||
          volumeToAddPerWell <= 0 ||
          safety <= 0 ||
          stockConcentration <= 0
        ) {
          return { rowId: row.id, status: 'error', message: 'Viral inputs must be greater than zero.' };
        }

        const stockVolume =
          (desiredMoi * cellsPerWell * numberOfWells * safety) / stockConcentration;
        const mediaVolume = numberOfWells * volumeToAddPerWell * safety - stockVolume;
        const finalConcentrationBase =
          stockVolume + mediaVolume > 0
            ? (stockVolume * stockConcentration) / (stockVolume + mediaVolume)
            : Number.NaN;
        const finalTargetInWell =
          Number.isFinite(finalConcentrationBase) ? (finalConcentrationBase * volumeToAddPerWell) / cellsPerWell : Number.NaN;

        return {
          rowId: row.id,
          status: 'success',
          mode: 'viral',
          desiredTarget: desiredMoi,
          cellsPerWell,
          prepVolume,
          numberOfWells,
          volumeToAddPerWell,
          safety,
          stockConcentration,
          stockVolume,
          mediaVolume,
          finalConcentrationBase,
          finalTargetInWell,
        };
      }

      const desiredWellConcentration = parseValue(row.desiredWellConcentration);
      const prepVolume = parseValue(row.prepVolume);
      const safety = parseValue(row.safety);

      const values = [
        desiredWellConcentration,
        prepVolume,
        numberOfWells,
        volumeToAddPerWell,
        safety,
        stockConcentration,
      ];

      if (values.some((value) => Number.isNaN(value)) || Number.isNaN(volumeRemovedInput)) {
        return { rowId: row.id, status: 'error', message: 'Use numeric values for every filled small-molecule input.' };
      }

      if (values.some((value) => value === null)) {
        return { rowId: row.id, status: 'idle', message: 'Fill the small-molecule inputs to calculate this row.' };
      }

      const calculatedDesiredStockConcentration =
        (desiredWellConcentration * (prepVolume + volumeToAddPerWell)) / volumeToAddPerWell;

      if (
        desiredWellConcentration <= 0 ||
        prepVolume <= 0 ||
        numberOfWells <= 0 ||
        volumeToAddPerWell <= 0 ||
        safety < 0 ||
        stockConcentration <= 0
      ) {
        return { rowId: row.id, status: 'error', message: 'Small-molecule inputs must be positive, and safety cannot be negative.' };
      }

      const treatedWells = numberOfWells + safety;
      const stockVolume =
        (calculatedDesiredStockConcentration * treatedWells * volumeToAddPerWell) / stockConcentration;
      const mediaVolume = volumeToAddPerWell * treatedWells - stockVolume;
      const finalConcentrationBase =
        stockVolume + mediaVolume > 0
          ? (stockConcentration * stockVolume) / (stockVolume + mediaVolume)
          : Number.NaN;
      const finalTargetInWell =
        Number.isFinite(finalConcentrationBase)
          ? (finalConcentrationBase * volumeToAddPerWell) / (prepVolume + volumeToAddPerWell)
          : Number.NaN;

      return {
        rowId: row.id,
        status: 'success',
        mode: 'small-molecule',
        desiredTarget: desiredWellConcentration,
        desiredStockConcentration: calculatedDesiredStockConcentration,
        prepVolume,
        numberOfWells,
        volumeToAddPerWell,
        safety,
        stockConcentration,
        stockVolume,
        mediaVolume,
        finalConcentrationBase,
        finalTargetInWell,
      };
    });

    return baseRows.map((rowCalc, index) => {
      if (rowCalc.status !== 'success') {
        return { ...rowCalc, suggestedRemoved: null, effectiveRemoved: null };
      }

      const nextRow = baseRows[index + 1];
      const suggestedRemoved = nextRow && nextRow.status === 'success' ? nextRow.stockVolume : null;
      const parsedRemoved = parseValue(rows[index].volumeRemoved);
      const effectiveRemoved =
        rows[index].volumeRemoved.trim() === '' ? suggestedRemoved ?? 0 : parsedRemoved;

      if (Number.isNaN(effectiveRemoved)) {
        return {
          ...rowCalc,
          status: 'error',
          message: 'Use a numeric value for removed volume.',
          suggestedRemoved,
          effectiveRemoved,
        };
      }

      const finalTotalVolume = rowCalc.stockVolume + rowCalc.mediaVolume - effectiveRemoved;
      const wellsThisCanTreat = finalTotalVolume / rowCalc.volumeToAddPerWell;
      const volumeLeftOver = (wellsThisCanTreat - rowCalc.numberOfWells) * rowCalc.volumeToAddPerWell;

      return {
        ...rowCalc,
        suggestedRemoved,
        effectiveRemoved,
        finalTotalVolume,
        wellsThisCanTreat,
        volumeLeftOver,
      };
    });
  }, [mode, rows]);

  function updateRow(id, field, value) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  function addRow() {
    setRows((current) => (current.length >= MAX_ROWS ? current : [...current, createRow(Date.now())]));
  }

  function removeRow(id) {
    setRows((current) => (current.length <= 1 ? current : current.filter((row) => row.id !== id)));
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Dosing &amp; Serial Dilution Planner V2</h2>
          <p className="panel-copy">
            A clean serial-dosing planner with separate viral and small-molecule math.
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

      <div className="mode-toggle" role="tablist" aria-label="Dosing planner mode">
        {[
          { id: 'viral', label: 'Viral' },
          { id: 'small-molecule', label: 'Small Molecule' },
        ].map((option) => (
          <button
            key={option.id}
            type="button"
            className={mode === option.id ? 'mode-chip mode-chip-active' : 'mode-chip'}
            onClick={() => setMode(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: mode === 'viral' ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
          gap: '12px',
          marginBottom: '16px',
        }}
      >
        <label className="calc-field">
          <span className="calc-field-label">Cell Line</span>
          {cellLineOptions.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <select
                className="calc-select"
                value={globalCellLineChoice}
                onChange={(event) => {
                  const nextChoice = event.target.value;
                  setGlobalCellLineChoice(nextChoice);
                  if (nextChoice !== 'Other / Not applicable') {
                    setGlobalCellLineManual('');
                  }
                }}
              >
                <option value="" disabled>
                  Select cell line...
                </option>
                {cellLineOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
                <option value="Other / Not applicable">Other / Not applicable</option>
              </select>
              {globalCellLineChoice === 'Other / Not applicable' ? (
                <input
                  className="calc-input"
                  type="text"
                  value={globalCellLineManual}
                  onChange={(event) => setGlobalCellLineManual(event.target.value)}
                  placeholder="Type cell line"
                />
              ) : null}
            </div>
          ) : (
            <input
              className="calc-input"
              type="text"
              value={globalCellLineManual}
              onChange={(event) => setGlobalCellLineManual(event.target.value)}
              placeholder="Cell line"
            />
          )}
        </label>

        {mode === 'viral' ? (
          <label className="calc-field">
            <span className="calc-field-label">Virus Stock</span>
            {virusStockOptions.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <select
                  className="calc-select"
                  value={globalVirusStockChoice}
                  onChange={(event) => {
                    const nextChoice = event.target.value;
                    setGlobalVirusStockChoice(nextChoice);
                    if (nextChoice !== 'Other') {
                      setGlobalVirusStockManual('');
                    }
                  }}
                >
                  <option value="" disabled>
                    Select virus stock...
                  </option>
                  {virusStockOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                  <option value="None">None</option>
                  <option value="Other">Other</option>
                </select>
                {globalVirusStockChoice === 'Other' ? (
                  <input
                    className="calc-input"
                    type="text"
                    value={globalVirusStockManual}
                    onChange={(event) => setGlobalVirusStockManual(event.target.value)}
                    placeholder="Type virus stock"
                  />
                ) : null}
              </div>
            ) : (
              <input
                className="calc-input"
                type="text"
                value={globalVirusStockManual}
                onChange={(event) => setGlobalVirusStockManual(event.target.value)}
                placeholder="Virus stock"
              />
            )}
          </label>
        ) : null}
      </div>

      <div className="table-wrap">
        <table className="calc-table planner-table">
          <thead>
            <tr>
              <th>Link</th>
              {mode === 'viral' ? <th>Cell line</th> : null}
              {mode === 'viral' ? <th>Virus stock</th> : null}
              {mode === 'viral' ? <th>Desired MOI (gc/cell)</th> : <th>Desired stock conc. (<span style={{ textTransform: 'none' }}>μM</span>)</th>}
              {mode === 'viral' ? <th>Cells/well</th> : <th>Desired conc. in well (<span style={{ textTransform: 'none' }}>μM</span>)</th>}
              <th>{mode === 'viral' ? <>Prep vol (<span style={{ textTransform: 'none' }}>μL</span>)</> : <>Total vol before add (<span style={{ textTransform: 'none' }}>μL</span>)</>}</th>
              <th>Wells</th>
              <th>Vol to add/well (<span style={{ textTransform: 'none' }}>μL</span>)</th>
              <th>Safety</th>
              <th>{mode === 'viral' ? <>Stock (gc/<span style={{ textTransform: 'none' }}>μL</span>)</> : <>Stock (<span style={{ textTransform: 'none' }}>μM</span>)</>}</th>
              <th>Removed for dilution (<span style={{ textTransform: 'none' }}>μL</span>)</th>
              <th>Volume stock (<span style={{ textTransform: 'none' }}>μL</span>)</th>
              <th>Volume media (<span style={{ textTransform: 'none' }}>μL</span>)</th>
              <th>{mode === 'viral' ? <>Final conc. (gc/<span style={{ textTransform: 'none' }}>μL</span>)</> : <>Final conc. (<span style={{ textTransform: 'none' }}>μM</span>)</>}</th>
              <th>{mode === 'viral' ? 'Final MOI (gc/cell)' : <>Final conc. in well (<span style={{ textTransform: 'none' }}>μM</span>)</>}</th>
              <th>Final total vol (<span style={{ textTransform: 'none' }}>μL</span>)</th>
              <th>Wells this can treat</th>
              <th>Left over (<span style={{ textTransform: 'none' }}>μL</span>)</th>
              <th>Row</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const calc = calculations[index];
              const negativeMedia = calc.status === 'success' && calc.mediaVolume < 0;
              const lowLeftOver =
                calc.status === 'success' &&
                Number.isFinite(calc.volumeLeftOver) &&
                calc.volumeLeftOver < 5;

              return (
                <tr key={row.id}>
                  <td className="chain-cell">
                    <span className="chain-step">#{index + 1}</span>
                    {index < rows.length - 1 ? (
                      <span className="chain-arrow" aria-hidden="true">
                        ↓
                      </span>
                    ) : null}
                  </td>
                  {mode === 'viral' ? (
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {cellLineOptions.length > 0 ? (
                          <>
                            <select
                              className="calc-input table-input"
                              value={row.cellLineChoice}
                              onChange={(event) => {
                                const nextChoice = event.target.value;
                                updateRow(row.id, 'cellLineChoice', nextChoice);
                                if (nextChoice !== 'Other/Not applicable') {
                                  updateRow(row.id, 'cellLineManual', '');
                                }
                              }}
                            >
                              <option value="">Select cell line</option>
                              {cellLineOptions.map((name) => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                              <option value="Other/Not applicable">Other/Not applicable</option>
                            </select>
                            {row.cellLineChoice === 'Other/Not applicable' ? (
                              <input
                                className="calc-input table-input"
                                type="text"
                                value={row.cellLineManual}
                                onChange={(event) => updateRow(row.id, 'cellLineManual', event.target.value)}
                                placeholder="Type cell line"
                              />
                            ) : null}
                          </>
                        ) : (
                          <input
                            className="calc-input table-input"
                            type="text"
                            value={row.cellLineManual}
                            onChange={(event) => updateRow(row.id, 'cellLineManual', event.target.value)}
                            placeholder="Cell line"
                          />
                        )}
                      </div>
                    </td>
                  ) : null}
                  {mode === 'viral' ? (
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {virusStockOptions.length > 0 ? (
                          <>
                            <select
                              className="calc-input table-input"
                              value={row.virusStockChoice}
                              onChange={(event) => {
                                const nextChoice = event.target.value;
                                updateRow(row.id, 'virusStockChoice', nextChoice);
                                if (nextChoice !== 'Other') {
                                  updateRow(row.id, 'virusStockManual', '');
                                }
                              }}
                            >
                              <option value="">Select virus stock</option>
                              {virusStockOptions.map((name) => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                              <option value="None">None</option>
                              <option value="Other">Other</option>
                            </select>
                            {row.virusStockChoice === 'Other' ? (
                              <input
                                className="calc-input table-input"
                                type="text"
                                value={row.virusStockManual}
                                onChange={(event) => updateRow(row.id, 'virusStockManual', event.target.value)}
                                placeholder="Type virus stock"
                              />
                            ) : null}
                          </>
                        ) : (
                          <input
                            className="calc-input table-input"
                            type="text"
                            value={row.virusStockManual}
                            onChange={(event) => updateRow(row.id, 'virusStockManual', event.target.value)}
                            placeholder="Virus stock"
                          />
                        )}
                      </div>
                    </td>
                  ) : null}
                  <td>
                    {mode === 'viral' ? (
                      <input
                        className="calc-input table-input"
                        type="text"
                        inputMode="decimal"
                        value={row.desiredMoi}
                        onChange={(event) => updateRow(row.id, 'desiredMoi', event.target.value)}
                      />
                    ) : (
                      <div className="planner-readonly-field">
                        <input
                          className="calc-input table-input"
                          type="text"
                          value={calc.status === 'success' ? formatNumber(calc.desiredStockConcentration) : '--'}
                          disabled
                          readOnly
                        />
                        <span className="planner-inline-note">Auto-calculated</span>
                      </div>
                    )}
                  </td>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      inputMode="decimal"
                      value={mode === 'viral' ? row.cellsPerWell : row.desiredWellConcentration}
                      onChange={(event) =>
                        updateRow(
                          row.id,
                          mode === 'viral' ? 'cellsPerWell' : 'desiredWellConcentration',
                          event.target.value,
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      inputMode="decimal"
                      value={row.prepVolume}
                      onChange={(event) => updateRow(row.id, 'prepVolume', event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      inputMode="decimal"
                      value={row.numberOfWells}
                      onChange={(event) => updateRow(row.id, 'numberOfWells', event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      inputMode="decimal"
                      value={row.volumeToAddPerWell}
                      onChange={(event) => updateRow(row.id, 'volumeToAddPerWell', event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      inputMode="decimal"
                      value={row.safety}
                      onChange={(event) => updateRow(row.id, 'safety', event.target.value)}
                    />
                  </td>
                  <td>
                    <div className="planner-stock-field">
                      <input
                        className="calc-input table-input"
                        type="text"
                        inputMode="decimal"
                        value={row.stockConcentration}
                        onChange={(event) => updateRow(row.id, 'stockConcentration', event.target.value)}
                      />
                      {mode === 'viral' ? (
                        <span className="planner-inline-note">gc/μL — multiply by 1000 for gc/μL</span>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    <input
                      className="calc-input table-input"
                      type="text"
                      inputMode="decimal"
                      value={row.volumeRemoved}
                      onChange={(event) => updateRow(row.id, 'volumeRemoved', event.target.value)}
                      placeholder={
                        index === rows.length - 1 || !Number.isFinite(calc?.suggestedRemoved)
                          ? ''
                          : formatNumber(calc.suggestedRemoved)
                      }
                    />
                  </td>
                  <td>{calc.status === 'success' ? formatNumber(calc.stockVolume) : '--'}</td>
                  <td className={negativeMedia ? 'planner-cell-danger' : ''}>
                    {calc.status === 'success' ? formatNumber(calc.mediaVolume) : '--'}
                  </td>
                  <td>{calc.status === 'success' ? formatNumber(calc.finalConcentrationBase) : '--'}</td>
                  <td>{calc.status === 'success' ? formatNumber(calc.finalTargetInWell) : '--'}</td>
                  <td>{calc.status === 'success' ? formatNumber(calc.finalTotalVolume) : '--'}</td>
                  <td>{calc.status === 'success' ? formatNumber(calc.wellsThisCanTreat) : '--'}</td>
                  <td className={lowLeftOver ? 'planner-cell-warn' : ''}>
                    {calc.status === 'success' ? formatNumber(calc.volumeLeftOver) : '--'}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="table-row-action"
                      onClick={() => removeRow(row.id)}
                      disabled={rows.length === 1}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="planner-toolbar">
        <button
          type="button"
          className="toolbar-button"
          onClick={addRow}
          disabled={rows.length >= MAX_ROWS}
        >
          Add row
        </button>
        <p className="planner-note">
          Blank removed-volume cells auto-suggest the next row&apos;s stock volume to show the serial dilution chain.
        </p>
      </div>

      <div className="result-panel result-idle">
        <p className="result-formula">
          {mode === 'viral'
            ? 'Viral: vol stock = (MOI x cells x wells x safety) / (stock x 1000)'
            : 'Small molecule: desired stock conc = desired well conc x (prep vol + vol/add) / vol/add'}
        </p>
        <p className="result-detail">
          {mode === 'viral'
            ? 'Final MOI = final concentration x volume to add per well / cells per well. Red rows are impossible preps, yellow rows leave less than 5 μL.'
            : 'Final conc. in well = final concentration x volume to add per well / (total vol per well + volume to add). Red rows are impossible preps, yellow rows leave less than 5 μL.'}
        </p>
      </div>

      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginTop: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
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
        calculatorId="dosingv2"
        calculatorName="Dosing & Serial Dilution Planner"
        currentInputs={{ mode, rows }}
        inputLabels={{ mode: 'Mode', rows: 'Dosing rows' }}
        onReload={(inputs) => {
          if (!inputs) return;
          setMode(inputs.mode ?? 'viral');
          setRows(Array.isArray(inputs.rows) ? inputs.rows : [createRow(1), createRow(2), createRow(3)]);
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
