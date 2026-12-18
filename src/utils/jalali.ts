export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export const PERSIAN_WEEKDAY_SHORT = [
  'ش',
  'ی',
  'د',
  'س',
  'چ',
  'پ',
  'ج',
] as const;

export function toEnglishDigits(input: string): string {
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  return String(input || '')
    .replace(/[۰-۹]/g, (d) => String(persian.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arabic.indexOf(d)));
}

export function toPersianDigits(input: string | number): string {
  const persian = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(input).replace(/\d/g, (d) => persian[Number(d)] ?? d);
}

function div(a: number, b: number): number {
  return ~~(a / b);
}

function mod(a: number, b: number): number {
  return a - ~~(a / b) * b;
}

export function gregorianToJalali(
  gy: number,
  gm: number,
  gd: number
): { jy: number; jm: number; jd: number } {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    div(gy2 + 3, 4) -
    div(gy2 + 99, 100) +
    div(gy2 + 399, 400) +
    gd +
    gdm[gm - 1];
  let jy = -1595 + 33 * div(days, 12053);
  days = mod(days, 12053);
  jy += 4 * div(days, 1461);
  days = mod(days, 1461);
  if (days > 365) {
    jy += div(days - 1, 365);
    days = mod(days - 1, 365);
  }
  const jm =
    days < 186 ? 1 + div(days, 31) : 7 + div(days - 186, 30);
  const jd =
    1 + (days < 186 ? mod(days, 31) : mod(days - 186, 30));
  return { jy, jm, jd };
}

