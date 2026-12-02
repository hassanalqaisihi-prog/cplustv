export type ScheduledProgram = {
  id: string;
  programTitle: string;
  episodeTitle?: string;
  imageUrl?: string;
  broadcastDay?: string | null;
  broadcastTime?: string | null;
};

export type NextScheduledProgram = {
  program: ScheduledProgram;
  occursAt: Date;
  minutesUntil: number;
};

const DAY_INDEX: Record<string, number> = {
  "الأحد": 0,
  "الاثنين": 1,
  "الثلاثاء": 2,
  "الأربعاء": 3,
  "الخميس": 4,
  "الجمعة": 5,
  "السبت": 6,
};

function parseBroadcastTime(value: string | null | undefined) {
  const match = value?.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

export function getNextScheduledProgram(programs: ScheduledProgram[], now = new Date()): NextScheduledProgram | null {
  const candidates = programs.flatMap((program) => {
    const dayIndex = program.broadcastDay ? DAY_INDEX[program.broadcastDay] : undefined;
    const time = parseBroadcastTime(program.broadcastTime);
    if (dayIndex === undefined || !time) return [];

    const occursAt = new Date(now);
    occursAt.setHours(time.hour, time.minute, 0, 0);
    const daysAhead = (dayIndex - now.getDay() + 7) % 7;
    occursAt.setDate(now.getDate() + daysAhead);
    if (occursAt.getTime() < now.getTime()) occursAt.setDate(occursAt.getDate() + 7);

    return [{ program, occursAt, minutesUntil: Math.ceil((occursAt.getTime() - now.getTime()) / 60_000) }];
  });

  return candidates.sort((a, b) => a.occursAt.getTime() - b.occursAt.getTime())[0] ?? null;
}

export function formatProgramCountdown(minutesUntil: number) {
  if (minutesUntil <= 1) return "خلال دقيقة";
  if (minutesUntil < 60) return `خلال ${minutesUntil} دقيقة`;
  const hours = Math.floor(minutesUntil / 60);
  const minutes = minutesUntil % 60;
  if (!minutes) return `خلال ${hours} ساعة`;
  return `خلال ${hours} ساعة و${minutes} دقيقة`;
}

export function getDayIndex(day: string | null | undefined) {
  return day ? DAY_INDEX[day.trim().toLowerCase()] : undefined;
}

export function minutesFromTime(time: string | null | undefined) {
  const parsed = parseBroadcastTime(time);
  return parsed ? parsed.hour * 60 + parsed.minute : null;
}

export type SameDayScheduleEntry = {
  broadcastTime?: string | null;
};

export function getCurrentScheduleIndex<T extends SameDayScheduleEntry>(entries: T[], currentMinutes: number) {
  let currentIndex = -1;
  entries.forEach((entry, index) => {
    const start = minutesFromTime(entry.broadcastTime);
    if (start !== null && start <= currentMinutes) currentIndex = index;
  });
  return currentIndex;
}

export function getNextSameDayScheduleIndex<T extends SameDayScheduleEntry>(entries: T[], currentMinutes: number) {
  return entries.findIndex((entry) => {
    const start = minutesFromTime(entry.broadcastTime);
    return start !== null && start > currentMinutes;
  });
}

export function formatSameDayRemaining(targetMinutes: number, currentMinutes: number) {
  const diff = Math.max(targetMinutes - currentMinutes, 0);
  const hours = Math.floor(diff / 60);
  const minutes = diff % 60;
  return hours ? `${hours} س ${minutes} د` : `${minutes} دقيقة`;
}
