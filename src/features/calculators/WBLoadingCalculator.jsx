import { useEffect, useMemo, useRef, useState } from 'react';

const bufferOptions = [
  { label: '4x LDS/Laemmli', multiplier: 4 },
  { label: '5x Laemmli', multiplier: 5 },
  { label: '6x Loading Dye', multiplier: 6 },
];

function createSample(id, name = `Sample ${id}`) {
  return {
    id,
    name,
    concentration: '',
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

function createCalculations(row, targetLoad, wellVolume, bufferMultiplier, reducingAgentEnabled) {
  const concentration = parseValue(row.concentration);

  if (
    !Number.isFinite(targetLoad) ||
    !Number.isFinite(wellVolume) ||
    !Number.isFinite(bufferMultiplier) ||
    targetLoad <= 0 ||
    wellVolume <= 0 ||
    bufferMultiplier <= 0 ||
    !Number.isFinite(concentration) ||
    concentration <= 0
  ) {
    return {
      sampleVolume: null,
      bufferVolume: wellVolume / bufferMultiplier,
      reducingVolume: reducingAgentEnabled ? wellVolume / 10 : 0,
      waterVolume: null,
      tooDilute: false,
    };
  }

  const sampleVolume = targetLoad / concentration;
  const bufferVolume = wellVolume / bufferMultiplier;
  const reducingVolume = reducingAgentEnabled ? wellVolume / 10 : 0;
  const waterVolume = wellVolume - sampleVolume - bufferVolume - reducingVolume;

  return {
    sampleVolume,
    bufferVolume,
    reducingVolume,
    waterVolume,
    tooDilute: waterVolume < 0,
  };
}

export default function WBLoadingCalculator() {
  const [targetLoad, setTargetLoad] = useState('20');
  const [wellVolume, setWellVolume] = useState('20');
  const [bufferLabel, setBufferLabel] = useState('4x LDS/Laemmli');
  const [reducingAgentEnabled, setReducingAgentEnabled] = useState(false);
  const [samples, setSamples] = useState([createSample(1)]);
  const [copyLabel, setCopyLabel] = useState('Copy Results');
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const selectedBuffer = bufferOptions.find((option) => option.label === bufferLabel) ?? bufferOptions[0];

  const analysis = useMemo(() => {
    const targetLoadValue = parseValue(targetLoad);
    const wellVolumeValue = parseValue(wellVolume);

    return {
      targetLoadValue,
      wellVolumeValue,
      bufferMultiplier: selectedBuffer.multiplier,
      rows: samples.map((row) => ({
        ...row,
        ...createCalculations(row, targetLoadValue, wellVolumeValue, selectedBuffer.multiplier, reducingAgentEnabled),
      })),
    };
  }, [bufferLabel, reducingAgentEnabled, samples, targetLoad, wellVolume, selectedBuffer.multiplier]);

  function updateSample(id, field, value) {
    setSamples((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  function addSample() {
    setSamples((current) => [...current, createSample(Date.now(), `Sample ${current.length + 1}`)]);
  }

  function removeSample(id) {
    setSamples((current) => (current.length > 1 ? current.filter((row) => row.id !== id) : current));
  }

  function handleCopyResults() {
    const header = [
      'Sample',
      'Protein Concentration',
      'Sample Vol',
      'Loading Buffer Vol',
      'Reducing Agent Vol',
      'Water',
      'Total Vol',
    ].join('\t');

    const rows = analysis.rows
      .filter((row) => row.concentration.trim() !== '')
      .map((row) => {
        return [
          row.name,
          row.concentration,
          formatNumber(row.sampleVolume),
          formatNumber(row.bufferVolume),
          formatNumber(row.reducingVolume),
          row.tooDilute ? 'Too dilute' : formatNumber(row.waterVolume),
          formatNumber(analysis.wellVolumeValue),
        ].join('\t');
      });

    if (rows.length === 0) return;

    const text = [header, ...rows].join('\n');
    void window.navigator.clipboard?.writeText(text);

    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }

    setCopyLabel('Copied!');
    copyTimerRef.current = window.setTimeout(() => {
      setCopyLabel('Copy Results');
    }, 2000);
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>WB Loading Calculator</h2>
          <p className="panel-copy">Prepare western blot samples for a target lane load and well volume.</p>
        </div>
        <span className="status-badge">Active</span>
      </div>

      <div className="calculator-grid">
        <label className="calc-field">
          <span className="calc-field-label">Target load (µg)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={targetLoad}
            onChange={(event) => setTargetLoad(event.target.value)}
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Well volume (µL)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={wellVolume}
            onChange={(event) => setWellVolume(event.target.value)}
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Loading buffer</span>
          <select className="calc-select" value={bufferLabel} onChange={(event) => setBufferLabel(event.target.value)}>
            {bufferOptions.map((option) => (
              <option key={option.label} value={option.label}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="calc-field calc-field-inline">
          <span className="calc-field-label">Reducing agent</span>
          <span className="inline-control">
            <input
              type="checkbox"
              checked={reducingAgentEnabled}
              onChange={(event) => setReducingAgentEnabled(event.target.checked)}
            />
            <span className="field-note">Volume = well volume / 10 when enabled</span>
          </span>
        </label>
      </div>

      <section className="subsection">
        <div className="subsection-header antibody-header-row">
          <div>
            <h3>Samples</h3>
            <p className="panel-copy">Add samples, enter concentration, and the prep volumes update automatically.</p>
          </div>
          <button type="button" className="toolbar-button" onClick={addSample}>
            Add Sample
          </button>
        </div>

        <div className="table-wrap">
          <table className="calc-table">
            <thead>
              <tr>
                <th>Sample</th>
                <th>Protein concentration (<span style={{ textTransform: 'none' }}>µg/µL</span>)</th>
                <th>Sample vol (<span style={{ textTransform: 'none' }}>µL</span>)</th>
                <th>Loading buffer vol (<span style={{ textTransform: 'none' }}>µL</span>)</th>
                <th>Reducing agent vol (<span style={{ textTransform: 'none' }}>µL</span>)</th>
                <th>Water (<span style={{ textTransform: 'none' }}>µL</span>)</th>
                <th>Row</th>
              </tr>
            </thead>
            <tbody>
              {analysis.rows.map((row) => (
                <tr key={row.id} className={row.tooDilute ? 'planner-row-danger' : ''}>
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
                      value={row.concentration}
                      onChange={(event) => updateSample(row.id, 'concentration', event.target.value)}
                    />
                  </td>
                  <td>{formatNumber(row.sampleVolume)}</td>
                  <td>{formatNumber(row.bufferVolume)}</td>
                  <td>{formatNumber(row.reducingVolume)}</td>
                  <td className={row.tooDilute ? 'planner-cell-danger' : ''}>
                    {row.tooDilute ? 'Too dilute' : formatNumber(row.waterVolume)}
                  </td>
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

        <div className="planner-toolbar" style={{ marginTop: '16px' }}>
          <button type="button" className="toolbar-button" onClick={handleCopyResults}>
            {copyLabel}
          </button>
        </div>
      </section>

      <div className="result-panel result-success">
        <p className="result-detail">
          If water to add is negative, your sample is too dilute for this well volume. Consider concentrating your sample or
          increasing well volume.
        </p>
      </div>
    </article>
  );
}
