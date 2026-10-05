import { useEffect, useState, useMemo } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LastUpdatedLabel from '../../components/shared/LastUpdatedLabel';
import DriveFolderPicker from '../../components/shared/DriveFolderPicker';
import { createSpreadsheet, writeSheetData } from '../../lib/driveService';

const DRIVE_SHEET_KEY = 'benchmind_paper_tracker_sheet_id';

const DRIVE_HEADERS = [
  'Short Name',
  'Author',
  'Journal & Year',
  'Lab / Institution',
  'Model Organism',
  'Relevance Tag',
  'Point of Paper',
  'Key Methods',
  'TL;DR',
  'Methodological Overlap',
  'Conceptual Bridge',
  'Immediate Application',
  'Lab Meeting Question',
];

function formatPaperRow(paper) {
  return [
    paper.short_name || '',
    paper.author || '',
    paper.journal_year || '',
    paper.lab_institution || '',
    paper.model_organism || '',
    paper.relevance_tag || '',
    paper.point_of_paper || '',
    paper.key_methods || '',
    paper.tldr || '',
    paper.methodological_overlap || '',
    paper.conceptual_bridge || '',
    paper.immediate_application || '',
    paper.lab_meeting_question || '',
  ];
}

const RELEVANCE_OPTIONS = [
  'Essential',
  'Reference',
  'Background',
  'Rotation Prep',
];

const RELEVANCE_STYLES = {
  Essential: {
    bg: 'rgba(124, 58, 237, 0.15)',
    color: '#8b5cf6',
    border: '1px solid rgba(124, 58, 237, 0.35)',
  },
  Reference: {
    bg: 'rgba(14, 165, 233, 0.15)',
    color: '#38bdf8',
    border: '1px solid rgba(14, 165, 233, 0.35)',
  },
  Background: {
    bg: 'rgba(148, 163, 184, 0.15)',
    color: '#94a3b8',
    border: '1px solid rgba(148, 163, 184, 0.35)',
  },
  'Rotation Prep': {
    bg: 'rgba(245, 158, 11, 0.15)',
    color: '#f59e0b',
    border: '1px solid rgba(245, 158, 11, 0.35)',
  },
};

function emptyPaperForm() {
  return {
    id: null,
    short_name: '',
    title: '',
    journal_year: '',
    author: '',
    lab_institution: '',
    model_organism: '',
    relevance_tag: 'Essential',
    point_of_paper: '',
    key_methods: '',
    tldr: '',
    methodological_overlap: '',
    conceptual_bridge: '',
    immediate_application: '',
    lab_meeting_question: '',
  };
}

