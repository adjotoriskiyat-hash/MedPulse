"use client";

import { BellRing, CheckCircle2, RefreshCw, ShieldCheck } from "lucide-react";
import type { PulseAlertRecord } from "@/lib/types";

interface AlertCardListProps {
  alerts: PulseAlertRecord[];
  onRefresh: () => void;
  onAcknowledge: (alertId: string) => void;
}

export function AlertCardList({
  alerts,
  onRefresh,
  onAcknowledge,
}: AlertCardListProps) {
  return (
    <div className="rounded-2xl border border-[#0F292E]/10 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-[#0F292E]">
          Incoming TEST MODE Escalation Alerts
        </h2>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D5C63] hover:underline"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <div className="mt-4 space-y-3">
        {alerts.length === 0 ? (
          <p className="rounded-xl bg-[#F6F8F7] p-4 text-xs text-[#0F292E]/70">
            No active simulated alerts. Trigger an Asthma Crisis or BP Spike in the
            PulseGuard Simulator tab and wait through the 15-second grace countdown to
            see live escalation here.
          </p>
        ) : (
          alerts.map((alert) => (
            <div
              key={alert.alertId}
              className={`rounded-xl border-2 p-4 ${
                alert.status === "ACTIVE"
                  ? "border-[#6D28D9] bg-[#6D28D9]/10"
                  : "border-[#0F292E]/10 bg-[#F6F8F7]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#6D28D9] px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                      TEST MODE · isSimulated: true
                    </span>
                    <span className="text-xs font-bold text-[#0F292E]">
                      {alert.patientName}
                    </span>
                    <span className="font-mono text-[11px] text-[#0F292E]/65">
                      Session {alert.simulationSessionId}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-[#DC2626]">
                    {alert.triggerReason}
                  </p>
                  <p className="mt-1 text-xs text-[#0F292E]/80">
                    Latest Vital: SpO2 {alert.latestVital.spo2Pct}% · Pulse{" "}
                    {alert.latestVital.pulseBpm} BPM · BP{" "}
                    {alert.latestVital.systolicBp}/{alert.latestVital.diastolicBp} mmHg
                  </p>
                </div>

                {alert.status === "ACTIVE" ? (
                  <button
                    type="button"
                    onClick={() => onAcknowledge(alert.alertId)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#5b21b6]"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Help Has Arrived — Stop Alarm
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#0D5C63]/10 px-3 py-1 text-xs font-bold text-[#0D5C63]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Acknowledged ({alert.acknowledgedBy})
                  </span>
                )}
              </div>

              {alert.status === "ACTIVE" && (
                <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-[#6D28D9]">
                  <BellRing className="h-3.5 w-3.5" />
                  Alarm chime remains active on patient device until acknowledged.
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
