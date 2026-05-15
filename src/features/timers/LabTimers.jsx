function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '--:--';
  }

  const wholeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(wholeSeconds / 60);
  const remainder = wholeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

export default function LabTimers({
  timers,
  customTimer,
  customName,
  customMinutes,
  onToggle,
  onReset,
  onUpdateCustom,
}) {
  function renderTimerCard(timer, isCustom = false) {
    const isActive = timer.running && timer.remainingSeconds > 0;
    const isDone = timer.done && timer.remainingSeconds === 0;
    const cardClassName = isDone ? 'timer-card timer-card-done' : isActive ? 'timer-card timer-card-active' : 'timer-card';

    return (
      <article key={timer.id} className={cardClassName}>
        <div className="timer-card-header">
          <div>
            <h3>{timer.name}</h3>
            {isCustom ? (
              <p className="panel-copy">Type a name and minutes, then start the timer.</p>
            ) : null}
          </div>
          <span className="timer-chip">{isDone ? 'Done!' : isActive ? 'Running' : 'Ready'}</span>
        </div>

        {isCustom ? (
          <div className="custom-timer-fields">
            <label className="calc-field">
              <span className="calc-field-label">Timer name</span>
              <input className="calc-input" type="text" value={customName} onChange={(event) => onUpdateCustom('name', event.target.value)} />
            </label>
            <label className="calc-field">
              <span className="calc-field-label">Minutes</span>
              <input
                className="calc-input"
                type="text"
                inputMode="decimal"
                value={customMinutes}
                onChange={(event) => onUpdateCustom('minutes', event.target.value)}
              />
            </label>
          </div>
        ) : null}

        <div className="timer-display" aria-live="polite">
          {isDone ? 'Done!' : formatTime(timer.remainingSeconds)}
        </div>

        <div className="timer-actions">
          <button type="button" className="toolbar-button" onClick={() => onToggle(timer.id)}>
            {isActive ? 'Pause' : 'Start'}
          </button>
          <button type="button" className="toolbar-button" onClick={() => onReset(timer.id)}>
            Reset
          </button>
        </div>
      </article>
    );
  }

  return (
    <section className="timers-page" aria-label="Lab timers">
      <div className="workspace-intro">
        <h2>Lab Timers</h2>
        <p>Preset timers for common bench steps, plus a configurable custom timer at the end.</p>
      </div>

      <div className="timer-grid">
        {timers.map((timer) => renderTimerCard(timer))}
        {renderTimerCard(customTimer, true)}
      </div>
    </section>
  );
}
