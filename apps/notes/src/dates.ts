import { formatDistanceToString } from './relative';

const DAY = 24 * 60 * 60 * 1000;

/** A note row's trailing text: "now", "4m", "Yesterday", "3 Mar 2025". */
export function noteDateLabel(timestamp: number, now = Date.now()) {
  return formatDistanceToString(timestamp, now);
}

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** "Today", "Yesterday" or a full date, for a detail line. */
export function fullDateLabel(timestamp: number) {
  const date = new Date(timestamp);
  const today = new Date();
  if (isSameDay(date, today)) return 'Today';
  if (isSameDay(date, new Date(today.getTime() - DAY))) return 'Yesterday';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
