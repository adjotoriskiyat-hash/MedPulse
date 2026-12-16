"use client";

import { BellRing, CheckCircle2, ShieldCheck } from "lucide-react";
import type { DoctorPreAlertState } from "@/hooks/useDoctorAlarmBridge";

interface DoctorPreAlertBannerProps {
  preAlert: DoctorPreAlertState | null;
  onDismiss: (actor: string) => void;
}

export function DoctorPreAlertBanner({
  preAlert,
  onDismiss,
}: DoctorPreAlertBannerProps) {
  if (!preAlert) return null;

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#6D28D9] bg-[#6D28D9]/10 p-4 shadow-xs"
    >
      <div className="flex items-start gap-2.5">
        <div className="animate-pulse rounded-lg bg-[#6D28D9] p-2 text-white">
          <BellRing className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <span className="rounded bg-[#6D28D9] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
            TEST MODE · PRE-ALERT COUNTDOWN
          </span>
          <p className="mt-1 text-sm font-bold text-[#19343A]">
            Escalating to Alert Queue in {preAlert.countdownSeconds}s
          </p>
          <p className="text-xs font-semibold text-[#DC2626]">{preAlert.reason}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onDismiss("Patient (I'm Okay)")}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E83] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#06686C]"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          I&apos;m Okay — Stop Alarm
        </button>
        <button
          type="button"
          onClick={() => onDismiss("Clinician / Family Responder")}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#5B21B6]"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Help Has Arrived — Stop Alarm
        </button>
      </div>
    </div>
  );
}
