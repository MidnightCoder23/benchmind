import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext'; // changed from '../../contexts/AuthContext'
import DriveFolderPicker from '../../components/shared/DriveFolderPicker';
import { createSpreadsheet, writeSheetData, addSheetAndWrite } from '../../lib/driveService';
import { supabase } from '../../lib/supabase';

const STORAGE_KEY = 'benchmind_experiments';

const experimentStatuses = ['In Progress', 'Complete', 'On Hold'];
const cellLineFallback = 'Other/Not applicable';
const virusStockFallback = 'None';
const plateColorChoices = [
  { value: 'plate-yellow', label: 'Yellow', swatch: '#fef3c7' },
  { value: 'plate-pink', label: 'Pink', swatch: '#fce7f3' },
  { value: 'plate-blue', label: 'Blue', swatch: '#dbeafe' },
  { value: 'plate-green', label: 'Green', swatch: '#dcfce7' },
  { value: 'plate-purple', label: 'Purple', swatch: '#ede9fe' },
  { value: 'plate-peach', label: 'Peach', swatch: '#ffedd5' },
  { value: 'plate-mint', label: 'Mint', swatch: '#ccfbf1' },
  { value: 'plate-slate', label: 'Slate', swatch: '#e2e8f0' },
];

function WellPieSlices({ entries, size }) {
  if (!entries || entries.length <= 1) return null;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 1;
  const total = entries.length;
  const sliceAngle = (2 * Math.PI) / total;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }}
    >
      <defs>
        <clipPath id={`rounded-${size}`}>
          <rect x="0" y="0" width={size} height={size} rx="7" ry="7" />
        </clipPath>
      </defs>
      <g clipPath={`url(#rounded-${size})`}>
        {entries.map((entry, index) => {
          const startAngle = index * sliceAngle - Math.PI / 2;
          const endAngle = startAngle + sliceAngle;
          const x1 = cx + r * Math.cos(startAngle);
          const y1 = cy + r * Math.sin(startAngle);
          const x2 = cx + r * Math.cos(endAngle);
          const y2 = cy + r * Math.sin(endAngle);
          const largeArc = sliceAngle > Math.PI ? 1 : 0;
          const swatch = plateColorChoices.find(
            (option) => option.value === entry.color
          )?.swatch || plateColorChoices[0].swatch;
          return (
            <path
              key={entry.id || index}
              d={`M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${largeArc},1 ${x2},${y2} Z`}
              fill={swatch}
              stroke="white"
              strokeWidth="1.5"
            />
          );
        })}
      </g>
    </svg>
  );
}

const plateFormats = {
  '6-well': { label: '6-well', rows: 2, cols: 3, rowLabels: ['A', 'B'], colLabels: ['1', '2', '3'], custom: false },
  '12-well': { label: '12-well', rows: 3, cols: 4, rowLabels: ['A', 'B', 'C'], colLabels: ['1', '2', '3', '4'], custom: false },
  '24-well': { label: '24-well', rows: 4, cols: 6, rowLabels: ['A', 'B', 'C', 'D'], colLabels: ['1', '2', '3', '4', '5', '6'], custom: false },
  '48-well': { label: '48-well', rows: 6, cols: 8, rowLabels: ['A', 'B', 'C', 'D', 'E', 'F'], colLabels: ['1', '2', '3', '4', '5', '6', '7', '8'], custom: false },
  '96-well': { label: '96-well', rows: 8, cols: 12, rowLabels: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], colLabels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], custom: false },
  'ibidi 18': { label: 'ibidi 18', rows: 3, cols: 6, rowLabels: ['A', 'B', 'C'], colLabels: ['1', '2', '3', '4', '5', '6'], custom: false },
  'Gel 10-lane': { label: 'Gel 10-lane', rows: 1, cols: 10, rowLabels: ['Lane'], colLabels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], custom: false },
  'Gel 12-lane': { label: 'Gel 12-lane', rows: 1, cols: 12, rowLabels: ['Lane'], colLabels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], custom: false },
  Slide: { label: 'Slide', rows: 2, cols: 4, rowLabels: ['1', '2'], colLabels: ['1', '2', '3', '4'], custom: false },
  None: { label: 'None', rows: 0, cols: 0, rowLabels: [], colLabels: [], custom: true },
};

const plateDesignerSizing = {
  '6-well': { cellWidth: 120, cellHeight: 120, rowLabelWidth: 52, gap: 10 },
  '12-well': { cellWidth: 100, cellHeight: 100, rowLabelWidth: 52, gap: 10 },
  'ibidi 18': { cellWidth: 90, cellHeight: 90, rowLabelWidth: 48, gap: 10 },
  '24-well': { cellWidth: 80, cellHeight: 80, rowLabelWidth: 48, gap: 8 },
  '48-well': { cellWidth: 65, cellHeight: 65, rowLabelWidth: 48, gap: 8 },
  '96-well': { cellWidth: 52, cellHeight: 52, rowLabelWidth: 48, gap: 6 },
  'Gel 10-lane': { cellWidth: 60, cellHeight: 80, rowLabelWidth: 56, gap: 10 },
  'Gel 12-lane': { cellWidth: 60, cellHeight: 80, rowLabelWidth: 56, gap: 10 },
  Slide: { cellWidth: 100, cellHeight: 100, rowLabelWidth: 52, gap: 10 },
  None: { cellWidth: 0, cellHeight: 0, rowLabelWidth: 0, gap: 0 },
};

