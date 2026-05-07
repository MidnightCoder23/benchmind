import { useEffect, useMemo, useRef, useState } from 'react';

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

export default function ResuspensionCalculator() {
  const [totalCells, setTotalCells] = useState('');
  const [targetConcentration, setTargetConcentration] = useState('');
  const [currentVolume, setCurrentVolume] = useState('0');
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

  const result = useMemo(() => {
    const cells = parseValue(totalCells);
    const concentration = parseValue(targetConcentration);
    const volume = parseValue(currentVolume);

    if (cells === null || concentration === null || volume === null) {
      return {
        status: 'idle',
        message: 'Enter total cells, target concentration, and current tube volume.',
      };
    }

    if ([cells, concentration, volume].some((value) => Number.isNaN(value))) {
      return {
        status: 'error',
        message: 'Use numeric values for all inputs.',
      };
    }

    if (cells <= 0 || concentration <= 0 || volume < 0) {
      return {
        status: 'error',
        message: 'Cells and target concentration must be above zero. Current volume cannot be negative.',
      };
    }

    const totalVolumeUl = (cells / concentration) * 1000;
    const mediaToAddUl = totalVolumeUl - volume;

    return {
      status: mediaToAddUl < 0 ? 'error' : 'success',
      totalVolumeUl,
      totalVolumeMl: totalVolumeUl / 1000,
      mediaToAddUl,
      mediaToAddMl: mediaToAddUl / 1000,
      message:
        mediaToAddUl < 0
          ? 'Current volume already exceeds the target resuspension volume.'
          : `Resuspend pellet in ${formatNumber(mediaToAddUl)} µL of media`,
    };
  }, [currentVolume, targetConcentration, totalCells]);

  function handleCopyResults() {
    const lines = ['Formula: total volume = total cells / target concentration x 1000'];

    if (result.status === 'success' || result.status === 'error') {
      lines.push(
        `Total volume needed: ${formatNumber(result.totalVolumeUl)} µL (${formatNumber(result.totalVolumeMl)} mL)`,
      );
      lines.push(
        `Volume of media to add: ${formatNumber(result.mediaToAddUl)} µL (${formatNumber(result.mediaToAddMl)} mL)`,
      );
      lines.push(`Message: ${result.message}`);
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
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Resuspension Calculator</h2>
          <p className="panel-copy">
            Calculate how much media to add to a cell pellet to reach a target concentration.
          </p>
        </div>
        <span className="status-badge">Active</span>
      </div>

      <div className="calculator-grid">
        <label className="calc-field">
          <span className="calc-field-label">Total cells</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={totalCells}
            onChange={(event) => setTotalCells(event.target.value)}
            placeholder="e.g. 1e6"
          />
        </label>

        <label className="calc-field">
          <span className="calc-field-label">Target concentration (cells/mL)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={targetConcentration}
            onChange={(event) => setTargetConcentration(event.target.value)}
            placeholder="e.g. 2e6"
          />
          <span className="field-note">Output volume will be shown in µL.</span>
        </label>

        <label className="calc-field calc-field-full">
          <span className="calc-field-label">Current volume in tube (µL)</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            value={currentVolume}
            onChange={(event) => setCurrentVolume(event.target.value)}
          />
        </label>
      </div>

      <div className={`result-panel result-${result.status}`}>
        <p className="result-formula">
          Formula: total volume = total cells / target concentration x 1000
        </p>
        {result.status === 'success' || result.status === 'error' ? (
          <>
            <p className="result-value">
              Total volume needed = {formatNumber(result.totalVolumeUl)} µL ({formatNumber(result.totalVolumeMl)} mL)
            </p>
            <p className="result-detail">
              Volume of media to add = {formatNumber(result.mediaToAddUl)} µL ({formatNumber(result.mediaToAddMl)} mL)
            </p>
            <p className="result-detail">{result.message}</p>
          </>
        ) : (
          <p className="result-detail">{result.message}</p>
        )}
      </div>

      <button type="button" className="toolbar-button" onClick={handleCopyResults}>
        {copyLabel}
      </button>
    </article>
  );
}
