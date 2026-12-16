import type { VitalReading } from "./types";

export type SimulationPreset = "NORMAL" | "ASTHMA_CRISIS" | "BP_SPIKE";

export interface VitalThresholdsResult {
  isAbnormal: boolean;
  reasons: string[];
}

export function evaluateVitalAbnormality(
  vital: Pick<VitalReading, "pulseBpm" | "spo2Pct" | "systolicBp" | "diastolicBp">
): VitalThresholdsResult {
  const reasons: string[] = [];

  if (vital.spo2Pct < 92) {
    reasons.push(`Low SpO2 (${vital.spo2Pct}% < 92%)`);
  }
  if (vital.pulseBpm > 125) {
    reasons.push(`Severe Tachycardia (${vital.pulseBpm} BPM > 125)`);
  } else if (vital.pulseBpm < 45) {
    reasons.push(`Severe Bradycardia (${vital.pulseBpm} BPM < 45)`);
  }
  if (vital.systolicBp >= 170 || vital.diastolicBp >= 105) {
    reasons.push(`Hypertensive Spike (${vital.systolicBp}/${vital.diastolicBp} mmHg)`);
  }

  return {
    isAbnormal: reasons.length > 0,
    reasons,
  };
}

function jitter(base: number, range: number, min: number, max: number): number {
  const delta = Math.round((Math.random() * 2 - 1) * range);
  return Math.max(min, Math.min(max, base + delta));
}

export function generateSimulatedVital(
  preset: SimulationPreset,
  patientId: string,
  simulationSessionId: string
): VitalReading {
  const clientEventId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  if (preset === "ASTHMA_CRISIS") {
    return {
      clientEventId,
      patientId,
      spo2Pct: jitter(86, 1, 82, 89),
      pulseBpm: jitter(138, 4, 130, 152),
      systolicBp: jitter(132, 4, 120, 145),
      diastolicBp: jitter(84, 3, 76, 94),
      deviceTimestamp: new Date().toISOString(),
      isSimulated: true,
      simulationSessionId,
      syncStatus: "Queued",
    };
  }

  if (preset === "BP_SPIKE") {
    return {
      clientEventId,
      patientId,
      spo2Pct: jitter(96, 1, 94, 99),
      pulseBpm: jitter(108, 4, 98, 120),
      systolicBp: jitter(185, 4, 178, 196),
      diastolicBp: jitter(115, 3, 108, 124),
      deviceTimestamp: new Date().toISOString(),
      isSimulated: true,
      simulationSessionId,
      syncStatus: "Queued",
    };
  }

  return {
    clientEventId,
    patientId,
    spo2Pct: jitter(98, 1, 96, 100),
    pulseBpm: jitter(72, 3, 62, 84),
    systolicBp: jitter(118, 4, 108, 126),
    diastolicBp: jitter(76, 3, 68, 82),
    deviceTimestamp: new Date().toISOString(),
    isSimulated: true,
    simulationSessionId,
    syncStatus: "Queued",
  };
}
