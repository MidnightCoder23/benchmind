import { useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'benchmind_weekly_planner';

const categories = [
  { value: 'Experiment', label: 'Experiment', emoji: '🔵', tone: 'blue' },
  { value: 'Lab Meeting', label: 'Lab Meeting', emoji: '🟣', tone: 'purple' },
  { value: 'Presentation', label: 'Presentation', emoji: '🟠', tone: 'orange' },
  { value: 'OOO', label: 'OOO', emoji: '🔴', tone: 'red' },
  { value: 'Cell Culture', label: 'Cell Culture', emoji: '🟢', tone: 'green' },
  { value: 'Restocking/Misc', label: 'Restocking/Misc', emoji: '🟡', tone: 'yellow' },
  { value: 'Training', label: 'Training', emoji: '⚪', tone: 'grey' },
];

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `task_${Date.now()}_${Math.random().toString(16).slice(2)}`;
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

function formatWeekLabel(startDate) {
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + 4);

  const startMonth = startDate.toLocaleDateString(undefined, { month: 'short' });
  const endMonth = endDate.toLocaleDateString(undefined, { month: 'short' });
  const startDay = startDate.getDate();
  const endDay = endDate.getDate();

  if (startMonth === endMonth) {
    return `${startMonth} ${startDay}-${endDay}`;
  }

  return `${startMonth} ${startDay}-${endMonth} ${endDay}`;
}

function loadTasks() {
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

    return parsed.map((task) => ({
      id: task.id || makeId(),
      date: task.date || todayIso(),
      text: task.text || '',
      category: task.category || 'Experiment',
    }));
  } catch {
    return [];
  }
}

function saveTasks(tasks) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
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

function TaskModal({ date, onClose, onSave }) {
  const [text, setText] = useState('');
  const [category, setCategory] = useState('Experiment');

  function handleSubmit(event) {
    event.preventDefault();
    onSave({
      id: makeId(),
      date,
      text: text.trim(),
      category,
    });
  }

  return (
    <div className="lab-modal-backdrop" role="presentation" onClick={onClose}>
      <div className="lab-modal lab-modal-narrow" role="dialog" aria-modal="true" aria-label="Add task" onClick={(event) => event.stopPropagation()}>
        <div className="lab-modal-header">
          <div>
            <h3>Add Task</h3>
            <p>{date}</p>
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
                  {item.emoji} {item.label}
                </option>
              ))}
            </select>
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
      </div>
    </div>
  );
}

export default function WeeklyPlanner() {
  const [tasks, setTasks] = useState(() => loadTasks());
  const [activeDate, setActiveDate] = useState(null);
  const [draggedTaskId, setDraggedTaskId] = useState(null);

  useEffect(() => {
    saveTasks(tasks);
  }, [tasks]);

  const weekStarts = useMemo(() => {
    const start = startOfCurrentWeek();
    return [0, 1, 2, 3].map((offset) => addDays(start, offset * 7));
  }, []);

  const weekDates = useMemo(
    () => weekStarts.map((weekStart) => days.map((_, dayIndex) => addDays(weekStart, dayIndex).toISOString().slice(0, 10))),
    [weekStarts],
  );

  function addTask(task) {
    setTasks((current) => [task, ...current]);
    setActiveDate(null);
  }

  function deleteTask(id) {
    setTasks((current) => current.filter((task) => task.id !== id));
  }

  function moveTask(id, date) {
    setTasks((current) =>
      current.map((task) =>
        task.id === id
          ? {
              ...task,
              date,
            }
          : task,
      ),
    );
  }

  async function handleExportWeek() {
    const text = exportWeekTsv(weekDates[0], tasks);
    await window.navigator.clipboard?.writeText(text);
  }

  return (
    <section className="lab-section-panel" aria-label="Weekly planner">
      <div className="workspace-intro">
        <h2>Weekly Planner</h2>
        <p>Map the week across experiments, meetings, and everything else that keeps the bench moving.</p>
      </div>

      <div className="lab-toolbar">
        <button type="button" className="toolbar-button" onClick={handleExportWeek}>
          Export week
        </button>
      </div>

      <div className="weekly-planner">
        <div className="weekly-grid weekly-grid-header">
          <div className="weekly-corner" />
          {weekStarts.map((weekStart, index) => (
            <div key={weekStart.toISOString()} className="weekly-week-header">
              {formatWeekLabel(weekStart)}
              <span>{index === 0 ? 'Current week' : `Week +${index}`}</span>
            </div>
          ))}
        </div>

        {days.map((dayLabel, dayIndex) => (
          <div key={dayLabel} className="weekly-grid weekly-grid-row">
            <div className="weekly-day-label">{dayLabel}</div>
            {weekDates.map((week, weekIndex) => {
              const date = week[dayIndex];
              const cellTasks = tasks.filter((task) => task.date === date);

              return (
                <div
                  key={`${weekIndex}-${date}`}
                  className="weekly-cell"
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
                  onClick={() => setActiveDate(date)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setActiveDate(date);
                    }
                  }}
                >
                  <div className="weekly-cell-date">{date}</div>
                  <div className="weekly-cell-tasks">
                    {cellTasks.map((task) => {
                      const meta = categoryMeta(task.category);
                      return (
                        <button
                          type="button"
                          key={task.id}
                          className={`task-pill task-pill-${meta.tone}`}
                          draggable
                          onDragStart={(event) => {
                            setDraggedTaskId(task.id);
                            event.dataTransfer.effectAllowed = 'move';
                            event.dataTransfer.setData('text/plain', task.id);
                          }}
                          onClick={(event) => {
                            event.stopPropagation();
                            deleteTask(task.id);
                          }}
                        >
                          {task.text}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {activeDate ? (
        <TaskModal date={activeDate} onClose={() => setActiveDate(null)} onSave={addTask} />
      ) : null}
    </section>
  );
}
