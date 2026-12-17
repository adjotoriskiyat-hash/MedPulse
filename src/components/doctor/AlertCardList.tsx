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
  const activeCount = alerts.filter((a) => a.status === "ACTIVE").length;

  return (
    <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-[#19343A]">
            Priority Alert Queue
          </h2>
          {activeCount > 0 && (
            <span className="rounded-full bg-[#6D28D9] px-2.5 py-0.5 text-[11px] font-bold text-white">
              {activeCount} Active
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#087E83] hover:bg-[#DCEFEB]/50"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <div className="mt-4 space-y-3">
        {alerts.length === 0 ? (
          <p className="rounded-xl bg-[#F5F8F7] p-4 text-xs leading-relaxed text-[#6D8185]">
            No active simulated alerts. Trigger an Asthma Crisis or BP Spike in the
            PulseGuard Simulator and allow the 15-second grace countdown to escalate
            to see real-time alerts appear here.
          </p>
        ) : (
          alerts.map((alert) => (
            <div
              key={alert.alertId}
              className={`rounded-xl border-2 p-4 ${
                alert.status === "ACTIVE"
                  ? "border-[#6D28D9] bg-[#6D28D9]/[0.06]"
                  : "border-[#123B43]/10 bg-[#F5F8F7]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#6D28D9] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                      TEST MODE · isSimulated: true
                    </span>
                    <span className="text-sm font-bold text-[#19343A]">
                      {alert.patientName}
                    </span>
                    <span className="font-mono text-[11px] text-[#6D8185]">
                      Session {alert.simulationSessionId}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#DC2626]">
                    {alert.triggerReason}
                  </p>
                  <p className="text-xs text-[#19343A]">
                    Latest Vital: <strong>SpO2 {alert.latestVital.spo2Pct}%</strong> ·{" "}
                    <strong>Pulse {alert.latestVital.pulseBpm} BPM</strong> ·{" "}
                    <strong>
                      BP {alert.latestVital.systolicBp}/{alert.latestVital.diastolicBp} mmHg
                    </strong>
                  </p>
                  {alert.escalationLog && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {alert.escalationLog.smsDispatchedAt &&
                        alert.escalationLog.smsRecipients.length > 0 && (
                          <span className="rounded-full bg-[#087E83]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#087E83]">
                            Stage 2: SMS Dispatched (Sim ·{" "}
                            {alert.escalationLog.smsRecipients.length}{" "}
                            {alert.escalationLog.smsRecipients.length === 1
                              ? "contact"
                              : "contacts"}
                            )
                          </span>
                        )}
                      {alert.escalationLog.callEscalatedAt &&
                        alert.escalationLog.callRecipients.length > 0 && (
                          <span className="rounded-full bg-[#DC2626] px-2.5 py-0.5 text-[10px] font-bold text-white">
                            Stage 3: Auto-Call Queued (Sim ·{" "}
                            {alert.escalationLog.callRecipients.length}{" "}
                            {alert.escalationLog.callRecipients.length === 1
                              ? "contact"
                              : "contacts"}
                            )
                          </span>
                        )}
                      {!alert.escalationLog.smsDispatchedAt &&
                        !alert.escalationLog.callEscalatedAt &&
                        alert.escalationLog.smsRecipients.length === 0 && (
                          <span className="rounded-full border border-[#DCE6E4] bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#6D8185]">
                            No emergency contacts saved on vault
                          </span>
                        )}
                    </div>
                  )}
                </div>

                {alert.status === "ACTIVE" ? (
                  <button
                    type="button"
                    onClick={() => onAcknowledge(alert.alertId)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#5b21b6]"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Help Has Arrived — Stop Alarm
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#15803D]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Acknowledged ({alert.acknowledgedBy})
                  </span>
                )}
              </div>

              {alert.status === "ACTIVE" && (
                <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#6D28D9]">
                  <BellRing className="h-3.5 w-3.5" />
                  Continuous alarm chime remains active on the patient device until acknowledged.
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
