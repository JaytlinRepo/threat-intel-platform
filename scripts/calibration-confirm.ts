#!/usr/bin/env npx tsx
/** Re-run the full ~500-case calibration confirmation pass. */
import { runCalibrationConfirmation } from "../lib/calibration/confirm";

const result = runCalibrationConfirmation();
console.log(result.report);
process.exit(result.passed ? 0 : 1);
