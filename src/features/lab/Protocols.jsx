import { useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'benchmind_protocols';

const categories = [
  'Cell Culture',
  'Molecular Biology',
  'Viral Work',
  'Protein',
  'Imaging',
  'Other',
];

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `protocol_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function loadProtocols() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveProtocols(protocols) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(protocols));
}

function emptyProtocolForm() {
  return {
    title: '',
    category: 'Cell Culture',
    notes: '',
    fileName: '',
    fileType: '',
    fileBase64: '',
  };
}

function DocumentViewerModal({ protocol, onClose }) {
  const isPdf = protocol.fileType === 'application/pdf';

  function handleDownload() {
    const link = document.createElement('a');
    link.href = protocol.fileBase64;
    link.download = protocol.fileName || 'protocol-document';
    link.click();
  }

  return (
    <div className="lab-modal-backdrop" role="presentation" onClick={onClose}>
      <div 
        className="lab-modal" 
        role="dialog" 
        aria-modal="true" 
        aria-label={`Viewing ${protocol.title}`} 
        onClick={(event) => event.stopPropagation()}
        style={{ maxWidth: '800px', width: '90vw', height: '85vh', display: 'flex', flexDirection: 'column' }}
      >
        <div className="lab-modal-header" style={{ paddingBottom: '16px', borderBottom: '1px solid var(--color-border)' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--color-primary)' }}>{protocol.title}</h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>{protocol.fileName}</p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>
            Close
          </button>
        </div>

        <div style={{ flex: 1, padding: '16px 0', overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#f8fafc' }}>
          {isPdf ? (
            <iframe 
              src={`${protocol.fileBase64}#toolbar=0`} 
              style={{ width: '100%', height: '100%', border: 'none' }} 
              title={protocol.fileName}
            />
          ) : (
            <div style={{ textAlign: 'center' }}>
              <p style={{ marginBottom: '16px', color: 'var(--color-text-muted)' }}>This document format requires downloading to view.</p>
              <button type="button" className="toolbar-button" onClick={handleDownload} style={{ background: 'var(--color-primary)', color: '#fff' }}>
                Download {protocol.fileName}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ProtocolModal({ modalTitle, initialValue, onClose, onSave }) {
  const [form, setForm] = useState(initialValue);
  const [error, setError] = useState('');

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function handleFileChange(e) {
    const file = e.target.files[0];
    setError('');
    
    if (!file) return;

    // Optional limit check (e.g., 2MB to be safe with localStorage limits)
    if (file.size > 2 * 1024 * 1024) {
      setError('File is too large. Please select a file smaller than 2MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setForm(current => ({
        ...current,
        fileName: file.name,
        fileType: file.type || getExtensionType(file.name),
        fileBase64: event.target.result
      }));
    };
    reader.onerror = () => {
      setError('Failed to read file.');
    };
    reader.readAsDataURL(file);
  }

  function getExtensionType(filename) {
    if (filename.endsWith('.pdf')) return 'application/pdf';
    if (filename.endsWith('.doc') || filename.endsWith('.docx')) return 'application/msword';
    return '';
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!form.fileBase64) {
      setError('Please upload a protocol document.');
      return;
    }
    onSave({ ...form, id: form.id || makeId(), comments: form.comments || [] });
  }

  return (
    <div className="lab-modal-backdrop" role="presentation" onClick={onClose}>
      <div className="lab-modal" role="dialog" aria-modal="true" aria-label={modalTitle} onClick={(event) => event.stopPropagation()} style={{ maxWidth: '600px' }}>
        <div className="lab-modal-header">
          <div>
            <h3>{modalTitle}</h3>
            <p>Upload a PDF or Word document as your standard operating procedure.</p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>
            Close
          </button>
        </div>

        <form className="lab-form" onSubmit={handleSubmit}>
          {error && <div style={{ padding: '8px 12px', background: '#fee2e2', color: '#ef4444', borderRadius: '4px', marginBottom: '16px', fontSize: '0.85rem', fontWeight: 600 }}>{error}</div>}

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Title</span>
            <input className="calc-input" type="text" value={form.title} onChange={(event) => update('title', event.target.value)} required />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Category</span>
            <select className="calc-select" value={form.category} onChange={(event) => update('category', event.target.value)}>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <div className="calc-field calc-field-full" style={{ marginTop: '16px' }}>
            <span className="calc-field-label">Protocol Document (PDF or Word)</span>
            <input 
              type="file" 
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" 
              onChange={handleFileChange}
              style={{ padding: '8px 0' }}
            />
            {form.fileName && (
              <div style={{ marginTop: '8px', fontSize: '0.85rem', color: 'var(--color-primary)', fontWeight: 600 }}>
                Selected: {form.fileName}
              </div>
            )}
          </div>

          <label className="calc-field calc-field-full" style={{ marginTop: '16px' }}>
            <span className="calc-field-label">Notes / General Comments</span>
            <textarea className="calc-input culture-textarea" value={form.notes} onChange={(event) => update('notes', event.target.value)} rows={3} placeholder="General protocol notes or safety warnings..." />
          </label>

          <div className="lab-modal-actions" style={{ marginTop: '24px' }}>
            <button type="button" className="toolbar-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="toolbar-button">
              Save Protocol
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ProtocolCard({ protocol, onEdit, onDelete, onAddComment, onView }) {
  const [newComment, setNewComment] = useState('');

  function handleAddComment(e) {
    e.preventDefault();
    if (!newComment.trim()) return;
    
    onAddComment(protocol.id, {
      text: newComment.trim(),
      timestamp: new Date().toISOString(),
      id: makeId()
    });
    setNewComment('');
  }

  const categoryToneMap = {
    'Cell Culture': 'green',
    'Molecular Biology': 'purple',
    'Viral Work': 'deepred',
    'Protein': 'orange',
    'Imaging': 'blue',
    'Other': 'grey',
  };

  const tone = categoryToneMap[protocol.category] || 'neutral';

  return (
    <article className={`culture-card culture-card-neutral`} style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="culture-card-header">
        <div>
          <h3>{protocol.title || 'Untitled Protocol'}</h3>
          <div className="culture-badges">
            <span className={`culture-badge culture-badge-${tone}`}>{protocol.category}</span>
          </div>
        </div>
      </div>

      <div className="culture-card-body" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
        
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', overflow: 'hidden' }}>
            <span className="summary-label">Document</span>
            <span style={{ fontSize: '0.85rem', color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{protocol.fileName}</span>
          </div>
          <button 
            type="button" 
            onClick={() => onView(protocol)}
            style={{ flexShrink: 0, padding: '6px 12px', fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-primary)', background: 'var(--color-primary-light)', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
          >
            View
          </button>
        </div>

        {protocol.notes && (
          <div className="culture-card-row">
            <span className="summary-label">Notes</span>
            <strong className="culture-notes-preview">{protocol.notes}</strong>
          </div>
        )}

        {(protocol.comments?.length > 0) && (
          <div style={{ paddingTop: '8px', borderTop: '1px solid var(--color-border)' }}>
            <span className="summary-label" style={{ marginBottom: '8px', display: 'block' }}>Comments Log</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {protocol.comments.map(c => (
                <div key={c.id} style={{ background: 'var(--color-surface)', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--color-border)', fontSize: '0.85rem' }}>
                  <p style={{ margin: '0 0 4px', color: 'var(--color-text)' }}>{c.text}</p>
                  <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                    {new Date(c.timestamp).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div style={{ padding: '12px', background: '#f8fafc', borderTop: '1px solid var(--color-border)', borderBottomLeftRadius: '12px', borderBottomRightRadius: '12px' }}>
        <form onSubmit={handleAddComment} style={{ display: 'flex', gap: '8px' }}>
          <input
            className="calc-input"
            style={{ flex: 1, padding: '6px 10px', fontSize: '0.85rem' }}
            type="text"
            placeholder="Add a comment or observation..."
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
          />
          <button
            type="submit"
            disabled={!newComment.trim()}
            style={{ padding: '6px 12px', background: newComment.trim() ? 'var(--color-primary)' : 'var(--color-border)', color: newComment.trim() ? '#fff' : 'var(--color-text-muted)', border: 'none', borderRadius: '4px', cursor: newComment.trim() ? 'pointer' : 'default', fontWeight: 600, fontSize: '0.85rem' }}
          >
            Add
          </button>
        </form>
      </div>

      <div className="culture-card-actions" style={{ padding: '12px 16px', background: '#fff', borderTop: 'none' }}>
        <button type="button" className="toolbar-button" onClick={() => onEdit(protocol)}>
          Edit Details
        </button>
        <button type="button" className="toolbar-button" onClick={() => onDelete(protocol.id)}>
          Delete
        </button>
      </div>
    </article>
  );
}

export default function Protocols() {
  const [protocols, setProtocols] = useState(() => loadProtocols());
  const [search, setSearch] = useState('');
  const [activeModal, setActiveModal] = useState(null);
  const [viewingProtocol, setViewingProtocol] = useState(null);

  useEffect(() => {
    saveProtocols(protocols);
  }, [protocols]);

  const filteredProtocols = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return protocols;

    return protocols.filter((protocol) =>
      [protocol.title, protocol.category, protocol.fileName].some((field) =>
        String(field).toLowerCase().includes(query)
      )
    );
  }, [protocols, search]);

  function openAddModal() {
    setActiveModal({
      mode: 'add',
      initialValue: emptyProtocolForm(),
    });
  }

  function openEditModal(protocol) {
    setActiveModal({
      mode: 'edit',
      initialValue: { ...protocol },
    });
  }

  function closeModal() {
    setActiveModal(null);
  }

  function handleSave(protocol) {
    if (activeModal?.mode === 'add') {
      setProtocols((current) => [protocol, ...current]);
    } else {
      setProtocols((current) =>
        current.map((p) => (p.id === protocol.id ? protocol : p))
      );
    }
    closeModal();
  }

  function deleteProtocol(id) {
    setProtocols((current) => current.filter((p) => p.id !== id));
  }

  function handleAddComment(protocolId, comment) {
    setProtocols((current) =>
      current.map((p) =>
        p.id === protocolId
          ? { ...p, comments: [...(p.comments || []), comment] }
          : p
      )
    );
  }

  return (
    <>
      <div className="lab-toolbar" style={{ marginBottom: '24px' }}>
        <div className="week-nav">
          <button type="button" className="toolbar-button" onClick={openAddModal}>
            Add Protocol
          </button>
        </div>
        <label className="cultures-search">
          <span className="sr-only">Search protocols</span>
          <input
            className="calc-input"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by title or category"
          />
        </label>
      </div>

      {filteredProtocols.length === 0 ? (
        <div className="panel">
          <p className="panel-copy">No protocols yet — add your first SOP document to get started.</p>
        </div>
      ) : (
        <div className="culture-grid">
          {filteredProtocols.map((protocol) => (
            <ProtocolCard
              key={protocol.id}
              protocol={protocol}
              onEdit={openEditModal}
              onDelete={deleteProtocol}
              onAddComment={handleAddComment}
              onView={(p) => setViewingProtocol(p)}
            />
          ))}
        </div>
      )}

      {activeModal ? (
        <ProtocolModal
          modalTitle={activeModal.mode === 'edit' ? 'Edit Protocol' : 'Add Protocol'}
          initialValue={activeModal.initialValue}
          onClose={closeModal}
          onSave={handleSave}
        />
      ) : null}

      {viewingProtocol && (
        <DocumentViewerModal 
          protocol={viewingProtocol} 
          onClose={() => setViewingProtocol(null)} 
        />
      )}
    </>
  );
}