function PaperModal({ initialValue, isEditing, onClose, onSave, onDelete }) {
  const [form, setForm] = useState(initialValue || emptyPaperForm());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.short_name.trim()) {
      setError('Please enter a Short Name for this paper.');
      return;
    }
    if (!form.title.trim()) {
      setError('Please enter the Paper Title.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } catch (err) {
      console.error(err);
      setError(err.message || 'Error saving paper');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="lab-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="lab-modal"
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? 'Edit Paper' : 'Add Paper'}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '820px', width: 'min(820px, calc(100vw - 48px))', maxHeight: '90vh', overflowY: 'auto' }}
      >
        <div className="lab-modal-header" style={{ position: 'sticky', top: 0, background: 'var(--color-surface, #1e1b2e)', zIndex: 10, paddingBottom: '12px' }}>
          <div>
            <h3>{isEditing ? 'Edit Paper' : 'Add Paper'}</h3>
            <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
              Structured notes & connections to your ongoing lab research
            </p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>
            Close
          </button>
        </div>

        <form className="lab-form" onSubmit={handleSubmit} style={{ marginTop: '16px' }}>
          {error && (
            <div style={{ padding: '8px 12px', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '6px', marginBottom: '16px', fontSize: '0.85rem', fontWeight: 600 }}>
              {error}
            </div>
          )}

          {/* (a) Header Section */}
          <div style={{ border: '1px solid var(--color-border)', borderRadius: '8px', padding: '16px', marginBottom: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--color-primary)', textTransform: 'uppercase', marginBottom: '12px' }}>
              (A) Header Information
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
              <label className="calc-field" style={{ gridColumn: 'span 1' }}>
                <span className="calc-field-label">Short Name *</span>
                <input
                  className="calc-input"
                  type="text"
                  value={form.short_name}
                  onChange={(e) => update('short_name', e.target.value)}
                  placeholder="e.g. Qi et al. 2013 dCas9"
                  required
                />
              </label>

              <label className="calc-field" style={{ gridColumn: 'span 1' }}>
                <span className="calc-field-label">Relevance Tag</span>
                <select
                  className="calc-select"
                  value={form.relevance_tag}
                  onChange={(e) => update('relevance_tag', e.target.value)}
                >
                  {RELEVANCE_OPTIONS.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="calc-field calc-field-full" style={{ marginTop: '12px' }}>
              <span className="calc-field-label">Full Title *</span>
              <input
                className="calc-input"
                type="text"
                value={form.title}
                onChange={(e) => update('title', e.target.value)}
                placeholder="Full paper title"
                required
              />
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginTop: '12px' }}>
              <label className="calc-field">
                <span className="calc-field-label">Journal & Year</span>
                <input
                  className="calc-input"
                  type="text"
                  value={form.journal_year}
                  onChange={(e) => update('journal_year', e.target.value)}
                  placeholder="e.g. Cell 2013"
                />
              </label>

              <label className="calc-field">
                <span className="calc-field-label">First / Lead Author(s)</span>
                <input
                  className="calc-input"
                  type="text"
                  value={form.author}
                  onChange={(e) => update('author', e.target.value)}
                  placeholder="e.g. Qi LS, Larson MH, et al."
                />
              </label>

              <label className="calc-field">
                <span className="calc-field-label">Lab / Institution</span>
                <input
                  className="calc-input"
                  type="text"
                  value={form.lab_institution}
                  onChange={(e) => update('lab_institution', e.target.value)}
                  placeholder="e.g. Weissman Lab / UCSF"
                />
              </label>

              <label className="calc-field">
                <span className="calc-field-label">Model Organism / System</span>
                <input
                  className="calc-input"
                  type="text"
                  value={form.model_organism}
                  onChange={(e) => update('model_organism', e.target.value)}
                  placeholder="e.g. Mouse, Human iPSC-derived neurons"
                />
              </label>
            </div>
          </div>

          {/* (b) Summary Section */}
          <div style={{ border: '1px solid var(--color-border)', borderRadius: '8px', padding: '16px', marginBottom: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--color-primary)', textTransform: 'uppercase', marginBottom: '12px' }}>
              (B) Paper Summary
            </div>
            <label className="calc-field calc-field-full">
              <span className="calc-field-label">Point of Paper (Core Thesis & Findings)</span>
              <textarea
                className="calc-input"
                rows={3}
                value={form.point_of_paper}
                onChange={(e) => update('point_of_paper', e.target.value)}
                placeholder="What did they demonstrate and why does it matter?"
              />
            </label>

            <label className="calc-field calc-field-full" style={{ marginTop: '12px' }}>
              <span className="calc-field-label">Key Methods & Assays</span>
              <textarea
                className="calc-input"
                rows={3}
                value={form.key_methods}
                onChange={(e) => update('key_methods', e.target.value)}
                placeholder="e.g. qPCR, Western blot, patch clamp electrophysiology, AAV delivery..."
              />
            </label>

            <label className="calc-field calc-field-full" style={{ marginTop: '12px' }}>
              <span className="calc-field-label">TL;DR (1–2 punchy sentences)</span>
              <textarea
                className="calc-input"
                rows={2}
                value={form.tldr}
                onChange={(e) => update('tldr', e.target.value)}
                placeholder="Executive summary of the takeaway..."
              />
            </label>
          </div>

          {/* (c) Connection to My Work */}
          <div style={{ border: '1px solid var(--color-border)', borderRadius: '8px', padding: '16px', marginBottom: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--color-primary)', textTransform: 'uppercase', marginBottom: '12px' }}>
              (C) Connection to My Work
            </div>
            <label className="calc-field calc-field-full">
              <span className="calc-field-label">Methodological Overlap</span>
              <textarea
                className="calc-input"
                rows={2}
                value={form.methodological_overlap}
                onChange={(e) => update('methodological_overlap', e.target.value)}
                placeholder="Protocols, constructs, or assays we can directly adapt..."
              />
            </label>

            <label className="calc-field calc-field-full" style={{ marginTop: '12px' }}>
              <span className="calc-field-label">Conceptual Bridge</span>
              <textarea
                className="calc-input"
                rows={2}
                value={form.conceptual_bridge}
                onChange={(e) => update('conceptual_bridge', e.target.value)}
                placeholder="How does this inform our mechanistic model or hypothesis?"
              />
            </label>

            <label className="calc-field calc-field-full" style={{ marginTop: '12px' }}>
              <span className="calc-field-label">Immediate Application</span>
              <textarea
                className="calc-input"
                rows={2}
                value={form.immediate_application}
                onChange={(e) => update('immediate_application', e.target.value)}
                placeholder="Next experiment to run or design tweak based on this..."
              />
            </label>
          </div>

          {/* (d) Question for Lab Meeting / Kyle */}
          <div style={{ border: '1px solid var(--color-border)', borderRadius: '8px', padding: '16px', marginBottom: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--color-primary)', textTransform: 'uppercase', marginBottom: '12px' }}>
              (D) Question for Lab Meeting / Kyle
            </div>
            <label className="calc-field calc-field-full">
              <span className="calc-field-label">Discussion Question / Point of Inquiry</span>
              <textarea
                className="calc-input"
                rows={3}
                value={form.lab_meeting_question}
                onChange={(e) => update('lab_meeting_question', e.target.value)}
                placeholder="Specific question to raise with Kyle or discuss in lab meeting..."
              />
            </label>
          </div>

          {/* Footer Actions */}
          <div className="lab-modal-actions" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '24px' }}>
            <div>
              {isEditing && onDelete && (
                <button
                  type="button"
                  className="toolbar-button"
                  onClick={() => {
                    if (window.confirm('Are you sure you want to delete this paper?')) {
                      onDelete(form.id);
                      onClose();
                    }
                  }}
                  style={{ borderColor: 'var(--color-red, #ef4444)', color: 'var(--color-red, #ef4444)' }}
                >
                  Delete Paper
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="toolbar-button" onClick={onClose} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="toolbar-button" style={{ background: 'var(--color-primary)', color: '#fff' }} disabled={saving}>
                {saving ? 'Saving...' : isEditing ? 'Update Paper' : 'Save Paper'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function PaperCard({ paper, onEdit }) {
  const tagStyle = RELEVANCE_STYLES[paper.relevance_tag] || RELEVANCE_STYLES.Essential;

  return (
    <article
      onClick={() => onEdit(paper)}
      style={{
        padding: '18px 20px',
        borderRadius: '10px',
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        cursor: 'pointer',
        transition: 'border-color 0.2s, transform 0.15s',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'var(--color-primary)';
        e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--color-border)';
        e.currentTarget.style.transform = 'translateY(0)';
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--color-text)' }}>
          {paper.short_name || 'Untitled Paper'}
        </h3>
        {paper.relevance_tag && (
          <span
            style={{
              padding: '3px 10px',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: 700,
              letterSpacing: '0.03em',
              whiteSpace: 'nowrap',
              backgroundColor: tagStyle.bg,
              color: tagStyle.color,
              border: tagStyle.border,
            }}
          >
            {paper.relevance_tag}
          </span>
        )}
      </div>

      <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-primary)', lineHeight: 1.4 }}>
        {paper.title}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
        {paper.journal_year && (
          <span>
            📚 {paper.journal_year}
          </span>
        )}
        {paper.author && (
          <span>
            ✍️ {paper.author}
          </span>
        )}
        {paper.model_organism && (
          <span>
            🧬 {paper.model_organism}
          </span>
        )}
        {paper.lab_institution && (
          <span>
            🏛️ {paper.lab_institution}
          </span>
        )}
      </div>

      {paper.tldr ? (
        <div style={{ fontSize: '0.82rem', color: 'var(--color-text)', background: 'rgba(255, 255, 255, 0.03)', padding: '8px 12px', borderRadius: '6px', borderLeft: '3px solid var(--color-primary)', marginTop: '4px' }}>
          <strong>TL;DR:</strong> {paper.tldr}
        </div>
      ) : paper.point_of_paper ? (
        <div style={{ fontSize: '0.82rem', color: 'var(--color-text)', background: 'rgba(255, 255, 255, 0.03)', padding: '8px 12px', borderRadius: '6px', borderLeft: '3px solid var(--color-primary)', marginTop: '4px' }}>
          <strong>Point:</strong> {paper.point_of_paper}
        </div>
      ) : null}
    </article>
  );
}

function PaperTableView({ papers, onEdit, sortConfig, onSort }) {
  const columns = [
    { key: 'short_name', label: 'Short Name' },
    { key: 'relevance_tag', label: 'Relevance Tag' },
    { key: 'journal_year', label: 'Journal & Year' },
    { key: 'model_organism', label: 'Model Organism' },
    { key: 'author', label: 'Author' },
  ];

  return (
    <div className="table-wrap" style={{ border: '1px solid var(--color-border)', borderRadius: '10px', overflowX: 'auto', background: 'var(--color-surface)' }}>
      <table className="calc-table" style={{ width: '100%', margin: 0 }}>
        <thead>
          <tr>
            {columns.map((col) => {
              const isSorted = sortConfig?.key === col.key;
              const sortIcon = isSorted ? (sortConfig.direction === 'asc' ? ' ↑' : ' ↓') : ' ↕';
              return (
                <th
                  key={col.key}
                  onClick={() => onSort?.(col.key)}
                  style={{
                    textAlign: 'left',
                    padding: '12px 16px',
                    cursor: 'pointer',
                    userSelect: 'none',
                    whiteSpace: 'nowrap',
                  }}
                  title={`Sort by ${col.label}`}
                >
                  {col.label}
                  <span style={{ opacity: isSorted ? 1 : 0.35, fontSize: '0.85em', marginLeft: '4px' }}>
                    {sortIcon}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {papers.map((paper) => {
            const tagStyle = RELEVANCE_STYLES[paper.relevance_tag] || {
              bg: 'rgba(124, 58, 237, 0.15)',
              color: '#8b5cf6',
              border: '1px solid rgba(124, 58, 237, 0.35)',
            };
            return (
              <tr
                key={paper.id}
                onClick={() => onEdit(paper)}
                style={{ cursor: 'pointer', transition: 'background-color 0.15s' }}
              >
                <td style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--color-text)' }}>
                  {paper.short_name || 'Untitled Paper'}
                </td>
                <td style={{ padding: '12px 16px' }}>
                  {paper.relevance_tag ? (
                    <span
                      style={{
                        padding: '3px 10px',
                        borderRadius: '999px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        letterSpacing: '0.03em',
                        whiteSpace: 'nowrap',
                        backgroundColor: tagStyle.bg,
                        color: tagStyle.color,
                        border: tagStyle.border,
                        display: 'inline-block',
                      }}
                    >
                      {paper.relevance_tag}
                    </span>
                  ) : (
                    '--'
                  )}
                </td>
                <td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
                  {paper.journal_year || '--'}
                </td>
                <td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
                  {paper.model_organism || '--'}
                </td>
                <td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
                  {paper.author || '--'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function PaperTracker() {
  const { user, googleToken, connectGoogle } = useAuth();
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPaper, setEditingPaper] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  // Drive sync state
  const [folderPickerOpen, setFolderPickerOpen] = useState(false);
  const [syncingToDrive, setSyncingToDrive] = useState(false);
  const [driveMessage, setDriveMessage] = useState('');
  const [savedSheetId, setSavedSheetId] = useState(() => localStorage.getItem(DRIVE_SHEET_KEY));

  const writePapersToSheet = async (sheetId, currentPapers) => {
    const rows = currentPapers.map(formatPaperRow);
    await writeSheetData(googleToken, sheetId, 'Paper Tracker', DRIVE_HEADERS, rows);
    localStorage.setItem('benchmind_paper_tracker_last_sync', new Date().toISOString());
    setDriveMessage(`✅ Synced all ${currentPapers.length} papers to Drive!`);
    setTimeout(() => setDriveMessage(''), 3500);
  };

  const syncSpreadsheet = async (sheetId) => {
    if (!googleToken) return;
    setSyncingToDrive(true);
    try {
      await writePapersToSheet(sheetId, papers);
    } catch (err) {
      console.error('Error syncing to Drive:', err);
      if (err.message && (err.message.includes('404') || err.message.toLowerCase().includes('not found'))) {
        localStorage.removeItem(DRIVE_SHEET_KEY);
        setSavedSheetId(null);
        setDriveMessage('⚠️ Previous sheet not found. Please choose a folder to create a new sheet.');
        setTimeout(() => setDriveMessage(''), 4000);
        setFolderPickerOpen(true);
      } else {
        setDriveMessage(`❌ Error syncing to Drive: ${err.message || 'Unknown error'}`);
        setTimeout(() => setDriveMessage(''), 4000);
      }
    } finally {
      setSyncingToDrive(false);
    }
  };

  const handleSyncClick = async () => {
    if (!googleToken) {
      if (connectGoogle) {
        await connectGoogle();
      }
      return;
    }

    const existingSheetId = localStorage.getItem(DRIVE_SHEET_KEY);
    if (!existingSheetId) {
      setFolderPickerOpen(true);
    } else {
      await syncSpreadsheet(existingSheetId);
    }
  };

  const handleFolderSelect = async (folder) => {
    if (!googleToken) return;
    setFolderPickerOpen(false);
    setSyncingToDrive(true);
    try {
      const { spreadsheetId } = await createSpreadsheet(
        googleToken,
        'BenchMind Paper Tracker',
        folder.id
      );
      localStorage.setItem(DRIVE_SHEET_KEY, spreadsheetId);
      setSavedSheetId(spreadsheetId);
      await writePapersToSheet(spreadsheetId, papers);
    } catch (err) {
      console.error('Error creating spreadsheet in Drive:', err);
      setDriveMessage(`❌ Error saving to Drive: ${err.message || 'Unknown error'}`);
      setTimeout(() => setDriveMessage(''), 4000);
    } finally {
      setSyncingToDrive(false);
    }
  };

  // Filters & View state
  const [selectedRelevance, setSelectedRelevance] = useState('All');
  const [selectedOrganism, setSelectedOrganism] = useState('All');
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  async function fetchPapers() {
    if (!user) {
      setPapers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('papers')
        .select('*')
        .order('added_at', { ascending: false });

      if (!error && data) {
        setPapers(data);
        if (data.length > 0) {
          const newest = data.reduce((max, row) => {
            const rowTime = new Date(row.last_updated || row.added_at).getTime();
            return rowTime > max ? rowTime : max;
          }, 0);
          setLastUpdatedAt(newest ? new Date(newest) : new Date());
        } else {
          setLastUpdatedAt(new Date());
        }
      }
    } catch (err) {
      console.error('Failed to fetch papers:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPapers();
  }, [user]);

  // Distinct relevance tags dynamically extracted from papers
  const distinctRelevanceTags = useMemo(() => {
    const set = new Set();
    papers.forEach((p) => {
      const tag = p.relevance_tag?.trim();
      if (tag) set.add(tag);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [papers]);

  // Distinct model organisms dynamically extracted from papers
  const distinctOrganisms = useMemo(() => {
    const set = new Set();
    papers.forEach((p) => {
      const org = p.model_organism?.trim();
      if (org) set.add(org);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [papers]);

  function handleSort(key) {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'asc' };
    });
  }

  // Filtered and sorted papers based on active filters and sort configuration
  const filteredAndSortedPapers = useMemo(() => {
    const filtered = papers.filter((p) => {
      const matchesRelevance =
        selectedRelevance === 'All' || p.relevance_tag === selectedRelevance;
      const matchesOrganism =
        selectedOrganism === 'All' || p.model_organism?.trim() === selectedOrganism;
      return matchesRelevance && matchesOrganism;
    });

    if (sortConfig.key) {
      filtered.sort((a, b) => {
        const valA = (a[sortConfig.key] || '').toString().toLowerCase();
        const valB = (b[sortConfig.key] || '').toString().toLowerCase();
        if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
        if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return filtered;
  }, [papers, selectedRelevance, selectedOrganism, sortConfig]);

  async function handleSavePaper(formData) {
    const isEditing = Boolean(formData.id);
    const now = new Date().toISOString();

    const payload = {
      user_id: user?.id,
      short_name: formData.short_name?.trim() || '',
      title: formData.title?.trim() || '',
      journal_year: formData.journal_year?.trim() || null,
      author: formData.author?.trim() || null,
      lab_institution: formData.lab_institution?.trim() || null,
      model_organism: formData.model_organism?.trim() || null,
      relevance_tag: formData.relevance_tag || 'Essential',
      point_of_paper: formData.point_of_paper?.trim() || null,
      key_methods: formData.key_methods?.trim() || null,
      tldr: formData.tldr?.trim() || null,
      methodological_overlap: formData.methodological_overlap?.trim() || null,
      conceptual_bridge: formData.conceptual_bridge?.trim() || null,
      immediate_application: formData.immediate_application?.trim() || null,
      lab_meeting_question: formData.lab_meeting_question?.trim() || null,
      last_updated: now,
    };

    if (isEditing) {
      const { error } = await supabase
        .from('papers')
        .update(payload)
        .eq('id', formData.id);

      if (error) throw error;
      setPapers((current) =>
        current.map((p) => (p.id === formData.id ? { ...p, ...payload } : p))
      );
    } else {
      payload.added_at = now;
      const { data, error } = await supabase
        .from('papers')
        .insert([payload])
        .select()
        .single();

      if (error) throw error;
      if (data) {
        setPapers((current) => [data, ...current]);
      }
    }
    setLastUpdatedAt(new Date());
  }

  async function handleDeletePaper(paperId) {
    try {
      const { error } = await supabase.from('papers').delete().eq('id', paperId);
      if (error) throw error;
      setPapers((current) => current.filter((p) => p.id !== paperId));
      setLastUpdatedAt(new Date());
    } catch (err) {
      console.error('Failed to delete paper:', err);
    }
  }

  function handleOpenAdd() {
    setEditingPaper(null);
    setModalOpen(true);
  }

  function handleOpenEdit(paper) {
    setEditingPaper(paper);
    setModalOpen(true);
  }

  const hasActiveFilters = selectedRelevance !== 'All' || selectedOrganism !== 'All';

  return (
    <section className="panel research-section-panel" aria-label="Paper Tracker">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-text)' }}>
            Paper Tracker
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
            Structured reading notes, methodological overlaps, and lab meeting questions.
          </p>
          <LastUpdatedLabel timestamp={lastUpdatedAt} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="toolbar-button"
            onClick={handleSyncClick}
            disabled={syncingToDrive}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontWeight: 600,
              padding: '8px 14px',
              borderRadius: '8px',
            }}
            title={
              !googleToken
                ? 'Connect Google Drive to sync'
                : savedSheetId
                ? 'Update master Google Sheet in Drive'
                : 'Choose folder and create master Google Sheet'
            }
          >
            {syncingToDrive ? (
              'Syncing...'
            ) : !googleToken ? (
              '🔌 Connect Drive to Sync'
            ) : (
              <>📊 Sync to Drive</>
            )}
          </button>
          {savedSheetId && (
            <a
              href={`https://docs.google.com/spreadsheets/d/${savedSheetId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="toolbar-button"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '0.82rem',
                textDecoration: 'none',
                color: 'var(--color-primary)',
                padding: '8px 12px',
                borderRadius: '8px',
              }}
              title="Open master Google Sheet"
            >
              📄 Open Sheet
            </a>
          )}
          <button
            type="button"
            className="toolbar-button"
            onClick={handleOpenAdd}
            style={{ background: 'var(--color-primary)', color: '#fff', fontWeight: 600, padding: '8px 16px', borderRadius: '8px' }}
          >
            + Add Paper
          </button>
        </div>
      </div>

      {/* Filter and View Controls Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          marginBottom: '20px',
          padding: '12px 16px',
          background: 'var(--color-surface)',
          borderRadius: '10px',
          border: '1px solid var(--color-border)',
        }}
      >
        {/* Left: Filters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Relevance Tag:
            </span>
            <select
              className="calc-select"
              value={selectedRelevance}
              onChange={(e) => setSelectedRelevance(e.target.value)}
              style={{ minWidth: '130px', padding: '6px 10px', fontSize: '0.84rem' }}
            >
              <option value="All">All</option>
              {distinctRelevanceTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Model Organism:
            </span>
            <select
              className="calc-select"
              value={selectedOrganism}
              onChange={(e) => setSelectedOrganism(e.target.value)}
              style={{ minWidth: '150px', padding: '6px 10px', fontSize: '0.84rem' }}
            >
              <option value="All">All</option>
              {distinctOrganisms.map((org) => (
                <option key={org} value={org}>
                  {org}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              className="toolbar-button"
              onClick={() => {
                setSelectedRelevance('All');
                setSelectedOrganism('All');
              }}
              style={{ fontSize: '0.76rem', padding: '4px 10px' }}
            >
              Reset Filters
            </button>
          )}
        </div>

        {/* Right: View Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            View:
          </span>
          <div
            style={{
              display: 'inline-flex',
              background: 'rgba(255, 255, 255, 0.05)',
              borderRadius: '8px',
              padding: '2px',
              border: '1px solid var(--color-border)',
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.82rem',
                fontWeight: 600,
                background: viewMode === 'cards' ? 'var(--color-primary)' : 'transparent',
                color: viewMode === 'cards' ? '#fff' : 'var(--color-text-muted)',
                transition: 'all 0.15s ease',
              }}
            >
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.82rem',
                fontWeight: 600,
                background: viewMode === 'table' ? 'var(--color-primary)' : 'transparent',
                color: viewMode === 'table' ? '#fff' : 'var(--color-text-muted)',
                transition: 'all 0.15s ease',
              }}
            >
              Table
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="panel" style={{ textAlign: 'center', padding: '32px' }}>
          <p className="panel-copy">Loading papers...</p>
        </div>
      ) : papers.length === 0 ? (
        <div className="panel" style={{ textAlign: 'center', padding: '48px 24px', border: '1px dashed var(--color-border)', borderRadius: '12px' }}>
          <div style={{ fontSize: '2rem', marginBottom: '12px' }}>📑</div>
          <h4 style={{ margin: '0 0 8px', fontSize: '1.1rem', color: 'var(--color-text)' }}>No papers logged yet</h4>
          <p style={{ margin: '0 0 16px', fontSize: '0.85rem', color: 'var(--color-text-muted)', maxWidth: '400px', marginLeft: 'auto', marginRight: 'auto' }}>
            Track key literature with structured fields for methodology, conceptual takeaways, and discussion points.
          </p>
          <button
            type="button"
            className="toolbar-button"
            onClick={handleOpenAdd}
            style={{ background: 'var(--color-primary)', color: '#fff', fontWeight: 600 }}
          >
            + Add Your First Paper
          </button>
        </div>
      ) : filteredAndSortedPapers.length === 0 ? (
        <div className="panel" style={{ textAlign: 'center', padding: '36px 24px', border: '1px dashed var(--color-border)', borderRadius: '12px' }}>
          <h4 style={{ margin: '0 0 8px', fontSize: '1rem', color: 'var(--color-text)' }}>No papers match the selected filters</h4>
          <p style={{ margin: '0 0 16px', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
            Try adjusting or clearing your tag or organism filter.
          </p>
          <button
            type="button"
            className="toolbar-button"
            onClick={() => {
              setSelectedRelevance('All');
              setSelectedOrganism('All');
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'cards' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
          {filteredAndSortedPapers.map((paper) => (
            <PaperCard key={paper.id} paper={paper} onEdit={handleOpenEdit} />
          ))}
        </div>
      ) : (
        <PaperTableView papers={filteredAndSortedPapers} onEdit={handleOpenEdit} sortConfig={sortConfig} onSort={handleSort} />
      )}

      {modalOpen && (
        <PaperModal
          initialValue={editingPaper}
          isEditing={Boolean(editingPaper)}
          onClose={() => {
            setModalOpen(false);
            setEditingPaper(null);
          }}
          onSave={handleSavePaper}
          onDelete={handleDeletePaper}
        />
      )}

      {driveMessage && (
        <div
          className="fixed bottom-4 right-4 bg-gray-800 text-white px-4 py-2 rounded-lg shadow-lg z-50"
          style={{
            position: 'fixed',
            bottom: '20px',
            right: '20px',
            background: '#1f2937',
            color: '#ffffff',
            padding: '10px 16px',
            borderRadius: '8px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
            zIndex: 9999,
            fontSize: '0.88rem',
            fontWeight: 600,
          }}
        >
          {driveMessage}
        </div>
      )}

      <DriveFolderPicker
        isOpen={folderPickerOpen}
        onClose={() => setFolderPickerOpen(false)}
        onSelect={handleFolderSelect}
        accessToken={googleToken}
        title="Choose folder for Paper Tracker"
      />
    </section>
  );
}
