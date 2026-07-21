import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LastUpdatedLabel from '../../components/shared/LastUpdatedLabel';
const colors = ['yellow', 'pink', 'blue', 'green', 'purple'];

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `note_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function colorLabel(color) {
  return `sticky-note-${color}`;
}

export default function StickyNotes() {
  const { user } = useAuth();
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  useEffect(() => {
    async function fetchNotes() {
      setLoading(true);
      const { data, error } = await supabase
        .from('sticky_notes')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        setNotes(data.map((row) => ({
          id: row.id,
          text: row.content,
          color: row.color,
          done: false,
          createdAt: new Date(row.created_at).getTime(),
        })));
        setLastUpdatedAt(new Date());
      } else {
        setLastUpdatedAt(null);
      }
      setLoading(false);
    }
    fetchNotes();
  }, []);

  const sortedNotes = useMemo(() => {
    return [...notes].sort((a, b) => {
      if (a.done !== b.done) {
        return a.done ? 1 : -1;
      }

      return Number(b.createdAt) - Number(a.createdAt);
    });
  }, [notes]);

  async function addNote() {
    const newNote = {
      id: makeId(),
      text: '',
      color: 'yellow',
      done: false,
      createdAt: Date.now(),
    };
    const { data, error } = await supabase
      .from('sticky_notes')
      .insert([{ id: newNote.id, content: '', color: 'yellow', user_id: user?.id }])
      .select()
      .single();
    if (!error && data) {
      setNotes((current) => [newNote, ...current]);
    }
  }

  async function updateNote(id, field, value) {
    const dbField = field === 'text' ? 'content' : field;
    await supabase
      .from('sticky_notes')
      .update({ [dbField]: value })
      .eq('id', id);
    setNotes((current) => current.map((note) =>
      note.id === id ? { ...note, [field]: value } : note
    ));
  }

  async function deleteNote(id) {
    await supabase.from('sticky_notes').delete().eq('id', id);
    setNotes((current) => current.filter((note) => note.id !== id));
    if (editingId === id) setEditingId(null);
  }

  async function toggleDone(id) {
    setNotes((current) => current.map((note) =>
      note.id === id ? { ...note, done: !note.done } : note
    ));
  }

  if (loading) return <div className="panel"><p className="panel-copy">Loading notes...</p></div>;

  return (
    <section className="lab-section-panel" aria-label="Sticky notes">
      <div className="workspace-intro">
        <h2>Sticky Notes</h2>
        <p>Use them for quick reminders, brainstorms, and the bits you want to keep at hand.</p>
        <LastUpdatedLabel timestamp={lastUpdatedAt} />
      </div>

      <div className="lab-toolbar">
        <button type="button" className="toolbar-button" onClick={addNote}>
          Add Note
        </button>
      </div>

      {sortedNotes.length === 0 ? (
        <div className="panel">
          <p className="panel-copy">No sticky notes yet — add one to capture a quick thought.</p>
        </div>
      ) : (
        <div className="sticky-grid">
          {sortedNotes.map((note) => (
            <article key={note.id} className={`sticky-note ${colorLabel(note.color)} ${note.done ? 'sticky-note-done' : ''}`}>
              <button type="button" className="sticky-note-remove" onClick={() => deleteNote(note.id)} aria-label="Delete note">
                ×
              </button>

              <div className="sticky-note-topline">
                <label className="sticky-note-check">
                  <input type="checkbox" checked={note.done} onChange={() => toggleDone(note.id)} />
                  Done
                </label>

                <select className="sticky-note-color" value={note.color} onChange={(event) => updateNote(note.id, 'color', event.target.value)}>
                  {colors.map((color) => (
                    <option key={color} value={color}>
                      {color}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sticky-note-content" onClick={() => setEditingId(note.id)}>
                {editingId === note.id ? (
                  <textarea
                    className="sticky-note-editor"
                    value={note.text}
                    autoFocus
                    onChange={(event) => updateNote(note.id, 'text', event.target.value)}
                    onBlur={() => setEditingId(null)}
                    onKeyDown={(event) => {
                      event.stopPropagation();
                    }}
                  />
                ) : (
                  <p className="sticky-note-text">{note.text || 'Click to edit'}</p>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
