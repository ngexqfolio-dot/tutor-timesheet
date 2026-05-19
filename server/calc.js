import { differenceInMinutes, parseISO, format, isValid } from 'date-fns';

export function roundMinutes(minutes, roundingMinutes = 15) {
  if (!roundingMinutes || roundingMinutes <= 0) return minutes;
  return Math.ceil(minutes / roundingMinutes) * roundingMinutes;
}

export function sessionDurationMinutes(session, roundingMinutes = 15) {
  if (session.durationMinutes != null && session.durationMinutes > 0) {
    return roundMinutes(session.durationMinutes, roundingMinutes);
  }
  const start = parseISO(session.start);
  const end = parseISO(session.end);
  if (!isValid(start) || !isValid(end)) return 0;
  const raw = Math.max(0, differenceInMinutes(end, start));
  return roundMinutes(raw, roundingMinutes);
}

export function sessionAmount(session, hourlyRate, roundingMinutes = 15) {
  const mins = sessionDurationMinutes(session, roundingMinutes);
  return (mins / 60) * hourlyRate;
}

export function enrichSession(session, settings) {
  const mins = sessionDurationMinutes(session, settings.roundingMinutes);
  const amount = sessionAmount(session, settings.hourlyRate, settings.roundingMinutes);
  return {
    ...session,
    durationMinutes: mins,
    amount: Math.round(amount * 100) / 100,
    startLabel: format(parseISO(session.start), 'EEE, MMM d · h:mm a'),
    endLabel: format(parseISO(session.end), 'h:mm a'),
    dateLabel: format(parseISO(session.start), 'yyyy-MM-dd'),
  };
}