const plateFormatLabels = [
  '6-well',
  '12-well',
  '24-well',
  '48-well',
  '96-well',
  'ibidi 18',
  'Gel 10-lane',
  'Gel 12-lane',
  'Slide',
  'None',
];

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `experiment_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function parseDate(value) {
  if (!value) {
    return null;
  }
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(value) {
  const parsed = parseDate(value);
  if (!parsed) {
    return '--';
  }
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function loadJson(key, fallback) {
  if (typeof window === 'undefined') {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function uniqueNames(rows) {
  return [...new Set(rows.map((row) => String(row?.name ?? '').trim()).filter(Boolean))];
}

function loadCultureOptions() {
  const cultures = loadJson('benchmind_cultures', []);
  return uniqueNames(cultures);
}

function loadCulturePassages() {
  const cultures = loadJson('benchmind_cultures', []);
  return Object.fromEntries(
    uniqueNames(cultures).map((name) => {
      const match = cultures.find((culture) => String(culture?.name ?? '').trim() === name);
      return [name, match?.passageNumber ?? ''];
    }),
  );
}

function loadStockOptions() {
  const stocks = loadJson('benchmind_virus_stocks', []);
  return uniqueNames(stocks);
}

function createDefaultPlateLayout() {
  return {
    format: 'None',
    customText: '',
    cells: {},
  };
}

function makePlateEntry(entry) {
  const condition = String(entry?.condition ?? '').trim();
  if (!condition) {
    return null;
  }
  const color = plateColorChoices.find((option) => option.value === entry?.color)?.value || plateColorChoices[0].value;
  return {
    id: entry?.id || makeId(),
    condition,
    color,
  };
}

function normalizePlateCell(cell) {
  const entries = Array.isArray(cell?.entries)
    ? cell.entries
    : cell?.condition
      ? [{ id: cell.id || makeId(), condition: cell.condition, color: cell.color }]
      : [];

  return {
    entries: entries.map(makePlateEntry).filter(Boolean),
  };
}

function normalizePlateLayout(layout, legacyText = '') {
  const base = createDefaultPlateLayout();

  if (!layout || typeof layout !== 'object') {
    return {
      ...base,
      customText: legacyText || '',
    };
  }

  const format = plateFormats[layout.format] ? layout.format : 'None';
  const customText = format === 'None' ? String(layout.customText ?? legacyText ?? '') : String(layout.customText ?? '');
  const cells = {};

  if (layout.cells && typeof layout.cells === 'object') {
    Object.entries(layout.cells).forEach(([key, cell]) => {
      const normalizedCell = normalizePlateCell(cell);
      if (normalizedCell.entries.length === 0) {
        return;
      }
      cells[key] = normalizedCell;
    });
  }

  return {
    format,
    customText,
    cells,
  };
}

function getPlateSpec(format) {
  return plateFormats[format] ?? plateFormats.None;
}

function getPlateCellKey(format, rowIndex, colIndex) {
  if (format === 'Slide') {
    return `R${rowIndex + 1}C${colIndex + 1}`;
  }
  if (format === 'Gel 10-lane' || format === 'Gel 12-lane') {
    return `Lane${colIndex + 1}`;
  }
  const spec = getPlateSpec(format);
  const rowLabel = spec.rowLabels[rowIndex] ?? String(rowIndex + 1);
  const colLabel = spec.colLabels[colIndex] ?? String(colIndex + 1);
  return `${rowLabel}${colLabel}`;
}

function getPlateCellLabel(format, rowIndex, colIndex) {
  if (format === 'Slide') {
    const spec = getPlateSpec(format);
    return String(rowIndex * spec.cols + colIndex + 1);
  }
  if (format === 'Gel 10-lane' || format === 'Gel 12-lane') {
    return `Lane ${colIndex + 1}`;
  }
  const spec = getPlateSpec(format);
  const rowLabel = spec.rowLabels[rowIndex] ?? String(rowIndex + 1);
  const colLabel = spec.colLabels[colIndex] ?? String(colIndex + 1);
  return `${rowLabel}${colLabel}`;
}

function getPlateLegendLabel(format, rowIndex, colIndex) {
  if (format === 'Slide') {
    const spec = getPlateSpec(format);
    return `Cell ${rowIndex * spec.cols + colIndex + 1}`;
  }
  if (format === 'Gel 10-lane' || format === 'Gel 12-lane') {
    return `Lane ${colIndex + 1}`;
  }
  const spec = getPlateSpec(format);
  const rowLabel = spec.rowLabels[rowIndex] ?? String(rowIndex + 1);
  const colLabel = spec.colLabels[colIndex] ?? String(colIndex + 1);
  return `${rowLabel}${colLabel}`;
}

function exportPlateMatrix(layout) {
  const spec = getPlateSpec(layout.format);
  if (!spec.custom) {
    const header = [''].concat(spec.colLabels);
    const rows = [header.join('\t')];
    for (let rowIndex = 0; rowIndex < spec.rows; rowIndex += 1) {
      const rowLabel = spec.rowLabels[rowIndex] ?? String(rowIndex + 1);
      const values = [rowLabel];
      for (let colIndex = 0; colIndex < spec.cols; colIndex += 1) {
        const cellKey = getPlateCellKey(layout.format, rowIndex, colIndex);
        const entries = layout.cells?.[cellKey]?.entries ?? [];
        values.push(entries.map((entry) => entry.condition).filter(Boolean).join('; '));
      }
      rows.push(values.join('\t'));
    }
    return rows.join('\n');
  }
  return layout.customText || '';
}

function collectLegend(layout) {
  const spec = getPlateSpec(layout.format);
  if (spec.custom) {
    return [];
  }
  const map = new Map();
  for (let rowIndex = 0; rowIndex < spec.rows; rowIndex += 1) {
    for (let colIndex = 0; colIndex < spec.cols; colIndex += 1) {
      const cellKey = getPlateCellKey(layout.format, rowIndex, colIndex);
      const cell = layout.cells?.[cellKey];
      const entries = Array.isArray(cell?.entries) ? cell.entries : [];
      if (entries.length === 0) {
        continue;
      }
      const label = getPlateLegendLabel(layout.format, rowIndex, colIndex);
      entries.forEach((entry) => {
        const condition = String(entry?.condition ?? '').trim();
        if (!condition) {
          return;
        }
        const key = condition.toLowerCase();
        const existing = map.get(key);
        if (!existing) {
          map.set(key, {
            condition,
            color: entry?.color || plateColorChoices[0].value,
            wells: [label],
          });
        } else if (!existing.wells.includes(label)) {
          existing.wells.push(label);
        }
      });
    }
  }
  return [...map.values()];
}

function collectConditionPalette(layout) {
  const spec = getPlateSpec(layout.format);
  if (spec.custom) {
    return [];
  }
  const map = new Map();
  for (let rowIndex = 0; rowIndex < spec.rows; rowIndex += 1) {
    for (let colIndex = 0; colIndex < spec.cols; colIndex += 1) {
      const cellKey = getPlateCellKey(layout.format, rowIndex, colIndex);
      const entries = Array.isArray(layout.cells?.[cellKey]?.entries) ? layout.cells[cellKey].entries : [];
      entries.forEach((entry) => {
        const condition = String(entry?.condition ?? '').trim();
        if (!condition) {
          return;
        }
        const key = condition.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            id: entry?.id || makeId(),
            condition,
            color: entry?.color || plateColorChoices[0].value,
          });
        }
      });
    }
  }
  return [...map.values()];
}

// Helper to convert camelCase experiment to snake_case for Supabase
function toSnakeCase(exp) {
  return {
    id: exp.id,
    title: exp.title,
    project: exp.project || '',
    date: exp.date || todayIso(),
    status: exp.status || 'In Progress',
    cell_lines: exp.cellLines || [],
    tags: exp.tags || [],
    virus_stock_used: exp.virusStockUsed || virusStockFallback,
    passage_number: exp.passageNumber ? parseInt(exp.passageNumber) || null : null,
    plate_layout: exp.plateLayout || createDefaultPlateLayout(),
    custom_text: exp.customText || '', // not directly used but keep
    experiment_design: exp.experimentDesign || '',
    math_notes: exp.mathNotes || '',
    observations: exp.observations || '',
    summary: exp.summary || '',
    // notes and drive_link removed
  };
}

// Helper to convert Supabase row (snake_case) to camelCase for UI
function toCamelCase(row) {
  return {
    id: row.id,
    title: row.title || '',
    project: row.project || '',
    date: row.date || todayIso(),
    status: row.status || 'In Progress',
    cellLines: row.cell_lines || [],
    tags: row.tags || [],
    virusStockUsed: row.virus_stock_used || virusStockFallback,
    passageNumber: row.passage_number !== undefined && row.passage_number !== '' ? String(row.passage_number) : '',
    plateLayout: row.plate_layout || createDefaultPlateLayout(),
    customText: row.custom_text || '',
    experimentDesign: row.experiment_design || '',
    mathNotes: row.math_notes || '',
    observations: row.observations || '',
    summary: row.summary || '',
    notes: row.notes || null,
    driveLink: row.drive_link || null,
  };
}

function saveExperiments(experiments) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(experiments));
}

function statusTone(status) {
  if (status === 'Complete') {
    return 'green';
  }
  if (status === 'On Hold') {
    return 'yellow';
  }
  return 'blue';
}

function statusLabelClass(status) {
  return `experiment-status-badge experiment-status-badge-${statusTone(status)}`;
}

function exportCsv(rows) {
  const headers = [
    'id',
    'title',
    'project',
    'date',
    'status',
    'cell line',
    'passage number',
    'virus stock used',
    'experiment design',
    'math notes',
    'observations',
    'summary',
  ];
  const escapeCell = (value) => {
    const text = String(value ?? '');
    if (/[",\n]/.test(text)) {
      return `"${text.replaceAll('"', '""')}"`;
    }
    return text;
  };
  const lines = [headers.join(',')];
  rows.forEach((experiment) => {
    lines.push(
      [
        escapeCell(experiment.id),
        escapeCell(experiment.title),
        escapeCell(experiment.project),
        escapeCell(experiment.date),
        escapeCell(experiment.status),
        escapeCell(experiment.cellLine),
        escapeCell(experiment.passageNumber),
        escapeCell(experiment.virusStockUsed),
        escapeCell(experiment.experimentDesign),
        escapeCell(experiment.mathNotes),
        escapeCell(experiment.observations),
        escapeCell(experiment.summary),
      ].join(','),
    );
  });
  return lines.join('\n');
}

function exportTsv(rows) {
  const headers = [
    'title',
    'project',
    'date',
    'status',
    'cell line',
    'passage number',
    'virus stock used',
    'experiment design',
    'math notes',
    'observations',
    'summary',
  ];
  const lines = [headers.join('\t')];
  rows.forEach((experiment) => {
    lines.push(
      [
        experiment.title,
        experiment.project,
        experiment.date,
        experiment.status,
        experiment.cellLine,
        experiment.passageNumber,
        experiment.virusStockUsed,
        experiment.experimentDesign,
        experiment.mathNotes,
        experiment.observations,
        experiment.summary,
      ].join('\t'),
    );
  });
  return lines.join('\n');
}

