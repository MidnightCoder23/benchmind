import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LastUpdatedLabel from '../../components/shared/LastUpdatedLabel';

const STATUS_COLORS = {
  'complete': { bg: '#bbf7d0', border: '#4ade80', text: '#14532d', label: 'Complete' },
  'in-progress': { bg: '#ede9fe', border: '#a78bfa', text: '#5b21b6', label: 'In Progress' },
  'upcoming': { bg: '#fef3c7', border: '#fbbf24', text: '#92400e', label: 'Upcoming' },
};

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' });
}

function calcDuration(start, end) {
  if (!start || !end) return { months: 0, weeks: 0 };
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  const days = Math.max(0, (e - s) / 86400000);
  return { months: (days / 30.44).toFixed(1), weeks: (days / 7).toFixed(1) };
}

function getMonthsBetween(start, end) {
  const months = [];
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  const cur = new Date(s.getFullYear(), s.getMonth(), 1);
  while (cur <= e) {
    months.push(new Date(cur));
    cur.setMonth(cur.getMonth() + 1);
  }
  return months;
}

export default function ProgressTracker() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [newProjectName, setNewProjectName] = useState('');
  const [showNewProject, setShowNewProject] = useState(false);
  // Drag & drop reordering state
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dragOverTaskId, setDragOverTaskId] = useState(null);
  // Change 1 – compact mode state
  const [compactMode, setCompactMode] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const { data: proj, error: projectError } = await supabase.from('projects').select('*').order('created_at');
      const { data: tsk, error: taskError } = await supabase.from('project_tasks').select('*').order('order_index');
      if (!projectError && !taskError) {
        if (proj) { setProjects(proj); if (proj.length > 0 && !activeProjectId) setActiveProjectId(proj[0].id); }
        if (tsk) setTasks(tsk);
        setLastUpdatedAt(new Date());
      } else {
        setLastUpdatedAt(null);
      }
      setLoading(false);
    }
    load();
  }, []);

  const activeProject = projects.find(p => p.id === activeProjectId);
  const activeTasks = tasks.filter(t => t.project_id === activeProjectId).sort((a, b) => a.order_index - b.order_index);

  // Timeline range
  const timelineRange = useMemo(() => {
    if (!activeProject?.start_date || !activeProject?.end_date) return null;
    return getMonthsBetween(activeProject.start_date, activeProject.end_date);
  }, [activeProject]);

  // Project stats
  const projectStats = useMemo(() => {
    if (!activeProject?.start_date || !activeProject?.end_date) return null;
    const start = new Date(activeProject.start_date + 'T00:00:00');
    const end = new Date(activeProject.end_date + 'T00:00:00');
    const today = new Date();
    const totalDays = (end - start) / 86400000;
    const elapsedDays = Math.max(0, Math.min(totalDays, (today - start) / 86400000));
    const remainingDays = Math.max(0, (end - today) / 86400000);
    return {
      totalWeeks: (totalDays / 7).toFixed(0),
      totalMonths: (totalDays / 30.44).toFixed(1),
      elapsedMonths: (elapsedDays / 30.44).toFixed(1),
      remainingDays: remainingDays.toFixed(0),
    };
  }, [activeProject]);

  async function addProject() {
    if (!newProjectName.trim()) return;
    const { data } = await supabase.from('projects').insert({ name: newProjectName.trim(), user_id: user?.id }).select().single();
    if (data) {
      setProjects(prev => [...prev, data]);
      setActiveProjectId(data.id);
      setNewProjectName('');
      setShowNewProject(false);
    }
  }

  async function deleteProject(id) {
    await supabase.from('projects').delete().eq('id', id);
    setProjects(prev => prev.filter(p => p.id !== id));
    setTasks(prev => prev.filter(t => t.project_id !== id));
    if (activeProjectId === id) setActiveProjectId(projects.find(p => p.id !== id)?.id ?? null);
  }

  async function updateProject(id, field, value) {
    setProjects(prev => prev.map(p => p.id === id ? { ...p, [field]: value } : p));
    await supabase.from('projects').update({ [field]: value }).eq('id', id);
  }

  async function addTask(isHeader = false) {
    const maxOrder = activeTasks.length > 0 ? Math.max(...activeTasks.map(t => t.order_index)) + 1 : 0;
    const { data } = await supabase.from('project_tasks').insert({
      project_id: activeProjectId,
      name: isHeader ? 'New Project' : 'New Task',
      status: 'upcoming',
      is_project_header: isHeader,
      order_index: maxOrder,
      user_id: user?.id,
    }).select().single();
    if (data) setTasks(prev => [...prev, data]);
  }

  async function updateTask(id, field, value) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, [field]: value } : t));
    await supabase.from('project_tasks').update({ [field]: value }).eq('id', id);
  }

  async function deleteTask(id) {
    await supabase.from('project_tasks').delete().eq('id', id);
    setTasks(prev => prev.filter(t => t.id !== id));
  }

  function getBarStyle(task) {
    if (!timelineRange || !task.start_date || !task.end_date) return null;
    const rangeStart = new Date(activeProject.start_date + 'T00:00:00');
    const rangeEnd = new Date(activeProject.end_date + 'T00:00:00');
    const totalMs = rangeEnd - rangeStart;
    const taskStart = new Date(task.start_date + 'T00:00:00');
    const taskEnd = new Date(task.end_date + 'T00:00:00');
    const left = Math.max(0, (taskStart - rangeStart) / totalMs * 100);
    const right = Math.min(100, (taskEnd - rangeStart) / totalMs * 100);
    const width = Math.max(0.5, right - left);
    const colors = STATUS_COLORS[task.status] || STATUS_COLORS['upcoming'];
    return { left: `${left}%`, width: `${width}%`, background: colors.bg, border: `1px solid ${colors.border}` };
  }

  // Helper for today line position - FIXED
  function getTodayLinePosition() {
    if (!timelineRange || timelineRange.length === 0) return null;
    const rangeStart = new Date(activeProject.start_date + 'T00:00:00');
    const rangeEnd = new Date(activeProject.end_date + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (today < rangeStart || today > rangeEnd) return null;
    const totalMs = rangeEnd - rangeStart;
    const elapsed = today - rangeStart;
    return (elapsed / totalMs) * 100;
  }

  // NEW handlePrint: creates a standalone HTML table with proper formatting
  function handlePrint() {
    if (!activeProject) {
      alert('No project selected to print.');
      return;
    }

    const printWindow = window.open('', '_blank');
    const date = new Date().toLocaleString();

    const taskRowsHtml = activeTasks.map((task, idx) => {
      const dur = calcDuration(task.start_date, task.end_date);
      const isHeader = task.is_project_header;
      const colors = STATUS_COLORS[task.status] || STATUS_COLORS['upcoming'];
      const barStyle = getBarStyle(task);

      const barHtml = barStyle ? `
        <div style="position:absolute; left:${barStyle.left}; width:${barStyle.width}; height:20px; background:${barStyle.background}; border:${barStyle.border}; border-radius:3px; display:flex; align-items:center; padding-left:4px; font-size:10px; font-weight:600; color:${colors.text}; overflow:hidden; white-space:nowrap;">
          ${task.name}
        </div>
      ` : '';

      return `
        <tr style="background:${isHeader ? '#ede9fe' : 'white'}; border-bottom:1px solid #e5e7eb;">
          <td style="padding:6px 8px; font-size:11px; color:#6b7280; text-align:center; width:30px;">${isHeader ? '' : idx + 1}</td>
          <td style="padding:6px 8px; font-size:${isHeader ? '12px' : '11px'}; font-weight:${isHeader ? '700' : '400'}; width:180px;">${task.name}</td>
          <td style="padding:6px 8px; font-size:11px; text-align:center; color:#6b7280; width:50px;">${dur.months}</td>
          <td style="padding:6px 8px; font-size:11px; text-align:center; color:#6b7280; width:50px;">${dur.weeks}</td>
          <td style="padding:6px 8px; font-size:11px; text-align:center; width:90px;">${task.start_date || '--'}</td>
          <td style="padding:6px 8px; font-size:11px; text-align:center; width:90px;">${task.end_date || '--'}</td>
          <td style="padding:6px 8px; font-size:11px; text-align:center; width:100px;">
            <span style="background:${colors.bg}; color:${colors.text}; padding:2px 8px; border-radius:999px; font-weight:600; font-size:10px;">${colors.label}</span>
          </td>
          <td style="padding:6px; position:relative; width:400px; min-width:400px;">
            <div style="position:relative; height:28px; width:100%;">
              ${barHtml}
            </div>
          </td>
        <tr>
      `;
    }).join('');

    // Changed min-width from 60px to 45px
    const monthHeadersHtml = timelineRange ? timelineRange.map(month => `
      <th style="padding:4px; font-size:10px; font-weight:600; color:#6b7280; text-align:center; border-right:1px solid #e5e7eb; min-width:45px;">
        ${month.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })}
      </th>
    `).join('') : '';

    const html = `<!DOCTYPE html><html><head><title>Progress Tracker — ${activeProject.name}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 20px; color: #111; font-size: 12px; }
      h1 { font-size: 18px; margin-bottom: 4px; color: #7c3aed; }
      h2 { font-size: 13px; margin: 0; color: #6b7280; }
      table { width: 100%; border-collapse: collapse; margin-top: 16px; }
      th { background: #f9fafb; text-align: left; padding: 6px 8px; font-size: 11px; border: 1px solid #e5e7eb; }
      td { border-bottom: 1px solid #e5e7eb; vertical-align: middle; }
      .stats { display: flex; gap: 16px; margin: 12px 0; flex-wrap: wrap; }
      .stat { background: #ede9fe; padding: 4px 12px; border-radius: 6px; font-size: 11px; }
      .stat strong { color: #7c3aed; }
      .progress-bar-bg { background: #e5e7eb; border-radius: 999px; height: 10px; width: 100%; margin-top: 4px; }
      .progress-bar-fill { background: #7c3aed; border-radius: 999px; height: 10px; }
      @media print { 
        body { padding: 10px; } 
        @page { size: landscape; margin: 10mm; }
        table { font-size: 9px; }
        th, td { padding: 3px 4px !important; }
      }
    </style></head><body>
      <h1>📊 ${activeProject.name}</h1>
      <h2>BenchMind — Progress Tracker · ${date}</h2>
      
      <div class="stats">
        <div class="stat">Total: <strong>${projectStats?.totalWeeks} weeks</strong></div>
        <div class="stat">Total: <strong>${projectStats?.totalMonths} months</strong></div>
        <div class="stat">Elapsed: <strong>${projectStats?.elapsedMonths} months</strong></div>
        <div class="stat">Remaining: <strong>${projectStats?.remainingDays} days</strong></div>
        <div class="stat">Start: <strong>${formatDate(activeProject.start_date)}</strong></div>
        <div class="stat">End: <strong>${formatDate(activeProject.end_date)}</strong></div>
      </div>
      
      <div class="progress-bar-bg">
        <div class="progress-bar-fill" style="width:${Math.min(100, Math.max(0, Math.round((parseFloat(projectStats?.elapsedMonths) / parseFloat(projectStats?.totalMonths)) * 100)))}%"></div>
      </div>
      <p style="font-size:10px; color:#6b7280; margin:4px 0 12px;">${Math.min(100, Math.max(0, Math.round((parseFloat(projectStats?.elapsedMonths) / parseFloat(projectStats?.totalMonths)) * 100)))}% complete</p>

      <!-- Changed table style here -->
      <table style="width:100%; border-collapse:collapse; margin-top:16px; table-layout:auto;">
        <thead>
          <tr style="background:#f9fafb;">
            <th style="width:30px;">#</th>
            <th style="width:180px;">TASK</th>
            <th style="width:50px; text-align:center;">MO</th>
            <th style="width:50px; text-align:center;">WK</th>
            <th style="width:90px; text-align:center;">START</th>
            <th style="width:90px; text-align:center;">END</th>
            <th style="width:100px; text-align:center;">STATUS</th>
            <th style="min-width:400px;">
              <div style="display:flex; position:relative;">
                ${monthHeadersHtml}
              </div>
            </th>
           </tr>
        </thead>
        <tbody>
          ${taskRowsHtml}
        </tbody>
       </table>
      
      <p style="margin-top:24px; font-size:10px; color:#9ca3af;">Generated by BenchMind — benchmind-seven.vercel.app</p>
    </body></html>`;

    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  if (loading) return <div style={{ padding: '40px', color: 'var(--color-text-muted)' }}>Loading...</div>;

  return (
    <section id="progress-tracker-print-area" style={{ padding: '24px 24px 24px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <h2 style={{ color: 'var(--color-primary)', margin: 0 }}>Progress Tracker</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem', margin: '4px 0 0' }}>Track your PhD projects and milestones on a timeline.</p>
          <LastUpdatedLabel timestamp={lastUpdatedAt} />
        </div>
      </div>

      {/* Project tabs and buttons */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {projects.map(p => (
          <button key={p.id} type="button"
            onClick={() => setActiveProjectId(p.id)}
            style={{ padding: '6px 16px', borderRadius: '999px', border: '1px solid var(--color-border)', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', background: activeProjectId === p.id ? 'var(--color-primary)' : 'var(--color-surface)', color: activeProjectId === p.id ? '#fff' : 'var(--color-text)' }}>
            {p.name}
          </button>
        ))}
        {showNewProject ? (
          <div style={{ display: 'flex', gap: '6px' }}>
            <input className="calc-input" type="text" value={newProjectName}
              onChange={e => setNewProjectName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addProject()}
              placeholder="Project name" style={{ width: '160px', fontSize: '0.85rem' }} autoFocus />
            <button type="button" className="toolbar-button" onClick={addProject}>Add</button>
            <button type="button" className="toolbar-button" onClick={() => setShowNewProject(false)}>Cancel</button>
          </div>
        ) : (
          <>
            <button type="button" className="toolbar-button" onClick={() => setShowNewProject(true)}>+ New Project</button>
            {/* Change 2 – Compact toggle button */}
            <button type="button" className="toolbar-button" onClick={() => setCompactMode(v => !v)}>
              {compactMode ? '⊞ Show Details' : '⊟ Compact'}
            </button>
            <button type="button" className="toolbar-button" onClick={handlePrint}>Print</button>
          </>
        )}
      </div>

      {!activeProject ? (
        <div style={{ padding: '60px', textAlign: 'center', color: 'var(--color-text-muted)', border: '1px dashed var(--color-border)', borderRadius: '12px' }}>
          Create a project to get started
        </div>
      ) : (
        <>
          {/* Project settings */}
          <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-end', marginBottom: '16px', flexWrap: 'wrap', padding: '16px', background: 'var(--color-surface)', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
            <label className="calc-field" style={{ margin: 0 }}>
              <span className="calc-field-label">Project name</span>
              <input className="calc-input" type="text" value={activeProject.name}
                onChange={e => updateProject(activeProject.id, 'name', e.target.value)} />
            </label>
            <label className="calc-field" style={{ margin: 0 }}>
              <span className="calc-field-label">Start date</span>
              <input className="calc-input" type="date" value={activeProject.start_date || ''}
                onChange={e => updateProject(activeProject.id, 'start_date', e.target.value)} />
            </label>
            <label className="calc-field" style={{ margin: 0 }}>
              <span className="calc-field-label">End date</span>
              <input className="calc-input" type="date" value={activeProject.end_date || ''}
                onChange={e => updateProject(activeProject.id, 'end_date', e.target.value)} />
            </label>
            <button type="button" className="toolbar-button"
              onClick={() => { if (window.confirm('Delete this project and all its tasks?')) deleteProject(activeProject.id); }}
              style={{ color: '#ef4444', borderColor: '#ef4444' }}>
              Delete Project
            </button>
          </div>

          {/* Enhanced stats strip */}
          {projectStats && (
            <div style={{ marginBottom: '16px', padding: '16px', background: 'var(--color-surface)', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '12px' }}>
                {[
                  { label: 'Total', value: `${projectStats.totalWeeks} weeks` },
                  { label: 'Total', value: `${projectStats.totalMonths} months` },
                  { label: 'Elapsed', value: `${projectStats.elapsedMonths} months` },
                  { label: 'Remaining', value: `${projectStats.remainingDays} days` },
                  { label: 'Start', value: formatDate(activeProject.start_date) },
                  { label: 'End', value: formatDate(activeProject.end_date) },
                ].map((stat, i) => (
                  <div key={i} style={{ padding: '6px 14px', background: 'var(--color-primary-light)', borderRadius: '8px', fontSize: '0.82rem' }}>
                    <span style={{ color: 'var(--color-text-muted)' }}>{stat.label}: </span>
                    <strong style={{ color: 'var(--color-primary)' }}>{stat.value}</strong>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>Progress</span>
                <div style={{ flex: 1, height: '12px', background: 'var(--color-border)', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{
                    height: '100%',
                    borderRadius: '999px',
                    background: 'linear-gradient(90deg, var(--color-primary), #a78bfa)',
                    width: `${Math.min(100, Math.max(0, (parseFloat(projectStats.elapsedMonths) / parseFloat(projectStats.totalMonths)) * 100))}%`,
                    transition: 'width 0.5s ease',
                  }} />
                </div>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-primary)', whiteSpace: 'nowrap' }}>
                  {Math.min(100, Math.max(0, Math.round((parseFloat(projectStats.elapsedMonths) / parseFloat(projectStats.totalMonths)) * 100)))}%
                </span>
              </div>
            </div>
          )}

          {/* Fixed left + scrollable right Gantt layout */}
          <div style={{ display: 'flex', border: '1px solid var(--color-border)', borderRadius: '8px', overflow: 'hidden' }}>
            {/* Frozen left panel – width dynamically set */}
            <div style={{ flexShrink: 0, width: compactMode ? '260px' : '620px', borderRight: '2px solid var(--color-border)', zIndex: 1 }}>
              {/* Left header */}
              <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)', height: '40px', alignItems: 'center' }}>
                {/* Drag handle column header */}
                <div style={{ width: '20px', flexShrink: 0, borderRight: '1px solid var(--color-border)', fontSize: '0.7rem', color: 'var(--color-text-muted)', textAlign: 'center', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>⋮</div>
                <div style={{ width: '36px', flexShrink: 0, borderRight: '1px solid var(--color-border)', padding: '0 4px', fontSize: '0.72rem', color: 'var(--color-text-muted)', textAlign: 'center', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>#</div>
                <div style={{ flex: 1, borderRight: '1px solid var(--color-border)', padding: '0 12px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-text-muted)', height: '100%', display: 'flex', alignItems: 'center' }}>TASK</div>
                {/* Change 3 – wrap MO, WK, START, END, STATUS headers */}
                {!compactMode && (
                  <>
                    <div style={{ width: '60px', flexShrink: 0, borderRight: '1px solid var(--color-border)', padding: '0 4px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-text-muted)', textAlign: 'center', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>MO</div>
                    <div style={{ width: '60px', flexShrink: 0, borderRight: '1px solid var(--color-border)', padding: '0 4px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-text-muted)', textAlign: 'center', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>WK</div>
                    <div style={{ width: '100px', flexShrink: 0, borderRight: '1px solid var(--color-border)', padding: '0 4px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-text-muted)', textAlign: 'center', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>START</div>
                    <div style={{ width: '100px', flexShrink: 0, borderRight: '1px solid var(--color-border)', padding: '0 4px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-text-muted)', textAlign: 'center', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>END</div>
                    <div style={{ width: '120px', padding: '0 4px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-text-muted)', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>STATUS</div>
                  </>
                )}
              </div>
              {/* Left rows */}
              {activeTasks.map((task, idx) => {
                const dur = calcDuration(task.start_date, task.end_date);
                const isHeader = task.is_project_header;
                const colors = STATUS_COLORS[task.status] || STATUS_COLORS['upcoming'];
                return (
                  <div key={task.id} style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', background: isHeader ? 'var(--color-primary-light)' : 'var(--color-bg)', height: '40px', alignItems: 'center' }}>
                    {/* Drag handle */}
                    <div
                      draggable
                      onDragStart={() => setDraggedTaskId(task.id)}
                      onDragEnd={async () => {
                        if (draggedTaskId && dragOverTaskId && draggedTaskId !== dragOverTaskId) {
                          const oldIndex = activeTasks.findIndex(t => t.id === draggedTaskId);
                          const newIndex = activeTasks.findIndex(t => t.id === dragOverTaskId);
                          const reordered = [...activeTasks];
                          const [moved] = reordered.splice(oldIndex, 1);
                          reordered.splice(newIndex, 0, moved);
                          const updates = reordered.map((t, i) => ({ id: t.id, order_index: i }));
                          // Update local tasks state (preserve tasks from other projects)
                          setTasks(prev => {
                            const otherTasks = prev.filter(t => t.project_id !== activeProjectId);
                            return [...otherTasks, ...reordered.map((t, i) => ({ ...t, order_index: i }))];
                          });
                          // Persist to Supabase
                          for (const u of updates) {
                            await supabase.from('project_tasks').update({ order_index: u.order_index }).eq('id', u.id);
                          }
                        }
                        setDraggedTaskId(null);
                        setDragOverTaskId(null);
                      }}
                      onDragOver={e => { e.preventDefault(); setDragOverTaskId(task.id); }}
                      onDragLeave={() => setDragOverTaskId(null)}
                      style={{
                        width: '20px',
                        flexShrink: 0,
                        cursor: 'grab',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--color-text-muted)',
                        fontSize: '0.8rem',
                        borderRight: '1px solid var(--color-border)',
                        height: '100%',
                        background: dragOverTaskId === task.id ? 'var(--color-primary-light)' : 'transparent',
                      }}
                    >
                      ⠿
                    </div>
                    <div style={{ width: '36px', flexShrink: 0, borderRight: '1px solid var(--color-border)', fontSize: '0.75rem', color: 'var(--color-text-muted)', textAlign: 'center', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{isHeader ? '' : idx + 1}</div>
                    <div style={{ flex: 1, borderRight: '1px solid var(--color-border)', padding: '0 8px', height: '100%', display: 'flex', alignItems: 'center' }}>
                      <input type="text" value={task.name} onChange={e => updateTask(task.id, 'name', e.target.value)}
                        style={{ width: '100%', border: 'none', background: 'transparent', fontSize: isHeader ? '0.85rem' : '0.82rem', fontWeight: isHeader ? 700 : 400, color: 'var(--color-text)', outline: 'none' }} />
                    </div>
                    {/* Change 3 – wrap MO, WK, START, END, STATUS cells */}
                    {!compactMode && (
                      <>
                        <div style={{ width: '60px', flexShrink: 0, borderRight: '1px solid var(--color-border)', fontSize: '0.75rem', textAlign: 'center', color: 'var(--color-text-muted)', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{dur.months}</div>
                        <div style={{ width: '60px', flexShrink: 0, borderRight: '1px solid var(--color-border)', fontSize: '0.75rem', textAlign: 'center', color: 'var(--color-text-muted)', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{dur.weeks}</div>
                        <div style={{ width: '100px', flexShrink: 0, borderRight: '1px solid var(--color-border)', padding: '0 4px', height: '100%', display: 'flex', alignItems: 'center' }}>
                          <input type="date" value={task.start_date || ''} onChange={e => updateTask(task.id, 'start_date', e.target.value)}
                            style={{ width: '100%', border: 'none', background: 'transparent', fontSize: '0.72rem', color: 'var(--color-text)', outline: 'none' }} />
                        </div>
                        <div style={{ width: '100px', flexShrink: 0, borderRight: '1px solid var(--color-border)', padding: '0 4px', height: '100%', display: 'flex', alignItems: 'center' }}>
                          <input type="date" value={task.end_date || ''} onChange={e => updateTask(task.id, 'end_date', e.target.value)}
                            style={{ width: '100%', border: 'none', background: 'transparent', fontSize: '0.72rem', color: 'var(--color-text)', outline: 'none' }} />
                        </div>
                        <div style={{ width: '120px', padding: '0 4px', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <select value={task.status} onChange={e => updateTask(task.id, 'status', e.target.value)}
                            style={{ width: '100%', border: 'none', background: colors.bg, color: colors.text, fontSize: '0.72rem', fontWeight: 600, borderRadius: '4px', padding: '3px 4px', cursor: 'pointer', outline: 'none' }}>
                            <option value="upcoming">Upcoming</option>
                            <option value="in-progress">In Progress</option>
                            <option value="complete">Complete</option>
                          </select>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
              {/* Add buttons */}
              <div style={{ display: 'flex', gap: '8px', padding: '10px 12px', background: 'var(--color-surface)' }}>
                <button type="button" className="toolbar-button" onClick={() => addTask(true)}>+ Header</button>
                <button type="button" className="toolbar-button" onClick={() => addTask(false)}>+ Task</button>
              </div>
            </div>

            {/* Scrollable right panel */}
            <div style={{ flex: 1, overflowX: 'auto', minWidth: 0 }}>
              {/* Right header */}
              <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)', height: '40px', alignItems: 'center', minWidth: timelineRange ? `${timelineRange.length * 80}px` : '400px' }}>
                {timelineRange && timelineRange.map((month, i) => (
                  <div key={i} style={{ width: '80px', flexShrink: 0, borderRight: i < timelineRange.length - 1 ? '1px solid var(--color-border)' : 'none', fontSize: '0.72rem', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'center', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap' }}>
                    {month.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })}
                  </div>
                ))}
              </div>
              {/* Right rows with relative container for today line */}
              <div style={{ position: 'relative', minWidth: timelineRange ? `${timelineRange.length * 80}px` : '400px' }}>
                {/* Today line - simplified */}
                {getTodayLinePosition() !== null && (
                  <div style={{
                    position: 'absolute',
                    left: `${getTodayLinePosition()}%`,
                    top: 0,
                    bottom: 0,
                    width: '2px',
                    background: '#ef4444',
                    zIndex: 10,
                    pointerEvents: 'none',
                  }}>
                    <div style={{
                      position: 'absolute',
                      top: 0,
                      left: '4px',
                      background: '#ef4444',
                      color: '#fff',
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      padding: '2px 4px',
                      borderRadius: '3px',
                      whiteSpace: 'nowrap',
                    }}>
                      Today
                    </div>
                  </div>
                )}
                {activeTasks.map((task) => {
                  const barStyle = getBarStyle(task);
                  const isHeader = task.is_project_header;
                  return (
                    <div key={task.id} style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', background: isHeader ? 'var(--color-primary-light)' : 'var(--color-bg)', height: '40px', alignItems: 'center', minWidth: timelineRange ? `${timelineRange.length * 80}px` : '400px' }}>
                      <div style={{ flex: 1, position: 'relative', height: '100%', display: 'flex', alignItems: 'center' }}>
                        {barStyle && (
                          <div style={{ position: 'absolute', height: '26px', borderRadius: '4px', ...barStyle, display: 'flex', alignItems: 'center', paddingLeft: '8px', fontSize: '0.72rem', fontWeight: 600, color: STATUS_COLORS[task.status]?.text || '#92400e', overflow: 'hidden', whiteSpace: 'nowrap', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
                            {task.name}
                          </div>
                        )}
                      </div>
                      <div style={{ width: '32px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <button type="button" onClick={() => deleteTask(task.id)}
                          style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.85rem' }}>✕</button>
                      </div>
                    </div>
                  );
                })}
                <div style={{ height: '40px', background: 'var(--color-surface)' }} />
              </div>
            </div>
          </div>

          {/* Legend */}
          <div style={{ display: 'flex', gap: '16px', marginTop: '12px', flexWrap: 'wrap' }}>
            {Object.entries(STATUS_COLORS).map(([key, val]) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}>
                <div style={{ width: '16px', height: '12px', borderRadius: '3px', background: val.bg, border: `1px solid ${val.border}` }} />
                <span style={{ color: 'var(--color-text-muted)' }}>{val.label}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
