import { useEffect, useMemo, useRef, useState } from 'react';

const modeDefaults = {
  flow: '100',
  if: '200',
  wb: '10000',
};

function createFlowRow(id) {
  return {
    id,
    name: '',
    dilution: '',
    label: '',
  };
}

function createIfRow(id, name) {
  return {
    id,
    name,
    dilution: '',
  };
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

function formatWesternTotalVolume(prep) {
  if (!prep) {
    return '--';
  }

  if (prep.totalVolumeUl >= 1000) {
    return `${formatNumber(prep.totalVolumeMl)} mL`;
  }

  return `${formatNumber(prep.totalVolumeUl)} µL (${formatNumber(prep.totalVolumeMl)} mL)`;
}

function formatWesternVolume(value) {
  if (!Number.isFinite(value)) {
    return '--';
  }

  if (value >= 1000) {
    return `${formatNumber(value / 1000)} mL`;
  }

  return `${formatNumber(value)} µL`;
}

function DilutionInput({ value, onChange, placeholder }) {
  return (
    <div className="calc-input-prefix-row">
      <span className="calc-input-prefix">1:</span>
      <input
        className="calc-input table-input"
        type="text"
        inputMode="decimal"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
      />
    </div>
  );
}

function calculatePrep(dilution, sampleCount, volumePerSampleUl, deadPercent, areaScale = 1) {
  if (
    !Number.isFinite(dilution) ||
    !Number.isFinite(sampleCount) ||
    !Number.isFinite(volumePerSampleUl) ||
    !Number.isFinite(deadPercent)
  ) {
    return null;
  }

  if (dilution <= 0 || sampleCount <= 0 || volumePerSampleUl <= 0 || deadPercent < 0) {
    return null;
  }

  const totalVolumeUl = sampleCount * volumePerSampleUl * areaScale * (1 + deadPercent / 100);
  const antibodyUl = totalVolumeUl / dilution;
  const diluentUl = totalVolumeUl - antibodyUl;

  return {
    totalVolumeUl,
    totalVolumeMl: totalVolumeUl / 1000,
    antibodyUl,
    diluentUl,
    instruction: `Add ${formatNumber(antibodyUl)} µL antibody to ${formatNumber(diluentUl)} µL blocking buffer`,
  };
}

export default function AntibodyCalculator() {
  const [mode, setMode] = useState('flow');
  const [sharedDilution, setSharedDilution] = useState('100');
  const [sampleCount, setSampleCount] = useState('1');
  const [volumePerSample, setVolumePerSample] = useState(modeDefaults.flow);
  const [deadPercent, setDeadPercent] = useState('10');
  const [flowRows, setFlowRows] = useState([createFlowRow(1)]);
  const [ifPrimaryRows, setIfPrimaryRows] = useState([createIfRow(1, 'Primary antibody')]);
  const [ifSecondaryRows, setIfSecondaryRows] = useState([createIfRow(2, 'Secondary antibody')]);
  const [ifNote, setIfNote] = useState('');
  const [membraneArea, setMembraneArea] = useState('1');
  const [blockingType, setBlockingType] = useState('5% milk');
  const [copyLabel, setCopyLabel] = useState('Copy results');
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

    const formatPrep = (name, prep) => {
      if (!prep) return;
      lines.push(`${name || 'Antibody'} - Total Vol: ${formatNumber(prep.totalVolumeUl)} µL | Antibody Stock: ${formatNumber(prep.antibodyUl)} µL | Diluent Vol: ${formatNumber(prep.diluentUl)} µL`);
    };

    if (mode === 'wb') {
      formatPrep('Western Blot Primary', sharedPrep);
    } else if (mode === 'flow') {
      flowPrepRows.forEach((row, i) => formatPrep(row.name || `Antibody ${i + 1}`, row.prep));
    } else if (mode === 'if') {
      ifPrepSections.primary.forEach((row, i) => formatPrep(row.name || `Primary ${i + 1}`, row.prep));
      ifPrepSections.secondary.forEach((row, i) => formatPrep(row.name || `Secondary ${i + 1}`, row.prep));
    }

    void window.navigator.clipboard?.writeText(lines.join('\n'));

    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }

    setCopyLabel('Copied!');
    copyTimerRef.current = window.setTimeout(() => {
      setCopyLabel('Copy results');
    }, 2000);
  }

  useEffect(() => {
    setVolumePerSample(modeDefaults[mode]);
  }, [mode]);

  const parsedShared = {
    dilution: sharedDilution.trim() === '' ? null : Number(sharedDilution),
    sampleCount: sampleCount.trim() === '' ? null : Number(sampleCount),
    volumePerSample: volumePerSample.trim() === '' ? null : Number(volumePerSample),
    deadPercent: deadPercent.trim() === '' ? null : Number(deadPercent),
    membraneArea: membraneArea.trim() === '' ? null : Number(membraneArea),
  };

  const sharedPrep = useMemo(() => {
    const areaScale = mode === 'wb' ? parsedShared.membraneArea : 1;
    if (mode === 'wb' && (!Number.isFinite(areaScale) || areaScale <= 0)) {
      return null;
    }

    return calculatePrep(
      parsedShared.dilution,
      parsedShared.sampleCount,
      parsedShared.volumePerSample,
      parsedShared.deadPercent,
      areaScale ?? 1,
    );
  }, [mode, parsedShared.deadPercent, parsedShared.dilution, parsedShared.membraneArea, parsedShared.sampleCount, parsedShared.volumePerSample]);

  const flowPrepRows = useMemo(
    () =>
      flowRows.map((row) => ({
        ...row,
        prep: calculatePrep(
          row.dilution.trim() === '' ? parsedShared.dilution : Number(row.dilution),
          parsedShared.sampleCount,
          parsedShared.volumePerSample,
          parsedShared.deadPercent,
        ),
      })),
    [flowRows, parsedShared.deadPercent, parsedShared.dilution, parsedShared.sampleCount, parsedShared.volumePerSample],
  );

  const ifPrepSections = useMemo(
    () => ({
      primary: ifPrimaryRows.map((row) => ({
        ...row,
        prep: calculatePrep(
          row.dilution.trim() === '' ? parsedShared.dilution : Number(row.dilution),
          parsedShared.sampleCount,
          parsedShared.volumePerSample,
          parsedShared.deadPercent,
        ),
      })),
      secondary: ifSecondaryRows.map((row) => ({
        ...row,
        prep: calculatePrep(
          row.dilution.trim() === '' ? parsedShared.dilution : Number(row.dilution),
          parsedShared.sampleCount,
          parsedShared.volumePerSample,
          parsedShared.deadPercent,
        ),
      })),
    }),
    [ifPrimaryRows, ifSecondaryRows, parsedShared.deadPercent, parsedShared.dilution, parsedShared.sampleCount, parsedShared.volumePerSample],
  );

  function updateFlowRow(id, field, value) {
    setFlowRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  function updateIfRow(section, id, field, value) {
    const setter = section === 'primary' ? setIfPrimaryRows : setIfSecondaryRows;
    setter((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  function addFlowRow() {
    setFlowRows((current) => [...current, createFlowRow(Date.now())]);
  }

  function addIfRow(section) {
    const setter = section === 'primary' ? setIfPrimaryRows : setIfSecondaryRows;
    const name = section === 'primary' ? 'Primary antibody' : 'Secondary antibody';
    setter((current) => [...current, createIfRow(Date.now(), name)]);
  }

  function removeRow(section, id) {
    if (section === 'flow') {
      setFlowRows((current) => (current.length > 1 ? current.filter((row) => row.id !== id) : current));
      return;
    }

    const setter = section === 'primary' ? setIfPrimaryRows : setIfSecondaryRows;
    setter((current) => (current.length > 1 ? current.filter((row) => row.id !== id) : current));
  }

  function renderPrepSummary(prep, diluentLabel = 'blocking buffer') {
    if (!prep) {
      return <p className="result-detail">Enter valid dilution, sample count, volume, and dead volume.</p>;
    }

    return (
      <>
        <p className="result-value">{formatNumber(prep.totalVolumeUl)} µL</p>
        <p className="result-detail">Total volume to prepare = {formatNumber(prep.totalVolumeUl)} µL ({formatNumber(prep.totalVolumeMl)} mL)</p>
        <p className="result-detail">Antibody stock = {formatNumber(prep.antibodyUl)} µL</p>
        <p className="result-detail">Diluent = {formatNumber(prep.diluentUl)} µL</p>
        <p className="result-detail">
          Add {formatNumber(prep.antibodyUl)} µL antibody to {formatNumber(prep.diluentUl)} µL {diluentLabel}
        </p>
      </>
    );
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Antibody Staining Calculator</h2>
          <p className="panel-copy">
            Calculate antibody prep volumes for flow cytometry, IF, or western blot workflows.
          </p>
        </div>
        <span className="status-badge">Active</span>
      </div>

      <div className="mode-toggle" role="tablist" aria-label="Antibody mode">
        {[
          { id: 'flow', label: 'Flow Cytometry' },
          { id: 'if', label: 'Immunofluorescence' },
          { id: 'wb', label: 'Western Blot' },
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

      <div className="calculator-grid">
        {mode === 'wb' ? (
          <label className="calc-field">
            <span className="calc-field-label">Antibody dilution factor</span>
            <DilutionInput
              value={sharedDilution}
              onChange={(event) => setSharedDilution(event.target.value)}
              placeholder="e.g. 100"
            />
          </label>
        ) : null}

        <label className="calc-field">
          <span className="calc-field-label">Number of samples / wells / sections</span>
          <input className="calc-input" type="text" inputMode="decimal" value={sampleCount} onChange={(event) => setSampleCount(event.target.value)} />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Volume per sample (µL)</span>
          <input className="calc-input" type="text" inputMode="decimal" value={volumePerSample} onChange={(event) => setVolumePerSample(event.target.value)} />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Dead volume buffer %</span>
          <input className="calc-input" type="text" inputMode="decimal" value={deadPercent} onChange={(event) => setDeadPercent(event.target.value)} />
        </label>

        {mode === 'wb' ? (
          <>
            <label className="calc-field">
              <span className="calc-field-label">Membrane size (cm²)</span>
              <input className="calc-input" type="text" inputMode="decimal" value={membraneArea} onChange={(event) => setMembraneArea(event.target.value)} />
            </label>

            <label className="calc-field">
              <span className="calc-field-label">Blocking buffer type</span>
              <select className="calc-select" value={blockingType} onChange={(event) => setBlockingType(event.target.value)}>
                <option value="5% milk">5% milk</option>
                <option value="5% BSA">5% BSA</option>
                <option value="other">Other</option>
              </select>
            </label>
          </>
        ) : null}

        {mode === 'if' ? (
          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Incubation note</span>
            <input className="calc-input" type="text" value={ifNote} onChange={(event) => setIfNote(event.target.value)} placeholder="e.g. 4°C overnight" />
          </label>
        ) : null}
      </div>

      {mode === 'flow' ? (
        <section className="subsection">
          <div className="subsection-header antibody-header-row">
            <div>
              <h3>Flow antibody panel</h3>
              <p className="panel-copy">Add one row per antibody and fluorochrome.</p>
            </div>
            <button type="button" className="toolbar-button" onClick={addFlowRow}>Add antibody</button>
          </div>

          <div className="table-wrap">
            <table className="calc-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Dilution</th>
                  <th>Color / fluorochrome</th>
                  <th>Total volume</th>
                  <th>Antibody stock</th>
                  <th>Diluent</th>
                  <th>Prep instruction</th>
                  <th>Row</th>
                </tr>
              </thead>
              <tbody>
                {flowPrepRows.map((row) => (
                  <tr key={row.id}>
                    <td><input className="calc-input table-input antibody-name-input" type="text" value={row.name} onChange={(event) => updateFlowRow(row.id, 'name', event.target.value)} placeholder="e.g. CD3" /></td>
                    <td>
                      <DilutionInput
                        value={row.dilution}
                        onChange={(event) => updateFlowRow(row.id, 'dilution', event.target.value)}
                        placeholder={sharedDilution}
                      />
                    </td>
                    <td><input className="calc-input table-input" type="text" value={row.label} onChange={(event) => updateFlowRow(row.id, 'label', event.target.value)} placeholder="e.g. APC" /></td>
                    <td>{row.prep ? `${formatNumber(row.prep.totalVolumeUl)} µL (${formatNumber(row.prep.totalVolumeMl)} mL)` : '--'}</td>
                    <td>{row.prep ? `${formatNumber(row.prep.antibodyUl)} µL` : '--'}</td>
                    <td>{row.prep ? `${formatNumber(row.prep.diluentUl)} µL` : '--'}</td>
                    <td>{row.prep ? row.prep.instruction : 'Enter dilution and shared setup values.'}</td>
                    <td><button type="button" className="table-row-action" onClick={() => removeRow('flow', row.id)}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {mode === 'if' ? (
        <>
          <section className="subsection">
            <div className="subsection-header antibody-header-row">
              <div>
                <h3>Primary antibodies</h3>
                <p className="panel-copy">Set up primaries separately from secondaries.</p>
              </div>
              <button type="button" className="toolbar-button" onClick={() => addIfRow('primary')}>Add primary</button>
            </div>
            <div className="table-wrap">
              <table className="calc-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Dilution</th>
                    <th>Total volume</th>
                    <th>Antibody stock</th>
                    <th>Diluent</th>
                    <th>Prep instruction</th>
                    <th>Row</th>
                  </tr>
                </thead>
                <tbody>
                  {ifPrepSections.primary.map((row) => (
                    <tr key={row.id}>
                      <td><input className="calc-input table-input antibody-name-input" type="text" value={row.name} onChange={(event) => updateIfRow('primary', row.id, 'name', event.target.value)} /></td>
                      <td>
                        <DilutionInput
                          value={row.dilution}
                          onChange={(event) => updateIfRow('primary', row.id, 'dilution', event.target.value)}
                          placeholder={sharedDilution}
                        />
                      </td>
                      <td>{row.prep ? `${formatNumber(row.prep.totalVolumeUl)} µL (${formatNumber(row.prep.totalVolumeMl)} mL)` : '--'}</td>
                      <td>{row.prep ? `${formatNumber(row.prep.antibodyUl)} µL` : '--'}</td>
                      <td>{row.prep ? `${formatNumber(row.prep.diluentUl)} µL` : '--'}</td>
                      <td>{row.prep ? row.prep.instruction : 'Enter dilution and shared setup values.'}</td>
                      <td><button type="button" className="table-row-action" onClick={() => removeRow('primary', row.id)}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="subsection">
            <div className="subsection-header antibody-header-row">
              <div>
                <h3>Secondary antibodies</h3>
                <p className="panel-copy">Useful when the secondary needs a different dilution.</p>
              </div>
              <button type="button" className="toolbar-button" onClick={() => addIfRow('secondary')}>Add secondary</button>
            </div>
            <div className="table-wrap">
              <table className="calc-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Dilution</th>
                    <th>Total volume</th>
                    <th>Antibody stock</th>
                    <th>Diluent</th>
                    <th>Prep instruction</th>
                    <th>Row</th>
                  </tr>
                </thead>
                <tbody>
                  {ifPrepSections.secondary.map((row) => (
                    <tr key={row.id}>
                      <td><input className="calc-input table-input antibody-name-input" type="text" value={row.name} onChange={(event) => updateIfRow('secondary', row.id, 'name', event.target.value)} /></td>
                      <td>
                        <DilutionInput
                          value={row.dilution}
                          onChange={(event) => updateIfRow('secondary', row.id, 'dilution', event.target.value)}
                          placeholder={sharedDilution}
                        />
                      </td>
                      <td>{row.prep ? `${formatNumber(row.prep.totalVolumeUl)} µL (${formatNumber(row.prep.totalVolumeMl)} mL)` : '--'}</td>
                      <td>{row.prep ? `${formatNumber(row.prep.antibodyUl)} µL` : '--'}</td>
                      <td>{row.prep ? `${formatNumber(row.prep.diluentUl)} µL` : '--'}</td>
                      <td>{row.prep ? row.prep.instruction : 'Enter dilution and shared setup values.'}</td>
                      <td><button type="button" className="table-row-action" onClick={() => removeRow('secondary', row.id)}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}

      {mode === 'wb' ? (
        <section className="subsection">
          <div className="subsection-header">
            <h3>Western blot prep</h3>
            <p className="panel-copy">Volume scales with membrane area. Blocking choice is shown in the prep note.</p>
          </div>
          <div className={`result-panel ${sharedPrep ? 'result-success' : 'result-idle'}`}>
            <p className="result-formula">Formula: total volume = sections x volume per sample x area scale x (1 + dead volume %)</p>
            {sharedPrep ? (
              <>
                <p className="result-value">{formatWesternTotalVolume(sharedPrep)}</p>
                <p className="result-detail">
                  Total volume to prepare = {formatWesternTotalVolume(sharedPrep)}
                </p>
                <p className="result-detail">Antibody stock = {formatWesternVolume(sharedPrep.antibodyUl)}</p>
                <p className="result-detail">Diluent = {formatWesternVolume(sharedPrep.diluentUl)}</p>
                <p className="result-detail">
                  Add {formatWesternVolume(sharedPrep.antibodyUl)} antibody to {formatWesternVolume(sharedPrep.diluentUl)} {blockingType === 'other' ? 'blocking buffer' : blockingType}
                </p>
              </>
            ) : (
              renderPrepSummary(sharedPrep, blockingType === 'other' ? 'blocking buffer' : blockingType)
            )}
          </div>
        </section>
      ) : null}

      {(mode === 'flow' || mode === 'if') && sharedPrep ? (
        <div className="result-panel result-idle">
          <p className="result-formula">Shared setup</p>
          {renderPrepSummary(sharedPrep)}
          {mode === 'if' && ifNote ? <p className="result-detail">Incubation note: {ifNote}</p> : null}
        </div>
      ) : null}

      <div className="planner-toolbar" style={{ marginTop: '16px' }}>
        <button type="button" className="toolbar-button" onClick={handleCopyResults}>
          {copyLabel}
        </button>
      </div>
    </article>
  );
}
