import { useEffect, useMemo, useRef, useState } from 'react';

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
        <span className="status-badge">Active</span>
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

      <div className="planner-toolbar" style={{ marginTop: '16px' }}>
        <button type="button" className="toolbar-button" onClick={handleCopyResults}>
          {copyLabel}
        </button>
      </div>
    </article>
  );
}
