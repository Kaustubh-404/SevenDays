// Server clock offset (FR-CURSE-021): countdowns use deadline − (Date.now() + offset); the offset comes from the
// `Date` header of the last API response.
let offsetMs = 0;
export function noteServerDate(dateHeader: string | null): void {
  if (!dateHeader) return;
  const server = Date.parse(dateHeader);
  if (Number.isFinite(server)) offsetMs = server - Date.now();
}
export const serverOffsetMs = () => offsetMs;
export const serverNow = () => new Date(Date.now() + offsetMs);
