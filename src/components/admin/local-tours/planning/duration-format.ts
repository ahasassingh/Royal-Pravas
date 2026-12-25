export function minutesToHoursAndMinutes(totalMinutes: number): {
  hours: number;
  minutes: number;
} {
  const safe = Math.max(0, Math.round(totalMinutes));
  return {
    hours: Math.floor(safe / 60),
    minutes: safe % 60,
  };
}

export function hoursAndMinutesToMinutes(hours: number, minutes: number): number {
  const h = Math.max(0, Math.floor(Number.isFinite(hours) ? hours : 0));
  const m = Math.max(0, Math.floor(Number.isFinite(minutes) ? minutes : 0));
  return h * 60 + m;
}

export function formatMinutesHuman(totalMinutes: number): string {
  const { hours, minutes } = minutesToHoursAndMinutes(totalMinutes);
  if (hours === 0) return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  if (minutes === 0) return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  return `${hours} ${hours === 1 ? "hour" : "hours"} ${minutes} ${
    minutes === 1 ? "minute" : "minutes"
  }`;
}