function ExperimentModal({ initialValue, onClose, onSave, cultureOptions, stockOptions, culturePassages, experiments }) {
  const [form, setForm] = useState(() => ({
    ...initialValue,
    customCellLine: initialValue.customCellLine || '',
    plateLayout: normalizePlateLayout(initialValue.plateLayout, initialValue.experimentDesign),
  }));
  const [copySource, setCopySource] = useState('');
  const [isPlateDesignerOpen, setIsPlateDesignerOpen] = useState(false);
  const [layoutEditor, setLayoutEditor] = useState(null);
  const [draggingCellKey, setDraggingCellKey] = useState(null);
  const [conditionPalette, setConditionPalette] = useState(() =>
    collectConditionPalette(normalizePlateLayout(initialValue.plateLayout, initialValue.experimentDesign)),
  );
  const [paletteDraft, setPaletteDraft] = useState({
    condition: '',
    color: plateColorChoices[0].value,
  });
  const [paintCondition, setPaintCondition] = useState(null);
  const plateDesignerRef = useRef(null);
  const editorRef = useRef(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const normalizedLayout = normalizePlateLayout(initialValue.plateLayout, initialValue.experimentDesign);
    setForm({
      ...initialValue,
      customCellLine: initialValue.customCellLine || '',
      plateLayout: normalizedLayout,
    });
    setConditionPalette(collectConditionPalette(normalizedLayout));
    setPaletteDraft({
      condition: '',
      color: plateColorChoices[0].value,
    });
    setIsPlateDesignerOpen(false);
    setLayoutEditor(null);
    setPaintCondition(null);
  }, [initialValue.id]);

  function update(field, value) {
    setForm((current) => {
      if (field === 'plateLayout') {
        return { ...current, plateLayout: normalizePlateLayout(value, current.experimentDesign) };
      }
      return { ...current, [field]: value };
    });
  }

  function updatePlateLayout(nextLayout) {
    setForm((current) => {
      const normalized = normalizePlateLayout(nextLayout, current.experimentDesign);
      return {
        ...current,
        plateLayout: normalized,
        experimentDesign: normalized.format === 'None' ? normalized.customText : '',
      };
    });
  }

  function setPlateFormat(format) {
    setForm((current) => {
      const currentLayout = normalizePlateLayout(current.plateLayout, current.experimentDesign);
      const nextLayout =
        format === 'None'
          ? {
            ...currentLayout,
            format,
            cells: {},
            customText: currentLayout.customText || current.experimentDesign || '',
          }
          : {
            ...currentLayout,
            format,
            cells: {},
            customText: '',
          };
      return {
        ...current,
        plateLayout: nextLayout,
        experimentDesign: nextLayout.format === 'None' ? nextLayout.customText : '',
      };
    });
  }

  function getNormalizedPlateLayout(current = form) {
    return normalizePlateLayout(current.plateLayout, current.experimentDesign);
  }

  function upsertConditionPalette(condition, color) {
    const nextCondition = String(condition ?? '').trim();
    if (!nextCondition) {
      return;
    }
    setConditionPalette((current) => {
      const next = [...current];
      const key = nextCondition.toLowerCase();
      const existingIndex = next.findIndex((entry) => String(entry.condition).trim().toLowerCase() === key);
      const nextEntry = {
        id: existingIndex >= 0 ? next[existingIndex].id : makeId(),
        condition: nextCondition,
        color: color || plateColorChoices[0].value,
      };
      if (existingIndex >= 0) {
        next[existingIndex] = nextEntry;
      } else {
        next.push(nextEntry);
      }
      return next;
    });
  }

  function setCellEntries(cellKey, entries) {
    setForm((current) => {
      const normalized = getNormalizedPlateLayout(current);
      const nextCells = { ...normalized.cells };
      const nextEntries = (Array.isArray(entries) ? entries : []).map(makePlateEntry).filter(Boolean);
      if (nextEntries.length === 0) {
        delete nextCells[cellKey];
      } else {
        nextCells[cellKey] = { entries: nextEntries };
      }
      const nextLayout = {
        ...normalized,
        cells: nextCells,
      };
      return {
        ...current,
        plateLayout: nextLayout,
        experimentDesign: nextLayout.format === 'None' ? nextLayout.customText : '',
      };
    });
  }

  function getCellEntries(cellKey, current = form) {
    const normalized = getNormalizedPlateLayout(current);
    return Array.isArray(normalized.cells?.[cellKey]?.entries) ? normalized.cells[cellKey].entries : [];
  }

  function addEntryToCell(cellKey, entry) {
    const nextEntry = makePlateEntry(entry);
    if (!nextEntry) return;
    setForm((current) => {
      const existingCells = current.plateLayout?.cells || {};
      const existingEntries = Array.isArray(existingCells[cellKey]?.entries)
        ? existingCells[cellKey].entries
        : [];
      const alreadyExists = existingEntries.findIndex(
        (e) => String(e.condition).trim().toLowerCase() ===
          String(nextEntry.condition).trim().toLowerCase()
      );
      const nextEntries = alreadyExists >= 0
        ? existingEntries.map((e, i) => i === alreadyExists ? nextEntry : e)
        : [...existingEntries, nextEntry];
      return {
        ...current,
        plateLayout: {
          ...current.plateLayout,
          cells: {
            ...existingCells,
            [cellKey]: { entries: nextEntries },
          },
        },
      };
    });
    upsertConditionPalette(nextEntry.condition, nextEntry.color);
  }

  function clearCellEntries(cellKey) {
    setCellEntries(cellKey, []);
  }

  function syncMatchingConditions(condition, color) {
    const target = String(condition ?? '').trim().toLowerCase();
    if (!target) {
      return;
    }
    setForm((current) => {
      const normalized = getNormalizedPlateLayout(current);
      const nextCells = {};
      Object.entries(normalized.cells).forEach(([cellKey, cell]) => {
        const entries = Array.isArray(cell?.entries) ? cell.entries.map(makePlateEntry).filter(Boolean) : [];
        const nextEntries = entries.map((entry) =>
          String(entry.condition).trim().toLowerCase() === target ? { ...entry, color } : entry,
        );
        if (nextEntries.length > 0) {
          nextCells[cellKey] = { entries: nextEntries };
        }
      });
      const nextLayout = {
        ...normalized,
        cells: nextCells,
      };
      return {
        ...current,
        plateLayout: nextLayout,
        experimentDesign: nextLayout.format === 'None' ? nextLayout.customText : '',
      };
    });
  }

  function addLayoutCondition() {
    if (!layoutEditor) {
      return;
    }
    const condition = String(layoutEditor.condition ?? '').trim();
    if (!condition) {
      return;
    }
    addEntryToCell(layoutEditor.cellKey, {
      condition,
      color: layoutEditor.color || plateColorChoices[0].value,
    });
    if (layoutEditor.applyToAll) {
      syncMatchingConditions(condition, layoutEditor.color || plateColorChoices[0].value);
    }
    setLayoutEditor((current) =>
      current
        ? {
          ...current,
          condition: '',
          applyToAll: false,
        }
        : current,
    );
  }

  function removeLayoutCondition(cellKey, entryId) {
    const normalized = getNormalizedPlateLayout();
    const entries = Array.isArray(normalized.cells?.[cellKey]?.entries) ? normalized.cells[cellKey].entries : [];
    setCellEntries(
      cellKey,
      entries.filter((entry) => entry.id !== entryId),
    );
  }

  function closeLayoutEditor() {
    setLayoutEditor(null);
  }

  function beginPaint(condition, color) {
    const nextCondition = String(condition ?? '').trim();
    if (!nextCondition) {
      return;
    }
    setPaintCondition({
      condition: nextCondition,
      color: color || plateColorChoices[0].value,
    });
    suppressClickRef.current = false;
  }

  function endPaint() {
    setPaintCondition(null);
  }

  function paintCell(cellKey, source) {
    if (!source?.condition) {
      return;
    }
    addEntryToCell(cellKey, source);
    suppressClickRef.current = true;
  }

  function handleCellPointerEnter(cellKey) {
    if (paintCondition) {
      paintCell(cellKey, paintCondition);
    }
  }

  function handleCellDrop(cellKey, event) {
    event.preventDefault();
    const raw = event.dataTransfer?.getData('text/plain');
    if (!raw) {
      return;
    }
    if (draggingCellKey && draggingCellKey !== cellKey) {
      const sourceEntries = plateLayout.cells?.[draggingCellKey]?.entries;
      if (sourceEntries && sourceEntries.length > 0) {
        updatePlateLayout({
          ...plateLayout,
          cells: {
            ...plateLayout.cells,
            [cellKey]: {
              entries: sourceEntries.map((entry) => ({ ...entry, id: makeId() })),
            },
          },
        });
        setDraggingCellKey(null);
        return;
      }
    }
    try {
      const payload = JSON.parse(raw);
      if (payload?.condition) {
        paintCell(cellKey, payload);
      }
    } catch {
      const condition = String(raw).trim();
      if (condition) {
        paintCell(cellKey, { condition, color: plateColorChoices[0].value });
      }
    }
  }

  useEffect(() => {
    if (!layoutEditor) {
      return undefined;
    }
    function handlePointerDown(event) {
      const popover = editorRef.current;
      if (popover && popover.contains(event.target)) {
        return;
      }
      if (event.target.closest?.('[data-plate-cell="true"]')) {
        return;
      }
      closeLayoutEditor();
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        closeLayoutEditor();
      }
    }
    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [layoutEditor]);

  useEffect(() => {
    function handleMouseUp() {
      endPaint();
    }
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);
    return () => {
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
    };
  }, [paintCondition]);

  const plateLayout = getNormalizedPlateLayout();
  const plateSpec = getPlateSpec(plateLayout.format);
  const plateLegend = collectLegend(plateLayout);

  function openCellEditor(cellKey, event) {
    closeLayoutEditor();
    const cell = plateLayout.cells?.[cellKey];
    const containerRect = plateDesignerRef.current?.getBoundingClientRect();
    const cellRect = event.currentTarget.getBoundingClientRect();
    const estimatedWidth = 280;
    const left = containerRect
      ? Math.max(12, Math.min(cellRect.left - containerRect.left, containerRect.width - estimatedWidth - 12))
      : 12;
    const top = containerRect ? Math.max(12, cellRect.bottom - containerRect.top + 8) : 12;
    setLayoutEditor({
      cellKey,
      condition: '',
      color: cell?.entries?.[0]?.color || plateColorChoices[0].value,
      applyToAll: false,
      left,
      top,
    });
  }

  function finalizePlateDesigner() {
    closeLayoutEditor();
    setIsPlateDesignerOpen(false);
  }

  function renderPlateThumbnail() {
    if (plateLayout.format === 'None') {
      return (
        <div className="lab-plate-thumbnail lab-plate-thumbnail-text">
          {plateLayout.customText ? <p>{plateLayout.customText}</p> : <span>No plate layout yet.</span>}
        </div>
      );
    }
    const sizing = plateDesignerSizing[plateLayout.format] || plateDesignerSizing.None;
    const thumbnailCellSize = Math.max(12, Math.round(Math.min(sizing.cellWidth, sizing.cellHeight) / 5));
    const thumbnailRowLabelWidth = Math.max(24, Math.round(sizing.rowLabelWidth / 2));
    return (
      <div className="lab-plate-thumbnail">
        <div
          className="lab-plate-grid"
          style={{
            gridTemplateColumns: `${thumbnailRowLabelWidth}px repeat(${plateSpec.cols}, ${thumbnailCellSize}px)`,
            gridTemplateRows: `20px repeat(${plateSpec.rows}, ${thumbnailCellSize}px)`,
            gap: '2px',
          }}
        >
          <div />
          {plateSpec.colLabels.map((colLabel) => (
            <div key={`preview-col-${colLabel}`} className="lab-plate-grid-label" style={{ minWidth: thumbnailCellSize, minHeight: 20, fontSize: '0.55rem' }}>
              {colLabel}
            </div>
          ))}
          {Array.from({ length: plateSpec.rows }).map((_, rowIndex) => (
            <div key={`preview-row-${rowIndex}`} className="lab-plate-grid-row">
              <div
                className="lab-plate-grid-label lab-plate-grid-row-label"
                style={{ width: thumbnailRowLabelWidth, minWidth: thumbnailRowLabelWidth, minHeight: thumbnailCellSize, fontSize: '0.55rem' }}
              >
                {plateSpec.rowLabels[rowIndex] ?? rowIndex + 1}
              </div>
              {Array.from({ length: plateSpec.cols }).map((__, colIndex) => {
                const cellKey = getPlateCellKey(plateLayout.format, rowIndex, colIndex);
                const cell = plateLayout.cells?.[cellKey];
                const entries = Array.isArray(cell?.entries) ? cell.entries : [];
                const primaryEntry = entries[0];
                const colorChoice = plateColorChoices.find((option) => option.value === primaryEntry?.color) || plateColorChoices[0];
                const summary = entries.length > 0 ? `${entries[0].condition}${entries.length > 1 ? ` +${entries.length - 1}` : ''}` : '';
                return (
                  <div
                    key={`preview-${cellKey}`}
                    className="lab-plate-cell"
                    style={{
                      position: 'relative',
                      width: thumbnailCellSize,
                      height: thumbnailCellSize,
                      padding: 0,
                      background: entries.length > 1 ? 'transparent' : summary ? colorChoice.swatch : 'var(--color-surface)',
                      borderColor: summary ? 'rgba(30, 27, 75, 0.15)' : 'var(--color-border)',
                    }}
                    title={summary || cellKey}
                  >
                    <WellPieSlices entries={entries} size={thumbnailCellSize} />
                    <span className="sr-only">{summary || cellKey}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  }

  function printPlateLayout() {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const sizing = plateDesignerSizing[plateLayout.format] || plateDesignerSizing.None;
    const designerCellWidth = sizing.cellWidth || 40;
    const designerCellHeight = sizing.cellHeight || 40;
    const rowLabelWidth = sizing.rowLabelWidth || 44;
    const gap = sizing.gap || 8;
    let gridHtml = '';
    if (plateLayout.format === 'None') {
      gridHtml = `<div style="padding: 20px; border: 1px solid #ddd; width: 100%; min-height: 100px; white-space: pre-wrap;">${plateLayout.customText || 'No layout description.'}</div>`;
    } else {
      let colLabelsHtml = plateSpec.colLabels.map(label => `
        <div style="min-width: ${designerCellWidth}px; min-height: 28px; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; font-weight: bold; border-bottom: 1px solid #eee;">${label}</div>
      `).join('');
      let rowsHtml = Array.from({ length: plateSpec.rows }).map((_, rowIndex) => {
        let rowLabel = plateSpec.rowLabels[rowIndex] ?? rowIndex + 1;
        let cellsHtml = Array.from({ length: plateSpec.cols }).map((__, colIndex) => {
          const cellKey = getPlateCellKey(plateLayout.format, rowIndex, colIndex);
          const cell = plateLayout.cells?.[cellKey];
          const entries = Array.isArray(cell?.entries) ? cell.entries : [];
          const primaryEntry = entries[0];
          const colorChoice = plateColorChoices.find((option) => option.value === primaryEntry?.color) || plateColorChoices[0];
          const displayLabel = getPlateCellLabel(plateLayout.format, rowIndex, colIndex);
          const summary = entries.length > 0 ? `${entries[0].condition}${entries.length > 1 ? ` +${entries.length - 1}` : ''}` : '';
          return `
            <div style="width: ${designerCellWidth}px; height: ${designerCellHeight}px; font-size: ${designerCellWidth <= 60 ? '0.62rem' : '0.72rem'}; background: ${summary ? colorChoice.swatch : 'white'}; border: 1px solid rgba(0,0,0,0.1); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 2px; box-sizing: border-box;">
              <span style="font-size: ${designerCellWidth <= 60 ? '0.52rem' : '0.6rem'}; color: #666;">${displayLabel}</span>
              <span style="text-align: center; overflow: hidden; text-overflow: ellipsis; width: 100%; font-weight: bold;">${summary || ''}</span>
            </div>
          `;
        }).join('');
        return `
          <div style="display: flex; align-items: stretch; gap: ${gap}px;">
            <div style="width: ${rowLabelWidth}px; min-width: ${rowLabelWidth}px; min-height: ${designerCellHeight}px; font-size: 0.85rem; display: flex; align-items: center; justify-content: center; font-weight: bold; border-right: 1px solid #eee;">${rowLabel}</div>
            ${cellsHtml}
          </div>
        `;
      }).join('');
      gridHtml = `
        <div style="display: inline-block; border: 1px solid #eee; padding: 10px; background: white;">
          <div style="display: flex; align-items: center; gap: ${gap}px; margin-bottom: ${gap}px;">
            <div style="width: ${rowLabelWidth}px; height: 28px;"></div>
            ${colLabelsHtml}
          </div>
          <div style="display: flex; flex-direction: column; gap: ${gap}px;">
            ${rowsHtml}
          </div>
        </div>
      `;
    }
    let legendHtml = '';
    if (plateLayout.format !== 'None' && plateLegend.length > 0) {
      const legendItems = plateLegend.map(entry => `
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="display: inline-block; width: 14px; height: 14px; border-radius: 50%; background: ${plateColorChoices.find(o => o.value === entry.color)?.swatch || plateColorChoices[0].swatch}; border: 1px solid rgba(0,0,0,0.1);"></span>
          <span style="font-size: 0.9rem;">${entry.condition}</span>
        </div>
      `).join('');
      legendHtml = `
        <div style="margin-top: 32px;">
          <h2 style="font-size: 1.2rem; margin-bottom: 12px; border-bottom: 1px solid #eee; padding-bottom: 4px;">Conditions</h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px;">
            ${legendItems}
          </div>
        </div>
      `;
    }
    const html = [
      '<html>',
      '<head>',
      '  <title>BenchMind - Plate Layout</title>',
      '  <style>',
      '    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; padding: 40px; color: #1e293b; background: white; }',
      '    header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; border-bottom: 2px solid #334155; padding-bottom: 10px; }',
      '    .brand { font-weight: bold; font-size: 1.2rem; color: #0f172a; }',
      '    .date { color: #64748b; font-size: 0.9rem; }',
      '    h1 { margin: 0; font-size: 1.5rem; }',
      '    .plate-container { display: flex; justify-content: center; margin-top: 20px; }',
      '    @media print {',
      '      body { padding: 20px; }',
      '      header { margin-top: 0; }',
      '      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }',
      '    }',
      '  </style>',
      '</head>',
      '<body>',
      '  <header>',
      '    <div class="brand">BenchMind</div>',
      '    <div class="date">Printed on ' + formatDate(todayIso()) + '</div>',
      '  </header>',
      '  <div style="margin-bottom: 20px;">',
      '    <h1>' + (form.title || 'Experiment Plate Layout') + '</h1>',
      '  </div>',
      '  <div class="plate-container">',
      '    ' + gridHtml,
      '  </div>',
      '  ' + legendHtml,
      '  <script>',
      '    window.onload = () => {',
      '      setTimeout(() => {',
      '        window.print();',
      '      }, 250);',
      '    };',
      '  </script>',
      '</body>',
      '</html>'
    ].join('\n');
    printWindow.document.write(html);
    printWindow.document.close();
  }

  async function copyPlateLayout() {
    const text = exportPlateMatrix(plateLayout);
    if (window.navigator.clipboard?.writeText) {
      await window.navigator.clipboard.writeText(text);
      return;
    }
    const temp = document.createElement('textarea');
    temp.value = text;
    document.body.appendChild(temp);
    temp.select();
    document.execCommand('copy');
    document.body.removeChild(temp);
  }

  function handleSubmit(event) {
    event.preventDefault();
    onSave(form);
  }

  function renderPlateDesignerModal() {
    const sizing = plateDesignerSizing[plateLayout.format] || plateDesignerSizing.None;
    const designerCellWidth = sizing.cellWidth || 40;
    const designerCellHeight = sizing.cellHeight || 40;
    const rowLabelWidth = sizing.rowLabelWidth || 44;
    const gap = sizing.gap || 8;
    const currentEntries = layoutEditor ? (plateLayout.cells?.[layoutEditor.cellKey]?.entries ?? []) : [];
    const paletteColors = conditionPalette.length > 0 ? conditionPalette : [];
    return (
      <div className="lab-modal-backdrop" role="presentation" onClick={finalizePlateDesigner}>
        <div
          className="lab-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Plate designer"
          onClick={(event) => event.stopPropagation()}
          style={{
            width: 'min(1280px, calc(100vw - 24px))',
            height: 'calc(100vh - 24px)',
            maxHeight: 'none',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div className="lab-modal-header">
            <div>
              <h3>Plate Designer</h3>
              <p>Build the plate map, label each well, and save it back to the experiment.</p>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="toolbar-button" onClick={copyPlateLayout}>
                Copy Layout
              </button>
              <button type="button" className="toolbar-button" onClick={() => printPlateLayout()}>
                Print Layout
              </button>
              <button type="button" className="toolbar-button" onClick={finalizePlateDesigner}>
                Close
              </button>
              <button type="button" className="toolbar-button" onClick={finalizePlateDesigner}>
                Save Layout
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateRows: 'auto 1fr', gap: 16, minHeight: 0, flex: 1 }}>
            <div className="lab-plate-format-row">
              {plateFormatLabels.map((format) => (
                <button
                  key={format}
                  type="button"
                  className="toolbar-button"
                  onClick={() => setPlateFormat(format)}
                  style={{
                    borderColor: plateLayout.format === format ? 'var(--color-primary)' : 'var(--color-border)',
                    background: plateLayout.format === format ? 'var(--color-primary-light)' : 'var(--color-surface)',
                    color: 'var(--color-text)',
                  }}
                >
                  {format}
                </button>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '280px minmax(0, 1fr)', gap: 16, minHeight: 0 }}>
              <aside className="lab-plate-sidebar" style={{ display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}>
                <div className="panel" style={{ margin: 0 }}>
                  <div className="summary-label" style={{ marginBottom: 8, fontSize: '0.82rem' }}>
                    Conditions
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <label className="calc-field">
                      <span className="calc-field-label">Add condition</span>
                      <input
                        className="calc-input"
                        type="text"
                        value={paletteDraft.condition}
                        onChange={(event) => setPaletteDraft((current) => ({ ...current, condition: event.target.value }))}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            if (paletteDraft.condition.trim()) {
                              upsertConditionPalette(paletteDraft.condition, paletteDraft.color);
                              setPaletteDraft((current) => ({ ...current, condition: '' }));
                            }
                          }
                        }}
                      />
                    </label>

                    <div className="lab-color-picker" style={{ marginTop: 0 }}>
                      {plateColorChoices.map((choice) => (
                        <button
                          key={`palette-${choice.value}`}
                          type="button"
                          className="lab-color-swatch"
                          aria-label={choice.label}
                          title={choice.label}
                          onClick={() => setPaletteDraft((current) => ({ ...current, color: choice.value }))}
                          style={{
                            background: choice.swatch,
                            outline:
                              paletteDraft.color === choice.value
                                ? '2px solid var(--color-primary)'
                                : '1px solid rgba(107, 114, 128, 0.2)',
                          }}
                        />
                      ))}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="toolbar-button"
                        onClick={() => {
                          if (!paletteDraft.condition.trim()) {
                            return;
                          }
                          upsertConditionPalette(paletteDraft.condition, paletteDraft.color);
                          setPaletteDraft((current) => ({ ...current, condition: '' }));
                        }}
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                <div className="panel" style={{ margin: 0, minHeight: 0, overflow: 'auto' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {paletteColors.length > 0 ? (
                      paletteColors.map((entry) => (
                        <div
                          key={entry.id}
                          className="lab-plate-condition-pill"
                          draggable
                          onMouseDown={() => beginPaint(entry.condition, entry.color)}
                          onDragStart={(event) => {
                            beginPaint(entry.condition, entry.color);
                            event.dataTransfer.effectAllowed = 'copy';
                            event.dataTransfer.setData('text/plain', JSON.stringify(entry));
                          }}
                          onDragEnd={endPaint}
                          role="button"
                          tabIndex={0}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            padding: '8px 10px',
                            borderRadius: 999,
                            border: '1px solid rgba(15, 23, 42, 0.08)',
                            background: plateColorChoices.find((option) => option.value === entry.color)?.swatch || plateColorChoices[0].swatch,
                            color: 'var(--color-text)',
                            fontSize: '0.84rem',
                            fontWeight: 700,
                          }}
                        >
                          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.condition}</span>
                          <button
                            type="button"
                            className="lab-plate-entry-remove"
                            aria-label={`Delete ${entry.condition}`}
                            onMouseDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                              event.stopPropagation();
                              setConditionPalette((current) => current.filter((item) => item.id !== entry.id));
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))
                    ) : (
                      <p className="lab-plate-empty-entry">No saved conditions yet</p>
                    )}
                  </div>
                </div>
              </aside>

              <div
                ref={plateDesignerRef}
                className="lab-plate-grid-shell"
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: 0,
                  overflow: 'auto',
                  padding: 24,
                }}
              >
                {plateLayout.format === 'None' ? (
                  <textarea
                    className="calc-input lab-textarea"
                    rows={8}
                    placeholder="Add a custom layout description..."
                    value={plateLayout.customText}
                    onChange={(event) =>
                      updatePlateLayout({
                        ...plateLayout,
                        customText: event.target.value,
                        format: 'None',
                        cells: {},
                      })
                    }
                    style={{ minHeight: 220, width: '100%', maxWidth: 900 }}
                  />
                ) : (
                  <div
                    className="lab-plate-grid"
                    style={{
                      gridTemplateColumns: `${rowLabelWidth}px repeat(${plateSpec.cols}, ${designerCellWidth}px)`,
                      gridTemplateRows: `28px repeat(${plateSpec.rows}, ${designerCellHeight}px)`,
                      gap: `${gap}px`,
                      width: 'max-content',
                      minWidth: '100%',
                    }}
                  >
                    <div className="lab-plate-grid-corner" style={{ width: rowLabelWidth, height: 28 }} />
                    {plateSpec.colLabels.map((colLabel) => (
                      <div key={`designer-col-${colLabel}`} className="lab-plate-grid-label" style={{ minWidth: designerCellWidth, minHeight: 28, fontSize: '0.8rem' }}>
                        {colLabel}
                      </div>
                    ))}
                    {Array.from({ length: plateSpec.rows }).map((_, rowIndex) => (
                      <div key={`designer-row-${rowIndex}`} className="lab-plate-grid-row">
                        <div
                          className="lab-plate-grid-label lab-plate-grid-row-label"
                          style={{ width: rowLabelWidth, minWidth: rowLabelWidth, minHeight: designerCellHeight, fontSize: '0.85rem' }}
                        >
                          {plateSpec.rowLabels[rowIndex] ?? rowIndex + 1}
                        </div>
                        {Array.from({ length: plateSpec.cols }).map((__, colIndex) => {
                          const cellKey = getPlateCellKey(plateLayout.format, rowIndex, colIndex);
                          const cell = plateLayout.cells?.[cellKey];
                          const entries = Array.isArray(cell?.entries) ? cell.entries : [];
                          const primaryEntry = entries[0];
                          const colorChoice = plateColorChoices.find((option) => option.value === primaryEntry?.color) || plateColorChoices[0];
                          const displayLabel = getPlateCellLabel(plateLayout.format, rowIndex, colIndex);
                          const summary = entries.length > 0 ? `${entries[0].condition}${entries.length > 1 ? ` +${entries.length - 1}` : ''}` : '';

                          return (
                            <button
                              key={cellKey}
                              type="button"
                              data-plate-cell="true"
                              className="lab-plate-cell"
                              title={summary || displayLabel}
                              draggable={entries.length > 0}
                              onDragStart={(event) => {
                                if (entries.length === 0) {
                                  event.preventDefault();
                                  return;
                                }
                                setDraggingCellKey(cellKey);
                                event.dataTransfer.effectAllowed = 'copy';
                                event.dataTransfer.setData('text/plain', cellKey);
                              }}
                              onDragEnd={() => setDraggingCellKey(null)}
                              onMouseDown={() => {
                                suppressClickRef.current = false;
                              }}
                              onMouseEnter={() => handleCellPointerEnter(cellKey)}
                              onDragOver={(event) => event.preventDefault()}
                              onDrop={(event) => handleCellDrop(cellKey, event)}
                              onContextMenu={(event) => {
                                event.preventDefault();
                                clearCellEntries(cellKey);
                              }}
                              onClick={(event) => {
                                if (suppressClickRef.current) {
                                  suppressClickRef.current = false;
                                  return;
                                }
                                openCellEditor(cellKey, event);
                              }}
                              style={{
                                position: 'relative',
                                width: designerCellWidth,
                                height: designerCellHeight,
                                fontSize: designerCellWidth <= 60 ? '0.62rem' : '0.72rem',
                                background: entries.length > 1 ? 'transparent' : summary ? colorChoice.swatch : 'var(--color-surface)',
                                borderColor: summary ? 'rgba(30, 27, 75, 0.15)' : 'var(--color-border)',
                              }}
                            >
                              <WellPieSlices entries={entries} size={designerCellWidth} />
                              <span className="lab-plate-cell-label" style={{ fontSize: designerCellWidth <= 60 ? '0.52rem' : '0.6rem', position: 'relative', zIndex: 1 }}>
                                {displayLabel}
                              </span>
                              <span className="lab-plate-cell-condition" style={{ position: 'relative', zIndex: 1 }}>{summary || ''}</span>
                            </button>
                          );
                        })}
                      </div>
                    ))}

                    {layoutEditor ? (
                      <div
                        ref={editorRef}
                        className="lab-plate-popover"
                        style={{
                          left: `${layoutEditor.left}px`,
                          top: `${layoutEditor.top}px`,
                        }}
                      >
                        <div className="lab-plate-popover-title">{layoutEditor.cellKey}</div>

                        <div className="lab-plate-popover-list">
                          {currentEntries.length > 0 ? (
                            currentEntries.map((entry) => (
                              <div key={entry.id} className="lab-plate-entry-row">
                                <span
                                  className="lab-plate-legend-swatch"
                                  style={{ background: plateColorChoices.find((option) => option.value === entry.color)?.swatch || plateColorChoices[0].swatch }}
                                />
                                <span className="lab-plate-entry-text">{entry.condition}</span>
                                <button
                                  type="button"
                                  className="lab-plate-entry-remove"
                                  aria-label={`Remove ${entry.condition}`}
                                  onClick={() => removeLayoutCondition(layoutEditor.cellKey, entry.id)}
                                >
                                  ×
                                </button>
                              </div>
                            ))
                          ) : (
                            <p className="lab-plate-empty-entry">No conditions yet</p>
                          )}
                        </div>

                        <label className="calc-field">
                          <span className="calc-field-label">New condition</span>
                          <input
                            className="calc-input"
                            type="text"
                            value={layoutEditor.condition}
                            onChange={(event) => setLayoutEditor((current) => ({ ...current, condition: event.target.value }))}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                addLayoutCondition();
                              }
                            }}
                          />
                        </label>
                        <div className="lab-color-picker">
                          {plateColorChoices.map((choice) => (
                            <button
                              key={choice.value}
                              type="button"
                              className="lab-color-swatch"
                              aria-label={choice.label}
                              title={choice.label}
                              onClick={() => setLayoutEditor((current) => ({ ...current, color: choice.value }))}
                              style={{
                                background: choice.swatch,
                                outline:
                                  layoutEditor.color === choice.value
                                    ? '2px solid var(--color-primary)'
                                    : '1px solid rgba(107, 114, 128, 0.2)',
                              }}
                            />
                          ))}
                        </div>
                        <div className="lab-plate-popover-actions" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <label className="lab-checkbox" style={{ marginTop: 0 }}>
                            <input
                              type="checkbox"
                              checked={layoutEditor.applyToAll}
                              onChange={(event) => setLayoutEditor((current) => ({ ...current, applyToAll: event.target.checked }))}
                            />
                            <span>Apply to all matching</span>
                          </label>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button type="button" className="toolbar-button" onClick={addLayoutCondition}>
                              Add
                            </button>
                            <button type="button" className="toolbar-button" onClick={closeLayoutEditor}>
                              Confirm
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
            {plateLayout.format !== 'None' && plateLegend.length > 0 ? (
              <div className="lab-plate-legend">
                {plateLegend.map((entry) => (
                  <div key={entry.condition} className="lab-plate-legend-item">
                    <span className="lab-plate-legend-swatch" style={{ background: plateColorChoices.find((option) => option.value === entry.color)?.swatch || plateColorChoices[0].swatch }} />
                    <span className="lab-plate-legend-text">
                      {entry.condition} — {entry.wells.join(', ')}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="lab-modal-backdrop" role="presentation" onClick={onClose}>
      <div className="lab-modal" role="dialog" aria-modal="true" aria-label={form.id ? 'Edit experiment' : 'New experiment'} onClick={(event) => event.stopPropagation()}>
        <div className="lab-modal-header">
          <div>
            <h3>{form.id ? 'Edit Experiment' : 'New Experiment'}</h3>
            <p>Capture the setup, math, and outcome in one place.</p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>
            Close
          </button>
        </div>

        <form className="lab-form" onSubmit={handleSubmit}>
          {!form.id && experiments && experiments.length > 0 && (
            <div style={{ marginBottom: '20px', padding: '12px 16px', background: 'var(--color-primary-light)', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--color-primary)', marginBottom: '8px', display: 'block' }}>
                📋 Copy from existing experiment
              </span>
              <select
                className="calc-select"
                value={copySource}
                onChange={e => {
                  const id = e.target.value;
                  setCopySource(id);
                  if (!id) return;
                  const source = experiments.find(exp => exp.id === id);
                  if (!source) return;
                  setForm(current => ({
                    ...current,
                    project: source.project || '',
                    cellLines: Array.isArray(source.cellLines) ? source.cellLines : [],
                    cellLine: source.cellLine || '',
                    customCellLine: source.customCellLine || '',
                    passageNumber: source.passageNumber || '',
                    virusStockUsed: source.virusStockUsed || virusStockFallback,
                    experimentDesign: source.experimentDesign || '',
                    plateLayout: source.plateLayout ? normalizePlateLayout(source.plateLayout, source.experimentDesign) : createDefaultPlateLayout(),
                    mathNotes: '',
                    observations: '',
                    summary: '',
                    title: '',
                    date: todayIso(),
                    status: 'In Progress',
                  }));
                }}
              >
                <option value=''>— Start blank —</option>
                {experiments.slice().reverse().map(exp => (
                  <option key={exp.id} value={exp.id}>
                    {exp.title || 'Untitled'} · {exp.date || ''} · {exp.project || ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <label className="calc-field">
            <span className="calc-field-label">Title</span>
            <input className="calc-input" type="text" value={form.title} onChange={(event) => update('title', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Date</span>
            <input className="calc-input" type="date" value={form.date} onChange={(event) => update('date', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Project</span>
            <input
              className="calc-input"
              type="text"
              value={form.project || ''}
              onChange={(event) => update('project', event.target.value)}
              placeholder="e.g. STXBP1 CRISPRa, AAV titration"
            />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Status</span>
            <select className="calc-select" value={form.status} onChange={(event) => update('status', event.target.value)}>
              {experimentStatuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>

          <div className="calc-field">
            <span className="calc-field-label">Cell lines</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '8px', border: '1px solid var(--color-border)', borderRadius: '6px', background: 'var(--color-surface)', maxHeight: '160px', overflowY: 'auto' }}>
              {cultureOptions.length === 0 ? (
                <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>No cultures in tracker yet</span>
              ) : (
                cultureOptions.map(name => (
                  <div key={name} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={form.cellLines?.includes(name) ?? false}
                      onChange={e => {
                        const current = form.cellLines ?? [];
                        const next = e.target.checked
                          ? [...current, name]
                          : current.filter(n => n !== name);
                        update('cellLines', next);
                      }}
                    />
                    {name}
                  </div>
                ))
              )}
              {/* New "Other/Not applicable" with slide-in input */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={form.cellLines?.includes(cellLineFallback) ?? false}
                    onChange={e => {
                      const current = form.cellLines ?? [];
                      const next = e.target.checked
                        ? [...current, cellLineFallback]
                        : current.filter(n => n !== cellLineFallback);
                      update('cellLines', next);
                    }}
                  />
                  {cellLineFallback}
                </div>
                {form.cellLines?.includes(cellLineFallback) && (
                  <input
                    className="calc-input"
                    type="text"
                    placeholder="Type cell line name..."
                    style={{ fontSize: '0.82rem', padding: '4px 8px', marginLeft: '24px' }}
                    value={form.customCellLine ?? ''}
                    onChange={e => update('customCellLine', e.target.value)}
                  />
                )}
              </div>
            </div>
          </div>

          <label className="calc-field">
            <span className="calc-field-label">Passage number</span>
            <input className="calc-input" type="number" min="0" step="1" value={form.passageNumber} onChange={(event) => update('passageNumber', event.target.value)} />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Virus stock used</span>
            <select className="calc-select" value={form.virusStockUsed} onChange={(event) => update('virusStockUsed', event.target.value)}>
              <option value={virusStockFallback}>{virusStockFallback}</option>
              {stockOptions.map((stock) => (
                <option key={stock} value={stock}>
                  {stock}
                </option>
              ))}
            </select>
          </label>

          <div className="calc-field calc-field-full">
            <span className="calc-field-label">Plate Layout Designer</span>
            <div className="lab-plate-designer">
              <div className="lab-plate-format-row">
                {plateFormatLabels.map((format) => (
                  <button
                    key={format}
                    type="button"
                    className="toolbar-button"
                    onClick={() => setPlateFormat(format)}
                    style={{
                      borderColor: plateLayout.format === format ? 'var(--color-primary)' : 'var(--color-border)',
                      background: plateLayout.format === format ? 'var(--color-primary-light)' : 'var(--color-surface)',
                      color: 'var(--color-text)',
                    }}
                  >
                    {format}
                  </button>
                ))}
                <button type="button" className="toolbar-button" onClick={() => setIsPlateDesignerOpen(true)}>
                  Open Plate Designer
                </button>
              </div>

              {renderPlateThumbnail()}
            </div>
          </div>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Math notes</span>
            <textarea className="calc-input lab-textarea" rows={4} value={form.mathNotes} onChange={(event) => update('mathNotes', event.target.value)} />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Observations</span>
            <textarea className="calc-input lab-textarea" rows={4} value={form.observations} onChange={(event) => update('observations', event.target.value)} />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Summary</span>
            <input className="calc-input" type="text" value={form.summary} onChange={(event) => update('summary', event.target.value)} />
          </label>

          <div className="lab-modal-actions">
            <button type="button" className="toolbar-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="toolbar-button">
              Save
            </button>
          </div>
        </form>
        {isPlateDesignerOpen ? renderPlateDesignerModal() : null}
      </div>
    </div>
  );
}

export default function ExperimentNotebook() {
  const [experiments, setExperiments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [modalState, setModalState] = useState(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState(null);
  const { googleToken, user } = useAuth(); // added user from auth context
  const [folderPickerOpen, setFolderPickerOpen] = useState(false);
  const [selectedExperiment, setSelectedExperiment] = useState(null);
  const [savingToDrive, setSavingToDrive] = useState(false);
  const [driveMessage, setDriveMessage] = useState('');
  const cultureOptions = useMemo(() => loadCultureOptions(), [experiments.length]);
  const culturePassages = useMemo(() => loadCulturePassages(), [experiments.length]);
  const stockOptions = useMemo(() => loadStockOptions(), [experiments.length]);

  // Define localStorage key for Drive sheet mapping
  const DRIVE_SHEETS_KEY = 'benchmind_drive_sheets';

  // Backup: save to localStorage whenever experiments change
  useEffect(() => {
    if (experiments.length > 0) {
      saveExperiments(experiments);
    }
  }, [experiments]);

  // Helper to migrate localStorage to Supabase
  async function migrateLocalToSupabase() {
    try {
      const local = loadJson(STORAGE_KEY, []);
      if (local.length === 0) return;

      // Fetch existing ids from Supabase
      const { data: existing, error } = await supabase
        .from('experiments')
        .select('id');

      if (error) {
        console.error('Migration: failed to fetch existing ids', error);
        return;
      }

      const existingIds = new Set(existing?.map(e => e.id) || []);
      const toInsert = local
        .filter(e => !existingIds.has(e.id))
        .map(e => {
          const snake = toSnakeCase(e);
          return {
            ...snake,
            user_id: user.id,
            passage_number: e.passageNumber ? parseInt(e.passageNumber) || null : null,
          };
        });

      if (toInsert.length > 0) {
        const { error: insertError } = await supabase
          .from('experiments')
          .insert(toInsert);
        if (insertError) {
          console.error('Migration: insert failed', insertError);
        } else {
          console.log(`Migrated ${toInsert.length} experiments to Supabase.`);
        }
      }
    } catch (err) {
      console.error('Migration error:', err);
    }
  }

  // Fetch experiments from Supabase
  async function fetchExperiments() {
    try {
      const { data, error } = await supabase
        .from('experiments')
        .select('*')
        .order('date', { ascending: false });

      if (error) {
        console.error('Supabase fetch error:', error);
        // fallback: try loading from localStorage
        const local = loadJson(STORAGE_KEY, []);
        if (local.length > 0) {
          setExperiments(local.map(exp => ({
            ...exp,
            plateLayout: normalizePlateLayout(exp.plateLayout, exp.experimentDesign),
          })));
        }
        return;
      }

      // Convert snake_case to camelCase and normalize plateLayout
      const mapped = data.map(row => {
        const camel = toCamelCase(row);
        return {
          ...camel,
          plateLayout: normalizePlateLayout(camel.plateLayout, camel.experimentDesign),
        };
      });
      setExperiments(mapped);
    } catch (err) {
      console.error('Error fetching experiments:', err);
      // fallback to localStorage
      const local = loadJson(STORAGE_KEY, []);
      if (local.length > 0) {
        setExperiments(local.map(exp => ({
          ...exp,
          plateLayout: normalizePlateLayout(exp.plateLayout, exp.experimentDesign),
        })));
      }
    }
  }

  // On mount: fetch experiments (no auth needed, falls back to localStorage)
  useEffect(() => {
    const fetchData = async () => {
      await fetchExperiments();
      setLoading(false);
    };
    fetchData();
  }, []);

  // Migration: runs only when user is available (auth ready)
  // REPLACED with new useEffect as requested
  useEffect(() => {
    if (!user) return
    const migrate = async () => {
      const local = JSON.parse(localStorage.getItem('benchmind_experiments') || '[]')
      if (local.length === 0) return
      const { data: existing } = await supabase.from('experiments').select('id')
      const existingIds = new Set(existing?.map(e => e.id) || [])
      const toInsert = local
        .filter(e => !existingIds.has(e.id))
        .map(e => ({
          id: e.id,
          user_id: user.id,
          title: e.title,
          project: e.project || null,
          date: e.date || null,
          status: e.status || 'In Progress',
          cell_lines: e.cellLines || null,
          tags: Array.isArray(e.tags) ? e.tags : [],
          virus_stock_used: e.virusStockUsed || null,
          passage_number: e.passageNumber ? parseInt(e.passageNumber) || null : null,
          plate_layout: e.plateLayout || null,
          custom_text: e.customText || null,
          experiment_design: e.experimentDesign || null,
          math_notes: e.mathNotes || null,
          observations: e.observations || null,
          summary: e.summary || null,
        }))
      if (toInsert.length > 0) {
        const { error } = await supabase.from('experiments').insert(toInsert)
        if (error) console.error('Migration error:', error)
        else console.log('Migration succeeded:', toInsert.length, 'rows inserted')
      }
    }
    migrate()
  }, [user])

  const sortedExperiments = useMemo(() => {
    return [...experiments].sort((a, b) => {
      const dateDiff = (parseDate(b.date)?.getTime() ?? 0) - (parseDate(a.date)?.getTime() ?? 0);
      if (dateDiff !== 0) {
        return dateDiff;
      }
      return 0;
    });
  }, [experiments]);

  const projectOptions = useMemo(() => {
    return [...new Set(experiments.map((experiment) => String(experiment.project || '').trim()).filter(Boolean))].sort(
      (left, right) => left.localeCompare(right),
    );
  }, [experiments]);

  const filteredExperiments = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sortedExperiments.filter((experiment) => {
      const matchesProject =
        projectFilter === 'all' || String(experiment.project || '').trim() === projectFilter;
      if (!matchesProject) {
        return false;
      }
      if (!query) {
        return true;
      }
      return [experiment.title, experiment.cellLine, experiment.status].some((field) =>
        String(field).toLowerCase().includes(query),
      );
    });
  }, [projectFilter, search, sortedExperiments]);

  const handleSaveToDrive = async (folder) => {
    if (!selectedExperiment || !googleToken) return;
    setSavingToDrive(true);
    setFolderPickerOpen(false);
    try {
      const sheetMap = JSON.parse(localStorage.getItem(DRIVE_SHEETS_KEY) || '{}');
      const existingSheetId = sheetMap[selectedExperiment.id];

      const plateLayout = selectedExperiment.plateLayout
        ? normalizePlateLayout(selectedExperiment.plateLayout, selectedExperiment.experimentDesign)
        : createDefaultPlateLayout();

      const metaRows = [
        ['Experiment Name', selectedExperiment.title || ''],
        ['Date', selectedExperiment.date || ''],
        ['Status', selectedExperiment.status || ''],
        ['Math Notes', selectedExperiment.mathNotes || ''],
        ['Observations', selectedExperiment.observations || ''],
        ['Summary', selectedExperiment.summary || ''],
      ];

      let spreadsheetId = existingSheetId;

      if (!existingSheetId) {
        const result = await createSpreadsheet(googleToken, selectedExperiment.title || selectedExperiment.name, folder.id);
        spreadsheetId = result.spreadsheetId;
        sheetMap[selectedExperiment.id] = spreadsheetId;
        localStorage.setItem(DRIVE_SHEETS_KEY, JSON.stringify(sheetMap));
      }

      await writeSheetData(googleToken, spreadsheetId, 'Experiment', ['Field', 'Value'], metaRows);

      // Build plate grid as 2D array for a separate sheet
      if (plateLayout.format !== 'None') {
        const spec = plateFormats[plateLayout.format];
        if (spec && !spec.custom) {
          const plateGrid = [['', ...spec.colLabels]];
          for (let r = 0; r < spec.rows; r++) {
            const row = [spec.rowLabels[r] ?? String(r + 1)];
            for (let c = 0; c < spec.cols; c++) {
              const cellKey = getPlateCellKey(plateLayout.format, r, c);
              const entries = plateLayout.cells?.[cellKey]?.entries ?? [];
              row.push(entries.map(e => e.condition).filter(Boolean).join(', '));
            }
            plateGrid.push(row);
          }
          await addSheetAndWrite(googleToken, spreadsheetId, 'Plate Map', plateGrid);
        }
      } else if (plateLayout.customText) {
        await addSheetAndWrite(googleToken, spreadsheetId, 'Plate Map', [[plateLayout.customText]]);
      }

      setDriveMessage('✅ Saved to Drive!');
      setTimeout(() => setDriveMessage(''), 3000);
    } catch (err) {
      setDriveMessage('❌ Error saving to Drive');
      setTimeout(() => setDriveMessage(''), 3000);
    }
    setSavingToDrive(false);
  };

  async function handleSave(form) {
    const plateLayout = normalizePlateLayout(form.plateLayout, form.experimentDesign);

    // Handle custom cell line: replace "Other/Not applicable" with the typed name
    let finalCellLines = form.cellLines ?? [];
    let finalCellLineDisplay = '';
    if (finalCellLines.includes(cellLineFallback) && form.customCellLine?.trim()) {
      finalCellLines = finalCellLines.filter(n => n !== cellLineFallback);
      finalCellLines.push(form.customCellLine.trim());
      finalCellLineDisplay = form.customCellLine.trim();
    } else if (finalCellLines.includes(cellLineFallback)) {
      finalCellLineDisplay = cellLineFallback;
    } else {
      finalCellLineDisplay = finalCellLines.join(', ');
    }

    const next = {
      id: form.id || makeId(),
      title: form.title.trim(),
      project: String(form.project || '').trim(),
      date: form.date || todayIso(),
      status: form.status,
      cellLines: finalCellLines,
      customCellLine: form.customCellLine || '',
      cellLine: finalCellLineDisplay || cellLineFallback,
      passageNumber: form.passageNumber === '' ? '' : Number(form.passageNumber),
      virusStockUsed: form.virusStockUsed,
      plateLayout,
      experimentDesign: plateLayout.format === 'None' ? plateLayout.customText : '',
      mathNotes: form.mathNotes,
      observations: form.observations,
      summary: form.summary,
    };

    try {
      // Prepare snake_case object for Supabase
      const dbObj = toSnakeCase(next);

      if (form.id) {
        // Update
        const { error } = await supabase
          .from('experiments')
          .update(dbObj)
          .eq('id', form.id);
        if (error) throw error;
      } else {
        // Insert
        const { error } = await supabase
          .from('experiments')
          .insert([{ ...dbObj, user_id: user?.id }]);
        if (error) throw error;
      }

      // Update local state
      setExperiments((current) => {
        const index = current.findIndex((experiment) => experiment.id === next.id);
        if (index === -1) {
          return [next, ...current];
        }
        const updated = [...current];
        updated[index] = next;
        return updated;
      });
      setModalState(null);
    } catch (err) {
      console.error('Failed to save to Supabase:', err);
      // Fallback: save to localStorage only
      setExperiments((current) => {
        const index = current.findIndex((experiment) => experiment.id === next.id);
        if (index === -1) {
          return [next, ...current];
        }
        const updated = [...current];
        updated[index] = next;
        return updated;
      });
      setModalState(null);
      // Optionally alert user
    }
  }

  // Delete function (not exposed in UI, but available if needed)
  async function handleDeleteExperiment(id) {
    try {
      const { error } = await supabase
        .from('experiments')
        .delete()
        .eq('id', id);
      if (error) throw error;
      setExperiments(current => current.filter(exp => exp.id !== id));
    } catch (err) {
      console.error('Failed to delete from Supabase:', err);
      // Fallback: remove from state anyway
      setExperiments(current => current.filter(exp => exp.id !== id));
    }
  }

  function handleExportCsv() {
    const csv = exportCsv(sortedExperiments);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'benchmind_experiments.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyAll() {
    const text = exportTsv(sortedExperiments);
    await window.navigator.clipboard?.writeText(text);
  }

  if (loading) {
    return <div className="lab-section-panel">Loading experiments...</div>;
  }

  return (
    <section className="lab-section-panel" aria-label="Experiment notebook">
      <div className="workspace-intro">
        <h2>Experiment Notebook</h2>
        <p>Keep the setup, math, and outcome of each experiment in one searchable log.</p>
      </div>

      <div className="lab-toolbar">
        <div className="lab-toolbar-actions">
          <button type="button" className="toolbar-button" onClick={() => setModalState({ mode: 'create' })}>
            New Experiment
          </button>
          <button type="button" className="toolbar-button" onClick={handleExportCsv}>
            Export CSV
          </button>
          <button type="button" className="toolbar-button" onClick={handleCopyAll}>
            Copy All
          </button>
        </div>
        <label className="lab-search">
          <span className="sr-only">Search experiments</span>
          <input
            className="calc-input"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by title, cell line, or status"
          />
        </label>
        <label className="calc-field" style={{ minWidth: '220px' }}>
          <span className="sr-only">Filter by project</span>
          <select className="calc-select" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
            <option value="all">All projects</option>
            {projectOptions.map((project) => (
              <option key={project} value={project}>
                {project}
              </option>
            ))}
          </select>
        </label>
      </div>

      {filteredExperiments.length === 0 ? (
        <div className="panel">
          <p className="panel-copy">No experiments logged yet — start your first entry</p>
        </div>
      ) : (
        <div className="experiment-list">
          {filteredExperiments.map((experiment) => (
            <details key={experiment.id} className="experiment-card">
              <summary className="experiment-card-summary">
                <div className="experiment-card-topline">
                  <div>
                    <h3>{experiment.title || 'Untitled experiment'}</h3>
                    <div className="experiment-meta">
                      <span className="experiment-meta-chip">{formatDate(experiment.date)}</span>
                      <span className={statusLabelClass(experiment.status)}>{experiment.status}</span>
                      {experiment.project ? (
                        <span
                          className="experiment-meta-chip"
                          style={{
                            background: 'var(--color-primary-light)',
                            color: 'var(--color-primary)',
                            borderColor: 'rgba(124, 58, 237, 0.18)',
                          }}
                        >
                          {experiment.project}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="experiment-meta-right">
                    {Array.isArray(experiment.cellLines) && experiment.cellLines.length > 0
                      ? experiment.cellLines.map(cl => <span key={cl} className="experiment-meta-chip">{cl}</span>)
                      : <span className="experiment-meta-chip">{experiment.cellLine || cellLineFallback}</span>
                    }
                    <span className="experiment-meta-chip">{experiment.summary || 'No summary yet'}</span>
                  </div>
                </div>
              </summary>

              <div className="experiment-card-body">
                <div className="experiment-details-grid">
                  <div className="experiment-detail-block">
                    <span className="summary-label">Passage number</span>
                    <strong>{experiment.passageNumber === '' ? '--' : experiment.passageNumber}</strong>
                  </div>
                  <div className="experiment-detail-block">
                    <span className="summary-label">Virus stock used</span>
                    <strong>{experiment.virusStockUsed}</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button type="button" className="toolbar-button" onClick={() => setModalState({ mode: 'edit', experiment })}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="toolbar-button"
                    style={
                      confirmingDeleteId === experiment.id
                        ? { background: '#dc2626', color: '#fff', border: '1px solid #dc2626' }
                        : { color: '#dc2626', border: '1px solid #dc2626' }
                    }
                    onClick={async () => {
                      if (confirmingDeleteId === experiment.id) {
                        try {
                          const { error } = await supabase
                            .from('experiments')
                            .delete()
                            .eq('id', experiment.id);
                          if (error) throw error;

                          setExperiments((current) => current.filter((exp) => exp.id !== experiment.id));

                          // Also update localStorage directly
                          const local = loadJson(STORAGE_KEY, []);
                          const filtered = local.filter((exp) => exp.id !== experiment.id);
                          saveExperiments(filtered);

                          setConfirmingDeleteId(null);
                        } catch (err) {
                          console.error('Failed to delete experiment:', err);
                        }
                      } else {
                        setConfirmingDeleteId(experiment.id);
                      }
                    }}
                    onBlur={() => {
                      setTimeout(() => {
                        setConfirmingDeleteId((currentId) => {
                          if (currentId === experiment.id) {
                            return null;
                          }
                          return currentId;
                        });
                      }, 150);
                    }}
                  >
                    {confirmingDeleteId === experiment.id ? 'Confirm?' : 'Delete'}
                  </button>
                </div>

                <div className="experiment-text-block">
                  <span className="summary-label">Experiment design</span>
                  <p>{experiment.experimentDesign || 'No design notes yet.'}</p>
                </div>

                <div className="experiment-text-block">
                  <span className="summary-label">Math notes</span>
                  <p>{experiment.mathNotes || 'No math notes yet.'}</p>
                </div>

                <div className="experiment-text-block">
                  <span className="summary-label">Observations</span>
                  <p>{experiment.observations || 'No observations yet.'}</p>
                </div>

                <div className="experiment-text-block">
                  <span className="summary-label">Summary</span>
                  <p>{experiment.summary || 'No summary yet.'}</p>
                </div>

                {googleToken && (() => {
                  const sheetMap = JSON.parse(localStorage.getItem('benchmind_drive_sheets') || '{}');
                  const linkedId = sheetMap[experiment.id];
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                      <button
                        onClick={() => { setSelectedExperiment(experiment); setFolderPickerOpen(true); }}
                        disabled={savingToDrive}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-md transition disabled:opacity-50"
                      >
                        📊 {linkedId ? 'Update in Drive' : 'Save to Drive'}
                      </button>
                      {linkedId && (
                        <a
                          href={`https://docs.google.com/spreadsheets/d/${linkedId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontSize: '0.8rem', color: 'var(--color-primary)' }}
                        >
                          📄 Open Sheet
                        </a>
                      )}
                    </div>
                  );
                })()}
              </div>
            </details>
          ))}
        </div>
      )}

      {modalState ? (
        <ExperimentModal
          initialValue={
            modalState?.mode === 'edit' && modalState.experiment
              ? modalState.experiment
              : {
                title: '',
                project: '',
                date: todayIso(),
                status: 'In Progress',
                cellLines: [],
                customCellLine: '',
                passageNumber: '',
                virusStockUsed: virusStockFallback,
                experimentDesign: '',
                plateLayout: createDefaultPlateLayout(),
                mathNotes: '',
                observations: '',
                summary: '',
              }
          }
          onClose={() => setModalState(null)}
          onSave={handleSave}
          cultureOptions={cultureOptions}
          stockOptions={stockOptions}
          culturePassages={culturePassages}
          experiments={experiments}
        />
      ) : null}

      {driveMessage && <div className="fixed bottom-4 right-4 bg-gray-800 text-white px-4 py-2 rounded-lg shadow-lg z-50">{driveMessage}</div>}
      <DriveFolderPicker
        isOpen={folderPickerOpen}
        onClose={() => setFolderPickerOpen(false)}
        onSelect={handleSaveToDrive}
        accessToken={googleToken}
        title="Choose folder for experiment"
      />
    </section>
  );
}