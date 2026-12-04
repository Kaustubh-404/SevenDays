// The mains-hum easter egg: 50 Hz on the Indian grid (IST), 60 Hz in the US (§17.7).
// Pure: the time zone is passed in, so this is trivially testable.

const SIXTY_HZ_OUTSIDE_AMERICAS = new Set([
  "Pacific/Honolulu",
  "Pacific/Guam",
  "Pacific/Saipan",
  "Pacific/Pago_Pago",
  "Asia/Seoul",
  "Asia/Taipei",
  "Asia/Manila",
  "Asia/Riyadh",
]);

/** Americas zones on 50 Hz grids. */
const FIFTY_HZ_AMERICAS = /^America\/(Argentina\/|Buenos_Aires|Cordoba|Mendoza|Santiago|Punta_Arenas|Montevideo|Asuncion|La_Paz|Cayenne|Paramaribo|Guyana|Martinique|Guadeloupe)/;

export function mainsHzForTimeZone(timeZone: string | undefined | null): 50 | 60 {
  if (!timeZone) return 50;
  if (SIXTY_HZ_OUTSIDE_AMERICAS.has(timeZone)) return 60;
  if (timeZone.startsWith("America/") || timeZone.startsWith("US/") || timeZone.startsWith("Canada/")) {
    return FIFTY_HZ_AMERICAS.test(timeZone) ? 50 : 60;
  }
  return 50;
}

export function deviceMainsHz(): 50 | 60 {
  try {
    return mainsHzForTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return 50;
  }
}
