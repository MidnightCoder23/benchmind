import { useEffect, useState } from 'react';

function formatRelativeTime(value) {
  if (!value) return '';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';

  const diffMs = Date.now() - timestamp;
  if (diffMs < 60 * 1000) return 'just now';

  const minutes = Math.floor(diffMs / (60 * 1000));
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;

  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;

  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;

  const years = Math.floor(months / 12);
  return `${years} year${years === 1 ? '' : 's'} ago`;
}

export default function LastUpdatedLabel({ timestamp }) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!timestamp) return undefined;
    const interval = window.setInterval(() => setTick((value) => value + 1), 60 * 1000);
    return () => window.clearInterval(interval);
  }, [timestamp]);

  const label = formatRelativeTime(timestamp);
  if (!label) return null;

  return (
    <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
      Last updated: {label}
    </p>
  );
}
