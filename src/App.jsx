import { useEffect, useMemo, useState } from 'react';
import DashboardPage from './pages/DashboardPage';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import LoginPage from './pages/LoginPage';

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

function TimerApp() {
  const { user, loading, signOut, googleToken, connectGoogle, disconnectGoogle } = useAuth();
  const [timers, setTimers] = useState(() => createPresetTimers());
  const [customName, setCustomName] = useState('Custom');
  const [customMinutes, setCustomMinutes] = useState('10');
  const [customTimer, setCustomTimer] = useState(() => createTimer('custom', 'Custom', 10));

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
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

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <div className="relative">
      <div className="absolute top-4 right-4 flex items-center gap-2">
        {!googleToken ? (
          <button
            onClick={connectGoogle}
            className="text-green-600 text-sm hover:text-green-800 focus:outline-none"
          >
            Connect Google Drive
          </button>
        ) : (
          <div className="flex items-center gap-1 text-sm">
            <span className="inline-block w-2 h-2 rounded-full bg-green-500"></span>
            <span className="text-gray-700">Drive Connected</span>
            <button
              onClick={disconnectGoogle}
              className="text-gray-400 text-xs hover:text-gray-600 ml-1 focus:outline-none"
            >
              Disconnect
            </button>
          </div>
        )}
        <button
          onClick={signOut}
          className="text-gray-400 text-sm hover:text-gray-600 focus:outline-none"
        >
          Sign out
        </button>
      </div>
      <DashboardPage
        timers={timers}
        customTimer={customTimer}
        customName={customName}
        customMinutes={customMinutes}
        onToggle={toggleTimer}
        onReset={resetTimer}
        onUpdateCustom={updateCustomTimer}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <TimerApp />
    </AuthProvider>
  );
}