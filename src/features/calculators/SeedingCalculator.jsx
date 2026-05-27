import { useEffect, useMemo, useRef, useState } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';

const platePresets = {
  6: { cellsPerWell: 500000, volumePerWell: 2000 },
  12: { cellsPerWell: 200000, volumePerWell: 1000 },
  24: { cellsPerWell: 50000, volumePerWell: 500 },
  48: { cellsPerWell: 30000, volumePerWell: 250 },
  96: { cellsPerWell: 10000, volumePerWell: 100 },
  384: { cellsPerWell: 2000, volumePerWell: 50 },
};

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return '';
  }

  if (Math.abs(value) >= 100000 || (Math.abs(value) > 0 && Math.abs(value) < 0.01)) {
    return value.toExponential(3);
  }

  return Number(value.toFixed(4)).toString();
}

function parsePositive(value) {
  if (value.trim() === '') {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export default function SeedingCalculator() {
  const [rightCount, setRightCount] = useState('');
  const [leftCount, setLeftCount] = useState('');
  const [squaresCounted, setSquaresCounted] = useState('4');
  const [dilutionFactor, setDilutionFactor] = useState('');
  const [selectedPlate, setSelectedPlate] = useState(24);
  const [cellsPerWell, setCellsPerWell] = useState(String(platePresets[24].cellsPerWell));
  const [volumePerWell, setVolumePerWell] = useState(String(platePresets[24].volumePerWell));
  const [plateCount, setPlateCount] = useState('1');
  const [bufferWells, setBufferWells] = useState('0');
  const [concentrationInput, setConcentrationInput] = useState('');
  const [concentrationEdited, setConcentrationEdited] = useState(false);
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

  const countResult = useMemo(() => {
    const right = parsePositive(rightCount);
    const left = parsePositive(leftCount);
    const squares = parsePositive(squaresCounted);
    const df = parsePositive(dilutionFactor);

    const tbVolume = df === null || Number.isNaN(df) ? null : (df * 10) / 2;
    const mediaVolume = tbVolume === null ? null : 600 - (tbVolume + 10);

    if ([right, left, squares, df].some((value) => value === null)) {
      return {
        status: 'idle',
        message: 'Enter chamber counts, squares counted, and dilution factor.',
        tbVolume,
        mediaVolume,
      };
    }

    if ([right, left, squares, df].some((value) => Number.isNaN(value))) {
      return {
        status: 'error',
        message: 'Use numeric values for all hemocytometer inputs.',
        tbVolume,
        mediaVolume,
      };
    }

    if (right < 0 || left < 0 || squares <= 0 || df <= 0) {
      return {
        status: 'error',
        message: 'Counts must be zero or greater, and squares/DF must be above zero.',
        tbVolume,
        mediaVolume,
      };
    }

    const concentration = ((right + left) * 10000 * df) / squares;

    if (!Number.isFinite(concentration) || concentration <= 0) {
      return {
        status: 'error',
        message: 'These values do not produce a valid concentration.',
        tbVolume,
        mediaVolume,
      };
    }

    return {
      status: 'success',
      concentration,
      tbVolume,
      mediaVolume,
    };
  }, [dilutionFactor, leftCount, rightCount, squaresCounted]);

  useEffect(() => {
    if (countResult.status === 'success' && !concentrationEdited) {
      setConcentrationInput(formatNumber(countResult.concentration));
    }
  }, [concentrationEdited, countResult]);

  const seedingResult = useMemo(() => {
    const concentration = parsePositive(concentrationInput);
    const cells = parsePositive(cellsPerWell);
    const volume = parsePositive(volumePerWell);
    const plates = parsePositive(plateCount);
    const extraWells = parsePositive(bufferWells);

    if ([concentration, cells, volume, plates, extraWells].some((value) => value === null)) {
      return {
        status: 'idle',
        message: 'Enter concentration, plate count, cells per well, and volume per well.',
      };
    }

    if ([concentration, cells, volume, plates, extraWells].some((value) => Number.isNaN(value))) {
      return {
        status: 'error',
        message: 'Use numeric values for the seeding inputs.',
      };
    }

    if (concentration <= 0 || cells <= 0 || volume <= 0 || plates <= 0 || extraWells < 0) {
      return {
        status: 'error',
        message: 'Concentration, cells, volume, and plates must be above zero. Buffer wells cannot be negative.',
      };
    }

    const plateWells = selectedPlate;
    const totalWells = plateWells * plates + extraWells;
    const totalCellsNeeded = totalWells * cells;
    const suspensionMl = totalCellsNeeded / concentration;
    const suspensionUl = suspensionMl * 1000;
    const totalVolumeUl = totalWells * volume;
    const mediaUl = totalVolumeUl - suspensionUl;

    if (!Number.isFinite(suspensionUl) || suspensionUl <= 0 || !Number.isFinite(mediaUl)) {
      return {
        status: 'error',
        message: 'These values do not produce a valid seeding mix.',
      };
    }

    if (mediaUl < 0) {
      return {
        status: 'error',
        message: 'The required cell suspension volume exceeds the final target volume. Lower cells per well, increase concentration, or raise volume per well.',
      };
    }

    return {
      status: 'success',
      totalWells,
      totalCellsNeeded,
      suspensionUl,
      mediaUl,
      mediaMl: mediaUl / 1000,
    };
  }, [bufferWells, cellsPerWell, concentrationInput, plateCount, selectedPlate, volumePerWell]);

  function handleCopyResults() {
    const lines = ['Hemocytometer formula: (Right + Left) x 10000 x DF / squares counted'];

    if (countResult.status === 'success') {
      lines.push(`Hemocytometer concentration: ${formatNumber(countResult.concentration)} cells/mL`);
      lines.push(`TB volume: ${countResult.tbVolume === null ? '--' : `${formatNumber(countResult.tbVolume)} µL`}`);
      lines.push(
        `Media volume: ${countResult.mediaVolume === null ? '--' : `${formatNumber(countResult.mediaVolume)} µL`}`,
      );
      lines.push(
        `Prep summary: ${
          countResult.tbVolume === null || countResult.mediaVolume === null
            ? '10 µL cells + X µL TB + X µL media'
            : `10 µL cells + ${formatNumber(countResult.tbVolume)} µL TB + ${formatNumber(countResult.mediaVolume)} µL media`
        }`,
      );
    } else {
      lines.push(`Hemocytometer message: ${countResult.message}`);
    }

    lines.push('Seeding formula: total cells = total wells x cells/well, suspension = total cells / concentration');

    if (seedingResult.status === 'success') {
      lines.push(`Total wells: ${formatNumber(seedingResult.totalWells)}`);
      lines.push(`Total cells needed: ${formatNumber(seedingResult.totalCellsNeeded)}`);
      lines.push(`Volume of cell suspension: ${formatNumber(seedingResult.suspensionUl)} µL`);
      lines.push(
        `Media to add: ${formatNumber(seedingResult.mediaUl)} µL (${formatNumber(seedingResult.mediaMl)} mL)`,
      );
    } else {
      lines.push(`Seeding message: ${seedingResult.message}`);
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
    printWindow.document.write(`
      <!DOCTYPE html><html><head><title>Seeding Calculator — ${date}</title>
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
        <h1>BenchMind — Cell Seeding Calculator</h1>
        <p>${date}</p>
        <h2>Cell Count</h2>
        <div class="meta">
          <div><label>Concentration</label><strong>${formatNumber(countResult.concentration)} cells/mL</strong></div>
          <div><label>TB Volume</label><strong>${countResult.tbVolume === null ? '--' : `${formatNumber(countResult.tbVolume)} µL`}</strong></div>
          <div><label>Media Volume</label><strong>${countResult.mediaVolume === null ? '--' : `${formatNumber(countResult.mediaVolume)} µL`}</strong></div>
        </div>
        <h2>Seeding Results</h2>
        <div class="meta">
          <div><label>Total Wells</label><strong>${formatNumber(seedingResult.totalWells)}</strong></div>
          <div><label>Total Cells Needed</label><strong>${formatNumber(seedingResult.totalCellsNeeded)}</strong></div>
          <div><label>Cell Suspension Volume</label><strong>${formatNumber(seedingResult.suspensionUl)} µL</strong></div>
          <div><label>Media to Add</label><strong>${formatNumber(seedingResult.mediaUl)} µL (${formatNumber(seedingResult.mediaMl)} mL)</strong></div>
        </div>
        <p style="margin-top: 32px; font-size: 11px; color: #9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
      </body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }
  function handlePlateSelect(wells) {
    setSelectedPlate(wells);
    setCellsPerWell(String(platePresets[wells].cellsPerWell));
    setVolumePerWell(String(platePresets[wells].volumePerWell));
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Seeding Calculator</h2>
          <p className="panel-copy">
            Go from hemocytometer count to a plate-ready seeding mix.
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

      <section className="subsection">
        <div className="subsection-header">
          <h3>1. Hemocytometer Count</h3>
          <p className="panel-copy">This concentration can feed directly into the seeding setup below.</p>
        </div>

        <div className="calculator-grid">
          <label className="calc-field">
            <span className="calc-field-label">Right chamber count</span>
            <input className="calc-input" type="text" inputMode="decimal" value={rightCount} onChange={(event) => setRightCount(event.target.value)} />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Left chamber count</span>
            <input className="calc-input" type="text" inputMode="decimal" value={leftCount} onChange={(event) => setLeftCount(event.target.value)} />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Squares counted</span>
            <input className="calc-input" type="text" inputMode="decimal" value={squaresCounted} onChange={(event) => setSquaresCounted(event.target.value)} />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Dilution factor (DF)</span>
            <input className="calc-input" type="text" inputMode="decimal" value={dilutionFactor} onChange={(event) => setDilutionFactor(event.target.value)} placeholder="e.g. 2" />
          </label>
        </div>

        <div className="summary-grid">
          <div className="summary-item">
            <span className="summary-label">TB volume</span>
            <strong>{countResult.tbVolume === null ? '--' : `${formatNumber(countResult.tbVolume)} µL`}</strong>
          </div>
          <div className="summary-item">
            <span className="summary-label">Media volume</span>
            <strong>{countResult.mediaVolume === null ? '--' : `${formatNumber(countResult.mediaVolume)} µL`}</strong>
          </div>
          <div className="summary-item summary-item-full">
            <span className="summary-label">Prep summary</span>
            <strong>
              {countResult.tbVolume === null || countResult.mediaVolume === null
                ? '10 µL cells + X µL TB + X µL media'
                : `10 µL cells + ${formatNumber(countResult.tbVolume)} µL TB + ${formatNumber(countResult.mediaVolume)} µL media`}
            </strong>
          </div>
        </div>

        <div className={`result-panel result-${countResult.status}`}>
          <p className="result-formula">
            Formula: (Right + Left) x 10000 x DF / squares counted
          </p>
          {countResult.status === 'success' ? (
            <>
              <p className="result-value">{formatNumber(countResult.concentration)} cells/mL</p>
              <p className="result-detail">This concentration is passed into Section 2 and can still be edited there.</p>
            </>
          ) : (
            <p className="result-detail">{countResult.message}</p>
          )}
        </div>
      </section>

      <section className="subsection">
        <div className="subsection-header">
          <h3>2. Seeding Calculation</h3>
          <p className="panel-copy">Pick a plate format, adjust as needed, and size the mix.</p>
        </div>

        <div className="plate-select-row" aria-label="Plate format">
          {Object.keys(platePresets).map((wells) => (
            <button
              key={wells}
              type="button"
              className={Number(wells) === selectedPlate ? 'plate-chip plate-chip-active' : 'plate-chip'}
              onClick={() => handlePlateSelect(Number(wells))}
            >
              {wells}
            </button>
          ))}
        </div>

        <div className="calculator-grid">
          <label className="calc-field">
            <span className="calc-field-label">Cell concentration</span>
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={concentrationInput}
              onChange={(event) => {
                setConcentrationEdited(true);
                setConcentrationInput(event.target.value);
              }}
              placeholder="cells/mL"
            />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Number of plates</span>
            <input className="calc-input" type="text" inputMode="decimal" value={plateCount} onChange={(event) => setPlateCount(event.target.value)} />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Cells per well</span>
            <input className="calc-input" type="text" inputMode="decimal" value={cellsPerWell} onChange={(event) => setCellsPerWell(event.target.value)} />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Volume per well (µL)</span>
            <input className="calc-input" type="text" inputMode="decimal" value={volumePerWell} onChange={(event) => setVolumePerWell(event.target.value)} />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Buffer wells</span>
            <input className="calc-input" type="text" inputMode="decimal" value={bufferWells} onChange={(event) => setBufferWells(event.target.value)} />
          </label>
        </div>

        <div className={`result-panel result-${seedingResult.status}`}>
          <p className="result-formula">
            Formula: total cells = total wells x cells/well, suspension = total cells / concentration
          </p>
          {seedingResult.status === 'success' ? (
            <>
              <p className="result-detail">Total wells = {formatNumber(seedingResult.totalWells)}</p>
              <p className="result-detail">Total cells needed = {formatNumber(seedingResult.totalCellsNeeded)}</p>
              <p className="result-value">{formatNumber(seedingResult.suspensionUl)} µL cell suspension</p>
              <p className="result-detail">
                Media to add = {formatNumber(seedingResult.mediaUl)} µL ({formatNumber(seedingResult.mediaMl)} mL)
              </p>
            </>
          ) : (
            <p className="result-detail">{seedingResult.message}</p>
          )}
        </div>

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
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
      </section>

      <CalculatorHistory
        ref={historyRef}
        calculatorId="seeding"
        calculatorName="Seeding"
        currentInputs={{
          rightCount,
          leftCount,
          squaresCounted,
          dilutionFactor,
          selectedPlate,
          cellsPerWell,
          volumePerWell,
          plateCount,
          bufferWells,
          concentrationInput,
          concentrationEdited,
        }}
        inputLabels={{
          rightCount: 'Right chamber count',
          leftCount: 'Left chamber count',
          squaresCounted: 'Squares counted',
          dilutionFactor: 'Dilution factor',
          selectedPlate: 'Plate format',
          cellsPerWell: 'Cells per well',
          volumePerWell: 'Volume per well',
          plateCount: 'Number of plates',
          bufferWells: 'Buffer wells',
          concentrationInput: 'Cell concentration',
        }}
        onReload={(inputs) => {
          if (!inputs) return;
          setRightCount(inputs.rightCount ?? '');
          setLeftCount(inputs.leftCount ?? '');
          setSquaresCounted(inputs.squaresCounted ?? '4');
          setDilutionFactor(inputs.dilutionFactor ?? '');
          setSelectedPlate(Number(inputs.selectedPlate ?? 24));
          setCellsPerWell(inputs.cellsPerWell ?? String(platePresets[24].cellsPerWell));
          setVolumePerWell(inputs.volumePerWell ?? String(platePresets[24].volumePerWell));
          setPlateCount(inputs.plateCount ?? '1');
          setBufferWells(inputs.bufferWells ?? '0');
          setConcentrationInput(inputs.concentrationInput ?? '');
          setConcentrationEdited(Boolean(inputs.concentrationEdited));
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
