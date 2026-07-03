/** Whether the client should bootstrap the full seeded demo dataset. */
export function demoDataEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_DATA !== "0";
}
