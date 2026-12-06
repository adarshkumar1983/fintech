const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(amount: number): string {
  return inrFormatter.format(amount);
}

export function formatTransactionDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatLastSynced(isoDate: string | null): {
  primary: string;
  secondary: string;
} {
  if (!isoDate) {
    return { primary: 'Never synced', secondary: 'Click "Sync Now" to scan Gmail' };
  }

  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return { primary: 'Unknown', secondary: '' };
  }

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);

  let relative = 'Just now';
  if (diffMins >= 1 && diffMins < 60) {
    relative = `${diffMins} min${diffMins === 1 ? '' : 's'} ago`;
  } else if (diffMins >= 60 && diffMins < 1440) {
    const hrs = Math.floor(diffMins / 60);
    relative = `${hrs} hr${hrs === 1 ? '' : 's'} ago`;
  } else if (diffMins >= 1440) {
    const days = Math.floor(diffMins / 1440);
    relative = `${days} day${days === 1 ? '' : 's'} ago`;
  }

  const formatted = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  return { primary: relative, secondary: formatted };
}
