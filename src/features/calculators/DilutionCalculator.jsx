import { useEffect, useMemo, useRef, useState } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';

const concentrationUnits = {
  M: 1,
  mM: 1e-3,
  'µM': 1e-6,
  nM: 1e-9,
};

const volumeUnits = {
  L: 1,
  mL: 1e-3,
  'µL': 1e-6,
};

const initialFields = {
  c1: { value: '', unit: 'mM' },
  v1: { value: '', unit: 'mL' },
  c2: { value: '', unit: 'mM' },
  v2: { value: '', unit: 'mL' },
};

const fieldLabels = {
  c1: 'C1',
  v1: 'V1',
  c2: 'C2',
  v2: 'V2',
};

function convertToBase(value, unit, kind) {
  const map = kind === 'concentration' ? concentrationUnits : volumeUnits;
  return value * map[unit];
}

function convertFromBase(value, unit, kind) {
  const map = kind === 'concentration' ? concentrationUnits : volumeUnits;
  return value / map[unit];
}

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return '';
  }

  if (Math.abs(value) >= 1000 || (Math.abs(value) > 0 && Math.abs(value) < 0.01)) {
    return value.toExponential(3);
  }

  return Number(value.toFixed(4)).toString();
}

function getKind(field) {
  return field.startsWith('c') ? 'concentration' : 'volume';
}

