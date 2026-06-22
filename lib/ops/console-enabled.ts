/** Platform operator console at /ops — off unless explicitly enabled. */
export function isOpsConsoleEnabled(): boolean {
  return process.env.OPS_CONSOLE_ENABLED === "1";
}

/** Customer enrollment UI + actions — requires ops console + persistence. */
export function isCustomerEnrollmentUiEnabled(): boolean {
  return isOpsConsoleEnabled() && process.env.CUSTOMER_ENROLLMENT_UI === "1";
}
