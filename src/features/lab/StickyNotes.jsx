import { useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'benchmind_sticky_notes';
const colors = ['yellow', 'pink', 'blue', 'green', 'purple'];

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `note_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function loadNotes() {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.map((note, index) => ({
      id: note.id || makeId(),
      text: note.text || '',
      color: note.color || 'yellow',
      done: Boolean(note.done),
      createdAt: note.createdAt || index,
    }));
  } catch {
    return [];
  }
}

function saveNotes(notes) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
}

function colorLabel(color) {
  return `sticky-note-${color}`;
}

export default function StickyNotes() {
  const [notes, setNotes] = useState(() => loadNotes());
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    saveNotes(notes);
  }, [notes]);

  const sortedNotes = useMemo(() => {
    return [...notes].sort((a, b) => {
      if (a.done !== b.done) {
        return a.done ? 1 : -1;
      }

      return Number(b.createdAt) - Number(a.createdAt);
    });
  }, [notes]);

  function addNote() {
    setNotes((current) => [
      {
        id: makeId(),
        text: '',
        color: 'yellow',
        done: false,
        createdAt: Date.now(),
      },
      ...current,
    ]);
  }

  function updateNote(id, field, value) {
    setNotes((current) => current.map((note) => (note.id === id ? { ...note, [field]: value } : note)));
  }

  function deleteNote(id) {
    setNotes((current) => current.filter((note) => note.id !== id));
    if (editingId === id) {
      setEditingId(null);
    }
  }

  function toggleDone(id) {
    setNotes((current) => current.map((note) => (note.id === id ? { ...note, done: !note.done } : note)));
  }

  return (
    <section className="lab-section-panel" aria-label="Sticky notes">
      <div className="workspace-intro">
        <h2>Sticky Notes</h2>
        <p>Use them for quick reminders, brainstorms, and the bits you want to keep at hand.</p>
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
