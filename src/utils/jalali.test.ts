import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatIsoToJalali,
  formatTehranNowPersian,
  getJalaliMonthGrid,
  getJalaliMonthLength,
  getTehranDateParts,
  getTehranNowDisplay,
  gregorianToJalali,
  isJalaliLeapYear,
  jalaliToGregorian,
  parseJalaliInputToIso,
} from './jalali';

test('gregorianToJalali and jalaliToGregorian round-trip accurately', () => {
  const sampleDates = [
    { gy: 2025, gm: 3, gd: 21, jy: 1404, jm: 1, jd: 1 },
    { gy: 2026, gm: 3, gd: 20, jy: 1404, jm: 12, jd: 29 },
    { gy: 2026, gm: 12, gd: 6, jy: 1405, jm: 9, jd: 15 },
    { gy: 2024, gm: 3, gd: 20, jy: 1403, jm: 1, jd: 1 },
  ];

  for (const d of sampleDates) {
    const j = gregorianToJalali(d.gy, d.gm, d.gd);
    assert.deepEqual(j, { jy: d.jy, jm: d.jm, jd: d.jd });
    const g = jalaliToGregorian(d.jy, d.jm, d.jd);
    assert.deepEqual(g, { gy: d.gy, gm: d.gm, gd: d.gd });
  }
});

test('Jalali leap year and month lengths compute Esfand days properly', () => {
  assert.equal(isJalaliLeapYear(1403), true);
  assert.equal(getJalaliMonthLength(1403, 12), 30);
  assert.equal(isJalaliLeapYear(1404), false);
  assert.equal(getJalaliMonthLength(1404, 12), 29);
  assert.equal(getJalaliMonthLength(1405, 1), 31);
  assert.equal(getJalaliMonthLength(1405, 7), 30);
});

test('formatIsoToJalali and parseJalaliInputToIso support Persian digits and ISO storage', () => {
  assert.equal(formatIsoToJalali('2025-03-21'), '۱۴۰۴/۰۱/۰۱');
  assert.equal(formatIsoToJalali('1405/09/15'), '۱۴۰۵/۰۹/۱۵');
  assert.equal(parseJalaliInputToIso('۱۴۰۴/۰۱/۰۱'), '2025-03-21');
  assert.equal(parseJalaliInputToIso('1404/12/30'), null);
});

test('getJalaliMonthGrid starts on Saturday and covers all days of the month', () => {
  const grid = getJalaliMonthGrid(1404, 1);
  assert.equal(grid.length % 7, 0);
  const validDays = grid.filter((cell) => cell.day !== null);
  assert.equal(validDays.length, 31);
  assert.equal(validDays[0].iso, '2025-03-21');
});

test('Tehran date and live clock helpers format UTC+03:30 accurately', () => {
  // 2025-03-20 21:00:00 UTC is 2025-03-21 00:30:00 in Asia/Tehran (1404/01/01)
  const utcDate = new Date('2025-03-20T21:00:05.000Z');
  const parts = getTehranDateParts(utcDate);
  assert.equal(parts.gy, 2025);
  assert.equal(parts.gm, 3);
  assert.equal(parts.gd, 21);
  assert.equal(parts.hour, 0);
  assert.equal(parts.minute, 30);
  assert.equal(parts.second, 5);

  const disp = getTehranNowDisplay(utcDate);
  assert.equal(disp.numericDateFa, '۱۴۰۴/۰۱/۰۱');
  assert.equal(disp.timeFa, '۰۰:۳۰:۰۵');
  assert.ok(disp.fullLabel.includes('به وقت تهران'));

  assert.equal(formatTehranNowPersian(utcDate), '۱۴۰۴/۰۱/۰۱ · ۰۰:۳۰');
});
