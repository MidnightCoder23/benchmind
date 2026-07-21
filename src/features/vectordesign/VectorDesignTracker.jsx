import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LastUpdatedLabel from '../../components/shared/LastUpdatedLabel';

const STATUSES = ['planning', 'cloning', 'packaged', 'tested', 'archived'];
const CLONING_STATUSES = ['designed', 'in_progress', 'complete', 'failed'];
const SEROTYPES = ['AAV1', 'AAV2', 'AAV5', 'AAV8', 'AAV9', 'PHP.eB', 'Other'];
const ITR_TYPES = ['WT', 'scAAV'];
const PROMOTERS = ['CAG', 'EF1a', 'hSyn', 'U6', 'Other'];
const PAYLOAD_TYPES = ['CRISPRa-dCas9', 'sgRNA', 'Reporter', 'Other'];
const TARGET_TISSUES = ['Neurons', 'Astrocytes', 'HEK293', 'Other'];

const STATUS_LABELS = {
  planning: 'Planning',
  cloning: 'Cloning',
  packaged: 'Packaged',
  tested: 'Tested',
  archived: 'Archived',
};

const CLONING_LABELS = {
  designed: 'Designed',
  in_progress: 'In Progress',
  complete: 'Complete',
  failed: 'Failed',
};

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `design_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function formatTiter(value) {
  if (value === null || value === undefined || value === '') return '--';
  const num = Number(value);
  if (isNaN(num) || num <= 0) return '--';
  return num.toExponential(2);
}

const SELECT_COLUMNS = 'id, user_id, name, status, capsid_serotype, capsid_serotype_other, itr_type, promoter, promoter_other, payload_type, payload_type_other, payload_size_bp, total_construct_size_bp, target_tissue_cell_type, target_tissue_cell_type_other, cloning_status, vector_source, packaging_titer_vg_ml, packaging_yield_notes, functional_validation_notes, notes, created_at, updated_at';

function createVectorDesign(input = {}) {
  return {
    id: input.id || makeId(),
    userId: input.user_id || input.userId || null,
    name: input.name || '',
    status: input.status || 'planning',
    capsidSerotype: input.capsid_serotype || input.capsidSerotype || 'AAV2',
    capsidSerotypeOther: input.capsid_serotype_other || input.capsidSerotypeOther || '',
    itrType: input.itr_type || input.itrType || 'WT',
    promoter: input.promoter || input.promoter || 'CAG',
    promoterOther: input.promoter_other || input.promoterOther || '',
    payloadType: input.payload_type || input.payloadType || 'Reporter',
    payloadTypeOther: input.payload_type_other || input.payloadTypeOther || '',
    payloadSizeBp: input.payload_size_bp !== undefined && input.payload_size_bp !== null ? String(input.payload_size_bp) : input.payloadSizeBp || '',
    totalConstructSizeBp: input.total_construct_size_bp !== undefined && input.total_construct_size_bp !== null ? String(input.total_construct_size_bp) : input.totalConstructSizeBp || '',
    targetTissueCellType: input.target_tissue_cell_type || input.targetTissueCellType || 'Neurons',
    targetTissueCellTypeOther: input.target_tissue_cell_type_other || input.targetTissueCellTypeOther || '',
    cloningStatus: input.cloning_status || input.cloningStatus || 'designed',
    vectorSource: input.vector_source || input.vectorSource || '',
    packagingTiterVgMl: input.packaging_titer_vg_ml !== undefined && input.packaging_titer_vg_ml !== null ? String(input.packaging_titer_vg_ml) : input.packagingTiterVgMl || '',
    packagingYieldNotes: input.packaging_yield_notes || input.packagingYieldNotes || '',
    functionalValidationNotes: input.functional_validation_notes || input.functionalValidationNotes || '',
    notes: input.notes || '',
    createdAt: input.created_at || input.createdAt || todayIso(),
    updatedAt: input.updated_at || input.updatedAt || todayIso(),
  };
}

function emptyDesignForm() {
  return {
    name: '',
    status: 'planning',
    capsidSerotype: 'AAV2',
    capsidSerotypeOther: '',
    itrType: 'WT',
    promoter: 'CAG',
    promoterOther: '',
    payloadType: 'Reporter',
    payloadTypeOther: '',
    payloadSizeBp: '',
    totalConstructSizeBp: '',
    targetTissueCellType: 'Neurons',
    targetTissueCellTypeOther: '',
    cloningStatus: 'designed',
    vectorSource: '',
    packagingTiterVgMl: '',
    packagingYieldNotes: '',
    functionalValidationNotes: '',
    notes: '',
  };
}

function designRecord(design, userId) {
  return {
    user_id: userId,
    name: design.name.trim(),
    status: design.status,
    capsid_serotype: design.capsidSerotype,
    capsid_serotype_other: design.capsidSerotype === 'Other' ? design.capsidSerotypeOther.trim() : null,
    itr_type: design.itrType,
    promoter: design.promoter,
    promoter_other: design.promoter === 'Other' ? design.promoterOther.trim() : null,
    payload_type: design.payloadType,
    payload_type_other: design.payloadType === 'Other' ? design.payloadTypeOther.trim() : null,
    payload_size_bp: design.payloadSizeBp ? Number(design.payloadSizeBp) : null,
    total_construct_size_bp: design.totalConstructSizeBp ? Number(design.totalConstructSizeBp) : null,
    target_tissue_cell_type: design.targetTissueCellType,
    target_tissue_cell_type_other: design.targetTissueCellType === 'Other' ? design.targetTissueCellTypeOther.trim() : null,
    cloning_status: design.cloningStatus,
    vector_source: design.vectorSource.trim(),
    packaging_titer_vg_ml: design.packagingTiterVgMl ? Number(design.packagingTiterVgMl) : null,
    packaging_yield_notes: design.packagingYieldNotes.trim(),
    functional_validation_notes: design.functionalValidationNotes.trim(),
    notes: design.notes.trim(),
  };
}

export default function VectorDesignTracker() {
  const { user } = useAuth();
  const [designs, setDesigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('card'); // 'card' or 'table'
  const [activeModal, setActiveModal] = useState(null);
  const [editingDesignId, setEditingDesignId] = useState(null);
  const [usingLocalFallback, setUsingLocalFallback] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  // Load from Supabase
  const loadDesigns = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('vector_designs')
        .select(SELECT_COLUMNS)
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (data) {
        const mapped = data.map(row => createVectorDesign(row));
        setDesigns(mapped);
        window.localStorage.setItem('benchmind_vector_designs', JSON.stringify(mapped));
        setUsingLocalFallback(false);
        setLastUpdatedAt(new Date());
      }
    } catch (err) {
      console.warn('Vector designs query failed, falling back to localStorage:', err);
      const raw = window.localStorage.getItem('benchmind_vector_designs');
      const loaded = raw ? JSON.parse(raw) : [];
      setDesigns(loaded.map(row => createVectorDesign(row)));
      setUsingLocalFallback(true);
      setLastUpdatedAt(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDesigns();
  }, []);

  const filteredDesigns = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return designs;

    return designs.filter(d => {
      const cSerotype = d.capsidSerotype === 'Other' ? d.capsidSerotypeOther : d.capsidSerotype;
      const cPromoter = d.promoter === 'Other' ? d.promoterOther : d.promoter;
      const cPayload = d.payloadType === 'Other' ? d.payloadTypeOther : d.payloadType;
      const cTissue = d.targetTissueCellType === 'Other' ? d.targetTissueCellTypeOther : d.targetTissueCellType;

      return [
        d.name,
        d.status,
        cSerotype,
        cPromoter,
        cPayload,
        cTissue,
        d.cloningStatus,
        d.vectorSource
      ].some(field => String(field || '').toLowerCase().includes(query));
    });
  }, [designs, search]);

  const commitDesigns = (nextList) => {
    setDesigns(nextList);
    window.localStorage.setItem('benchmind_vector_designs', JSON.stringify(nextList));
  };

  const openAddModal = () => {
    setEditingDesignId(null);
    setActiveModal({ mode: 'add', initialValue: emptyDesignForm() });
  };

  const openEditModal = (design) => {
    setEditingDesignId(design.id);
    setActiveModal({
      mode: 'edit',
      initialValue: {
        name: design.name,
        status: design.status,
        capsidSerotype: design.capsidSerotype,
        capsidSerotypeOther: design.capsidSerotypeOther,
        itrType: design.itrType,
        promoter: design.promoter,
        promoterOther: design.promoterOther,
        payloadType: design.payloadType,
        payloadTypeOther: design.payloadTypeOther,
        payloadSizeBp: String(design.payloadSizeBp),
        totalConstructSizeBp: String(design.totalConstructSizeBp),
        targetTissueCellType: design.targetTissueCellType,
        targetTissueCellTypeOther: design.targetTissueCellTypeOther,
        cloningStatus: design.cloningStatus,
        vectorSource: design.vectorSource,
        packagingTiterVgMl: String(design.packagingTiterVgMl),
        packagingYieldNotes: design.packagingYieldNotes,
        functionalValidationNotes: design.functionalValidationNotes,
        notes: design.notes,
      }
    });
  };

  const handleSave = async (form) => {
    const next = createVectorDesign({
      ...form,
      id: editingDesignId || makeId()
    });

    if (activeModal?.mode === 'add') {
      if (!usingLocalFallback) {
        try {
          const record = { ...designRecord(next, user?.id), id: next.id };
          const { data, error } = await supabase
            .from('vector_designs')
            .insert([record])
            .select(SELECT_COLUMNS)
            .single();

          if (error) throw error;
          if (data) {
            commitDesigns([createVectorDesign(data), ...designs]);
          }
        } catch (err) {
          console.warn('Supabase insert failed, adding locally:', err);
          setUsingLocalFallback(true);
          commitDesigns([next, ...designs]);
        }
      } else {
        commitDesigns([next, ...designs]);
      }
    } else {
      if (!usingLocalFallback) {
        try {
          const { error } = await supabase
            .from('vector_designs')
            .update(designRecord(next, user?.id))
            .eq('id', editingDesignId);

          if (error) throw error;

          commitDesigns(designs.map(d => d.id === editingDesignId ? next : d));
        } catch (err) {
          console.warn('Supabase update failed, updating locally:', err);
          setUsingLocalFallback(true);
          commitDesigns(designs.map(d => d.id === editingDesignId ? next : d));
        }
      } else {
        commitDesigns(designs.map(d => d.id === editingDesignId ? next : d));
      }
    }
    setActiveModal(null);
    setEditingDesignId(null);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this construct design?')) return;

    if (!usingLocalFallback) {
      try {
        const { error } = await supabase
          .from('vector_designs')
          .delete()
          .eq('id', id);

        if (error) throw error;
        commitDesigns(designs.filter(d => d.id !== id));
      } catch (err) {
        console.warn('Supabase delete failed, deleting locally:', err);
        setUsingLocalFallback(true);
        commitDesigns(designs.filter(d => d.id !== id));
      }
    } else {
      commitDesigns(designs.filter(d => d.id !== id));
    }
  };

  const getStatusStyle = (status) => {
    switch (status) {
      case 'planning': return { bg: '#eef2ff', border: '#c7d2fe', text: '#3730a3' };
      case 'cloning': return { bg: '#fef3c7', border: '#fde68a', text: '#92400e' };
      case 'packaged': return { bg: '#ecfeff', border: '#a5f3fc', text: '#164e63' };
      case 'tested': return { bg: '#dcfce7', border: '#bbf7d0', text: '#15803d' };
      case 'archived': return { bg: '#f3f4f6', border: '#e5e7eb', text: '#4b5563' };
      default: return { bg: '#f3f4f6', border: '#e5e7eb', text: '#4b5563' };
    }
  };

  const getCloningStatusStyle = (status) => {
    switch (status) {
      case 'designed': return { bg: '#f3f4f6', text: '#4b5563' };
      case 'in_progress': return { bg: '#fef3c7', text: '#92400e' };
      case 'complete': return { bg: '#dcfce7', text: '#15803d' };
      case 'failed': return { bg: '#fee2e2', text: '#991b1b' };
      default: return { bg: '#f3f4f6', text: '#4b5563' };
    }
  };

  return (
    <section 
      className="stock-page" 
      aria-label="Vector design tracker" 
      style={{ maxWidth: '1400px', margin: '0 auto', padding: '24px' }}
    >
      <div className="workspace-intro">
        <h2>📐 Vector Design Tracker</h2>
        <p>Catalog, query, and status-track plasmid designs, insert payloads, promoter combinations, and packaging titer data.</p>
        <LastUpdatedLabel timestamp={lastUpdatedAt} />
        {usingLocalFallback && (
          <div style={{ marginTop: '8px', padding: '6px 12px', background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '6px', color: '#b45309', fontSize: '0.82rem', fontWeight: 600 }}>
            ⚠️ Offline Fallback Mode: Changes are saved to local storage.
          </div>
        )}
      </div>

      <div className="stock-toolbar">
        <div className="stock-toolbar-actions">
          <button type="button" className="toolbar-button" onClick={openAddModal}>
            Add Construct
          </button>
          <button 
            type="button" 
            className="toolbar-button" 
            onClick={() => setViewMode(v => v === 'card' ? 'table' : 'card')}
          >
            {viewMode === 'card' ? '📊 Table View' : '🎴 Card View'}
          </button>
        </div>

        <label className="stock-search">
          <span className="sr-only">Search vector designs</span>
          <input
            className="calc-input"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, promoter, capsid, tissue, or status..."
          />
        </label>
      </div>

      {loading ? (
        <div className="panel" style={{ textAlign: 'center', padding: '40px' }}>
          <p className="panel-copy">Loading constructs...</p>
        </div>
      ) : filteredDesigns.length === 0 ? (
        <div className="panel" style={{ textAlign: 'center', padding: '40px' }}>
          <p className="panel-copy">No designs found matching filters.</p>
        </div>
      ) : viewMode === 'card' ? (
        <div className="stock-grid">
          {filteredDesigns.map(design => {
            const hasLimitWarning = Number(design.totalConstructSizeBp) > 4700;
            const serotypeDisplay = design.capsidSerotype === 'Other' ? design.capsidSerotypeOther || 'Other' : design.capsidSerotype;
            const statusStyle = getStatusStyle(design.status);
            // cloning badge style now uses a standard outline, not status-based colors
            const cloningLabel = CLONING_LABELS[design.cloningStatus];

            return (
              <article 
                key={design.id} 
                className="stock-card"
                style={{
                  borderLeft: hasLimitWarning ? '4px solid #d97706' : '1px solid var(--color-border)',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
                  background: 'var(--color-surface)',
                  color: 'var(--color-text)',
                  position: 'relative'
                }}
              >
                <div className="stock-card-header">
                  <div style={{ flex: 1 }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>{design.name}</h3>
                    <div className="stock-badges" style={{ marginTop: '8px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                      {/* Primary status badge - keeps colored pill style */}
                      <span 
                        className="stock-badge"
                        style={{
                          backgroundColor: statusStyle.bg,
                          borderColor: statusStyle.border,
                          color: statusStyle.text,
                          fontWeight: 600,
                          fontSize: '0.72rem',
                          padding: '2px 8px',
                          border: '1px solid',
                          borderRadius: '12px'
                        }}
                      >
                        {STATUS_LABELS[design.status]}
                      </span>
                      {/* Secondary cloning status badge - outlined/gray with "Cloning:" prefix */}
                      <span 
                        className="stock-badge"
                        style={{
                          backgroundColor: 'transparent',
                          border: '1px solid #9ca3af',
                          color: '#4b5563',
                          fontWeight: 500,
                          fontSize: '0.7rem',
                          padding: '2px 6px',
                          borderRadius: '20px',
                          lineHeight: 1.2
                        }}
                      >
                        Cloning: {cloningLabel}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="stock-card-body" style={{ flex: 1, fontSize: '0.85rem' }}>
                  <div className="stock-card-row">
                    <span className="summary-label">Capsid Serotype</span>
                    <strong>{serotypeDisplay}</strong>
                  </div>
                  <div className="stock-card-row">
                    <span className="summary-label">ITR / Promoter</span>
                    <strong>{design.itrType} · {design.promoter === 'Other' ? design.promoterOther || 'Other' : design.promoter}</strong>
                  </div>
                  <div className="stock-card-row">
                    <span className="summary-label">Payload Type</span>
                    <strong>{design.payloadType === 'Other' ? design.payloadTypeOther || 'Other' : design.payloadType}</strong>
                  </div>
                  <div className="stock-card-row">
                    <span className="summary-label">Sizes (Payload / Total)</span>
                    <strong style={{ color: hasLimitWarning ? '#d97706' : 'inherit' }}>
                      {design.payloadSizeBp ? `${design.payloadSizeBp} bp` : '--'} / {design.totalConstructSizeBp ? `${design.totalConstructSizeBp} bp` : '--'}
                    </strong>
                  </div>
                  <div className="stock-card-row">
                    <span className="summary-label">Target Tissue</span>
                    <strong>{design.targetTissueCellType === 'Other' ? design.targetTissueCellTypeOther || 'Other' : design.targetTissueCellType}</strong>
                  </div>
                  <div className="stock-card-row">
                    <span className="summary-label">Source</span>
                    <strong>{design.vectorSource || '--'}</strong>
                  </div>
                  <div className="stock-card-row">
                    <span className="summary-label">Titer</span>
                    <strong>{formatTiter(design.packagingTiterVgMl)} vg/mL</strong>
                  </div>
                </div>

                {hasLimitWarning && (
                  <div 
                    style={{ 
                      fontSize: '0.75rem', 
                      background: '#fffbeb', 
                      border: '1px solid #fef3c7', 
                      color: '#b45309', 
                      padding: '6px 10px', 
                      borderRadius: '4px',
                      fontWeight: 600
                    }}
                  >
                    ⚠️ Exceeds ~4.7kb AAV packaging limit
                  </div>
                )}

                {(design.packagingYieldNotes || design.functionalValidationNotes || design.notes) && (
                  <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '10px', marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.8rem', opacity: 0.85 }}>
                    {design.notes && <div><strong>Notes:</strong> {design.notes}</div>}
                    {design.packagingYieldNotes && <div><strong>Yield notes:</strong> {design.packagingYieldNotes}</div>}
                    {design.functionalValidationNotes && <div><strong>Validation:</strong> {design.functionalValidationNotes}</div>}
                  </div>
                )}

                <div className="stock-card-actions" style={{ borderTop: '1px solid var(--color-border)', paddingTop: '12px', marginTop: 'auto' }}>
                  <button type="button" className="toolbar-button" onClick={() => openEditModal(design)}>
                    Edit
                  </button>
                  <button type="button" className="toolbar-button" onClick={() => handleDelete(design.id)} style={{ borderColor: '#ef4444', color: '#ef4444' }}>
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="table-wrap stock-history-table-wrap">
          <table className="calc-table" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px' }}>
            <thead>
              <tr>
                <th>Construct Name</th>
                <th>Status</th>
                <th>Cloning Status</th>
                <th>Capsid Serotype</th>
                <th>Promoter</th>
                <th>Total Size</th>
                <th>Titer (vg/mL)</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDesigns.map(design => {
                const hasLimitWarning = Number(design.totalConstructSizeBp) > 4700;
                const serotypeDisplay = design.capsidSerotype === 'Other' ? design.capsidSerotypeOther || 'Other' : design.capsidSerotype;
                const promoterDisplay = design.promoter === 'Other' ? design.promoterOther || 'Other' : design.promoter;
                const statusStyle = getStatusStyle(design.status);
                const cloningStyle = getCloningStatusStyle(design.cloningStatus);

                return (
                  <tr key={design.id}>
                    <td>
                      <strong style={{ display: 'block' }}>{design.name}</strong>
                      <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>{design.vectorSource}</span>
                    </td>
                    <td>
                      <span 
                        style={{
                          backgroundColor: statusStyle.bg,
                          color: statusStyle.text,
                          padding: '2px 8px',
                          borderRadius: '12px',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          border: '1px solid'
                        }}
                      >
                        {STATUS_LABELS[design.status]}
                      </span>
                    </td>
                    <td>
                      <span 
                        style={{
                          backgroundColor: cloningStyle.bg,
                          color: cloningStyle.text,
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '0.72rem',
                          fontWeight: 600
                        }}
                      >
                        {CLONING_LABELS[design.cloningStatus]}
                      </span>
                    </td>
                    <td>{serotypeDisplay}</td>
                    <td>{promoterDisplay}</td>
                    <td>
                      <span style={{ color: hasLimitWarning ? '#d97706' : 'inherit', fontWeight: hasLimitWarning ? 600 : 'normal' }}>
                        {design.totalConstructSizeBp ? `${design.totalConstructSizeBp} bp` : '--'}
                        {hasLimitWarning && ' ⚠️'}
                      </span>
                    </td>
                    <td>{formatTiter(design.packagingTiterVgMl)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" className="toolbar-button" onClick={() => openEditModal(design)} style={{ padding: '2px 8px', fontSize: '0.78rem' }}>
                          Edit
                        </button>
                        <button type="button" className="toolbar-button" onClick={() => handleDelete(design.id)} style={{ padding: '2px 8px', fontSize: '0.78rem', borderColor: '#ef4444', color: '#ef4444' }}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal */}
      {activeModal && (
        <DesignModal
          title={activeModal.mode === 'add' ? 'Add Construct Design' : 'Edit Construct Design'}
          initialValue={activeModal.initialValue}
          onClose={() => setActiveModal(null)}
          onSave={handleSave}
        />
      )}
    </section>
  );
}

function DesignModal({ title, initialValue, onClose, onSave }) {
  const [form, setForm] = useState(initialValue);

  const update = (field, value) => {
    setForm(current => ({ ...current, [field]: value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    onSave(form);
  };

  const isOverLimit = Number(form.totalConstructSizeBp) > 4700;

  return (
    <div className="stock-modal-backdrop" role="presentation" onClick={onClose}>
      <div 
        className="stock-modal" 
        role="dialog" 
        aria-modal="true" 
        aria-label={title} 
        onClick={(event) => event.stopPropagation()}
        style={{ background: 'var(--color-surface)', color: 'var(--color-text)', border: '1px solid var(--color-border)' }}
      >
        <div className="stock-modal-header" style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: '12px' }}>
          <div>
            <h3>{title}</h3>
            <p style={{ color: 'var(--color-text-muted)' }}>Configure insert payload size, target serotype, and titration values.</p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>
            Close
          </button>
        </div>

        <form className="stock-form" onSubmit={handleSubmit}>
          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Construct Name</span>
            <input 
              className="calc-input" 
              type="text" 
              value={form.name} 
              onChange={(e) => update('name', e.target.value)} 
              required 
            />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Status</span>
            <select 
              className="calc-select" 
              value={form.status} 
              onChange={(e) => update('status', e.target.value)}
            >
              {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Cloning Status</span>
            <select 
              className="calc-select" 
              value={form.cloningStatus} 
              onChange={(e) => update('cloningStatus', e.target.value)}
            >
              {CLONING_STATUSES.map(s => <option key={s} value={s}>{CLONING_LABELS[s]}</option>)}
            </select>
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Capsid Serotype</span>
            <select 
              className="calc-select" 
              value={form.capsidSerotype} 
              onChange={(e) => update('capsidSerotype', e.target.value)}
            >
              {SEROTYPES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>

          {form.capsidSerotype === 'Other' && (
            <label className="calc-field">
              <span className="calc-field-label">Specify Serotype</span>
              <input 
                className="calc-input" 
                type="text" 
                value={form.capsidSerotypeOther} 
                onChange={(e) => update('capsidSerotypeOther', e.target.value)} 
                required 
              />
            </label>
          )}

          <label className="calc-field">
            <span className="calc-field-label">ITR Type</span>
            <select 
              className="calc-select" 
              value={form.itrType} 
              onChange={(e) => update('itrType', e.target.value)}
            >
              {ITR_TYPES.map(i => <option key={i} value={i}>{i}</option>)}
            </select>
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Promoter</span>
            <select 
              className="calc-select" 
              value={form.promoter} 
              onChange={(e) => update('promoter', e.target.value)}
            >
              {PROMOTERS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>

          {form.promoter === 'Other' && (
            <label className="calc-field">
              <span className="calc-field-label">Specify Promoter</span>
              <input 
                className="calc-input" 
                type="text" 
                value={form.promoterOther} 
                onChange={(e) => update('promoterOther', e.target.value)} 
                required 
              />
            </label>
          )}

          <label className="calc-field">
            <span className="calc-field-label">Payload Type</span>
            <select 
              className="calc-select" 
              value={form.payloadType} 
              onChange={(e) => update('payloadType', e.target.value)}
            >
              {PAYLOAD_TYPES.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>

          {form.payloadType === 'Other' && (
            <label className="calc-field">
              <span className="calc-field-label">Specify Payload Type</span>
              <input 
                className="calc-input" 
                type="text" 
                value={form.payloadTypeOther} 
                onChange={(e) => update('payloadTypeOther', e.target.value)} 
                required 
              />
            </label>
          )}

          <label className="calc-field">
            <span className="calc-field-label">Payload Size (bp)</span>
            <input 
              className="calc-input" 
              type="number" 
              min="0"
              value={form.payloadSizeBp} 
              onChange={(e) => update('payloadSizeBp', e.target.value)} 
            />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Total Construct Size (bp)</span>
            <input 
              className="calc-input" 
              type="number" 
              min="0"
              value={form.totalConstructSizeBp} 
              onChange={(e) => update('totalConstructSizeBp', e.target.value)} 
            />
          </label>

          {isOverLimit && (
            <div className="calc-field-full" style={{ padding: '10px', background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '6px', color: '#b45309', fontSize: '0.85rem', fontWeight: 600 }}>
              ⚠️ Exceeds ~4.7kb AAV packaging limit
            </div>
          )}

          <label className="calc-field">
            <span className="calc-field-label">Target Tissue / Cell Type</span>
            <select 
              className="calc-select" 
              value={form.targetTissueCellType} 
              onChange={(e) => update('targetTissueCellType', e.target.value)}
            >
              {TARGET_TISSUES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>

          {form.targetTissueCellType === 'Other' && (
            <label className="calc-field">
              <span className="calc-field-label">Specify Tissue / Cell Type</span>
              <input 
                className="calc-input" 
                type="text" 
                value={form.targetTissueCellTypeOther} 
                onChange={(e) => update('targetTissueCellTypeOther', e.target.value)} 
                required 
              />
            </label>
          )}

          <label className="calc-field">
            <span className="calc-field-label">Vector Source</span>
            <input 
              className="calc-input" 
              type="text" 
              value={form.vectorSource} 
              onChange={(e) => update('vectorSource', e.target.value)} 
            />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Packaging Titer (vg/mL)</span>
            <input 
              className="calc-input" 
              type="number" 
              min="0"
              step="any"
              value={form.packagingTiterVgMl} 
              onChange={(e) => update('packagingTiterVgMl', e.target.value)} 
            />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Packaging Yield Notes</span>
            <textarea 
              className="calc-input stock-textarea" 
              value={form.packagingYieldNotes} 
              onChange={(e) => update('packagingYieldNotes', e.target.value)} 
              rows={2}
            />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Functional Validation Notes</span>
            <textarea 
              className="calc-input stock-textarea" 
              value={form.functionalValidationNotes} 
              onChange={(e) => update('functionalValidationNotes', e.target.value)} 
              rows={2}
            />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">General Notes</span>
            <textarea 
              className="calc-input stock-textarea" 
              value={form.notes} 
              onChange={(e) => update('notes', e.target.value)} 
              rows={2}
            />
          </label>

          <div className="stock-modal-actions" style={{ borderTop: '1px solid var(--color-border)', paddingTop: '16px', marginTop: '8px' }}>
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
