"use client";

import type { VitalReading } from "./types";
import type { SimulationPreset } from "./vitals-utils";

export const ACTIVE_ALARM_STORAGE_KEY = "pulsepass:active-alarm";

export interface PersistedAlarmState {
  patientId: string;
  phase: "PRE_ALERT" | "ESCALATED";
  preset: SimulationPreset;
  reason: string;
  graceEndsAt: number;
  activeAlertId: string | null;
  simulationSessionId: string;
  latestVital: VitalReading | null;
}

export function loadPersistedAlarm(patientId?: string): PersistedAlarmState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_ALARM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAlarmState>;
    if (
      !parsed ||
      typeof parsed.patientId !== "string" ||
      (parsed.phase !== "PRE_ALERT" && parsed.phase !== "ESCALATED")
    ) {
      return null;
    }
    if (patientId && parsed.patientId !== patientId) return null;
    return {
      patientId: parsed.patientId,
      phase: parsed.phase,
      preset:
        parsed.preset === "ASTHMA_CRISIS" ||
        parsed.preset === "BP_SPIKE" ||
        parsed.preset === "NORMAL"
          ? parsed.preset
          : "ASTHMA_CRISIS",
      reason: typeof parsed.reason === "string" ? parsed.reason : "",
      graceEndsAt:
        typeof parsed.graceEndsAt === "number" ? parsed.graceEndsAt : Date.now(),
      activeAlertId:
        typeof parsed.activeAlertId === "string" ? parsed.activeAlertId : null,
      simulationSessionId:
        typeof parsed.simulationSessionId === "string"
          ? parsed.simulationSessionId
          : `sim-${Date.now().toString(36)}`,
      latestVital: parsed.latestVital ?? null,
    };
  } catch {
    return null;
  }
}

export function savePersistedAlarm(state: PersistedAlarmState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVE_ALARM_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or private-mode storage errors.
  }
}

export function clearPersistedAlarm(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACTIVE_ALARM_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export async function hasActiveServerSimulatedAlert(
  patientId: string
): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/alerts?simulated=true&patientId=${encodeURIComponent(patientId)}`,
      { cache: "no-store" }
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { alerts?: Array<{ status: string }> };
    return Boolean(data.alerts?.some((a) => a.status === "ACTIVE"));
  } catch {
    return false;
  }
}
