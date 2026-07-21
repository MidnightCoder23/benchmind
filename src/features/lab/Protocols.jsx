import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LastUpdatedLabel from '../../components/shared/LastUpdatedLabel';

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

function emptyProtocolForm() {
  return {
    title: '',
    category: 'Cell Culture',
    notes: '',
    driveUrl: '',
  };
}

function ProtocolModal({ modalTitle, initialValue, onClose, onSave }) {
  const [form, setForm] = useState(initialValue);
  const [error, setError] = useState('');

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!form.title.trim()) {
      setError('Please enter a title.');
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
            <p>Add a protocol with a link to your Google Drive document.</p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>Close</button>
        </div>

        <form className="lab-form" onSubmit={handleSubmit}>
          {error && <div style={{ padding: '8px 12px', background: '#fee2e2', color: '#ef4444', borderRadius: '4px', marginBottom: '16px', fontSize: '0.85rem', fontWeight: 600 }}>{error}</div>}

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Title</span>
            <input className="calc-input" type="text" value={form.title} onChange={(e) => update('title', e.target.value)} required />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Category</span>
            <select className="calc-select" value={form.category} onChange={(e) => update('category', e.target.value)}>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Google Drive Link</span>
            <input className="calc-input" type="url" value={form.driveUrl} onChange={(e) => update('driveUrl', e.target.value)} placeholder="https://drive.google.com/file/d/..." />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Notes</span>
            <textarea className="calc-input culture-textarea" value={form.notes} onChange={(e) => update('notes', e.target.value)} rows={3} placeholder="General protocol notes or safety warnings..." />
          </label>

          <div className="lab-modal-actions" style={{ marginTop: '24px' }}>
            <button type="button" className="toolbar-button" onClick={onClose}>Cancel</button>
            <button type="submit" className="toolbar-button">Save Protocol</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ProtocolCard({ protocol, onEdit, onDelete, onAddComment }) {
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
    <article className="culture-card culture-card-neutral" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="culture-card-header">
        <div>
          <h3>{protocol.title || 'Untitled Protocol'}</h3>
          <div className="culture-badges">
            <span className={`culture-badge culture-badge-${tone}`}>{protocol.category}</span>
          </div>
        </div>
      </div>

      <div className="culture-card-body" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {protocol.driveUrl ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
            <span className="summary-label">Google Drive Document</span>
            <a href={protocol.driveUrl} target="_blank" rel="noopener noreferrer" style={{ padding: '6px 12px', fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-primary)', background: 'var(--color-primary-light)', border: 'none', borderRadius: '4px', cursor: 'pointer', textDecoration: 'none' }}>
              Open →
            </a>
          </div>
        ) : (
          <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-border)', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
            No document linked yet
          </div>
        )}

        {protocol.notes && (
          <div className="culture-card-row">
            <span className="summary-label">Notes</span>
            <strong>{protocol.notes}</strong>
          </div>
        )}

        {protocol.comments?.length > 0 && (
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

      <div style={{ padding: '12px', background: '#f8fafc', borderTop: '1px solid var(--color-border)' }}>
        <form onSubmit={handleAddComment} style={{ display: 'flex', gap: '8px' }}>
          <input className="calc-input" style={{ flex: 1, padding: '6px 10px', fontSize: '0.85rem' }} type="text" placeholder="Add a comment or observation..." value={newComment} onChange={(e) => setNewComment(e.target.value)} />
          <button type="submit" disabled={!newComment.trim()} style={{ padding: '6px 12px', background: newComment.trim() ? 'var(--color-primary)' : 'var(--color-border)', color: newComment.trim() ? '#fff' : 'var(--color-text-muted)', border: 'none', borderRadius: '4px', cursor: newComment.trim() ? 'pointer' : 'default', fontWeight: 600, fontSize: '0.85rem' }}>
            Add
          </button>
        </form>
      </div>

      <div className="culture-card-actions" style={{ padding: '12px 16px' }}>
        <button type="button" className="toolbar-button" onClick={() => onEdit(protocol)}>Edit Details</button>
        <button type="button" className="toolbar-button" onClick={() => onDelete(protocol.id)}>Delete</button>
      </div>
    </article>
  );
}

export default function Protocols() {
  const { user } = useAuth();
  const [protocols, setProtocols] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeModal, setActiveModal] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  useEffect(() => {
    async function fetchProtocols() {
      setLoading(true);
      const { data, error } = await supabase
        .from('protocols')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        setProtocols(data.map(row => ({
          id: row.id,
          title: row.title,
          category: row.category || 'Other',
          notes: row.notes || '',
          driveUrl: row.pdf_url || '',
          comments: Array.isArray(row.comments) ? row.comments : [],
        })));
        setLastUpdatedAt(new Date());
      } else {
        setLastUpdatedAt(null);
      }
      setLoading(false);
    }
    fetchProtocols();
  }, []);

  const filteredProtocols = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return protocols;
    return protocols.filter((p) =>
      [p.title, p.category].some((f) => String(f).toLowerCase().includes(query))
    );
  }, [protocols, search]);

  async function handleSave(protocol) {
    const record = {
      id: protocol.id,
      title: protocol.title,
      category: protocol.category,
      notes: protocol.notes,
      pdf_url: protocol.driveUrl,
      comments: protocol.comments || [],
      user_id: user?.id,
    };

    if (activeModal?.mode === 'add') {
      const { data, error } = await supabase
        .from('protocols')
        .insert([record])
        .select()
        .single();
      if (!error && data) {
        setProtocols(current => [protocol, ...current]);
      }
    } else {
      const { error } = await supabase
        .from('protocols')
        .update(record)
        .eq('id', protocol.id);
      if (!error) {
        setProtocols(current => current.map(p => p.id === protocol.id ? protocol : p));
      }
    }
    setActiveModal(null);
  }

  async function deleteProtocol(id) {
    const { error } = await supabase.from('protocols').delete().eq('id', id);
    if (!error) {
      setProtocols(current => current.filter(p => p.id !== id));
    }
  }

  async function handleAddComment(protocolId, comment) {
    const protocol = protocols.find(p => p.id === protocolId);
    if (!protocol) return;
    const updatedComments = [...(protocol.comments || []), comment];
    const { error } = await supabase
      .from('protocols')
      .update({ comments: updatedComments })
      .eq('id', protocolId);
    if (!error) {
      setProtocols(current => current.map(p =>
        p.id === protocolId ? { ...p, comments: updatedComments } : p
      ));
    }
  }

  if (loading) return <div className="panel"><p className="panel-copy">Loading protocols...</p></div>;

  return (
    <>
      <LastUpdatedLabel timestamp={lastUpdatedAt} />
      <div className="lab-toolbar" style={{ marginBottom: '24px' }}>
        <div className="week-nav">
          <button type="button" className="toolbar-button" onClick={() => setActiveModal({ mode: 'add', initialValue: emptyProtocolForm() })}>
            Add Protocol
          </button>
        </div>
        <label className="cultures-search">
          <span className="sr-only">Search protocols</span>
          <input className="calc-input" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by title or category" />
        </label>
      </div>

      {filteredProtocols.length === 0 ? (
        <div className="panel">
          <p className="panel-copy">No protocols yet — add your first SOP to get started.</p>
        </div>
      ) : (
        <div className="culture-grid">
          {filteredProtocols.map((protocol) => (
            <ProtocolCard
              key={protocol.id}
              protocol={protocol}
              onEdit={(p) => setActiveModal({ mode: 'edit', initialValue: p })}
              onDelete={deleteProtocol}
              onAddComment={handleAddComment}
            />
          ))}
        </div>
      )}

      {activeModal && (
        <ProtocolModal
          modalTitle={activeModal.mode === 'edit' ? 'Edit Protocol' : 'Add Protocol'}
          initialValue={activeModal.initialValue}
          onClose={() => setActiveModal(null)}
          onSave={handleSave}
        />
      )}
    </>
  );
}
