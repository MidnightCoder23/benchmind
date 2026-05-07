import { useEffect, useMemo, useState } from 'react';

const presetTimers = [
  { id: 'trypsin', name: 'Trypsin', minutes: 3 },
  { id: 'pbs-wash', name: 'PBS Wash', minutes: 1 },
  { id: 'blocking-buffer', name: 'Blocking Buffer', minutes: 60 },
  { id: 'primary-antibody', name: 'Primary Antibody', minutes: 60 },
  { id: 'secondary-antibody', name: 'Secondary Antibody', minutes: 45 },
  { id: 'gel-transfer', name: 'Gel Transfer', minutes: 90 },
  { id: 'matrigel-polymerize', name: 'Matrigel Polymerize', minutes: 12 },
];

let didRequestNotificationPermission = false;

function createTimer(id, name, minutes) {
  const totalSeconds = minutes * 60;

  return {
    id,
    name,
    totalSeconds,
    remainingSeconds: totalSeconds,
    running: false,
    done: false,
    notified: false,
  };
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '--:--';
  }

  const wholeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(wholeSeconds / 60);
  const remainder = wholeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

function createPresetTimers() {
  return presetTimers.map((timer) => createTimer(timer.id, timer.name, timer.minutes));
}

function tickTimer(timer) {
  if (!timer.running || timer.remainingSeconds <= 0) {
    return timer;
  }

  const nextRemaining = Math.max(0, timer.remainingSeconds - 1);
  const finished = nextRemaining === 0;
  return {
    ...timer,
    remainingSeconds: nextRemaining,
    running: finished ? false : timer.running,
    done: finished || timer.done,
  };
}

export default function LabTimers() {
  const [timers, setTimers] = useState(() => createPresetTimers());
  const [customName, setCustomName] = useState('Custom');
  const [customMinutes, setCustomMinutes] = useState('10');
  const [customTimer, setCustomTimer] = useState(() => createTimer('custom', 'Custom', 10));

  useEffect(() => {
    if (!('Notification' in window)) {
      return;
    }

    if (Notification.permission === 'default' && !didRequestNotificationPermission) {
      didRequestNotificationPermission = true;
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTimers((current) => current.map((timer) => tickTimer(timer)));
      setCustomTimer((current) => tickTimer(current));
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const completedTimers = [...timers, customTimer].filter(
      (timer) => timer.done && timer.remainingSeconds === 0 && !timer.notified,
    );

    if (completedTimers.length === 0) {
      return;
    }

    completedTimers.forEach((timer) => {
      if (window.Notification && Notification.permission === 'granted') {
        new Notification(`${timer.name} done`, {
          body: `${timer.name} timer has finished.`,
        });
      }
    });

    setTimers((current) =>
      current.map((timer) =>
        timer.done && timer.remainingSeconds === 0 && !timer.notified ? { ...timer, notified: true } : timer,
      ),
    );
    setCustomTimer((current) =>
      current.done && current.remainingSeconds === 0 && !current.notified ? { ...current, notified: true } : current,
    );
  }, [customTimer, timers]);

  const customMinutesValue = useMemo(() => {
    const parsed = Number(customMinutes);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [customMinutes]);

  function toggleTimer(id) {
    if (id === 'custom') {
      setCustomTimer((current) => {
        if (current.done && current.remainingSeconds === 0) {
          const minutes = customMinutesValue ?? 0;
          const totalSeconds = minutes * 60;
          return {
            ...current,
            name: customName || 'Custom',
            totalSeconds,
            remainingSeconds: totalSeconds,
            running: true,
            done: false,
            notified: false,
          };
        }

        return {
          ...current,
          name: customName || 'Custom',
          running: !current.running,
        };
      });
      return;
    }

    setTimers((current) =>
      current.map((timer) =>
        timer.id === id
          ? {
              ...timer,
              running: timer.done && timer.remainingSeconds === 0 ? true : !timer.running,
              done: timer.done && timer.remainingSeconds === 0 ? false : timer.done,
              remainingSeconds: timer.done && timer.remainingSeconds === 0 ? timer.totalSeconds : timer.remainingSeconds,
              notified: timer.done && timer.remainingSeconds === 0 ? false : timer.notified,
            }
          : timer,
      ),
    );
  }

  function resetTimer(id) {
    if (id === 'custom') {
      const minutes = customMinutesValue ?? 0;
      const totalSeconds = minutes * 60;
      setCustomTimer((current) => ({
        ...current,
        name: customName || 'Custom',
        totalSeconds,
        remainingSeconds: totalSeconds,
        running: false,
        done: false,
        notified: false,
      }));
      return;
    }

    setTimers((current) =>
      current.map((timer) =>
        timer.id === id
          ? { ...timer, remainingSeconds: timer.totalSeconds, running: false, done: false, notified: false }
          : timer,
      ),
    );
  }

  function updateCustomTimer(field, value) {
    if (field === 'name') {
      setCustomName(value);
      setCustomTimer((current) => ({ ...current, name: value || 'Custom' }));
      return;
    }

    setCustomMinutes(value);
    const parsedMinutes = Number(value);
    if (Number.isFinite(parsedMinutes) && parsedMinutes > 0) {
      const totalSeconds = parsedMinutes * 60;
      setCustomTimer((current) => ({
        ...current,
        totalSeconds,
        remainingSeconds: current.running ? current.remainingSeconds : totalSeconds,
      }));
    }
  }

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
              <input className="calc-input" type="text" value={customName} onChange={(event) => updateCustomTimer('name', event.target.value)} />
            </label>
            <label className="calc-field">
              <span className="calc-field-label">Minutes</span>
              <input
                className="calc-input"
                type="text"
                inputMode="decimal"
                value={customMinutes}
                onChange={(event) => updateCustomTimer('minutes', event.target.value)}
              />
            </label>
          </div>
        ) : null}

        <div className="timer-display" aria-live="polite">
          {isDone ? 'Done!' : formatTime(timer.remainingSeconds)}
        </div>

        <div className="timer-actions">
          <button type="button" className="toolbar-button" onClick={() => toggleTimer(timer.id)}>
            {isActive ? 'Pause' : 'Start'}
          </button>
          <button type="button" className="toolbar-button" onClick={() => resetTimer(timer.id)}>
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
