// Runs once when the server starts. Med pass times are wall-clock times at the
// facility, so the whole server process runs in the facility's time zone.
export function register() {
  process.env.TZ = process.env.FACILITY_TZ || "America/New_York";
}
