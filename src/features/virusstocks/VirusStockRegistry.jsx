import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LastUpdatedLabel from '../../components/shared/LastUpdatedLabel';

const virusTypes = ['AAV', 'Lentivirus', 'Retrovirus', 'Adenovirus', 'Other'];
const titerUnits = ['gc/mL', 'TU/mL', 'IU/mL', 'PFU/mL', 'vg/mL'];
const statuses = ['Active', 'Low', 'Depleted', 'Quarantine'];

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `stock_${Date.now()}_${Math.random().toString(16).slice(2)}`;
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

function daysBetween(start, end) {
  const startDate = parseDate(start);
  const endDate = parseDate(end);
  if (!startDate || !endDate) {
    return null;
  }

  return Math.max(0, Math.floor((endDate.getTime() - startDate.getTime()) / 86400000));
}

function parseNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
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

function normalizeUsageHistory(history) {
  if (!Array.isArray(history)) {
    return [];
  }

  return history
    .map((entry) => ({
      dateUsed: entry.dateUsed || todayIso(),
      usedUl: parseNumber(entry.usedUl, 0),
      remainingAfter: parseNumber(entry.remainingAfter, 0),
    }))
    .sort((a, b) => parseDate(b.dateUsed) - parseDate(a.dateUsed));
}

function createStock(input = {}) {
  return {
    id: input.id || makeId(),
    name: (input.name || '').trim(),
    virusType: input.virusType || 'AAV',
    serotype: (input.serotype || '').trim(),
    titerValue: parseNumber(input.titerValue, 0),
    titerUnit: input.titerUnit || 'gc/mL',
    volumeRemaining: parseNumber(input.volumeRemaining, 0),
    dateProduced: input.dateProduced || todayIso(),
    producedBy: (input.producedBy || '').trim(),
    storageLocation: (input.storageLocation || '').trim(),
    lotNumber: (input.lotNumber || '').trim(),
    notes: input.notes || '',
    status: input.status || 'Active',
    usageHistory: normalizeUsageHistory(input.usageHistory),
  };
}

function emptyStockForm() {
  return {
    name: '',
    virusType: 'AAV',
    serotype: '',
    titerValue: '',
    titerUnit: 'gc/mL',
    volumeRemaining: '',
    dateProduced: todayIso(),
    producedBy: '',
    storageLocation: '',
    lotNumber: '',
    notes: '',
    status: 'Active',
  };
}

function emptyUseForm() {
  return {
    dateUsed: todayIso(),
    usedUl: '',
  };
}

function stockRecord(stock, userId) {
  return {
    user_id: userId,
    id: stock.id,
    name: stock.name,
    virus_type: stock.virusType,
    serotype: stock.serotype,
    titer: stock.titerValue,
    titer_unit: stock.titerUnit,
    volume_ul: stock.volumeRemaining,
    storage_location: stock.storageLocation,
    date_made: stock.dateProduced || null,
    produced_by: stock.producedBy,
    lot_number: stock.lotNumber,
    notes: stock.notes,
    status: stock.status,
  };
}

function stockTone(stock) {
  if (stock.status === 'Quarantine') {
    return 'orange';
  }

  if (stock.status === 'Depleted' || stock.volumeRemaining < 10) {
    return 'red';
  }

  if (stock.status === 'Low' || (stock.volumeRemaining >= 10 && stock.volumeRemaining <= 50)) {
    return 'yellow';
  }

  if (stock.status === 'Active' && stock.volumeRemaining > 50) {
    return 'green';
  }

  return 'neutral';
}

function statusTone(status) {
  if (status === 'Quarantine') {
    return 'orange';
  }

  if (status === 'Depleted') {
    return 'red';
  }

  if (status === 'Low') {
    return 'yellow';
  }

  return 'green';
}

