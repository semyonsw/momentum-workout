import { describe, expect, it } from 'vitest';

import {
  calendarMonthSpan,
  calendarMonths,
  dayMark,
  dayTap,
  daysTrained,
  leadingBlanks,
  MONTH_METRICS,
  monthCaption,
  monthHeight,
  monthLayouts,
  weeksInMonth,
} from './calendarScroll';
import type { CompletedWorkout } from './completedWorkout';
import { dayKey } from './days';

/**
 * Home's scrolling calendar. Pins the range (first trained month to this one,
 * gaps kept, nothing in the future), the Monday-first grid at its edges (a
 * month from a Sunday, a February from a Monday, leap years), the fixed heights
 * the virtualized list is laid out from, and what a tap on a day does.
 */

let seq = 0;
function workout(
  year: number,
  month: number,
  day: number,
  hour = 10,
  minute = 0,
): CompletedWorkout {
  seq += 1;
  const startedAt = new Date(year, month, day, hour, minute).toISOString();
  return {
    id: `w${seq}`,
    title: 'Push',
    startedAt,
    endedAt: startedAt,
    durationMinutes: 60,
    setCount: 12,
    totalVolumeKg: 3000,
    volumeIsPartial: false,
    exercises: [],
    sets: [],
  };
}

describe('the span of months', () => {
  it('is just this month on an empty log', () => {
    expect(calendarMonthSpan([], '2026-12-27')).toEqual([{ year: 2026, month: 11 }]);
  });

  it('runs oldest first from the first trained month to this one, gaps kept', () => {
    const span = calendarMonthSpan([workout(2026, 8, 3), workout(2026, 11, 1)], '2026-12-27');
    expect(span).toEqual([
      { year: 2026, month: 8 },
      { year: 2026, month: 9 }, // no training: still drawn
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
    ]);
  });

  it('crosses a year boundary — December 2026 into January 2027', () => {
    const span = calendarMonthSpan([workout(2026, 10, 20)], '2027-01-05');
    expect(span).toEqual([
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
      { year: 2027, month: 0 },
    ]);
  });

  it('never goes past this month, even for a workout a wrong clock dated next year', () => {
    const span = calendarMonthSpan([workout(2027, 5, 1), workout(2026, 11, 2)], '2026-12-27');
    expect(span).toEqual([{ year: 2026, month: 11 }]);
  });

  it('opens on the last item: this month', () => {
    const span = calendarMonthSpan([workout(2023, 0, 9)], '2026-12-27');
    expect(span).toHaveLength(48);
    expect(span[span.length - 1]).toEqual({ year: 2026, month: 11 });
    expect(span[0]).toEqual({ year: 2023, month: 0 });
  });

  it('skips a workout with an unreadable date rather than starting in 1970', () => {
    const broken = { ...workout(2026, 11, 3), startedAt: 'not a date' };
    expect(calendarMonthSpan([broken], '2026-12-27')).toEqual([{ year: 2026, month: 11 }]);
  });
});

describe('the Monday-first grid', () => {
  it('leaves no blank before a Monday the 1st, six before a Sunday the 1st', () => {
    // 1 June 2026 is a Monday; 1 November 2026 is a Sunday.
    expect(leadingBlanks(2026, 5)).toBe(0);
    expect(leadingBlanks(2026, 10)).toBe(6);
    // 1 September 2026 is a Tuesday.
    expect(leadingBlanks(2026, 8)).toBe(1);
  });

  it('takes 4 to 6 weeks', () => {
    // February 2027 starts on a Monday and has 28 days: exactly four rows.
    expect(weeksInMonth(2027, 1)).toBe(4);
    // November 2026: Sunday the 1st, 30 days → 6 + 30 = 36 cells, six rows.
    expect(weeksInMonth(2026, 10)).toBe(6);
    // December 2026: Tuesday the 1st, 31 days → five rows.
    expect(weeksInMonth(2026, 11)).toBe(5);
  });

  it('knows leap Februaries', () => {
    const feb2028 = calendarMonths([workout(2028, 1, 29)], '2028-02-29');
    const cells = feb2028[0].weeks.flat().filter((c) => c.day != null);
    expect(cells).toHaveLength(29);
    expect(cells[28]).toMatchObject({ day: 29, workouts: 1, date: '2028-02-29' });
    // February 2026 starts on a Sunday: six blanks + 28 days spill into a fifth row.
    expect(weeksInMonth(2026, 1)).toBe(5);
  });

  it('agrees with the grid it draws, for every month of three years', () => {
    const months = calendarMonths([workout(2025, 0, 1)], '2027-12-31');
    expect(months).toHaveLength(36);
    for (const month of months) {
      expect(month.weeks).toHaveLength(weeksInMonth(month.year, month.month));
      const lead = month.weeks[0].filter((c) => c.day == null).length;
      expect(lead).toBe(leadingBlanks(month.year, month.month));
    }
  });
});

