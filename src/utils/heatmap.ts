const DAY = 86_400_000;
const WEEK = 7 * DAY;
const MAX_LEVEL = 2;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
];

export interface HeatmapCell {
  inYear: boolean;
  level: number;
  title: string;
}

export interface Heatmap {
  weeks: number;
  total: number;
  cells: HeatmapCell[];
  months: { name: string; column: number }[];
}

export function buildHeatmap(dates: Date[], year: number): Heatmap {
  const counts = new Map<string, number>();
  for (const date of dates) {
    if (date.getUTCFullYear() !== year) continue;
    const day = date.toISOString().slice(0, 10);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }

  const firstDay = Date.UTC(year, 0, 1);
  const lastDay = Date.UTC(year, 11, 31);
  const gridStart = firstDay - ((new Date(firstDay).getUTCDay() + 6) % 7) * DAY;
  const weeks = Math.ceil((lastDay - gridStart + DAY) / WEEK);

  const cells = Array.from({ length: weeks * 7 }, (_, index) => {
    const time = gridStart + index * DAY;
    const count = counts.get(new Date(time).toISOString().slice(0, 10)) ?? 0;
    const label = new Date(time).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC'
    });
    return {
      inYear: time >= firstDay && time <= lastDay,
      level: Math.min(count, MAX_LEVEL),
      title: `${label}: ${count} ${count === 1 ? 'post' : 'posts'}`
    };
  });

  return {
    weeks,
    total: [...counts.values()].reduce((sum, count) => sum + count, 0),
    cells,
    months: MONTHS.map((name, month) => ({
      name,
      column: Math.floor((Date.UTC(year, month, 1) - gridStart) / WEEK) + 1
    }))
  };
}