export default function DilutionCalculator() {
  const [fields, setFields] = useState(initialFields);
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

  const result = useMemo(() => {
    const entries = Object.entries(fields).map(([key, config]) => ({
      key,
      label: fieldLabels[key],
      kind: getKind(key),
      unit: config.unit,
      rawValue: config.value.trim(),
      parsedValue: config.value.trim() === '' ? null : Number(config.value),
    }));

    const filledEntries = entries.filter(
      (entry) => entry.rawValue !== '' && Number.isFinite(entry.parsedValue),
    );
    const missingEntries = entries.filter((entry) => entry.rawValue === '');
    const invalidEntries = entries.filter(
      (entry) => entry.rawValue !== '' && !Number.isFinite(entry.parsedValue),
    );

    if (invalidEntries.length > 0) {
      return {
        status: 'error',
        message: 'Use numeric values for each filled field.',
      };
    }

    const nonPositiveEntry = filledEntries.find((entry) => entry.parsedValue <= 0);
    if (nonPositiveEntry) {
      return {
        status: 'error',
        message: 'Values must be greater than zero.',
      };
    }

    if (missingEntries.length !== 1) {
      return {
        status: 'idle',
        message: 'Leave exactly one field blank and enter the other three values.',
      };
    }

    const baseValues = Object.fromEntries(
      filledEntries.map((entry) => [
        entry.key,
        convertToBase(entry.parsedValue, entry.unit, entry.kind),
      ]),
    );

    const missingKey = missingEntries[0].key;
    let solvedBaseValue;
    let formulaText;

    if (missingKey === 'c1') {
      solvedBaseValue = (baseValues.c2 * baseValues.v2) / baseValues.v1;
      formulaText = 'C1 = (C2 x V2) / V1';
    } else if (missingKey === 'v1') {
      solvedBaseValue = (baseValues.c2 * baseValues.v2) / baseValues.c1;
      formulaText = 'V1 = (C2 x V2) / C1';
    } else if (missingKey === 'c2') {
      solvedBaseValue = (baseValues.c1 * baseValues.v1) / baseValues.v2;
      formulaText = 'C2 = (C1 x V1) / V2';
    } else {
      solvedBaseValue = (baseValues.c1 * baseValues.v1) / baseValues.c2;
      formulaText = 'V2 = (C1 x V1) / C2';
    }

    if (!Number.isFinite(solvedBaseValue) || solvedBaseValue <= 0) {
      return {
        status: 'error',
        message: 'Those inputs do not produce a valid result.',
      };
    }

    const missingField = fields[missingKey];
    const missingKind = getKind(missingKey);
    const displayValue = convertFromBase(solvedBaseValue, missingField.unit, missingKind);

    return {
      status: 'success',
      missingKey,
      missingLabel: fieldLabels[missingKey],
      value: displayValue,
      unit: missingField.unit,
      formulaText,
    };
  }, [fields]);

  function updateValue(key, value) {
    setFields((current) => ({
      ...current,
      [key]: {
        ...current[key],
        value,
      },
    }));
  }

  function updateUnit(key, unit) {
    setFields((current) => ({
      ...current,
      [key]: {
        ...current[key],
        unit,
      },
    }));
  }

  function handleCopyResults() {
    const lines = ['Formula: C1V1 = C2V2'];

    if (result.status === 'success') {
      lines.push(`${result.missingLabel}: ${formatNumber(result.value)} ${result.unit}`);
      lines.push(`Used: ${result.formulaText}`);
    } else {
      lines.push(`Message: ${result.message}`);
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
    const resultHtml = result.status === 'success'
      ? `<div><label>${result.missingLabel}</label><strong>${formatNumber(result.value)} ${result.unit}</strong></div>
         <div><label>Formula Used</label><strong>${result.formulaText}</strong></div>`
      : `<div><label>Status</label><strong>${result.message}</strong></div>`;
    const html = `<!DOCTYPE html><html><head><title>Dilution Calculator — ${date}</title>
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
      <h1>BenchMind — Dilution Calculator (C1V1 = C2V2)</h1>
      <p>${date}</p>
      <h2>Inputs</h2>
      <div class="meta">
        <div><label>C1</label><strong>${fields.c1.value || '--'} ${fields.c1.unit}</strong></div>
        <div><label>V1</label><strong>${fields.v1.value || '--'} ${fields.v1.unit}</strong></div>
        <div><label>C2</label><strong>${fields.c2.value || '--'} ${fields.c2.unit}</strong></div>
        <div><label>V2</label><strong>${fields.v2.value || '--'} ${fields.v2.unit}</strong></div>
      </div>
      <h2>Result</h2>
      <div class="meta">${resultHtml}</div>
      <p style="margin-top:32px;font-size:11px;color:#9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
    </body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  function renderField(key) {
    const field = fields[key];
    const kind = getKind(key);
    const units = kind === 'concentration' ? Object.keys(concentrationUnits) : Object.keys(volumeUnits);

    return (
      <label className="calc-field" key={key}>
        <span className="calc-field-label">{fieldLabels[key]}</span>
        <div className="calc-input-row">
          <input
            className="calc-input"
            type="number"
            min="0"
            step="any"
            value={field.value}
            onChange={(event) => updateValue(key, event.target.value)}
            placeholder="Leave blank"
          />
          <select
            className="calc-select"
            value={field.unit}
            onChange={(event) => updateUnit(key, event.target.value)}
            aria-label={`${fieldLabels[key]} unit`}
          >
            {units.map((unit) => (
              <option value={unit} key={unit}>
                {unit}
              </option>
            ))}
          </select>
        </div>
      </label>
    );
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Dilution Calculator</h2>
          <p className="panel-copy">Solve C1V1 = C2V2 by leaving one value blank.</p>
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
        {renderField('c1')}
        {renderField('v1')}
        {renderField('c2')}
        {renderField('v2')}
      </div>

      <div className={`result-panel result-${result.status}`}>
        <p className="result-formula">Formula: C1V1 = C2V2</p>

        {result.status === 'success' ? (
          <>
            <p className="result-value">
              {result.missingLabel} = {formatNumber(result.value)} {result.unit}
            </p>
            <p className="result-detail">Used: {result.formulaText}</p>
          </>
        ) : (
          <p className="result-detail">{result.message}</p>
        )}
      </div>

      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap' }}>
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
        calculatorId="dilution"
        calculatorName="Dilution Calculator"
        currentInputs={{ fields }}
        inputLabels={{ fields: 'C1V1=C2V2 fields' }}
        onReload={(inputs) => {
          if (!inputs) return;
          setFields(inputs.fields ?? initialFields);
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
