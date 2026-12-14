// India has one timezone and no daylight saving, so IST is a fixed offset and the server's own timezone never matters.
const IST = 330 * 60_000
const DAY = 86_400_000
export const MINUTE = 60_000
export const HOUR = 60 * MINUTE

export type Hours = { openHour: number; closeHour: number }

const dayStart = (t: number) => Math.floor((t + IST) / DAY) * DAY - IST
export const istHour = (t: number) => (t - dayStart(t)) / HOUR
export const istDay = (t: number) => new Date(t + IST).toISOString().slice(0, 10)
export const istTime = (day: string, hour: number) => Date.parse(`${day}T00:00:00Z`) - IST + hour * HOUR
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)
export const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY

export const isOpen = (t: number, h: Hours) => istHour(t) >= h.openHour && istHour(t) < h.closeHour

/** The same moment if messages may go out then, otherwise the next opening time. */
export function nextOpen(t: number, h: Hours) {
  if (isOpen(t, h)) return t
  const opening = dayStart(t) + h.openHour * HOUR
  return t < opening ? opening : opening + DAY
}

export const formatIst = (t: Date | number | string, withDay = true) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true,
    ...(withDay && { weekday: 'short', day: 'numeric', month: 'short' }),
  }).format(new Date(t))
