"use client";

import type { PulseAlertRecord, VitalReading } from "./types";

export const PULSE_CHANNEL_NAME = "pulsepass-live-sync";

export type PulseBroadcastMessage =
  | { type: "ALERT_ESCALATED"; alert: PulseAlertRecord }
  | { type: "ALERT_ACKNOWLEDGED"; alertId: string; acknowledgedBy: string; acknowledgedAt: string }
  | { type: "VITAL_RECORDED"; vital: VitalReading };

export function broadcastPulseMessage(message: PulseBroadcastMessage): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return;
  }
  try {
    const channel = new BroadcastChannel(PULSE_CHANNEL_NAME);
    channel.postMessage(message);
    channel.close();
  } catch {
    // Ignore environments where BroadcastChannel is restricted.
  }
}

export function subscribePulseMessages(
  handler: (message: PulseBroadcastMessage) => void
): () => void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return () => {};
  }
  const channel = new BroadcastChannel(PULSE_CHANNEL_NAME);
  const listener = (event: MessageEvent<PulseBroadcastMessage>) => {
    if (event.data && typeof event.data === "object" && "type" in event.data) {
      handler(event.data);
    }
  };
  channel.addEventListener("message", listener);
  return () => {
    channel.removeEventListener("message", listener);
    channel.close();
  };
}
