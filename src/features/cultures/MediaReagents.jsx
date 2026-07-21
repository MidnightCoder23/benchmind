import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LastUpdatedLabel from '../../components/shared/LastUpdatedLabel';

const categories = ['Cell Culture Media', 'Supplement', 'Reagent', 'Freezing Media', 'Other'];
const units = ['mL', 'µL', 'mg', 'µg', '%', 'x'];

function todayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 10);
}

function parseDate(value) {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(value) {
  const parsed = parseDate(value);
  if (!parsed) return '--';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function isExpired(datePrepared, reminderDays) {
  if (!datePrepared || !reminderDays) return false;
  const prepDate = parseDate(datePrepared);
  if (!prepDate) return false;
  
  const expiryDate = new Date(prepDate);
  expiryDate.setDate(expiryDate.getDate() + Number(reminderDays));
  
  const today = parseDate(todayIso());
  return today > expiryDate;
}

async function fetchRecipes() {
  const { data, error } = await supabase
    .from('media_reagents')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) { console.error(error); return null; }
  return data.map(row => ({
    id: row.id,
    name: row.name,
    notes: row.notes || '',
    expiry_date: row.expiry_date,
    ...row.recipe,
  }));
}

function emptyRecipeForm() {
  return {
    name: '',
    category: 'Cell Culture Media',
    components: [{ id: crypto.randomUUID(), name: '', amount: '', unit: 'mL' }],
    notes: '',
    storage: '',
    reminderDays: '',
    datePrepared: todayIso(),
  };
}

function RecipeModal({ title, initialValue, onClose, onSave }) {
  const [form, setForm] = useState(initialValue);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function addComponent() {
    setForm((current) => ({
      ...current,
      components: [...current.components, { id: crypto.randomUUID(), name: '', amount: '', unit: 'mL' }],
    }));
  }

  function removeComponent(id) {
    setForm((current) => ({
      ...current,
      components: current.components.filter((c) => c.id !== id),
    }));
  }

  function updateComponent(id, field, value) {
    setForm((current) => ({
      ...current,
      components: current.components.map((c) => (c.id === id ? { ...c, [field]: value } : c)),
    }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    onSave({ ...form });
  }

  return (
    <div className="culture-modal-backdrop" role="presentation" onClick={onClose}>
      <div className="culture-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <div className="culture-modal-header">
          <div>
            <h3>{title}</h3>
            <p>Track your media and reagent preparations.</p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>
            Close
          </button>
        </div>

        <form className="culture-form" onSubmit={handleSubmit}>
          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Name</span>
            <input className="calc-input" type="text" value={form.name} onChange={(event) => update('name', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Category</span>
            <select className="calc-select" value={form.category} onChange={(event) => update('category', event.target.value)}>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Date Prepared</span>
            <input className="calc-input" type="date" value={form.datePrepared} onChange={(event) => update('datePrepared', event.target.value)} required />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Storage Conditions</span>
            <input className="calc-input" type="text" value={form.storage} onChange={(event) => update('storage', event.target.value)} placeholder="e.g. 4°C" />
          </label>

          <label className="calc-field">
            <span className="calc-field-label">Remake Reminder (days)</span>
            <input className="calc-input" type="number" min="1" value={form.reminderDays} onChange={(event) => update('reminderDays', event.target.value)} placeholder="e.g. 30" />
          </label>

          <div className="calc-field calc-field-full" style={{ marginTop: '16px' }}>
            <span className="calc-field-label">Components</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {form.components.map((comp) => (
                <div key={comp.id} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    className="calc-input"
                    style={{ flex: 2 }}
                    type="text"
                    placeholder="Component name"
                    value={comp.name}
                    onChange={(e) => updateComponent(comp.id, 'name', e.target.value)}
                    required
                  />
                  <input
                    className="calc-input"
                    style={{ flex: 1 }}
                    type="number"
                    step="any"
                    placeholder="Amount"
                    value={comp.amount}
                    onChange={(e) => updateComponent(comp.id, 'amount', e.target.value)}
                    required
                  />
                  <select
                    className="calc-select"
                    style={{ flex: 1 }}
                    value={comp.unit}
                    onChange={(e) => updateComponent(comp.id, 'unit', e.target.value)}
                  >
                    {units.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                  {form.components.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeComponent(comp.id)}
                      style={{ padding: '8px 12px', background: '#fee2e2', color: '#ef4444', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
                      aria-label="Remove component"
                    >
                      −
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={addComponent}
              style={{ marginTop: '8px', alignSelf: 'flex-start', padding: '6px 12px', fontSize: '0.8rem', fontWeight: '600', color: 'var(--color-primary)', background: 'var(--color-primary-light)', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
            >
              + Add Component
            </button>
          </div>

          <label className="calc-field calc-field-full" style={{ marginTop: '16px' }}>
            <span className="calc-field-label">Prep Notes</span>
            <textarea className="calc-input culture-textarea" value={form.notes} onChange={(event) => update('notes', event.target.value)} rows={3} placeholder="Additional preparation details..." />
          </label>

          <div className="culture-modal-actions" style={{ marginTop: '24px' }}>
            <button type="button" className="toolbar-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="toolbar-button">
              Save Recipe
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function MediaReagents() {
  const { user } = useAuth();
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeModal, setActiveModal] = useState(null);
  const [editingRecipeId, setEditingRecipeId] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  useEffect(() => {
    fetchRecipes().then(data => {
      if (data) {
        setRecipes(data);
        setLastUpdatedAt(new Date());
      } else {
        setRecipes([]);
        setLastUpdatedAt(null);
      }
      setLoading(false);
    });
  }, []);

  const filteredRecipes = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return recipes;

    return recipes.filter((recipe) =>
      [recipe.name, recipe.category].some((field) =>
        String(field).toLowerCase().includes(query)
      )
    );
  }, [recipes, search]);

  function openAddModal() {
    setEditingRecipeId(null);
    setActiveModal({
      mode: 'add',
      initialValue: emptyRecipeForm(),
    });
  }

  function openEditModal(recipe) {
    setEditingRecipeId(recipe.id);
    setActiveModal({
      mode: 'edit',
      initialValue: { ...recipe },
    });
  }

  function closeModal() {
    setActiveModal(null);
    setEditingRecipeId(null);
  }

  async function handleSave(recipe) {
    const { name, notes, reminderDays, datePrepared, category, components, storage } = recipe;
    const expiryDate = reminderDays && datePrepared
      ? (() => {
          const d = new Date(`${datePrepared}T00:00:00`);
          d.setDate(d.getDate() + Number(reminderDays));
          return d.toISOString().slice(0, 10);
        })()
      : null;

    const payload = {
      name,
      notes: notes || '',
      expiry_date: expiryDate,
      recipe: { category, components, storage, reminderDays, datePrepared },
      user_id: user?.id,
    };

    if (activeModal?.mode === 'add') {
      const { data, error } = await supabase
        .from('media_reagents')
        .insert([payload])
        .select()
        .single();
      if (!error) setRecipes(current => [{ ...payload, ...data.recipe, id: data.id, name: data.name, notes: data.notes, expiry_date: data.expiry_date }, ...current]);
    } else {
      const { error } = await supabase
        .from('media_reagents')
        .update(payload)
        .eq('id', editingRecipeId);
      if (!error) setRecipes(current =>
        current.map(r => r.id === editingRecipeId ? { ...r, ...payload, ...payload.recipe } : r)
      );
    }
    closeModal();
  }

  async function deleteRecipe(id) {
    const { error } = await supabase.from('media_reagents').delete().eq('id', id);
    if (!error) setRecipes(current => current.filter(r => r.id !== id));
  }

  return (
    <>
      <LastUpdatedLabel timestamp={lastUpdatedAt} />
      <div className="cultures-toolbar">
        <div className="cultures-toolbar-actions">
          <button type="button" className="toolbar-button" onClick={openAddModal}>
            Add Recipe
          </button>
        </div>

        <label className="cultures-search">
          <span className="sr-only">Search recipes</span>
          <input
            className="calc-input"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or category"
          />
        </label>
      </div>

      {loading ? (
        <div className="panel"><p className="panel-copy">Loading...</p></div>
      ) : filteredRecipes.length === 0 ? (
        <div className="panel">
          <p className="panel-copy">No media or reagents yet — add your first recipe to get started</p>
        </div>
      ) : (
        <div className="culture-grid">
          {filteredRecipes.map((recipe) => {
            const expired = recipe.expiry_date && new Date(recipe.expiry_date) < new Date();

            return (
              <article key={recipe.id} className="culture-card culture-card-neutral">
                <div className="culture-card-header">
                  <div>
                    <h3>{recipe.name || 'Untitled recipe'}</h3>
                    <div className="culture-badges">
                      <span className="culture-badge culture-badge-blue">{recipe.category}</span>
                    </div>
                  </div>
                </div>

                <div className="culture-card-body">
                  <div className="culture-card-row">
                    <span className="summary-label">Date Prepared</span>
                    <strong>{formatDate(recipe.datePrepared)}</strong>
                  </div>
                  {recipe.storage && (
                    <div className="culture-card-row">
                      <span className="summary-label">Storage</span>
                      <strong>{recipe.storage}</strong>
                    </div>
                  )}
                  {recipe.reminderDays && (
                    <div className="culture-card-row">
                      <span className="summary-label">Expiry / Remake</span>
                      <strong>{recipe.reminderDays} days</strong>
                    </div>
                  )}
                  
                  <div className="recipe-components-list" style={{ marginTop: '12px' }}>
                    <span className="summary-label" style={{ marginBottom: '8px', display: 'block' }}>Components</span>
                    <ul style={{ margin: 0, padding: 0, listStyle: 'none', fontSize: '0.85rem' }}>
                      {recipe.components?.map((comp, idx) => (
                        <li key={comp.id || idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid var(--color-border)' }}>
                          <span>{comp.name}</span>
                          <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>{comp.amount} {comp.unit}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {recipe.notes && (
                    <div className="culture-card-row" style={{ marginTop: '12px' }}>
                      <span className="summary-label">Notes</span>
                      <strong className="culture-notes-preview">{recipe.notes}</strong>
                    </div>
                  )}
                </div>

                <div className="culture-card-flags">
                  {recipe.expiry_date && (() => {
                    const exp = new Date(recipe.expiry_date);
                    const today = new Date();
                    const daysLeft = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
                    return daysLeft > 0 && daysLeft <= 5
                      ? <span className="culture-flag culture-flag-yellow">Expiring Soon ({daysLeft}d)</span>
                      : null;
                  })()}
                  {expired ? (
                    <span className="culture-flag culture-flag-red">Expired / Remake Needed</span>
                  ) : null}
                </div>

                <div className="culture-card-actions">
                  <button type="button" className="toolbar-button" onClick={() => openEditModal(recipe)}>
                    Edit
                  </button>
                  <button type="button" className="toolbar-button" onClick={() => deleteRecipe(recipe.id)}>
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeModal ? (
        <RecipeModal
          title={activeModal.mode === 'edit' ? 'Edit Recipe' : 'Add Recipe'}
          initialValue={activeModal.initialValue}
          onClose={closeModal}
          onSave={handleSave}
        />
      ) : null}
    </>
  );
}