export function jalaliToGregorian(
  jy: number,
  jm: number,
  jd: number
): { gy: number; gm: number; gd: number } {
  const jy1 = jy + 1595;
  let days =
    -355668 +
    365 * jy1 +
    div(jy1, 33) * 8 +
    div(mod(jy1, 33) + 3, 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * div(days, 146097);
  days = mod(days, 146097);
  if (days > 36524) {
    gy += 100 * div(--days, 36524);
    days = mod(days, 36524);
    if (days >= 365) days++;
  }
  gy += 4 * div(days, 1461);
  days = mod(days, 1461);
  if (days > 365) {
    gy += div(days - 1, 365);
    days = mod(days - 1, 365);
  }
  let gd = days + 1;
  const salA = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm = 0;
  for (gm = 1; gm <= 12 && gd > salA[gm]; gm++) {
    gd -= salA[gm];
  }
  return { gy, gm, gd };
}

export function isJalaliLeapYear(jy: number): boolean {
  const { gy: y1, gm: m1, gd: d1 } = jalaliToGregorian(jy, 12, 29);
  const next = new Date(Date.UTC(y1, m1 - 1, d1 + 1));
  const check = gregorianToJalali(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate()
  );
  return check.jy === jy && check.jm === 12 && check.jd === 30;
}

export function getJalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function jalaliPartsToIso(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  return `${String(gy).padStart(4, '0')}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

export function isoToJalaliParts(
  isoDate?: string
): { jy: number; jm: number; jd: number } | null {
  if (!isoDate) return null;
  const cleaned = toEnglishDigits(isoDate).trim();
  const match = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return null;
  }
  if (y >= 1300 && y <= 1550) {
    return { jy: y, jm: m, jd: d };
  }
  if (y < 1900 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return gregorianToJalali(y, m, d);
}

export function formatIsoToJalali(
  isoOrJalali?: string,
  options?: { monthName?: boolean; includeTime?: boolean; latinDigits?: boolean }
): string {
  if (!isoOrJalali || !isoOrJalali.trim()) return '';
  const raw = toEnglishDigits(isoOrJalali.trim());
  const timeMatch = raw.match(/[T\s](\d{1,2}:\d{2})/);
  const parts = isoToJalaliParts(raw);
  if (!parts) return isoOrJalali;
  const yyyy = String(parts.jy).padStart(4, '0');
  const mm = String(parts.jm).padStart(2, '0');
  const dd = String(parts.jd).padStart(2, '0');
  const datePart = options?.monthName
    ? `${Number(dd)} ${JALALI_MONTH_NAMES[parts.jm - 1] || mm} ${yyyy}`
    : `${yyyy}/${mm}/${dd}`;
  const full =
    options?.includeTime && timeMatch ? `${datePart} · ${timeMatch[1]}` : datePart;
  return options?.latinDigits ? full : toPersianDigits(full);
}

export function parseJalaliInputToIso(rawInput: string): string | null {
  const cleaned = toEnglishDigits(rawInput)
    .trim()
    .replace(/\s+/g, '');
  const match = cleaned.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!match) return null;
  const jy = Number(match[1]);
  const jm = Number(match[2]);
  const jd = Number(match[3]);
  if (jy >= 1900) {
    if (jm < 1 || jm > 12 || jd < 1 || jd > 31) return null;
    return `${String(jy).padStart(4, '0')}-${String(jm).padStart(2, '0')}-${String(jd).padStart(2, '0')}`;
  }
  if (jy < 1300 || jy > 1550 || jm < 1 || jm > 12) return null;
  const maxDays = getJalaliMonthLength(jy, jm);
  if (jd < 1 || jd > maxDays) return null;
  return jalaliPartsToIso(jy, jm, jd);
}

export const TEHRAN_TIME_ZONE = 'Asia/Tehran';

const TEHRAN_WEEKDAYS = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
  'شنبه',
] as const;

export function getTehranDateParts(date: Date = new Date()): {
  gy: number;
  gm: number;
  gd: number;
  hour: number;
  minute: number;
  second: number;
  weekdayIndex: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-US-u-ca-gregory', {
      timeZone: TEHRAN_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const map: Record<string, number> = {};
    for (const p of parts) {
      if (p.type !== 'literal') {
        map[p.type] = Number(p.value);
      }
    }
    const gy = map.year || date.getUTCFullYear();
    const gm = map.month || date.getUTCMonth() + 1;
    const gd = map.day || date.getUTCDate();
    const rawHour = Number.isFinite(map.hour) ? map.hour : 0;
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number.isFinite(map.minute) ? map.minute : 0;
    const second = Number.isFinite(map.second) ? map.second : 0;
    const weekdayIndex = new Date(Date.UTC(gy, gm - 1, gd)).getUTCDay();
    return { gy, gm, gd, hour, minute, second, weekdayIndex };
  } catch {
    const tehranFallback = new Date(date.getTime() + 210 * 60 * 1000);
    return {
      gy: tehranFallback.getUTCFullYear(),
      gm: tehranFallback.getUTCMonth() + 1,
      gd: tehranFallback.getUTCDate(),
      hour: tehranFallback.getUTCHours(),
      minute: tehranFallback.getUTCMinutes(),
      second: tehranFallback.getUTCSeconds(),
      weekdayIndex: tehranFallback.getUTCDay(),
    };
  }
}

export function getTodayIso(): string {
  const { gy, gm, gd } = getTehranDateParts();
  return `${String(gy).padStart(4, '0')}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

export function getTodayJalaliParts(): { jy: number; jm: number; jd: number } {
  const { gy, gm, gd } = getTehranDateParts();
  return gregorianToJalali(gy, gm, gd);
}

export function getTehranNowDisplay(date: Date = new Date()): {
  weekdayFa: string;
  jalaliDateFa: string;
  numericDateFa: string;
  timeFa: string;
  fullLabel: string;
} {
  const { gy, gm, gd, hour, minute, second, weekdayIndex } = getTehranDateParts(date);
  const { jy, jm, jd } = gregorianToJalali(gy, gm, gd);
  const weekdayFa = TEHRAN_WEEKDAYS[weekdayIndex] || '';
  const jalaliDateFa = toPersianDigits(`${jd} ${JALALI_MONTH_NAMES[jm - 1] || ''} ${jy}`);
  const numericDateFa = toPersianDigits(
    `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`
  );
  const timeFa = toPersianDigits(
    `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`
  );
  return {
    weekdayFa,
    jalaliDateFa,
    numericDateFa,
    timeFa,
    fullLabel: `${weekdayFa} ${jalaliDateFa} · ${timeFa} به وقت تهران`,
  };
}

export function formatTehranNowPersian(date: Date = new Date()): string {
  const { gy, gm, gd, hour, minute } = getTehranDateParts(date);
  const { jy, jm, jd } = gregorianToJalali(gy, gm, gd);
  const hhmm = toPersianDigits(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
  const dStr = toPersianDigits(`${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`);
  return `${dStr} · ${hhmm}`;
}

export function getJalaliMonthGrid(
  jy: number,
  jm: number
): Array<{
  day: number | null;
  iso: string | null;
}> {
  const firstDay = jalaliToGregorian(jy, jm, 1);
  const jsWeekday = new Date(
    Date.UTC(firstDay.gy, firstDay.gm - 1, firstDay.gd)
  ).getUTCDay();
  // Saturday (6) -> col 0, Sunday (0) -> col 1, ..., Friday (5) -> col 6
  const startOffset = (jsWeekday + 1) % 7;
  const daysInMonth = getJalaliMonthLength(jy, jm);
  const cells: Array<{ day: number | null; iso: string | null }> = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push({ day: null, iso: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      day: d,
      iso: jalaliPartsToIso(jy, jm, d),
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, iso: null });
  }
  return cells;
}