describe('the marks', () => {
  it('counts each workout on the LOCAL day it started, two on one day included', () => {
    const months = calendarMonths(
      [
        workout(2026, 11, 14, 7),
        workout(2026, 11, 14, 19),
        workout(2026, 11, 1, 23, 40), // late, still the 1st
        workout(2026, 11, 2, 0, 5), // just after midnight: the 2nd
      ],
      '2026-12-27',
    );
    const cells = months[0].weeks.flat();
    expect(cells.find((c) => c.day === 14)?.workouts).toBe(2);
    expect(cells.find((c) => c.day === 1)?.workouts).toBe(1);
    expect(cells.find((c) => c.day === 2)?.workouts).toBe(1);
    expect(months[0].total).toBe(4);
    expect(months[0].daysTrained).toBe(3);
    expect(dayKey(new Date(2026, 11, 1, 23, 40))).toBe('2026-12-01');
  });

  it('says what each month holds, empty ones included', () => {
    const months = calendarMonths(
      [workout(2026, 9, 1), workout(2026, 11, 14, 7), workout(2026, 11, 14, 19)],
      '2026-12-27',
    );
    expect(months.map(monthCaption)).toEqual(['1 workout', 'No workouts', '2 workouts · 1 day']);
  });

  it('marks trained, today and the future', () => {
    expect(dayMark('2026-12-27', 0, '2026-12-27')).toEqual({
      trained: false,
      count: 0,
      isToday: true,
      isFuture: false,
    });
    expect(dayMark('2026-12-26', 2, '2026-12-27')).toMatchObject({ trained: true, count: 2 });
    expect(dayMark('2026-12-28', 0, '2026-12-27').isFuture).toBe(true);
    // Across the year: 1 January is after 31 December.
    expect(dayMark('2027-01-01', 0, '2026-12-31').isFuture).toBe(true);
  });

  it('counts distinct days trained, ever', () => {
    expect(daysTrained([])).toBe(0);
    expect(
      daysTrained([workout(2026, 11, 14, 7), workout(2026, 11, 14, 19), workout(2025, 0, 1)]),
    ).toBe(2);
  });
});

describe('the fixed heights', () => {
  it('is header + weeks × row + gap', () => {
    const { header, row, gap } = MONTH_METRICS;
    expect(monthHeight(2026, 10)).toBe(header + 6 * row + gap);
    expect(monthHeight(2027, 1)).toBe(header + 4 * row + gap);
  });

  it('stacks offsets with no gaps or overlaps', () => {
    const months = calendarMonthSpan([workout(2026, 0, 5)], '2027-02-01');
    const layouts = monthLayouts(months);
    expect(layouts[0]).toMatchObject({ offset: 0, index: 0 });
    for (let i = 1; i < layouts.length; i += 1) {
      expect(layouts[i].offset).toBe(layouts[i - 1].offset + layouts[i - 1].length);
      expect(layouts[i].index).toBe(i);
      expect(layouts[i].length).toBe(monthHeight(months[i].year, months[i].month));
    }
  });
});

describe('a tap on a day', () => {
  it('does nothing on a day without a workout', () => {
    expect(dayTap([])).toEqual({ kind: 'none' });
  });

  it('opens the one workout straight away', () => {
    expect(dayTap([{ id: 'a' }])).toEqual({ kind: 'open', workoutId: 'a' });
  });

  it('asks which when there were two, in the order given', () => {
    expect(dayTap([{ id: 'am' }, { id: 'pm' }])).toEqual({
      kind: 'choose',
      workoutIds: ['am', 'pm'],
    });
  });
});
