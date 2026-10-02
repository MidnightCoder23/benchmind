import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LastUpdatedLabel from '../../components/shared/LastUpdatedLabel';

const categories = [
  { value: 'Experiment', label: 'Experiment', tone: 'lavender' },
  { value: 'Meeting', label: 'Meeting', tone: 'periwinkle' },
  { value: 'Hood Work', label: 'Hood Work', tone: 'mint' },
  { value: 'Presentation', label: 'Presentation', tone: 'butter' },
  { value: 'OOO', label: 'OOO', tone: 'blush' },
  { value: 'Admin', label: 'Admin', tone: 'silver' },
  { value: 'Training', label: 'Training', tone: 'peach' },
  { value: 'Data/Analysis', label: 'Data/Analysis', tone: 'sage' },
  { value: 'Reading/Writing', label: 'Reading/Writing', tone: 'rose' },
];

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `task_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function todayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 10);
}

function parseDate(value) {
  if (!value) {
    return null;
  }

  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatWeekLabel(startDate) {
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + 6);

  const startMonth = startDate.toLocaleDateString(undefined, { month: 'short' });
  const endMonth = endDate.toLocaleDateString(undefined, { month: 'short' });
  const startDay = startDate.getDate();
  const endDay = endDate.getDate();

  if (startMonth === endMonth) {
    return `${startMonth} ${startDay}-${endDay}`;
  }

  return `${startMonth} ${startDay}-${endMonth} ${endDay}`;
}

function startOfCurrentWeek(date = new Date()) {
  const copy = new Date(date);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function addDays(date, daysToAdd) {
  const next = new Date(date);
  next.setDate(next.getDate() + daysToAdd);
  return next;
}

function categoryMeta(category) {
  return categories.find((item) => item.value === category) ?? categories[0];
}

function exportWeekTsv(weekDates, tasks) {
  const lines = ['Day\tDate\tTasks'];
  days.forEach((dayLabel, index) => {
    const date = weekDates[index];
    const dayTasks = tasks.filter((task) => task.date === date);
    lines.push(
      [
        dayLabel,
        date,
        dayTasks.map((task) => `${task.category}: ${task.text}`).join(' | '),
      ].join('\t'),
    );
  });
  return lines.join('\n');
}

function TaskModal({ task, date, onClose, onSave, onDelete }) {
  const isEditing = !!task;
  const [text, setText] = useState(task?.text || '');
  const [category, setCategory] = useState(task?.category || 'Experiment');
  const [done, setDone] = useState(task?.done || false);

  function handleSubmit(event) {
    event.preventDefault();
    onSave({
      id: task?.id || makeId(),
      date: task?.date || date,
      text: text.trim(),
      category,
      done,
    });
  }

  return (
    <div className="lab-modal-backdrop" role="presentation" onClick={onClose}>
      <div className="lab-modal lab-modal-narrow" role="dialog" aria-modal="true" aria-label={isEditing ? "Edit task" : "Add task"} onClick={(event) => event.stopPropagation()}>
        <div className="lab-modal-header">
          <div>
            <h3>{isEditing ? 'Edit Task' : 'Add Task'}</h3>
            <p>{task?.date || date}</p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>
            Close
          </button>
        </div>

        <form className="lab-form" onSubmit={handleSubmit}>
          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Task</span>
            <input className="calc-input" type="text" value={text} onChange={(event) => setText(event.target.value)} required />
          </label>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Category</span>
            <select className="calc-select" value={category} onChange={(event) => setCategory(event.target.value)}>
              {categories.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          {isEditing && (
            <label className="calc-field calc-field-full" style={{ flexDirection: 'row', alignItems: 'center', gap: '12px', marginTop: '8px' }}>
              <input type="checkbox" checked={done} onChange={(event) => setDone(event.target.checked)} style={{ width: '18px', height: '18px' }} />
              <span className="calc-field-label" style={{ marginBottom: 0 }}>Mark as done</span>
            </label>
          )}

          <div className="lab-modal-actions">
            {isEditing && (
              <button type="button" className="toolbar-button" onClick={() => onDelete(task.id)} style={{ marginRight: 'auto', borderColor: '#ef4444', color: '#ef4444' }}>
                Delete
              </button>
            )}
            <button type="button" className="toolbar-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="toolbar-button">
              {isEditing ? 'Save changes' : 'Save task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function WeeklyPlanner() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalData, setModalData] = useState(null); // { task }
  const [activeCategory, setActiveCategory] = useState(() => {
    if (typeof window === 'undefined') return 'Experiment';
    return window.localStorage.getItem('benchmind_active_category') || 'Experiment';
  });
  const [inlineAddingDate, setInlineAddingDate] = useState(null);
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  useEffect(() => {
    async function fetchTasks() {
      setLoading(true);
      const { data, error } = await supabase
        .from('planner_tasks')
        .select('*')
        .order('task_date', { ascending: true });
      if (!error && data) {
        setTasks(data.map((row) => ({
          id: row.id,
          date: row.task_date,
          text: row.text,
          category: row.category,
          done: row.completed,
        })));
        setLastUpdatedAt(new Date());
      } else {
        setLastUpdatedAt(null);
      }
      setLoading(false);
    }
    fetchTasks();
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('benchmind_active_category', activeCategory);
    }
  }, [activeCategory]);

  const weekStarts = useMemo(() => {
    const start = startOfCurrentWeek();
    return [0, 1, 2, 3].map((offset) => addDays(start, (offset + weekOffset) * 7));
  }, [weekOffset]);

  const weekDates = useMemo(
    () => weekStarts.map((weekStart) => days.map((_, dayIndex) => addDays(weekStart, dayIndex).toISOString().slice(0, 10))),
    [weekStarts],
  );

  async function saveTask(task) {
    const record = {
      id: task.id,
      task_date: task.date,
      text: task.text,
      category: task.category,
      completed: task.done,
      user_id: user?.id,
    };

    const exists = tasks.find((t) => t.id === task.id);
    if (exists) {
      const { error } = await supabase
        .from('planner_tasks')
        .update(record)
        .eq('id', task.id);
      if (!error) {
        setTasks((current) => current.map((t) => t.id === task.id ? task : t));
      }
    } else {
      const { data, error } = await supabase
        .from('planner_tasks')
        .insert([record])
        .select()
        .single();
      if (!error && data) {
        setTasks((current) => [task, ...current]);
      }
    }
    setModalData(null);
    setInlineAddingDate(null);
  }

  async function deleteTask(id) {
    const { error } = await supabase
      .from('planner_tasks')
      .delete()
      .eq('id', id);
    if (!error) {
      setTasks((current) => current.filter((task) => task.id !== id));
    }
    setModalData(null);
  }

  async function moveTask(id, date) {
    const { error } = await supabase
      .from('planner_tasks')
      .update({ task_date: date })
      .eq('id', id);
    if (!error) {
      setTasks((current) => current.map((task) =>
        task.id === id ? { ...task, date } : task
      ));
    }
  }

  async function toggleTaskDone(taskId) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const nextDone = !task.done;

    setTasks((current) =>
      current.map((t) => (t.id === taskId ? { ...t, done: nextDone } : t))
    );

    try {
      await supabase
        .from('planner_tasks')
        .update({ completed: nextDone })
        .eq('id', taskId);
    } catch (err) {
      console.error(err);
    }
  }

  async function handleExportWeek() {
    const text = exportWeekTsv(weekDates[0], tasks);
    await window.navigator.clipboard?.writeText(text);
  }

  if (loading) return <div className="panel"><p className="panel-copy">Loading planner...</p></div>;

  return (
    <section className="lab-section-panel" aria-label="Weekly planner">
      <div className="workspace-intro">
        <h2>Weekly Planner</h2>
        <p>Map the week across experiments, meetings, and everything else that keeps the bench moving.</p>
        <LastUpdatedLabel timestamp={lastUpdatedAt} />
      </div>

      <div className="lab-toolbar">
        <div className="week-nav">
          <button type="button" className="toolbar-button" onClick={() => setWeekOffset((prev) => prev - 1)}>
            ←
          </button>
          <button type="button" className="toolbar-button" onClick={() => setWeekOffset(0)}>
            Current
          </button>
          <button type="button" className="toolbar-button" onClick={() => setWeekOffset((prev) => prev + 1)}>
            →
          </button>
        </div>
        <button type="button" className="toolbar-button" onClick={handleExportWeek}>
          Export week
        </button>
      </div>

      <div className="category-selector">
        {categories.map((cat) => (
          <button
            key={cat.value}
            type="button"
            className={`category-chip ${activeCategory === cat.value ? 'active' : ''}`}
            onClick={() => setActiveCategory(cat.value)}
          >
            <span className={`dot dot-${cat.tone}`} />
            {cat.label}
          </button>
        ))}
      </div>

      <div className="weekly-planner">
        <div className="weekly-grid weekly-grid-header">
          <div className="weekly-corner" />
          {weekStarts.map((weekStart) => {
            const isCurrentWeek = weekStart.toISOString().slice(0, 10) === startOfCurrentWeek().toISOString().slice(0, 10);
            return (
              <div key={weekStart.toISOString()} className="weekly-week-header">
                {formatWeekLabel(weekStart)}
                {isCurrentWeek && <span>Current week</span>}
              </div>
            );
          })}
        </div>

        {days.map((dayLabel, dayIndex) => (
          <div key={dayLabel} className="weekly-grid weekly-grid-row">
            <div className="weekly-day-label">{dayLabel}</div>
            {weekDates.map((week, weekIndex) => {
              const date = week[dayIndex];
              const isPast = date < todayIso();
              const cellTasks = tasks.filter((task) => task.date === date);

              return (
                <div
                  key={`${weekIndex}-${date}`}
                  className={`weekly-cell ${isPast ? 'weekly-cell-past' : ''}`}
                  role="button"
                  tabIndex={0}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'move';
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    const taskId = event.dataTransfer.getData('text/plain') || draggedTaskId;
                    if (!taskId) {
                      return;
                    }

                    moveTask(taskId, date);
                    setDraggedTaskId(null);
                  }}
                  onClick={() => setInlineAddingDate(date)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setInlineAddingDate(date);
                    }
                  }}
                >
                  <div className="weekly-cell-tasks">
                    {cellTasks.map((task) => {
                      const meta = categoryMeta(task.category);
                      return (
                        <div
                          role="button"
                          tabIndex={0}
                          key={task.id}
                          className={`task-pill task-pill-${meta.tone} ${task.done ? 'task-done' : ''}`}
                          draggable
                          onDragStart={(event) => {
                            setDraggedTaskId(task.id);
                            event.dataTransfer.effectAllowed = 'move';
                            event.dataTransfer.setData('text/plain', task.id);
                          }}
                          onClick={(event) => {
                            event.stopPropagation();
                            setModalData({ task });
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              event.stopPropagation();
                              setModalData({ task });
                            }
                          }}
                        >
                          <span
                            className={`dot dot-${meta.tone}`}
                            role="button"
                            tabIndex={0}
                            title={task.done ? 'Mark as incomplete' : 'Mark as complete'}
                            aria-label={task.done ? 'Mark as incomplete' : 'Mark as complete'}
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleTaskDone(task.id);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                event.stopPropagation();
                                toggleTaskDone(task.id);
                              }
                            }}
                          />
                          <span>{task.text}</span>
                        </div>
                      );
                    })}
                    {inlineAddingDate === date && (
                      <input
                        autoFocus
                        className={`inline-task-input inline-task-input-${categoryMeta(activeCategory).tone}`}
                        placeholder="Task name..."
                        onKeyDown={(event) => {
                          event.stopPropagation(); // Prevents cell keydown from capturing
                          if (event.key === 'Enter' && event.target.value.trim()) {
                            saveTask({
                              id: makeId(),
                              date,
                              text: event.target.value.trim(),
                              category: activeCategory,
                              done: false,
                            });
                          } else if (event.key === 'Escape') {
                            setInlineAddingDate(null);
                          }
                        }}
                        onBlur={() => setInlineAddingDate(null)}
                        onClick={(event) => event.stopPropagation()}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {modalData ? (
        <TaskModal
          task={modalData.task}
          onClose={() => setModalData(null)}
          onSave={saveTask}
          onDelete={deleteTask}
        />
      ) : null}
    </section>
  );
}
