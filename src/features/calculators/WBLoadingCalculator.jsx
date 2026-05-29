import { useEffect, useMemo, useRef, useState } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';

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
  const [historyRunToken, setHistoryRunToken] = useState(0);
  const historyRef = useRef(null);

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
    setHistoryRunToken((value) => value + 1);
  }

  function handlePrint() {
    const printWindow = window.open('', '_blank');
    const date = new Date().toLocaleString();
    const rowsHtml = analysis.rows
      .filter(row => row.concentration.trim() !== '')
      .map(row => `
        <tr>
          <td>${row.name}</td>
          <td>${row.concentration} µg/µL</td>
          <td>${formatNumber(row.sampleVolume)} µL</td>
          <td>${formatNumber(row.bufferVolume)} µL</td>
          <td>${formatNumber(row.reducingVolume)} µL</td>
          <td>${row.tooDilute ? 'Too dilute' : formatNumber(row.waterVolume) + ' µL'}</td>
        </tr>
      `).join('');
    const html = `<!DOCTYPE html><html><head><title>WB Loading Calculator — ${date}</title>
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
      <h1>BenchMind — WB Loading Calculator</h1>
      <p>${date}</p>
      <h2>Inputs</h2>
      <div class="meta">
        <div><label>Target Load</label><strong>${targetLoad} µg</strong></div>
        <div><label>Well Volume</label><strong>${wellVolume} µL</strong></div>
        <div><label>Loading Buffer</label><strong>${bufferLabel}</strong></div>
        <div><label>Reducing Agent</label><strong>${reducingAgentEnabled ? 'Yes' : 'No'}</strong></div>
      </div>
      <h2>Sample Prep</h2>
      <table>
        <thead>
          <tr>
            <th>Sample</th>
            <th>Concentration</th>
            <th>Sample Vol (µL)</th>
            <th>Buffer Vol (µL)</th>
            <th>Reducing Agent (µL)</th>
            <th>Water (µL)</th>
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

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>WB Loading Calculator</h2>
          <p className="panel-copy">Prepare western blot samples for a target lane load and well volume.</p>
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

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginTop: '16px', marginBottom: '8px', flexWrap: 'wrap' }}>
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

      <div className="result-panel result-success">
        <p className="result-detail">
          If water to add is negative, your sample is too dilute for this well volume. Consider concentrating your sample or
          increasing well volume.
        </p>
      </div>
      <CalculatorHistory
        ref={historyRef}
        calculatorId="wbloading"
        calculatorName="WB Loading Calculator"
        currentInputs={{ targetLoad, wellVolume, bufferLabel, reducingAgentEnabled, samples }}
        inputLabels={{ targetLoad: 'Target load (µg)', wellVolume: 'Well volume (µL)', bufferLabel: 'Loading buffer', reducingAgentEnabled: 'Reducing agent' }}
        onReload={(inputs) => {
          if (!inputs) return;
          setTargetLoad(inputs.targetLoad ?? '20');
          setWellVolume(inputs.wellVolume ?? '20');
          setBufferLabel(inputs.bufferLabel ?? '4x LDS/Laemmli');
          setReducingAgentEnabled(inputs.reducingAgentEnabled ?? false);
          setSamples(Array.isArray(inputs.samples) ? inputs.samples : [createSample(1)]);
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
