/**
 * Market hours & AMO (After Market Order) utilities for Indian Exchanges (NSE/BSE).
 * Equity AMO Window:
 * - Weekdays: 15:45 PM to 08:57 AM IST next morning
 * - Weekends (Saturday & Sunday): 24 hours continuously
 * F&O AMO Window:
 * - Weekdays: 15:45 PM to 09:10 AM IST next morning
 * - Weekends: 24 hours continuously
 */

export interface ClientAmoStatus {
  isAmoOpen: boolean;
  isWeekend: boolean;
  currentIstTime: string;
  currentIstDate: string;
  statusText: string;
  timingDescription: string;
  segment: string;
  windowStart: string;
  windowEnd: string;
}

export function getAmoWindowClientStatus(segment: string = 'EQUITY'): ClientAmoStatus {
  const now = new Date();
  const istFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  const parts = istFormatter.formatToParts(now);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const weekday = map['weekday']; // Mon, Tue, Wed, Thu, Fri, Sat, Sun
  const hour = parseInt(map['hour'] || '0', 10);
  const minute = parseInt(map['minute'] || '0', 10);
  const second = parseInt(map['second'] || '0', 10);

  const isWeekend = weekday === 'Sat' || weekday === 'Sun';
  const segUpper = (segment || 'EQUITY').toUpperCase();
  const isFo = ['FO', 'NFO', 'BFO', 'DERIVATIVES'].includes(segUpper);
  const closeHour = isFo ? 9 : 8;
  const closeMin = isFo ? 10 : 57;
  const closeTimeStr = isFo ? '09:10 AM' : '08:57 AM';

  const timeInMinutes = hour * 60 + minute;
  const openTimeInMinutes = 15 * 60 + 45; // 15:45
  const closeTimeInMinutes = closeHour * 60 + closeMin;

  let isAmoOpen = false;
  if (isWeekend) {
    isAmoOpen = true;
  } else {
    isAmoOpen = timeInMinutes >= openTimeInMinutes || timeInMinutes < closeTimeInMinutes;
  }

  let timingDesc = '';
  let statusText = '';

  if (isWeekend) {
    timingDesc = `Weekend 24h Window (Executes Monday at ${closeTimeStr} IST)`;
    statusText = 'Weekend AMO Active';
  } else if (isAmoOpen) {
    timingDesc = `Overnight Window (15:45 - ${closeTimeStr} IST)`;
    statusText = 'AMO Window Active';
  } else {
    timingDesc = `Live Market Active (AMO opens at 15:45 IST, closes ${closeTimeStr} IST)`;
    statusText = 'Live Market Hours';
  }

  const pad = (n: number) => n.toString().padStart(2, '0');
  const currentIstTime = `${pad(hour)}:${pad(minute)}:${pad(second)} IST`;
  const currentIstDate = `${map['year']}-${map['month']}-${map['day']}`;

  return {
    isAmoOpen,
    isWeekend,
    currentIstTime,
    currentIstDate,
    statusText,
    timingDescription: timingDesc,
    segment: segUpper,
    windowStart: '15:45 IST',
    windowEnd: `${closeTimeStr} IST`
  };
}
