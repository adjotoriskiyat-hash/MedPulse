"use client";

import { BellRing, CheckCircle2, HeartPulse, ShieldCheck } from "lucide-react";
import type { SmartActionPlan } from "@/lib/types";

export type AlarmStage = "IDLE" | "GRACE_COUNTDOWN" | "ESCALATED";

interface AlarmBannerProps {
  stage: AlarmStage;
  countdownSeconds: number;
  triggerReason: string;
  actionPlan: SmartActionPlan;
  onUserOkay: () => void;
  onHelpArrived: () => void;
}

export function AlarmBanner({
  stage,
  countdownSeconds,
  triggerReason,
  actionPlan,
  onUserOkay,
  onHelpArrived,
}: AlarmBannerProps) {
  if (stage === "IDLE") return null;

  return (
    <div
      role="alert"
      className="space-y-4 rounded-2xl border-2 border-[#6D28D9] bg-[#6D28D9]/10 p-5 shadow-md"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="animate-pulse rounded-xl bg-[#6D28D9] p-2.5 text-white">
            <BellRing className="h-6 w-6" />
          </div>
          <div>
            <span className="inline-block rounded bg-[#6D28D9] px-2 py-0.5 text-[10px] font-extrabold tracking-wider uppercase text-white">
              SIMULATION / TEST MODE ALARM — CHIME ACTIVE
            </span>
            <h3 className="mt-1 text-base font-extrabold text-[#0F292E]">
              {stage === "GRACE_COUNTDOWN"
                ? `3 Consecutive Abnormal Readings — Escalating in ${countdownSeconds}s`
                : "Simulated Alert Escalated to Doctor Dashboard — Alarm Still Sounding"}
            </h3>
            <p className="mt-0.5 text-xs font-semibold text-[#DC2626]">
              Trigger: {triggerReason}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onUserOkay}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D5C63] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#0a4b51]"
          >
            <CheckCircle2 className="h-4 w-4" />
            I&apos;m Okay — Stop Alarm
          </button>
          <button
            type="button"
            onClick={onHelpArrived}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#5b21b6]"
          >
            <ShieldCheck className="h-4 w-4" />
            Help Has Arrived — Stop Alarm
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#0D5C63]/30 bg-white p-4">
        <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#0D5C63]">
          <HeartPulse className="h-4 w-4" />
          Offline Smart Action Plan — {actionPlan.title}
        </h4>
        <p className="mt-1 text-xs font-bold text-[#0F292E]">
          Rescue Medication: {actionPlan.rescueMedication}
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-[#0F292E]">
          {actionPlan.immediateSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="mt-2 text-xs font-semibold text-[#DC2626]">
          {actionPlan.callEmergencyNote}
        </p>
      </div>
    </div>
  );
}
