import { useState, useMemo } from 'react';
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ComposedChart, Line } from 'recharts';

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `row_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function averageCt(ct1, ct2, ct3) {
  const values = [Number(ct1), Number(ct2), Number(ct3)].filter((v) => Number.isFinite(v) && v > 0);
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return sum / values.length;
}

export default function AAVqPCRCalculator() {
  const [activeTab, setActiveTab] = useState('setup');

  // SETUP STATE
  const [setup, setSetup] = useState({
    reactionVol: '20',
    masterMixVol: '10', // auto = reactionVol / 2
    assayVol: '1',
    sampleVol: '2',
    standardsCount: '8',
    standardsReps: '3',
    samplesCount: '3',
    sampleDilutions: '3',
    sampleReps: '3',
    ntcReps: '3',
    safetyFactor: '1.1',
  });

  function updateSetup(field, value) {
    setSetup((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'reactionVol') {
        next.masterMixVol = String(toNumber(value) / 2);
      }
      return next;
    });
  }

  const setupMath = useMemo(() => {
    const rVol = toNumber(setup.reactionVol);
    const mmVol = toNumber(setup.masterMixVol);
    const aVol = toNumber(setup.assayVol);
    const sVol = toNumber(setup.sampleVol);
    const waterVol = rVol - mmVol - aVol - sVol;

    const stds = toNumber(setup.standardsCount) * toNumber(setup.standardsReps);
    const samps = toNumber(setup.samplesCount) * toNumber(setup.sampleDilutions) * toNumber(setup.sampleReps);
    const ntcs = toNumber(setup.ntcReps);
    const totalReactions = stds + samps + ntcs;
    const sf = toNumber(setup.safetyFactor, 1);
    
    const scale = totalReactions * sf;

    return {
      waterVol,
      totalReactions,
      scale,
      mmTotal: mmVol * scale,
      assayTotal: aVol * scale,
      waterTotal: waterVol * scale,
    };
  }, [setup]);

  // ANALYSIS STATE - STANDARDS
  const [standards, setStandards] = useState(() => {
    return Array.from({ length: 8 }).map((_, i) => ({
      id: makeId(),
      copies: String(Math.pow(10, 10 - i)),
      ct1: '',
      ct2: '',
      ct3: '',
      excluded: false,
    }));
  });

  function updateStandard(id, field, value) {
    setStandards((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)));
  }

  function toggleExcludeStandard(id) {
    setStandards((prev) => prev.map((s) => (s.id === id ? { ...s, excluded: !s.excluded } : s)));
  }

  function addStandard() {
    setStandards((prev) => [...prev, { id: makeId(), copies: '', ct1: '', ct2: '', ct3: '', excluded: false }]);
  }

  function removeStandard(id) {
    setStandards((prev) => prev.filter((s) => s.id !== id));
  }

  // ANALYSIS MATH - LINEAR REGRESSION
  const regressionStats = useMemo(() => {
    const validPoints = standards
      .filter((s) => !s.excluded && Number(s.copies) > 0)
      .map((s) => ({
        x: Math.log10(Number(s.copies)),
        y: averageCt(s.ct1, s.ct2, s.ct3),
      }))
      .filter((p) => p.y !== null);

    if (validPoints.length < 2) return null;

    const n = validPoints.length;
    const sumX = validPoints.reduce((acc, p) => acc + p.x, 0);
    const sumY = validPoints.reduce((acc, p) => acc + p.y, 0);
    const sumXY = validPoints.reduce((acc, p) => acc + p.x * p.y, 0);
    const sumXX = validPoints.reduce((acc, p) => acc + p.x * p.x, 0);
    const sumYY = validPoints.reduce((acc, p) => acc + p.y * p.y, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    // R^2 calculation
    const meanY = sumY / n;
    const ssTot = validPoints.reduce((acc, p) => acc + Math.pow(p.y - meanY, 2), 0);
    const ssRes = validPoints.reduce((acc, p) => acc + Math.pow(p.y - (slope * p.x + intercept), 2), 0);
    const rSquared = ssTot === 0 ? 1 : 1 - ssRes / ssTot;

    const efficiency = (Math.pow(10, -1 / slope) - 1) * 100;

    return { slope, intercept, rSquared, efficiency, validPoints };
  }, [standards]);

  // ANALYSIS STATE - SAMPLES
  const [ssDnaCorrection, setSsDnaCorrection] = useState(true);
  const [samples, setSamples] = useState(() => {
    return Array.from({ length: 3 }).map((_, i) => ({
      id: makeId(),
      name: `Sample ${i + 1}`,
      dilutionFactor: '10000',
      ct1: '',
      ct2: '',
      ct3: '',
      excluded: false,
    }));
  });

  function updateSample(id, field, value) {
    setSamples((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)));
  }

  function toggleExcludeSample(id) {
    setSamples((prev) => prev.map((s) => (s.id === id ? { ...s, excluded: !s.excluded } : s)));
  }

  function addSample() {
    setSamples((prev) => [...prev, { id: makeId(), name: '', dilutionFactor: '', ct1: '', ct2: '', ct3: '', excluded: false }]);
  }

  function removeSample(id) {
    setSamples((prev) => prev.filter((s) => s.id !== id));
  }

  // ANALYSIS MATH - SAMPLES
  const sampleResults = useMemo(() => {
    if (!regressionStats) return [];

    const { slope, intercept } = regressionStats;
    const ssMult = ssDnaCorrection ? 2 : 1;

    const results = samples.map((samp) => {
      const avg = averageCt(samp.ct1, samp.ct2, samp.ct3);
      if (avg === null) return { ...samp, avgCt: null, vgPerMl: null };

      const copiesPer2uL = Math.pow(10, (avg - intercept) / slope);
      const originalCopiesPer2uL = copiesPer2uL * toNumber(samp.dilutionFactor, 1);
      const correctedCopies = originalCopiesPer2uL * ssMult;
      const vgPerUl = correctedCopies / 2; // Assuming 2uL sample volume
      const vgPerMl = vgPerUl * 1000;

      return {
        ...samp,
        avgCt: avg,
        copiesPer2uL,
        vgPerMl,
      };
    });

    // Grouping
    const grouped = {};
    results.forEach((res) => {
      if (!grouped[res.name]) grouped[res.name] = { rows: [], sum: 0, count: 0 };
      grouped[res.name].rows.push(res);
      if (!res.excluded && res.vgPerMl !== null) {
        grouped[res.name].sum += res.vgPerMl;
        grouped[res.name].count += 1;
      }
    });

    return Object.values(grouped).map((group) => ({
      ...group,
      avgVgPerMl: group.count > 0 ? group.sum / group.count : null,
    }));
  }, [samples, regressionStats, ssDnaCorrection]);

  // UI HELPERS
  function copySetupTable() {
    const text = [
      'Component\tVolume per rxn (µL)\tTotal Mix (µL)',
      `2x Master Mix\t${setup.masterMixVol}\t${setupMath.mmTotal.toFixed(2)}`,
      `20x Assay\t${setup.assayVol}\t${setupMath.assayTotal.toFixed(2)}`,
      `Water\t${setupMath.waterVol.toFixed(2)}\t${setupMath.waterTotal.toFixed(2)}`,
      `Sample\t${setup.sampleVol}\t--`,
      `Total\t${setup.reactionVol}\t--`
    ].join('\n');
    window.navigator.clipboard?.writeText(text);
  }

  function copyResults() {
    const lines = ['Sample\tDilution\tAvg Ct\tvg/mL\tExcluded?'];
    sampleResults.forEach(group => {
      group.rows.forEach(r => {
        lines.push(`${r.name}\t${r.dilutionFactor}\t${r.avgCt !== null ? r.avgCt.toFixed(2) : '--'}\t${r.vgPerMl !== null ? r.vgPerMl.toExponential(2) : '--'}\t${r.excluded ? 'Yes' : 'No'}`);
      });
      if (group.avgVgPerMl !== null) {
        lines.push(`${group.rows[0].name} (Average)\t--\t--\t${group.avgVgPerMl.toExponential(2)}\t--`);
      }
    });
    window.navigator.clipboard?.writeText(lines.join('\n'));
  }

  // CHART DATA
  const chartData = useMemo(() => {
    if (!regressionStats) return [];
    
    // Get all standard points mapped properly
    const data = standards
      .map(s => {
        const y = averageCt(s.ct1, s.ct2, s.ct3);
        if (y === null || Number(s.copies) <= 0) return null;
        return {
          copies: Number(s.copies),
          logCopies: Math.log10(Number(s.copies)),
          avgCt: y,
          excluded: s.excluded
        };
      })
      .filter(Boolean);

    // Sort by logCopies to draw the line correctly
    data.sort((a, b) => a.logCopies - b.logCopies);

    // Calculate the fitted line points
    return data.map(d => ({
      ...d,
      fittedY: regressionStats.slope * d.logCopies + regressionStats.intercept
    }));
  }, [standards, regressionStats]);

  return (
    <article className="panel panel-feature" style={{ maxWidth: '1000px', margin: '0 auto' }}>
      <div className="lab-subnav" role="tablist" style={{ marginBottom: '24px' }}>
        <button
          type="button"
          className={activeTab === 'setup' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveTab('setup')}
        >
          Setup
        </button>
        <button
          type="button"
          className={activeTab === 'analysis' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveTab('analysis')}
        >
          Analysis
        </button>
      </div>

      {activeTab === 'setup' && (
        <section className="subsection" style={{ display: 'flex', gap: '32px', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 300px' }}>
            <div className="subsection-header">
              <h3>Reaction Parameters</h3>
            </div>
            <div className="calc-grid">
              <label className="calc-field">
                <span className="calc-field-label">Reaction Vol (µL)</span>
                <input className="calc-input" type="number" step="any" value={setup.reactionVol} onChange={(e) => updateSetup('reactionVol', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">2x Master Mix (µL)</span>
                <input className="calc-input" type="number" step="any" value={setup.masterMixVol} onChange={(e) => updateSetup('masterMixVol', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">20x Assay (µL)</span>
                <input className="calc-input" type="number" step="any" value={setup.assayVol} onChange={(e) => updateSetup('assayVol', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Sample Vol (µL)</span>
                <input className="calc-input" type="number" step="any" value={setup.sampleVol} onChange={(e) => updateSetup('sampleVol', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Water (µL)</span>
                <input className="calc-input" type="text" value={setupMath.waterVol.toFixed(2)} readOnly style={{ background: 'var(--color-surface)' }} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Safety Factor</span>
                <input className="calc-input" type="number" step="0.1" value={setup.safetyFactor} onChange={(e) => updateSetup('safetyFactor', e.target.value)} />
              </label>
            </div>

            <div className="subsection-header" style={{ marginTop: '32px' }}>
              <h3>Plate Layout</h3>
            </div>
            <div className="calc-grid">
              <label className="calc-field">
                <span className="calc-field-label">Standards</span>
                <input className="calc-input" type="number" step="1" value={setup.standardsCount} onChange={(e) => updateSetup('standardsCount', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Std Reps</span>
                <input className="calc-input" type="number" step="1" value={setup.standardsReps} onChange={(e) => updateSetup('standardsReps', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Samples</span>
                <input className="calc-input" type="number" step="1" value={setup.samplesCount} onChange={(e) => updateSetup('samplesCount', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Dilutions / Sample</span>
                <input className="calc-input" type="number" step="1" value={setup.sampleDilutions} onChange={(e) => updateSetup('sampleDilutions', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">Sample Reps</span>
                <input className="calc-input" type="number" step="1" value={setup.sampleReps} onChange={(e) => updateSetup('sampleReps', e.target.value)} />
              </label>
              <label className="calc-field">
                <span className="calc-field-label">NTC Reps</span>
                <input className="calc-input" type="number" step="1" value={setup.ntcReps} onChange={(e) => updateSetup('ntcReps', e.target.value)} />
              </label>
            </div>
          </div>

          <div style={{ flex: '1 1 300px' }}>
            <div className="subsection-header">
              <h3>Master Mix Table</h3>
            </div>
            <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
              <p style={{ margin: '0 0 16px', fontSize: '0.9rem', fontWeight: 600 }}>
                Total Reactions: {setupMath.totalReactions} (Preparing for {setupMath.scale.toFixed(1)})
              </p>
              <table className="calc-table">
                <thead>
                  <tr>
                    <th>Component</th>
                    <th>Per rxn (µL)</th>
                    <th>Total Mix (µL)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>2x Master Mix</td>
                    <td>{setup.masterMixVol}</td>
                    <td><strong>{setupMath.mmTotal.toFixed(2)}</strong></td>
                  </tr>
                  <tr>
                    <td>20x Assay</td>
                    <td>{setup.assayVol}</td>
                    <td><strong>{setupMath.assayTotal.toFixed(2)}</strong></td>
                  </tr>
                  <tr>
                    <td>Water</td>
                    <td>{setupMath.waterVol.toFixed(2)}</td>
                    <td><strong>{setupMath.waterTotal.toFixed(2)}</strong></td>
                  </tr>
                </tbody>
              </table>
              <button type="button" className="toolbar-button" onClick={copySetupTable} style={{ marginTop: '16px' }}>
                Copy Table
              </button>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'analysis' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          
          <section className="subsection">
            <div className="subsection-header">
              <h3>Section 1: Standard Curve</h3>
            </div>
            <div style={{ display: 'flex', gap: '32px', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 400px', overflowX: 'auto' }}>
                <table className="calc-table" style={{ minWidth: '400px' }}>
                  <thead>
                    <tr>
                      <th>Copies</th>
                      <th>Ct 1</th>
                      <th>Ct 2</th>
                      <th>Ct 3</th>
                      <th>Avg Ct</th>
                      <th>Exclude</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {standards.map((std) => {
                      const avg = averageCt(std.ct1, std.ct2, std.ct3);
                      return (
                        <tr key={std.id} style={{ opacity: std.excluded ? 0.5 : 1 }}>
                          <td><input className="calc-input" type="number" step="any" value={std.copies} onChange={(e) => updateStandard(std.id, 'copies', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
                          <td><input className="calc-input" type="number" step="any" value={std.ct1} onChange={(e) => updateStandard(std.id, 'ct1', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
                          <td><input className="calc-input" type="number" step="any" value={std.ct2} onChange={(e) => updateStandard(std.id, 'ct2', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
                          <td><input className="calc-input" type="number" step="any" value={std.ct3} onChange={(e) => updateStandard(std.id, 'ct3', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
                          <td>{avg !== null ? avg.toFixed(2) : '--'}</td>
                          <td style={{ textAlign: 'center' }}><input type="checkbox" checked={std.excluded} onChange={() => toggleExcludeStandard(std.id)} /></td>
                          <td><button type="button" onClick={() => removeStandard(std.id)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}>✕</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <button type="button" className="toolbar-button" onClick={addStandard} style={{ marginTop: '12px' }}>
                  Add Standard
                </button>
              </div>

              <div style={{ flex: '1 1 350px' }}>
                {regressionStats ? (
                  <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid var(--color-border)', height: '100%' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '24px' }}>
                      <div>
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Slope</span>
                        <div style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{regressionStats.slope.toFixed(3)}</div>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Intercept</span>
                        <div style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{regressionStats.intercept.toFixed(3)}</div>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>R²</span>
                        <div style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{regressionStats.rSquared.toFixed(4)}</div>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>PCR Efficiency</span>
                        <div style={{ fontWeight: 'bold', fontSize: '1.1rem', color: regressionStats.efficiency >= 90 && regressionStats.efficiency <= 110 ? 'var(--color-green)' : 'var(--color-red)' }}>
                          {regressionStats.efficiency.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    <div style={{ width: '100%', height: '200px' }}>
                      <ResponsiveContainer>
                        <ComposedChart data={chartData} margin={{ top: 10, right: 10, bottom: 20, left: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis 
                            dataKey="logCopies" 
                            type="number" 
                            domain={['dataMin - 0.5', 'dataMax + 0.5']} 
                            label={{ value: 'log10(Copies)', position: 'insideBottom', offset: -10, style: { fontSize: 12 } }}
                            tick={{ fontSize: 12 }}
                          />
                          <YAxis 
                            dataKey="avgCt" 
                            type="number" 
                            domain={['auto', 'auto']}
                            label={{ value: 'Ct', angle: -90, position: 'insideLeft', style: { fontSize: 12 } }}
                            tick={{ fontSize: 12 }}
                          />
                          <Tooltip 
                            formatter={(value, name) => [value.toFixed(2), name === 'avgCt' ? 'Ct' : name]} 
                            labelFormatter={(label) => `log10: ${label.toFixed(2)}`}
                          />
                          <Scatter name="Excluded" data={chartData.filter(d => d.excluded)} fill="#ef4444" dataKey="avgCt" />
                          <Scatter name="Valid" data={chartData.filter(d => !d.excluded)} fill="var(--color-primary)" dataKey="avgCt" />
                          <Line type="linear" dataKey="fittedY" stroke="var(--color-primary)" strokeWidth={2} dot={false} activeDot={false} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid var(--color-border)', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)' }}>
                    Need at least 2 valid standards to calculate regression.
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="subsection">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div className="subsection-header" style={{ marginBottom: 0 }}>
                <h3>Section 2: Sample Analysis</h3>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>
                <input type="checkbox" checked={ssDnaCorrection} onChange={(e) => setSsDnaCorrection(e.target.checked)} />
                AAV ssDNA correction (×2)
              </label>
            </div>

            <div style={{ overflowX: 'auto', marginBottom: '16px' }}>
              <table className="calc-table" style={{ minWidth: '800px' }}>
                <thead>
                  <tr>
                    <th>Sample Name</th>
                    <th>Dilution Factor</th>
                    <th>Ct 1</th>
                    <th>Ct 2</th>
                    <th>Ct 3</th>
                    <th>Avg Ct</th>
                    <th>vg/mL</th>
                    <th>Exclude</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {samples.map((samp) => {
                    const avg = averageCt(samp.ct1, samp.ct2, samp.ct3);
                    
                    let vgPerMlDisplay = '--';
                    if (regressionStats && avg !== null) {
                      const copiesPer2uL = Math.pow(10, (avg - regressionStats.intercept) / regressionStats.slope);
                      const original = copiesPer2uL * toNumber(samp.dilutionFactor, 1);
                      const corrected = original * (ssDnaCorrection ? 2 : 1);
                      const vgPerMl = (corrected / 2) * 1000;
                      vgPerMlDisplay = vgPerMl.toExponential(2);
                    }

                    return (
                      <tr key={samp.id} style={{ opacity: samp.excluded ? 0.5 : 1 }}>
                        <td><input className="calc-input" type="text" value={samp.name} onChange={(e) => updateSample(samp.id, 'name', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
                        <td><input className="calc-input" type="number" step="any" value={samp.dilutionFactor} onChange={(e) => updateSample(samp.id, 'dilutionFactor', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem' }} /></td>
                        <td><input className="calc-input" type="number" step="any" value={samp.ct1} onChange={(e) => updateSample(samp.id, 'ct1', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem', width: '70px' }} /></td>
                        <td><input className="calc-input" type="number" step="any" value={samp.ct2} onChange={(e) => updateSample(samp.id, 'ct2', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem', width: '70px' }} /></td>
                        <td><input className="calc-input" type="number" step="any" value={samp.ct3} onChange={(e) => updateSample(samp.id, 'ct3', e.target.value)} style={{ padding: '4px', fontSize: '0.8rem', width: '70px' }} /></td>
                        <td>{avg !== null ? avg.toFixed(2) : '--'}</td>
                        <td style={{ fontWeight: 'bold' }}>{vgPerMlDisplay}</td>
                        <td style={{ textAlign: 'center' }}><input type="checkbox" checked={samp.excluded} onChange={() => toggleExcludeSample(samp.id)} /></td>
                        <td><button type="button" onClick={() => removeSample(samp.id)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}>✕</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <button type="button" className="toolbar-button" onClick={addSample} style={{ marginBottom: '32px' }}>
              Add Sample Row
            </button>

            {sampleResults.length > 0 && (
              <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                  <div className="subsection-header" style={{ marginBottom: 0 }}>
                    <h3 style={{ margin: 0 }}>Averaged Results</h3>
                  </div>
                  <button type="button" className="toolbar-button" onClick={copyResults}>
                    Copy TSV
                  </button>
                </div>
                <table className="calc-table">
                  <thead>
                    <tr>
                      <th>Sample Name</th>
                      <th>Dilutions Analyzed</th>
                      <th>Average vg/mL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sampleResults.map((res) => (
                      <tr key={res.rows[0].name}>
                        <td>{res.rows[0].name}</td>
                        <td>{res.count} of {res.rows.length}</td>
                        <td style={{ fontWeight: 'bold', color: 'var(--color-primary)', fontSize: '1.1rem' }}>
                          {res.avgVgPerMl !== null ? res.avgVgPerMl.toExponential(2) : '--'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </article>
  );
}
