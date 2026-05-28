import { useEffect, useMemo, useRef, useState } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';

const plateDefaults = {
  '6-well': 40,
  '12-well': 25,
  '24-well': 15,
  '48-well': 10,
  '96-well': 5,
};

const concentrationOptions = [
  'Growth Factor Reduced (standard)',
  'Phenol-free GFR',
  'hESC-qualified',
];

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

function getPercentValue(percentMode, customPercent) {
  if (percentMode === '100') {
    return 100;
  }

  if (percentMode === '50') {
    return 50;
  }

  return parseValue(customPercent);
}

export default function MatrigelDomeCalculator() {
  const [plateFormat, setPlateFormat] = useState('6-well');
  const [wellsToPlate, setWellsToPlate] = useState('1');
  const [organoidsPerDome, setOrganoidsPerDome] = useState('1');
  const [domeVolume, setDomeVolume] = useState(String(plateDefaults['6-well']));
  const [matrigelConcentration, setMatrigelConcentration] = useState(concentrationOptions[0]);
  const [percentMode, setPercentMode] = useState('100');
  const [customPercent, setCustomPercent] = useState('100');
  const [safetyFactor, setSafetyFactor] = useState('1.1');
  const [copyLabel, setCopyLabel] = useState('Copy Results');
  const copyTimerRef = useRef(null);
  const [historyRunToken, setHistoryRunToken] = useState(0);
  const historyRef = useRef(null);

  useEffect(() => {
    setDomeVolume(String(plateDefaults[plateFormat]));
  }, [plateFormat]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  function handleCopyResults() {
    if (!analysis.totalDomes) return;

    const lines = [
      `Total Domes: ${analysis.totalDomes}`,
      `Total Matrigel Volume: ${formatNumber(analysis.totalMatrigelUl)} µL`,
      `Per-dome Matrigel: ${formatNumber(analysis.perDomeMatrigelUl)} µL`,
      `Per-dome Media: ${formatNumber(analysis.perDomeMediaUl)} µL`
    ];

    void window.navigator.clipboard?.writeText(lines.join('\n'));

    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }

    setCopyLabel('Copied!');
    copyTimerRef.current = window.setTimeout(() => {
      setCopyLabel('Copy Results');
    }, 2000);
    setHistoryRunToken((value) => value + 1);
  }

  function handlePrint() {
    const printWindow = window.open('', '_blank');
    const date = new Date().toLocaleString();
    const html = `<!DOCTYPE html><html><head><title>Matrigel Dome Calculator — ${date}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 32px; color: #111; font-size: 13px; }
      h1 { font-size: 20px; margin-bottom: 4px; }
      h2 { font-size: 15px; margin: 24px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
      p { margin: 4px 0; color: #444; }
      .meta { display: flex; gap: 24px; margin: 12px 0; flex-wrap: wrap; }
      .meta div { background: #f9fafb; padding: 8px 12px; border-radius: 4px; border: 1px solid #e5e7eb; }
      .meta label { font-size: 11px; color: #6b7280; display: block; }
      .meta strong { font-size: 14px; }
      ol { margin: 8px 0; padding-left: 20px; }
      li { margin: 4px 0; }
      @media print { body { padding: 16px; } }
    </style></head><body>
      <h1>BenchMind — Matrigel Dome Calculator</h1>
      <p>${date}</p>
      <h2>Inputs</h2>
      <div class="meta">
        <div><label>Plate Format</label><strong>${plateFormat}</strong></div>
        <div><label>Wells to Plate</label><strong>${wellsToPlate}</strong></div>
        <div><label>Organoids per Dome</label><strong>${organoidsPerDome}</strong></div>
        <div><label>Dome Volume</label><strong>${domeVolume} µL</strong></div>
        <div><label>Matrigel %</label><strong>${analysis.percentValue}%</strong></div>
        <div><label>Safety Factor</label><strong>${safetyFactor}</strong></div>
        <div><label>Concentration</label><strong>${matrigelConcentration}</strong></div>
      </div>
      <h2>Results</h2>
      <div class="meta">
        <div><label>Total Domes</label><strong>${analysis.totalDomes ?? '--'}</strong></div>
        <div><label>Total Matrigel</label><strong>${formatNumber(analysis.totalMatrigelUl)} µL</strong></div>
        <div><label>Total Media</label><strong>${formatNumber(analysis.totalMediaUl)} µL</strong></div>
        <div><label>Per-dome Matrigel</label><strong>${formatNumber(analysis.perDomeMatrigelUl)} µL</strong></div>
        <div><label>Per-dome Media</label><strong>${formatNumber(analysis.perDomeMediaUl)} µL</strong></div>
      </div>
      <h2>Prep Instructions</h2>
      <ol>
        ${prepInstructions.map(step => `<li>${step}</li>`).join('')}
      </ol>
      <p style="margin-top:32px;font-size:11px;color:#9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
    </body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  const analysis = useMemo(() => {
    const wellsValue = parseValue(wellsToPlate);
    const organoidsValue = parseValue(organoidsPerDome);
    const domeVolumeValue = parseValue(domeVolume);
    const safetyValue = parseValue(safetyFactor);
    const percentValue = getPercentValue(percentMode, customPercent);
    const validPercent = Number.isFinite(percentValue) ? percentValue : Number.NaN;

    const totalDomes =
      Number.isFinite(wellsValue) &&
      Number.isFinite(organoidsValue) &&
      Number.isFinite(safetyValue) &&
      wellsValue > 0 &&
      organoidsValue > 0 &&
      safetyValue > 0
        ? Math.ceil(wellsValue * organoidsValue * safetyValue)
        : null;

    const perDomeMatrigelUl =
      Number.isFinite(domeVolumeValue) && Number.isFinite(validPercent) ? domeVolumeValue * (validPercent / 100) : null;
    const perDomeMediaUl =
      Number.isFinite(domeVolumeValue) && Number.isFinite(validPercent) ? domeVolumeValue - perDomeMatrigelUl : null;
    const totalMatrigelUl =
      Number.isFinite(totalDomes) && Number.isFinite(perDomeMatrigelUl) ? totalDomes * perDomeMatrigelUl : null;
    const totalMediaUl =
      Number.isFinite(totalDomes) && Number.isFinite(perDomeMediaUl) ? totalDomes * perDomeMediaUl : null;

    return {
      wellsValue,
      organoidsValue,
      domeVolumeValue,
      safetyValue,
      percentValue: validPercent,
      totalDomes,
      perDomeMatrigelUl,
      perDomeMediaUl,
      totalMatrigelUl,
      totalMediaUl,
    };
  }, [customPercent, domeVolume, organoidsPerDome, percentMode, safetyFactor, wellsToPlate]);

  const prepInstructions = [
    'Pre-cool tips and 1.5mL tube on ice',
    `Aliquot ${formatNumber(analysis.perDomeMatrigelUl)} µL Matrigel per dome into cold tube`,
    `If diluting: add ${formatNumber(analysis.perDomeMediaUl)} µL cold media, mix gently`,
    `Pipette ${formatNumber(analysis.domeVolumeValue)} µL per well quickly`,
    'Transfer plate to 37°C incubator for 10-15 min to polymerize before adding media',
  ];

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Matrigel Dome Calculator</h2>
          <p className="panel-copy">
            Plan Matrigel dome preparation for brain organoid culture.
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

      <div className="calculator-grid">
        <label className="calc-field">
          <span className="calc-field-label">Plate format</span>
          <select className="calc-select" value={plateFormat} onChange={(event) => setPlateFormat(event.target.value)}>
            {Object.keys(plateDefaults).map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Number of wells to plate</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={wellsToPlate}
            onChange={(event) => setWellsToPlate(event.target.value)}
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Organoids per dome</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={organoidsPerDome}
            onChange={(event) => setOrganoidsPerDome(event.target.value)}
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Matrigel dome volume per well (µL)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={domeVolume}
            onChange={(event) => setDomeVolume(event.target.value)}
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Matrigel concentration</span>
          <select
            className="calc-select"
            value={matrigelConcentration}
            onChange={(event) => setMatrigelConcentration(event.target.value)}
          >
            {concentrationOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Matrigel % in dome</span>
          <select className="calc-select" value={percentMode} onChange={(event) => setPercentMode(event.target.value)}>
            <option value="100">100%</option>
            <option value="50">50%</option>
            <option value="custom">Custom</option>
          </select>
        </label>

        {percentMode === 'custom' ? (
          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Custom Matrigel %</span>
            <input
              className="calc-input"
              type="text"
              inputMode="decimal"
              value={customPercent}
              onChange={(event) => setCustomPercent(event.target.value)}
            />
          </label>
        ) : null}

        <label className="calc-field calc-field-full">
          <span className="calc-field-label">Safety factor</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={safetyFactor}
            onChange={(event) => setSafetyFactor(event.target.value)}
          />
        </label>
      </div>

      <div className="summary-grid">
        <div className="summary-item">
          <span className="summary-label">Total domes to prepare</span>
          <strong>{analysis.totalDomes ?? '--'}</strong>
        </div>
        <div className="summary-item">
          <span className="summary-label">Total Matrigel volume needed (<span style={{ textTransform: 'none' }}>µL</span>)</span>
          <strong>{formatNumber(analysis.totalMatrigelUl)}</strong>
        </div>
        <div className="summary-item">
          <span className="summary-label">Total media volume to mix in (<span style={{ textTransform: 'none' }}>µL</span>)</span>
          <strong>{formatNumber(analysis.totalMediaUl)}</strong>
        </div>
        <div className="summary-item">
          <span className="summary-label">Per-dome Matrigel (<span style={{ textTransform: 'none' }}>µL</span>)</span>
          <strong>{formatNumber(analysis.perDomeMatrigelUl)}</strong>
        </div>
        <div className="summary-item summary-item-full">
          <span className="summary-label">Per-dome media (<span style={{ textTransform: 'none' }}>µL</span>)</span>
          <strong>{formatNumber(analysis.perDomeMediaUl)}</strong>
        </div>
      </div>

      <div className="dome-reminder">
        <p className="result-detail">
          Keep Matrigel on ice at all times. Pre-cool pipette tips and tubes. Work quickly — Matrigel gels above 10°C.
        </p>
      </div>

      <div className="prep-box">
        <h3>Prep instructions</h3>
        <ol className="prep-steps">
          {prepInstructions.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>

      <div className="result-panel result-success">
        <p className="result-detail">
          Matrigel concentration selected: {matrigelConcentration}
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
        calculatorId="matrigeldome"
        calculatorName="Matrigel Dome Calculator"
        currentInputs={{ plateFormat, wellsToPlate, organoidsPerDome, domeVolume, matrigelConcentration, percentMode, customPercent, safetyFactor }}
        inputLabels={{ plateFormat: 'Plate format', wellsToPlate: 'Wells to plate', organoidsPerDome: 'Organoids per dome', domeVolume: 'Dome volume (µL)', safetyFactor: 'Safety factor' }}
        onReload={(inputs) => {
          if (!inputs) return;
          setPlateFormat(inputs.plateFormat ?? '6-well');
          setWellsToPlate(inputs.wellsToPlate ?? '1');
          setOrganoidsPerDome(inputs.organoidsPerDome ?? '1');
          setDomeVolume(inputs.domeVolume ?? '40');
          setMatrigelConcentration(inputs.matrigelConcentration ?? concentrationOptions[0]);
          setPercentMode(inputs.percentMode ?? '100');
          setCustomPercent(inputs.customPercent ?? '100');
          setSafetyFactor(inputs.safetyFactor ?? '1.1');
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