function exportCsv(rows) {
  const headers = [
    'id',
    'name',
    'virus type',
    'serotype/pseudotype',
    'titer value',
    'titer unit',
    'volume remaining (uL)',
    'date produced',
    'produced by',
    'storage location',
    'lot number',
    'status',
    'notes',
    'usage history',
  ];

  const escapeCell = (value) => {
    const text = String(value ?? '');
    if (/[",\n]/.test(text)) {
      return `"${text.replaceAll('"', '""')}"`;
    }
    return text;
  };

  const lines = [headers.join(',')];
  rows.forEach((stock) => {
    const history = stock.usageHistory
      .map((entry) => `${entry.dateUsed}: ${entry.usedUl} uL -> ${entry.remainingAfter} uL`)
      .join('; ');

    lines.push(
      [
        escapeCell(stock.id),
        escapeCell(stock.name),
        escapeCell(stock.virusType),
        escapeCell(stock.serotype),
        escapeCell(stock.titerValue),
        escapeCell(stock.titerUnit),
        escapeCell(stock.volumeRemaining),
        escapeCell(stock.dateProduced),
        escapeCell(stock.producedBy),
        escapeCell(stock.storageLocation),
        escapeCell(stock.lotNumber),
        escapeCell(stock.status),
        escapeCell(stock.notes),
        escapeCell(history),
      ].join(','),
    );
  });

  return lines.join('\n');
}

function exportTsv(rows) {
  const headers = [
    'id',
    'name',
    'virus type',
    'serotype/pseudotype',
    'titer value',
    'titer unit',
    'volume remaining (uL)',
    'date produced',
    'produced by',
    'storage location',
    'lot number',
    'status',
    'notes',
    'usage history',
  ];

  const lines = [headers.join('\t')];
  rows.forEach((stock) => {
    const history = stock.usageHistory
      .map((entry) => `${entry.dateUsed}: ${entry.usedUl} uL -> ${entry.remainingAfter} uL`)
      .join('; ');

    lines.push(
      [
        stock.id,
        stock.name,
        stock.virusType,
        stock.serotype,
        stock.titerValue,
        stock.titerUnit,
        stock.volumeRemaining,
        stock.dateProduced,
        stock.producedBy,
        stock.storageLocation,
        stock.lotNumber,
        stock.status,
        stock.notes,
        history,
      ].join('\t'),
    );
  });

  return lines.join('\n');
}

function StockModal({ title, initialValue, onClose, onSave }) {
  const [form, setForm] = useState(initialValue);

  useEffect(() => {
    setForm(initialValue);
  }, [initialValue]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    onSave(form);
  }

  return (
    <div className="stock-modal-backdrop" role="presentation" onClick={onClose}>
      <div className="stock-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <div className="stock-modal-header">
          <div>
            <h3>{title}</h3>
            <p>Track virus stocks and remaining volume in one place.</p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>
            Close
          </button>
        </div>

        <form className="stock-form" onSubmit={handleSubmit}>
          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Name</span>
            <input className="calc-input" type="text" value={form.name} onChange={(event) => update('name', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Virus type</span>
            <select className="calc-select" value={form.virusType} onChange={(event) => update('virusType', event.target.value)}>
              {virusTypes.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Serotype / pseudotype</span>
            <input className="calc-input" type="text" value={form.serotype} onChange={(event) => update('serotype', event.target.value)} />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Titer value</span>
            <input className="calc-input" type="number" min="0" step="any" value={form.titerValue} onChange={(event) => update('titerValue', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Titer unit</span>
            <select className="calc-select" value={form.titerUnit} onChange={(event) => update('titerUnit', event.target.value)}>
              {titerUnits.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Volume remaining (µL)</span>
            <input className="calc-input" type="number" min="0" step="any" value={form.volumeRemaining} onChange={(event) => update('volumeRemaining', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Date produced</span>
            <input className="calc-input" type="date" value={form.dateProduced} onChange={(event) => update('dateProduced', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Produced by</span>
            <input className="calc-input" type="text" value={form.producedBy} onChange={(event) => update('producedBy', event.target.value)} />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Storage location</span>
            <input className="calc-input" type="text" value={form.storageLocation} onChange={(event) => update('storageLocation', event.target.value)} />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Lot number</span>
            <input className="calc-input" type="text" value={form.lotNumber} onChange={(event) => update('lotNumber', event.target.value)} />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Notes</span>
            <textarea className="calc-input stock-textarea" value={form.notes} onChange={(event) => update('notes', event.target.value)} rows={3} />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Status</span>
            <select className="calc-select" value={form.status} onChange={(event) => update('status', event.target.value)}>
              {statuses.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <div className="stock-modal-actions">
            <button type="button" className="toolbar-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="toolbar-button">
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function UseModal({ stock, onClose, onSave }) {
  const [dateUsed, setDateUsed] = useState(todayIso());
  const [usedUl, setUsedUl] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    const amount = Number(usedUl);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid amount used.');
      return;
    }

    if (amount > stock.volumeRemaining) {
      setError('Used volume cannot exceed what remains.');
      return;
    }

    onSave({
      dateUsed,
      usedUl: amount,
    });
  }

  return (
    <div className="stock-modal-backdrop" role="presentation" onClick={onClose}>
      <div className="stock-modal stock-modal-narrow" role="dialog" aria-modal="true" aria-label={`Log use for ${stock.name}`} onClick={(event) => event.stopPropagation()}>
        <div className="stock-modal-header">
          <div>
            <h3>Log Use</h3>
            <p>{stock.name}</p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>
            Close
          </button>
        </div>

        <form className="stock-form" onSubmit={handleSubmit}>
          <label className="calc-field">
            <span className="calc-field-label">Date used</span>
            <input className="calc-input" type="date" value={dateUsed} onChange={(event) => setDateUsed(event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Used (µL)</span>
            <input className="calc-input" type="number" min="0" step="any" value={usedUl} onChange={(event) => setUsedUl(event.target.value)} required />
          </label>

          <p className="result-detail">{error || `Remaining before use: ${formatNumber(stock.volumeRemaining)} µL`}</p>

          <div className="stock-modal-actions">
            <button type="button" className="toolbar-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="toolbar-button">
              Log Use
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function VirusStockRegistry() {
  const { user } = useAuth();
  const [stocks, setStocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeModal, setActiveModal] = useState(null);
  const [editingStockId, setEditingStockId] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  useEffect(() => {
    async function fetchStocks() {
      setLoading(true);
      const { data, error } = await supabase
        .from('virus_stocks')
        .select('*, virus_stock_usage(*)')
        .order('created_at', { ascending: false });
      if (!error && data) {
        setStocks(data.map((row) => createStock({
          id: row.id,
          name: row.name,
          virusType: row.virus_type,
          serotype: row.serotype || '',
          titerValue: row.titer,
          titerUnit: row.titer_unit || 'gc/mL',
          volumeRemaining: row.volume_ul,
          dateProduced: row.date_made,
          producedBy: row.produced_by || '',
          storageLocation: row.storage_location || '',
          lotNumber: row.lot_number || '',
          notes: row.notes || '',
          status: row.status || 'Active',
          usageHistory: Array.isArray(row.virus_stock_usage)
            ? row.virus_stock_usage.map((u) => ({
                dateUsed: u.used_at ? u.used_at.slice(0, 10) : todayIso(),
                usedUl: u.volume_used_ul,
                remainingAfter: u.remaining_after ?? 0,
              }))
            : [],
        })));
        setLastUpdatedAt(new Date());
      } else {
        setLastUpdatedAt(null);
      }
      setLoading(false);
    }
    fetchStocks();
  }, []);

  const filteredStocks = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return stocks;
    }

    return stocks.filter((stock) =>
      [stock.name, stock.virusType, stock.status].some((field) =>
        String(field).toLowerCase().includes(query),
      ),
    );
  }, [search, stocks]);

  function openAddModal() {
    setEditingStockId(null);
    setActiveModal({ mode: 'add', initialValue: emptyStockForm() });
  }

  function openEditModal(stock) {
    setEditingStockId(stock.id);
    setActiveModal({
      mode: 'edit',
      initialValue: {
        name: stock.name,
        virusType: stock.virusType,
        serotype: stock.serotype,
        titerValue: String(stock.titerValue),
        titerUnit: stock.titerUnit,
        volumeRemaining: String(stock.volumeRemaining),
        dateProduced: stock.dateProduced,
        producedBy: stock.producedBy,
        storageLocation: stock.storageLocation,
        lotNumber: stock.lotNumber,
        notes: stock.notes,
        status: stock.status,
      },
    });
  }

  function openLogUseModal(stock) {
    setEditingStockId(stock.id);
    setActiveModal({ mode: 'log', stock, initialValue: emptyUseForm() });
  }

  function closeModal() {
    setActiveModal(null);
    setEditingStockId(null);
  }

  async function handleSaveStock(form) {
    const next = createStock(form);
    if (activeModal?.mode === 'add') {
      const { data, error } = await supabase
        .from('virus_stocks')
        .insert([stockRecord(next, user?.id)])
        .select()
        .single();
      if (!error && data) {
        setStocks((current) => [{ ...next, id: data.id, usageHistory: [] }, ...current]);
      }
    } else {
      const { error } = await supabase
        .from('virus_stocks')
        .update(stockRecord(next, user?.id))
        .eq('id', editingStockId);
      if (!error) {
        setStocks((current) => current.map((stock) =>
          stock.id === editingStockId
            ? { ...stock, ...next, id: stock.id, usageHistory: stock.usageHistory }
            : stock
        ));
      }
    }
    closeModal();
  }

  async function handleLogUse(form) {
    const stock = stocks.find((s) => s.id === editingStockId);
    if (!stock) return;
    const used = parseNumber(form.usedUl, 0);
    const remainingAfter = stock.volumeRemaining - used;

    const { error: usageError } = await supabase
      .from('virus_stock_usage')
      .insert([{
        stock_id: editingStockId,
        volume_used_ul: used,
        remaining_after: remainingAfter,
        notes: '',
        user_id: user?.id,
      }]);

    const { error: updateError } = await supabase
      .from('virus_stocks')
      .update({ volume_ul: remainingAfter })
      .eq('id', editingStockId);

    if (!usageError && !updateError) {
      setStocks((current) => current.map((s) => {
        if (s.id !== editingStockId) return s;
        return {
          ...s,
          volumeRemaining: remainingAfter,
          usageHistory: [
            { dateUsed: form.dateUsed || todayIso(), usedUl: used, remainingAfter },
            ...s.usageHistory,
          ],
        };
      }));
    }
    closeModal();
  }

  async function deleteStock(id) {
    const { error } = await supabase.from('virus_stocks').delete().eq('id', id);
    if (!error) {
      setStocks((current) => current.filter((stock) => stock.id !== id));
    }
  }

  function handleExportCsv() {
    const csv = exportCsv(stocks);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'benchmind_virus_stocks.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyAll() {
    const text = exportTsv(stocks);
    await window.navigator.clipboard?.writeText(text);
  }

  if (loading) return <div className="panel"><p className="panel-copy">Loading virus stocks...</p></div>;

  return (
    <section className="stock-page" aria-label="Virus stock registry">
      <div className="workspace-intro">
        <h2>Virus Stock Registry</h2>
        <p>Track stocks, remaining volume, and usage history in one shared local registry.</p>
        <LastUpdatedLabel timestamp={lastUpdatedAt} />
      </div>

      <div className="stock-toolbar">
        <div className="stock-toolbar-actions">
          <button type="button" className="toolbar-button" onClick={openAddModal}>
            Add Stock
          </button>
          <button type="button" className="toolbar-button" onClick={handleExportCsv}>
            Export CSV
          </button>
          <button type="button" className="toolbar-button" onClick={handleCopyAll}>
            Copy All
          </button>
        </div>

        <label className="stock-search">
          <span className="sr-only">Search virus stocks</span>
          <input
            className="calc-input"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, virus type, or status"
          />
        </label>
      </div>

      {filteredStocks.length === 0 ? (
        <div className="panel">
          <p className="panel-copy">No virus stocks yet — add your first stock to get started</p>
        </div>
      ) : (
        <div className="stock-grid">
          {filteredStocks.map((stock) => {
            const tone = stockTone(stock);
            return (
              <article key={stock.id} className={`stock-card stock-card-${tone}`}>
                <div className="stock-card-header">
                  <div>
                    <h3>{stock.name || 'Untitled stock'}</h3>
                    <div className="stock-badges">
                      <span className={`stock-badge stock-badge-${tone}`}>{stock.virusType}</span>
                      <span className={`stock-badge stock-badge-${statusTone(stock.status)}`}>{stock.status}</span>
                    </div>
                  </div>
                  <div className="stock-card-metadata">
                    <span className="stock-badge stock-badge-neutral">{formatDate(stock.dateProduced)}</span>
                    <span className="stock-badge stock-badge-neutral">{stock.serotype || 'No serotype'}</span>
                  </div>
                </div>

                <div className="stock-card-body">
                  <div className="stock-card-row">
                    <span className="summary-label">Titer</span>
                    <strong>
                      {formatNumber(stock.titerValue)} {stock.titerUnit}
                    </strong>
                  </div>
                  <div className="stock-card-row">
                    <span className="summary-label">Volume remaining</span>
                    <strong>{formatNumber(stock.volumeRemaining)} µL</strong>
                  </div>
                  {stock.usageHistory.length >= 2 && (() => {
                    const avgUse = stock.usageHistory.reduce((sum, e) => sum + e.usedUl, 0) / stock.usageHistory.length;
                    const usesLeft = avgUse > 0 ? Math.floor(stock.volumeRemaining / avgUse) : null;
                    return usesLeft !== null ? (
                      <div className="stock-card-row">
                        <span className="summary-label">Estimated uses left</span>
                        <strong style={{ color: usesLeft <= 2 ? '#ef4444' : usesLeft <= 5 ? '#f59e0b' : 'inherit' }}>
                          ~{usesLeft} use{usesLeft !== 1 ? 's' : ''} at current rate
                        </strong>
                      </div>
                    ) : null;
                  })()}
                  <div className="stock-card-row">
                    <span className="summary-label">Storage location</span>
                    <strong className="stock-location">{stock.storageLocation || '--'}</strong>
                  </div>
                  <div className="stock-card-row">
                    <span className="summary-label">Produced by</span>
                    <strong>{stock.producedBy || '--'}</strong>
                  </div>
                  <div className="stock-card-row">
                    <span className="summary-label">Lot number</span>
                    <strong>{stock.lotNumber || '--'}</strong>
                  </div>
                </div>

                <div className="stock-card-flags">
                  {stock.status === 'Quarantine' ? (
                    <span className="stock-flag stock-flag-orange">Quarantine</span>
                  ) : null}
                  {stock.status === 'Depleted' || stock.volumeRemaining < 10 ? (
                    <span className="stock-flag stock-flag-red">Urgent</span>
                  ) : null}
                  {stock.status === 'Low' || (stock.volumeRemaining >= 10 && stock.volumeRemaining <= 50) ? (
                    <span className="stock-flag stock-flag-yellow">Low volume</span>
                  ) : null}
                  {stock.status === 'Active' && stock.volumeRemaining > 50 ? (
                    <span className="stock-flag stock-flag-green">Active</span>
                  ) : null}
                </div>

                <div className="stock-card-actions">
                  <button type="button" className="toolbar-button" onClick={() => openLogUseModal(stock)}>
                    Log Use
                  </button>
                  <button type="button" className="toolbar-button" onClick={() => openEditModal(stock)}>
                    Edit
                  </button>
                  <button type="button" className="toolbar-button" onClick={() => deleteStock(stock.id)}>
                    Delete
                  </button>
                </div>

                <details className="stock-history">
                  <summary>Usage history</summary>
                  <div className="table-wrap stock-history-table-wrap">
                    <table className="calc-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>µL used</th>
                          <th>Remaining after</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stock.usageHistory.length > 0 ? (
                          stock.usageHistory.map((entry) => (
                            <tr key={`${stock.id}-${entry.dateUsed}-${entry.usedUl}`}>
                              <td>{formatDate(entry.dateUsed)}</td>
                              <td>{formatNumber(entry.usedUl)} µL</td>
                              <td>{formatNumber(entry.remainingAfter)} µL</td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={3}>No usage logged yet.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </details>
              </article>
            );
          })}
        </div>
      )}

      {activeModal?.mode === 'log' ? (
        <UseModal stock={activeModal.stock} onClose={closeModal} onSave={handleLogUse} />
      ) : activeModal ? (
        <StockModal
          title={activeModal.mode === 'add' ? 'Add Stock' : 'Edit Stock'}
          initialValue={activeModal.initialValue}
          onClose={closeModal}
          onSave={handleSaveStock}
        />
      ) : null}
    </section>
  );
}
