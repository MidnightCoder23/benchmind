import { useEffect, useMemo, useRef, useState } from 'react';
import CalculatorHistory from '../../components/shared/CalculatorHistory';

const HIFI_TOTAL_VOLUME = 20;
const HIFI_MASTER_MIX_VOLUME = 10;
const HIFI_MAX_DNA_VOLUME = 10;
const HIFI_MAX_UNPURIFIED_VOLUME = 4;
const BP_MOLECULAR_WEIGHT = 650;

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `frag_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function createFragment(name, lengthBp = '', concentration = '', unpurifiedPcr = false) {
  return {
    id: makeId(),
    name,
    lengthBp,
    concentration,
    unpurifiedPcr,
  };
}

function createDefaultFragments() {
  return [
    createFragment('Vector', '', '', false),
    createFragment('Insert 1', '', '', false),
  ];
}

function parseNumber(value) {
  if (value === null || value === undefined || String(value).trim() === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function formatVolume(value) {
  if (!Number.isFinite(value)) {
    return '--';
  }
  if (Math.abs(value) > 0 && Math.abs(value) < 0.01) {
    return Number(value.toFixed(4)).toString();
  }
  return Number(value.toFixed(2)).toString();
}

function formatPmol(value) {
  if (!Number.isFinite(value)) {
    return '--';
  }
  if (Math.abs(value) > 0 && Math.abs(value) < 0.0001) {
    return value.toExponential(2);
  }
  return Number(value.toFixed(4)).toString();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export default function MolecularCloningCalculator() {
  const [activeTab, setActiveTab] = useState('hifi');

  // Tab 1: HiFi Assembly state
  const [hifiMode, setHifiMode] = useState('2-3');
  const [vectorNg, setVectorNg] = useState('50');
  const [equimolarPmol, setEquimolarPmol] = useState('0.05');
  const [fragments, setFragments] = useState(createDefaultFragments);

  // Tab 2: Restriction Digest state
  const [digestConcentration, setDigestConcentration] = useState('');
  const [digestAmountUg, setDigestAmountUg] = useState('1');
  const [digestVolume, setDigestVolume] = useState('25');
  const [enzymeCount, setEnzymeCount] = useState('1');
  const [enzymeVolume, setEnzymeVolume] = useState('1');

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

  function handleHifiModeChange(nextMode) {
    setHifiMode(nextMode);
    if (nextMode === '4-6') {
      setFragments((current) => {
        if (current.length >= 4) {
          return current;
        }
        const extras = [];
        for (let i = current.length; i < 4; i += 1) {
          extras.push(createFragment(`Fragment ${i + 1}`));
        }
        return [...current, ...extras];
      });
    }
  }

  function updateFragment(id, field, value) {
    setFragments((current) =>
      current.map((frag) => (frag.id === id ? { ...frag, [field]: value } : frag)),
    );
  }

  function addFragment() {
    setFragments((current) => {
      const nextIndex = current.length + 1;
      const defaultName =
        hifiMode === '2-3' ? `Insert ${current.length}` : `Fragment ${nextIndex}`;
      return [...current, createFragment(defaultName)];
    });
  }

  function removeFragment(id) {
    setFragments((current) => {
      if (current.length <= 2) {
        return current;
      }
      const index = current.findIndex((frag) => frag.id === id);
      if (hifiMode === '2-3' && index === 0) {
        return current;
      }
      return current.filter((frag) => frag.id !== id);
    });
  }

  const hifiResult = useMemo(() => {
    const warnings = [];
    const parsedVectorNg = parseNumber(vectorNg);
    const parsedEquimolarPmol = parseNumber(equimolarPmol);

    if (hifiMode === '2-3') {
      if (parsedVectorNg === null) {
        return {
          status: 'idle',
          message: 'Enter vector mass (50–100 ng) and fragment details to calculate assembly volumes.',
          rows: fragments.map((frag, index) => ({
            ...frag,
            roleLabel: index === 0 ? 'Vector' : 'Insert',
            ratio: null,
            pmol: null,
            ng: null,
            ul: null,
          })),
          totalPmol: null,
          totalNg: null,
          totalFragmentVolume: null,
          waterVolume: null,
          unpurifiedVolume: 0,
          warnings,
        };
      }
      if (Number.isNaN(parsedVectorNg) || parsedVectorNg <= 0) {
        return {
          status: 'error',
          message: 'Vector mass must be a positive number (recommended 50–100 ng).',
          rows: fragments.map((frag, index) => ({
            ...frag,
            roleLabel: index === 0 ? 'Vector' : 'Insert',
            ratio: null,
            pmol: null,
            ng: null,
            ul: null,
          })),
          totalPmol: null,
          totalNg: null,
          totalFragmentVolume: null,
          waterVolume: null,
          unpurifiedVolume: 0,
          warnings,
        };
      }
      if (parsedVectorNg < 50 - 1e-9 || parsedVectorNg > 100 + 1e-9) {
        warnings.push({
          severity: 'warn',
          text: `Vector mass (${formatVolume(parsedVectorNg)} ng) is outside the recommended 50–100 ng range.`,
        });
      }
    } else {
      if (parsedEquimolarPmol === null) {
        return {
          status: 'idle',
          message: 'Enter pmol per fragment (default 0.05 pmol) and fragment details.',
          rows: fragments.map((frag) => ({
            ...frag,
            roleLabel: 'Equimolar',
            ratio: 1,
            pmol: null,
            ng: null,
            ul: null,
          })),
          totalPmol: null,
          totalNg: null,
          totalFragmentVolume: null,
          waterVolume: null,
          unpurifiedVolume: 0,
          warnings,
        };
      }
      if (Number.isNaN(parsedEquimolarPmol) || parsedEquimolarPmol <= 0) {
        return {
          status: 'error',
          message: 'Amount per fragment (pmol) must be a positive number.',
          rows: fragments.map((frag) => ({
            ...frag,
            roleLabel: 'Equimolar',
            ratio: 1,
            pmol: null,
            ng: null,
            ul: null,
          })),
          totalPmol: null,
          totalNg: null,
          totalFragmentVolume: null,
          waterVolume: null,
          unpurifiedVolume: 0,
          warnings,
        };
      }
    }

    let hasInvalidInput = false;
    let hasMissingInput = false;

    const vectorFrag = fragments[0];
    const vectorBp = vectorFrag ? parseNumber(vectorFrag.lengthBp) : null;
    const vectorPmol =
      hifiMode === '2-3' && Number.isFinite(vectorBp) && vectorBp > 0
        ? (parsedVectorNg * 1000) / (vectorBp * BP_MOLECULAR_WEIGHT)
        : null;

    const computedRows = fragments.map((frag, index) => {
      const bp = parseNumber(frag.lengthBp);
      const conc = parseNumber(frag.concentration);

      const bpInvalid = bp !== null && (Number.isNaN(bp) || bp <= 0);
      const concInvalid = conc !== null && (Number.isNaN(conc) || conc <= 0);
      if (bpInvalid || concInvalid) {
        hasInvalidInput = true;
      }
      if (bp === null || conc === null) {
        hasMissingInput = true;
      }

      const validBp = bp !== null && !bpInvalid;
      const validConc = conc !== null && !concInvalid;

      if (hifiMode === '2-3') {
        if (index === 0) {
          const pmol = validBp ? vectorPmol : null;
          const ng = parsedVectorNg;
          const ul = validConc ? ng / conc : null;
          return {
            ...frag,
            roleLabel: 'Vector (1×)',
            ratio: 1,
            pmol,
            ng,
            ul,
          };
        }

        const ratio = validBp ? (bp < 200 ? 5 : 2) : null;
        const roleLabel =
          ratio === 5
            ? 'Insert (5×, <200 bp)'
            : ratio === 2
              ? 'Insert (2×)'
              : 'Insert';
        const pmol = vectorPmol !== null && ratio !== null ? vectorPmol * ratio : null;
        const ng =
          pmol !== null && validBp
            ? (pmol * bp * BP_MOLECULAR_WEIGHT) / 1000
            : null;
        const ul = ng !== null && validConc ? ng / conc : null;

        return {
          ...frag,
          roleLabel,
          ratio,
          pmol,
          ng,
          ul,
        };
      }

      // 4-6 fragment equimolar mode
      const pmol = parsedEquimolarPmol;
      const ng = validBp ? (pmol * bp * BP_MOLECULAR_WEIGHT) / 1000 : null;
      const ul = ng !== null && validConc ? ng / conc : null;

      return {
        ...frag,
        roleLabel: 'Equimolar (1×)',
        ratio: 1,
        pmol,
        ng,
        ul,
      };
    });

    if (hasInvalidInput) {
      return {
        status: 'error',
        message: 'Fragment length (bp) and concentration (ng/µl) must be numbers greater than zero.',
        rows: computedRows,
        totalPmol: null,
        totalNg: null,
        totalFragmentVolume: null,
        waterVolume: null,
        unpurifiedVolume: 0,
        warnings,
      };
    }

    const allPmolReady = computedRows.every((row) => Number.isFinite(row.pmol));
    const allNgReady = computedRows.every((row) => Number.isFinite(row.ng));
    const allUlReady = computedRows.every((row) => Number.isFinite(row.ul));

    const totalPmol = allPmolReady
      ? computedRows.reduce((sum, row) => sum + row.pmol, 0)
      : null;
    const totalNg = allNgReady
      ? computedRows.reduce((sum, row) => sum + row.ng, 0)
      : null;
    const totalFragmentVolume = allUlReady
      ? computedRows.reduce((sum, row) => sum + row.ul, 0)
      : null;
    const waterVolume =
      totalFragmentVolume !== null ? HIFI_MAX_DNA_VOLUME - totalFragmentVolume : null;

    const unpurifiedVolume = computedRows.reduce(
      (sum, row) => (row.unpurifiedPcr && Number.isFinite(row.ul) ? sum + row.ul : sum),
      0,
    );

    if (totalFragmentVolume !== null && totalFragmentVolume > HIFI_MAX_DNA_VOLUME + 1e-9) {
      warnings.push({
        severity: 'danger',
        text: `Total fragment volume (X = ${formatVolume(totalFragmentVolume)} µl) exceeds 10 µl — nuclease-free water would go negative (${formatVolume(waterVolume)} µl). Concentrate your DNA samples before assembly.`,
      });
    }

    if (totalPmol !== null) {
      const minPmol = hifiMode === '2-3' ? 0.03 : 0.2;
      const maxPmol = hifiMode === '2-3' ? 0.2 : 0.5;
      if (totalPmol < minPmol - 1e-9 || totalPmol > maxPmol + 1e-9) {
        warnings.push({
          severity: 'warn',
          text: `Total DNA (${formatPmol(totalPmol)} pmol) is outside the recommended ${minPmol}–${maxPmol} pmol range for ${hifiMode === '2-3' ? '2–3' : '4–6'} fragment assembly.`,
        });
      }
    }

    if (unpurifiedVolume > HIFI_MAX_UNPURIFIED_VOLUME + 1e-9) {
      warnings.push({
        severity: 'warn',
        text: `Unpurified PCR product volume (${formatVolume(unpurifiedVolume)} µl) exceeds 4 µl (>20% of the 20 µl reaction). Consider purifying or concentrating PCR products to avoid inhibition.`,
      });
    }

    computedRows.forEach((row, index) => {
      if (Number.isFinite(row.ul) && row.ul < 1 - 1e-9) {
        const label = row.name.trim() || `Fragment ${index + 1}`;
        warnings.push({
          severity: 'warn',
          text: `${label}: ${formatVolume(row.ul)} µl is hard to pipette accurately. Consider diluting the stock.`,
        });
      }
    });

    if (hasMissingInput || !allUlReady) {
      return {
        status: 'idle',
        message: 'Enter length (bp) and concentration (ng/µl) for every fragment to complete the 20 µl assembly mix.',
        rows: computedRows,
        totalPmol,
        totalNg,
        totalFragmentVolume,
        waterVolume,
        unpurifiedVolume,
        warnings,
      };
    }

    return {
      status: 'success',
      message: `20 µl NEBuilder HiFi reaction ready (${fragments.length} fragments, ${formatPmol(totalPmol)} pmol total).`,
      rows: computedRows,
      totalPmol,
      totalNg,
      totalFragmentVolume,
      waterVolume,
      unpurifiedVolume,
      warnings,
    };
  }, [equimolarPmol, fragments, hifiMode, vectorNg]);

  const vectorReadout = useMemo(() => {
    if (hifiMode !== '2-3') {
      return null;
    }
    const vectorRow = hifiResult.rows[0];
    if (!vectorRow) {
      return null;
    }
    const vectorConc = parseNumber(vectorRow.concentration);
    const hasValidConc = vectorConc !== null && !Number.isNaN(vectorConc) && vectorConc > 0;
    const parts = [];
    if (Number.isFinite(vectorRow.ul) && hasValidConc) {
      parts.push(`${formatVolume(vectorRow.ul)} µl at ${formatVolume(vectorConc)} ng/µl`);
    }
    if (Number.isFinite(vectorRow.pmol)) {
      parts.push(`${formatPmol(vectorRow.pmol)} pmol`);
    }
    return parts.length > 0 ? `= ${parts.join(' · ')}` : null;
  }, [hifiMode, hifiResult.rows]);

  const digestResult = useMemo(() => {
    const warnings = [];
    const conc = parseNumber(digestConcentration);
    const amountUg = parseNumber(digestAmountUg);
    const totalVol = parseNumber(digestVolume);
    const numEnzymes = parseNumber(enzymeCount);
    const volPerEnzyme = parseNumber(enzymeVolume);

    if ([conc, amountUg, totalVol, numEnzymes, volPerEnzyme].some((v) => v === null)) {
      return {
        status: 'idle',
        message: 'Enter DNA concentration, DNA amount, reaction volume, and enzyme details.',
        warnings,
      };
    }

    if ([conc, amountUg, totalVol, numEnzymes, volPerEnzyme].some((v) => Number.isNaN(v))) {
      return {
        status: 'error',
        message: 'Use numeric values for all restriction digest inputs.',
        warnings,
      };
    }

    if (conc <= 0 || amountUg <= 0 || totalVol <= 0 || numEnzymes <= 0 || volPerEnzyme <= 0) {
      return {
        status: 'error',
        message: 'All restriction digest inputs must be greater than zero.',
        warnings,
      };
    }

    if (amountUg < 1 - 1e-9 || amountUg > 3 + 1e-9) {
      warnings.push({
        severity: 'warn',
        text: `DNA amount (${formatVolume(amountUg)} µg) is outside the recommended 1–3 µg range.`,
      });
    }

    if (totalVol < 25 - 1e-9 || totalVol > 50 + 1e-9) {
      warnings.push({
        severity: 'warn',
        text: `Reaction volume (${formatVolume(totalVol)} µl) is outside the standard 25–50 µl range.`,
      });
    }

    const dnaUl = (amountUg * 1000) / conc;
    const bufferUl = totalVol / 10;
    const totalEnzymeUl = numEnzymes * volPerEnzyme;
    const componentsTotal = dnaUl + bufferUl + totalEnzymeUl;
    const waterUl = totalVol - componentsTotal;

    if (componentsTotal > totalVol + 1e-9) {
      warnings.push({
        severity: 'danger',
        text: `Scale up to 50 µl or use more concentrated DNA (DNA + 10× buffer + enzyme = ${formatVolume(componentsTotal)} µl exceeds ${formatVolume(totalVol)} µl).`,
      });
    }

    return {
      status: 'success',
      dnaUl,
      bufferUl,
      totalEnzymeUl,
      waterUl,
      totalVol,
      amountUg,
      conc,
      numEnzymes,
      volPerEnzyme,
      warnings,
      message: `${formatVolume(totalVol)} µl restriction digest mix ready.`,
    };
  }, [digestAmountUg, digestConcentration, digestVolume, enzymeCount, enzymeVolume]);

  function handleCopyResults() {
    const lines = [];

    if (activeTab === 'hifi') {
      lines.push(`Molecular Cloning — HiFi Assembly (NEBuilder, 20 µl, ${hifiMode === '2-3' ? '2–3' : '4–6'} fragments)`);
      lines.push('Formula: pmol = (ng × 1000) / (bp × 650); ng = pmol × bp × 650 / 1000');
      lines.push('Component\tRole\tpmol\tng\tVolume (µl)');
      hifiResult.rows.forEach((row, index) => {
        const label = row.name.trim() || `Fragment ${index + 1}`;
        lines.push(
          `${label}${row.unpurifiedPcr ? ' [Unpurified PCR]' : ''}\t${row.roleLabel}\t${formatPmol(row.pmol)}\t${formatVolume(row.ng)}\t${formatVolume(row.ul)}`,
        );
      });
      lines.push(`Total DNA fragments (X)\t—\t${formatPmol(hifiResult.totalPmol)}\t${formatVolume(hifiResult.totalNg)}\t${formatVolume(hifiResult.totalFragmentVolume)}`);
      lines.push(`NEBuilder HiFi Master Mix\t2×\t—\t—\t${HIFI_MASTER_MIX_VOLUME}`);
      lines.push(`Nuclease-free water (10 − X)\tTop up\t—\t—\t${formatVolume(hifiResult.waterVolume)}`);
      lines.push(`Total\t—\t${formatPmol(hifiResult.totalPmol)}\t—\t${HIFI_TOTAL_VOLUME}`);
      hifiResult.warnings.forEach((warning) => lines.push(`Warning: ${warning.text}`));
      lines.push('Incubate at 50°C for 15 min (2–3 fragments) or 60 min (4–6 fragments). Transform with 2 µl of the assembly.');
    } else {
      lines.push('Molecular Cloning — Restriction Digest');
      if (digestResult.status === 'success') {
        lines.push(`Template DNA (${formatVolume(digestResult.amountUg)} µg at ${formatVolume(digestResult.conc)} ng/µl): ${formatVolume(digestResult.dnaUl)} µl`);
        lines.push(`10× Buffer: ${formatVolume(digestResult.bufferUl)} µl`);
        lines.push(`Restriction Enzyme(s) (${digestResult.numEnzymes} × ${formatVolume(digestResult.volPerEnzyme)} µl): ${formatVolume(digestResult.totalEnzymeUl)} µl`);
        lines.push(`Nuclease-free water: ${formatVolume(digestResult.waterUl)} µl`);
        lines.push(`Total volume: ${formatVolume(digestResult.totalVol)} µl`);
        digestResult.warnings.forEach((warning) => lines.push(`Warning: ${warning.text}`));
      } else {
        lines.push(`Message: ${digestResult.message}`);
      }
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
    if (!printWindow) {
      return;
    }
    const date = new Date().toLocaleString();

    let bodyHtml = '';
    if (activeTab === 'hifi') {
      const fragRowsHtml = hifiResult.rows
        .map(
          (row, index) => `
          <tr>
            <td>${escapeHtml(row.name.trim() || `Fragment ${index + 1}`)}${row.unpurifiedPcr ? ' (Unpurified PCR)' : ''}</td>
            <td>${escapeHtml(row.roleLabel)}</td>
            <td>${formatPmol(row.pmol)}</td>
            <td>${formatVolume(row.ng)}</td>
            <td>${formatVolume(row.ul)} µl</td>
          </tr>`,
        )
        .join('');

      const warningsHtml =
        hifiResult.warnings.length > 0
          ? `<div class="warn-box">${hifiResult.warnings
              .map((w) => `<p><strong>Warning:</strong> ${escapeHtml(w.text)}</p>`)
              .join('')}</div>`
          : '';

      bodyHtml = `
        <h1>BenchMind — Molecular Cloning (HiFi Assembly)</h1>
        <p>${escapeHtml(date)} · NEBuilder HiFi (${hifiMode === '2-3' ? '2–3' : '4–6'} fragments, 20 µl reaction)</p>
        ${warningsHtml}
        <table>
          <thead>
            <tr>
              <th>Component</th>
              <th>Role</th>
              <th>pmol</th>
              <th>ng</th>
              <th>Volume (µl)</th>
            </tr>
          </thead>
          <tbody>
            ${fragRowsHtml}
            <tr>
              <td><strong>Total DNA fragments (X)</strong></td>
              <td>—</td>
              <td><strong>${formatPmol(hifiResult.totalPmol)}</strong></td>
              <td><strong>${formatVolume(hifiResult.totalNg)}</strong></td>
              <td><strong>${formatVolume(hifiResult.totalFragmentVolume)} µl</strong></td>
            </tr>
            <tr>
              <td>NEBuilder HiFi Master Mix (2×)</td>
              <td>Master mix</td>
              <td>—</td>
              <td>—</td>
              <td>10 µl</td>
            </tr>
            <tr>
              <td>Nuclease-free water (10 − X)</td>
              <td>Top up</td>
              <td>—</td>
              <td>—</td>
              <td>${formatVolume(hifiResult.waterVolume)} µl</td>
            </tr>
            <tr>
              <td><strong>Total reaction</strong></td>
              <td>Final</td>
              <td><strong>${formatPmol(hifiResult.totalPmol)}</strong></td>
              <td>—</td>
              <td><strong>20 µl</strong></td>
            </tr>
          </tbody>
        </table>
        <p style="margin-top:16px;">Incubate at 50°C for 15 min (2–3 fragments) or 60 min (4–6 fragments). Transform with 2 µl of the assembly.</p>
      `;
    } else {
      const warningsHtml =
        digestResult.warnings.length > 0
          ? `<div class="warn-box">${digestResult.warnings
              .map((w) => `<p><strong>Warning:</strong> ${escapeHtml(w.text)}</p>`)
              .join('')}</div>`
          : '';

      bodyHtml = `
        <h1>BenchMind — Molecular Cloning (Restriction Digest)</h1>
        <p>${escapeHtml(date)}</p>
        ${warningsHtml}
        ${
          digestResult.status === 'success'
            ? `<table>
                <thead>
                  <tr><th>Component</th><th>Details</th><th>Volume (µl)</th></tr>
                </thead>
                <tbody>
                  <tr><td>Template DNA</td><td>${formatVolume(digestResult.amountUg)} µg at ${formatVolume(digestResult.conc)} ng/µl</td><td>${formatVolume(digestResult.dnaUl)} µl</td></tr>
                  <tr><td>10× Reaction Buffer</td><td>1/10 of ${formatVolume(digestResult.totalVol)} µl</td><td>${formatVolume(digestResult.bufferUl)} µl</td></tr>
                  <tr><td>Restriction Enzyme(s)</td><td>${digestResult.numEnzymes} × ${formatVolume(digestResult.volPerEnzyme)} µl</td><td>${formatVolume(digestResult.totalEnzymeUl)} µl</td></tr>
                  <tr><td>Nuclease-free water</td><td>To ${formatVolume(digestResult.totalVol)} µl</td><td>${formatVolume(digestResult.waterUl)} µl</td></tr>
                  <tr><td><strong>Total reaction</strong></td><td>Final</td><td><strong>${formatVolume(digestResult.totalVol)} µl</strong></td></tr>
                </tbody>
              </table>`
            : `<p>${escapeHtml(digestResult.message)}</p>`
        }
      `;
    }

    printWindow.document.write(`<!DOCTYPE html><html><head><title>Molecular Cloning Calculator — ${escapeHtml(date)}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 32px; color: #111; font-size: 13px; }
        h1 { font-size: 20px; margin-bottom: 4px; }
        p { margin: 4px 0; color: #444; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th { background: #f3f4f6; text-align: left; padding: 6px 8px; font-size: 12px; border: 1px solid #e5e7eb; }
        td { padding: 6px 8px; border: 1px solid #e5e7eb; font-size: 12px; }
        .warn-box { margin: 12px 0; padding: 10px 12px; background: #fff9db; border: 1px solid #ecd58a; border-radius: 6px; }
        @media print { body { padding: 16px; } }
      </style></head><body>
        ${bodyHtml}
        <p style="margin-top:32px;font-size:11px;color:#9ca3af;">Generated by BenchMind</p>
      </body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  return (
    <article className="panel panel-feature">
      <div className="panel-heading">
        <div>
          <h2>Molecular Cloning Calculator</h2>
          <p className="panel-copy">
            Plan NEBuilder HiFi DNA assemblies and restriction enzyme digests.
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
              <path
                d="M12 7.5v4.8l3 1.9"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <span className="status-badge">Active</span>
        </div>
      </div>

      <div className="lab-subnav" role="tablist" aria-label="Molecular cloning workflow" style={{ marginBottom: '24px' }}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'hifi'}
          className={activeTab === 'hifi' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveTab('hifi')}
        >
          HiFi Assembly (NEBuilder, 20 µl)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'digest'}
          className={activeTab === 'digest' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveTab('digest')}
        >
          Restriction Digest
        </button>
      </div>

      {activeTab === 'hifi' ? (
        <section className="subsection" aria-label="HiFi Assembly calculator">
          <div className="subsection-header">
            <h3>HiFi Assembly (NEBuilder, 20 µl reaction)</h3>
            <p className="panel-copy">
              {hifiMode === '2-3'
                ? 'First row is the vector. Inserts are scaled to 2× molar excess (5× if under 200 bp).'
                : 'All fragments are combined in equimolar amounts.'}
            </p>
          </div>

          <div style={{ marginBottom: '18px' }}>
            <div className="mode-toggle" role="group" aria-label="Fragment count mode">
              <button
                type="button"
                className={hifiMode === '2-3' ? 'mode-chip mode-chip-active' : 'mode-chip'}
                onClick={() => handleHifiModeChange('2-3')}
              >
                2–3 fragments
              </button>
              <button
                type="button"
                className={hifiMode === '4-6' ? 'mode-chip mode-chip-active' : 'mode-chip'}
                onClick={() => handleHifiModeChange('4-6')}
              >
                4–6 fragments
              </button>
            </div>
          </div>

          <div className="calculator-grid">
            {hifiMode === '2-3' ? (
              <div className="calc-field calc-field-full">
                <label className="calc-field-label" htmlFor="hifi-vector-ng">
                  Vector mass (ng)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <input
                    id="hifi-vector-ng"
                    className="calc-input"
                    style={{ flex: '0 1 220px', width: '220px', maxWidth: '100%' }}
                    type="text"
                    inputMode="decimal"
                    value={vectorNg}
                    onChange={(event) => setVectorNg(event.target.value)}
                    placeholder="50"
                  />
                  {vectorReadout && (
                    <span
                      style={{
                        fontSize: '0.88rem',
                        fontWeight: 500,
                        color: 'var(--color-text-muted)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                      aria-live="polite"
                    >
                      {vectorReadout}
                    </span>
                  )}
                </div>
                <span className="field-note">
                  Mass of vector to put in the reaction (not the stock concentration). Allowed 50–100 ng. Inserts automatically use 2× molar excess, or 5× if under 200 bp.
                </span>
              </div>
            ) : (
              <label className="calc-field calc-field-full">
                <span className="calc-field-label">Equimolar amount per fragment (pmol)</span>
                <input
                  className="calc-input"
                  type="text"
                  inputMode="decimal"
                  value={equimolarPmol}
                  onChange={(event) => setEquimolarPmol(event.target.value)}
                  placeholder="0.05"
                />
                <span className="field-note">
                  Default 0.05 pmol per fragment (recommended total 0.2–0.5 pmol across 4–6 fragments).
                </span>
              </label>
            )}
          </div>

          <div className="table-wrap">
            <table className="calc-table">
              <thead>
                <tr>
                  <th>Fragment</th>
                  <th>
                    Length (<span style={{ textTransform: 'none' }}>bp</span>)
                  </th>
                  <th>
                    Concentration (<span style={{ textTransform: 'none' }}>ng/µl</span>)
                  </th>
                  <th>Unpurified PCR product</th>
                  <th>Row</th>
                </tr>
              </thead>
              <tbody>
                {fragments.map((frag, index) => {
                  const computed = hifiResult.rows[index];
                  const isVectorRow = hifiMode === '2-3' && index === 0;
                  const removeDisabled = fragments.length <= 2 || isVectorRow;

                  return (
                    <tr key={frag.id}>
                      <td>
                        <input
                          className="calc-input table-input"
                          type="text"
                          value={frag.name}
                          onChange={(event) => updateFragment(frag.id, 'name', event.target.value)}
                          placeholder={isVectorRow ? 'Vector' : `Fragment ${index + 1}`}
                          aria-label={`Fragment ${index + 1} name`}
                        />
                        <div className="planner-inline-note" style={{ marginTop: '4px' }}>
                          {computed?.roleLabel ?? (isVectorRow ? 'Vector (1×)' : 'Fragment')}
                        </div>
                      </td>
                      <td>
                        <input
                          className="calc-input table-input"
                          type="text"
                          inputMode="decimal"
                          value={frag.lengthBp}
                          onChange={(event) => updateFragment(frag.id, 'lengthBp', event.target.value)}
                          placeholder={isVectorRow ? 'e.g. 5000' : 'e.g. 1200'}
                          aria-label={`${frag.name || `Fragment ${index + 1}`} length in bp`}
                        />
                      </td>
                      <td>
                        <input
                          className="calc-input table-input"
                          type="text"
                          inputMode="decimal"
                          value={frag.concentration}
                          onChange={(event) => updateFragment(frag.id, 'concentration', event.target.value)}
                          placeholder="e.g. 50"
                          aria-label={`${frag.name || `Fragment ${index + 1}`} concentration in ng/µl`}
                        />
                      </td>
                      <td style={{ verticalAlign: 'middle' }}>
                        <label
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            cursor: 'pointer',
                            color: 'var(--color-text)',
                            fontSize: '0.9rem',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={frag.unpurifiedPcr}
                            onChange={(event) =>
                              updateFragment(frag.id, 'unpurifiedPcr', event.target.checked)
                            }
                          />
                          <span>Unpurified PCR</span>
                        </label>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="table-row-action"
                          onClick={() => removeFragment(frag.id)}
                          disabled={removeDisabled}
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
            <button type="button" className="toolbar-button" onClick={addFragment}>
              Add fragment
            </button>
            <p className="planner-note">
              {fragments.length} fragment{fragments.length === 1 ? '' : 's'} · pmol = (ng × 1000) / (bp × 650)
            </p>
          </div>

          {hifiResult.warnings.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '18px' }}>
              {hifiResult.warnings.map((warning, idx) => (
                <div
                  key={idx}
                  className={warning.severity === 'danger' ? 'result-panel result-error' : 'dome-reminder'}
                  style={{ marginTop: 0 }}
                  role="alert"
                >
                  <p
                    className={warning.severity === 'danger' ? 'result-alert' : ''}
                    style={
                      warning.severity === 'danger'
                        ? { margin: 0 }
                        : { margin: 0, color: '#7a5a00', fontWeight: 600 }
                    }
                  >
                    Warning: {warning.text}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="summary-grid">
            <div className="summary-item">
              <span className="summary-label">Total DNA</span>
              <strong>
                {hifiResult.totalPmol === null ? '--' : `${formatPmol(hifiResult.totalPmol)} pmol`}
              </strong>
            </div>
            <div className="summary-item">
              <span className="summary-label">Total fragment volume (X)</span>
              <strong
                className={
                  hifiResult.totalFragmentVolume !== null &&
                  hifiResult.totalFragmentVolume > HIFI_MAX_DNA_VOLUME + 1e-9
                    ? 'table-warning-text'
                    : ''
                }
              >
                {hifiResult.totalFragmentVolume === null
                  ? '--'
                  : `${formatVolume(hifiResult.totalFragmentVolume)} µl`}
              </strong>
            </div>
            <div className="summary-item">
              <span className="summary-label">Nuclease-free water (10 − X)</span>
              <strong
                className={
                  hifiResult.waterVolume !== null && hifiResult.waterVolume < -1e-9
                    ? 'table-warning-text'
                    : ''
                }
              >
                {hifiResult.waterVolume === null
                  ? '--'
                  : `${formatVolume(hifiResult.waterVolume)} µl`}
              </strong>
            </div>
            <div className="summary-item">
              <span className="summary-label">Total reaction volume</span>
              <strong>{HIFI_TOTAL_VOLUME} µl</strong>
            </div>
          </div>

          <div className={`result-panel result-${hifiResult.status}`}>
            <p className="result-formula">
              Formula: pmol = (ng × 1000) / (bp × 650) · ng = pmol × bp × 650 / 1000 · µl = ng ÷ conc
            </p>
            <p className="result-detail">{hifiResult.message}</p>
          </div>

          <div className="table-wrap">
            <table className="calc-table">
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Role / Ratio</th>
                  <th>
                    Amount (<span style={{ textTransform: 'none' }}>pmol</span>)
                  </th>
                  <th>
                    Mass (<span style={{ textTransform: 'none' }}>ng</span>)
                  </th>
                  <th>
                    Volume (<span style={{ textTransform: 'none' }}>µl</span>)
                  </th>
                </tr>
              </thead>
              <tbody>
                {hifiResult.rows.map((row, index) => (
                  <tr key={`out-${row.id}`}>
                    <td>
                      {row.name.trim() || `Fragment ${index + 1}`}
                      {row.unpurifiedPcr && (
                        <span className="planner-inline-note" style={{ display: 'block' }}>
                          Unpurified PCR product
                        </span>
                      )}
                    </td>
                    <td>{row.roleLabel}</td>
                    <td>{formatPmol(row.pmol)}</td>
                    <td>{formatVolume(row.ng)}</td>
                    <td>{row.ul === null ? '--' : `${formatVolume(row.ul)} µl`}</td>
                  </tr>
                ))}
                <tr
                  className={
                    hifiResult.totalFragmentVolume !== null &&
                    hifiResult.totalFragmentVolume > HIFI_MAX_DNA_VOLUME + 1e-9
                      ? 'planner-row-danger'
                      : ''
                  }
                >
                  <td>
                    <strong>Total DNA fragments (X)</strong>
                  </td>
                  <td>—</td>
                  <td>
                    <strong>{formatPmol(hifiResult.totalPmol)}</strong>
                  </td>
                  <td>
                    <strong>{formatVolume(hifiResult.totalNg)}</strong>
                  </td>
                  <td>
                    <strong>
                      {hifiResult.totalFragmentVolume === null
                        ? '--'
                        : `${formatVolume(hifiResult.totalFragmentVolume)} µl`}
                    </strong>
                  </td>
                </tr>
                <tr>
                  <td>NEBuilder HiFi Master Mix (2×)</td>
                  <td>Master mix</td>
                  <td>—</td>
                  <td>—</td>
                  <td>{HIFI_MASTER_MIX_VOLUME} µl</td>
                </tr>
                <tr
                  className={
                    hifiResult.waterVolume !== null && hifiResult.waterVolume < -1e-9
                      ? 'planner-row-danger'
                      : ''
                  }
                >
                  <td>Nuclease-free water (10 − X)</td>
                  <td>Top up</td>
                  <td>—</td>
                  <td>—</td>
                  <td
                    className={
                      hifiResult.waterVolume !== null && hifiResult.waterVolume < -1e-9
                        ? 'table-warning-text'
                        : ''
                    }
                  >
                    {hifiResult.waterVolume === null
                      ? '--'
                      : `${formatVolume(hifiResult.waterVolume)} µl`}
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Total reaction</strong>
                  </td>
                  <td>Final volume</td>
                  <td>
                    <strong>{formatPmol(hifiResult.totalPmol)}</strong>
                  </td>
                  <td>—</td>
                  <td>
                    <strong>{HIFI_TOTAL_VOLUME} µl</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="prep-box">
            <h3>Incubation &amp; Transformation</h3>
            <p className="panel-copy" style={{ color: 'var(--color-text)' }}>
              Incubate at 50°C for 15 min (2–3 fragments) or 60 min (4–6 fragments). Transform with 2 µl of the assembly.
            </p>
          </div>
        </section>
      ) : (
        <section className="subsection" aria-label="Restriction Digest calculator">
          <div className="subsection-header">
            <h3>Restriction Digest</h3>
            <p className="panel-copy">
              Calculate DNA, 10× buffer, enzyme, and nuclease-free water volumes for a 25–50 µl digest.
            </p>
          </div>

          <div className="plate-select-row" aria-label="Reaction volume presets">
            {[25, 50].map((preset) => (
              <button
                key={preset}
                type="button"
                className={
                  Number(digestVolume) === preset ? 'plate-chip plate-chip-active' : 'plate-chip'
                }
                onClick={() => setDigestVolume(String(preset))}
              >
                {preset} µl
              </button>
            ))}
          </div>

          <div className="calculator-grid">
            <label className="calc-field">
              <span className="calc-field-label">DNA concentration (ng/µl)</span>
              <input
                className="calc-input"
                type="text"
                inputMode="decimal"
                value={digestConcentration}
                onChange={(event) => setDigestConcentration(event.target.value)}
                placeholder="e.g. 250"
              />
            </label>

            <label className="calc-field">
              <span className="calc-field-label">DNA amount (µg)</span>
              <input
                className="calc-input"
                type="text"
                inputMode="decimal"
                value={digestAmountUg}
                onChange={(event) => setDigestAmountUg(event.target.value)}
                placeholder="1"
              />
              <span className="field-note">Default 1 µg (allowed 1–3 µg).</span>
            </label>

            <label className="calc-field">
              <span className="calc-field-label">Reaction volume (µl)</span>
              <input
                className="calc-input"
                type="text"
                inputMode="decimal"
                value={digestVolume}
                onChange={(event) => setDigestVolume(event.target.value)}
                placeholder="25"
              />
              <span className="field-note">25 to 50 µl (default 25 µl).</span>
            </label>

            <label className="calc-field">
              <span className="calc-field-label">Number of enzymes</span>
              <input
                className="calc-input"
                type="text"
                inputMode="numeric"
                value={enzymeCount}
                onChange={(event) => setEnzymeCount(event.target.value)}
                placeholder="1"
              />
            </label>

            <label className="calc-field calc-field-full">
              <span className="calc-field-label">Enzyme volume per enzyme (µl)</span>
              <input
                className="calc-input"
                type="text"
                inputMode="decimal"
                value={enzymeVolume}
                onChange={(event) => setEnzymeVolume(event.target.value)}
                placeholder="1"
              />
            </label>
          </div>

          {digestResult.warnings.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '18px' }}>
              {digestResult.warnings.map((warning, idx) => (
                <div
                  key={idx}
                  className={warning.severity === 'danger' ? 'result-panel result-error' : 'dome-reminder'}
                  style={{ marginTop: 0 }}
                  role="alert"
                >
                  <p
                    className={warning.severity === 'danger' ? 'result-alert' : ''}
                    style={
                      warning.severity === 'danger'
                        ? { margin: 0 }
                        : { margin: 0, color: '#7a5a00', fontWeight: 600 }
                    }
                  >
                    Warning: {warning.text}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className={`result-panel result-${digestResult.status}`}>
            <p className="result-formula">
              Formula: DNA µl = µg × 1000 ÷ concentration · 10× buffer = total volume ÷ 10
            </p>
            {digestResult.status === 'success' ? (
              <>
                <p className="result-value">{formatVolume(digestResult.dnaUl)} µl DNA</p>
                <p className="result-detail">
                  + {formatVolume(digestResult.bufferUl)} µl 10× buffer + {formatVolume(digestResult.totalEnzymeUl)} µl enzyme(s) + {formatVolume(digestResult.waterUl)} µl nuclease-free water = {formatVolume(digestResult.totalVol)} µl total
                </p>
              </>
            ) : (
              <p className="result-detail">{digestResult.message}</p>
            )}
          </div>

          {digestResult.status === 'success' && (
            <div className="table-wrap">
              <table className="calc-table">
                <thead>
                  <tr>
                    <th>Component</th>
                    <th>Details</th>
                    <th>
                      Volume (<span style={{ textTransform: 'none' }}>µl</span>)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Template DNA</td>
                    <td>
                      {formatVolume(digestResult.amountUg)} µg at {formatVolume(digestResult.conc)} ng/µl
                    </td>
                    <td>{formatVolume(digestResult.dnaUl)} µl</td>
                  </tr>
                  <tr>
                    <td>10× Reaction Buffer</td>
                    <td>1/10 of {formatVolume(digestResult.totalVol)} µl</td>
                    <td>{formatVolume(digestResult.bufferUl)} µl</td>
                  </tr>
                  <tr>
                    <td>Restriction Enzyme(s)</td>
                    <td>
                      {digestResult.numEnzymes} × {formatVolume(digestResult.volPerEnzyme)} µl
                    </td>
                    <td>{formatVolume(digestResult.totalEnzymeUl)} µl</td>
                  </tr>
                  <tr className={digestResult.waterUl < -1e-9 ? 'planner-row-danger' : ''}>
                    <td>Nuclease-free water</td>
                    <td>To {formatVolume(digestResult.totalVol)} µl</td>
                    <td className={digestResult.waterUl < -1e-9 ? 'table-warning-text' : ''}>
                      {formatVolume(digestResult.waterUl)} µl
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <strong>Total reaction volume</strong>
                    </td>
                    <td>Final volume</td>
                    <td>
                      <strong>{formatVolume(digestResult.totalVol)} µl</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginTop: '20px', flexWrap: 'wrap' }}>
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
        calculatorId="molecular-cloning"
        calculatorName="Molecular Cloning"
        currentInputs={{
          activeTab,
          hifiMode,
          vectorNg,
          equimolarPmol,
          fragments,
          digestConcentration,
          digestAmountUg,
          digestVolume,
          enzymeCount,
          enzymeVolume,
        }}
        inputLabels={{
          activeTab: 'Tab',
          hifiMode: 'HiFi mode',
          vectorNg: 'Vector mass (ng)',
          equimolarPmol: 'Equimolar pmol',
          fragments: 'Fragments',
          digestConcentration: 'DNA conc (ng/µl)',
          digestAmountUg: 'DNA amount (µg)',
          digestVolume: 'Reaction volume (µl)',
          enzymeCount: 'Enzymes',
          enzymeVolume: 'Enzyme vol (µl)',
        }}
        onReload={(inputs) => {
          if (!inputs) return;
          setActiveTab(inputs.activeTab ?? 'hifi');
          setHifiMode(inputs.hifiMode ?? '2-3');
          setVectorNg(inputs.vectorNg ?? '50');
          setEquimolarPmol(inputs.equimolarPmol ?? '0.05');
          setFragments(
            Array.isArray(inputs.fragments) && inputs.fragments.length >= 2
              ? inputs.fragments
              : createDefaultFragments(),
          );
          setDigestConcentration(inputs.digestConcentration ?? '');
          setDigestAmountUg(inputs.digestAmountUg ?? '1');
          setDigestVolume(inputs.digestVolume ?? '25');
          setEnzymeCount(inputs.enzymeCount ?? '1');
          setEnzymeVolume(inputs.enzymeVolume ?? '1');
        }}
        runToken={historyRunToken}
      />
    </article>
  );
}
