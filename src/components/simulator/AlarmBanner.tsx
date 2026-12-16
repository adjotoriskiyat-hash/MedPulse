"use client";

import { BellRing, CheckCircle2, HeartPulse, Phone, ShieldCheck, Volume2 } from "lucide-react";
import type { EmergencyContact, SmartActionPlan } from "@/lib/types";

export type AlarmStage = "IDLE" | "GRACE_COUNTDOWN" | "ESCALATED";

interface AlarmBannerProps {
  stage: AlarmStage;
  countdownSeconds: number;
  triggerReason: string;
  actionPlan: SmartActionPlan;
  emergencyContacts?: EmergencyContact[];
  audioSuspended?: boolean;
  onResumeAudio?: () => void;
  onUserOkay: () => void;
  onHelpArrived: () => void;
}

export function AlarmBanner({
  stage,
  countdownSeconds,
  triggerReason,
  actionPlan,
  emergencyContacts = [],
  audioSuspended = false,
  onResumeAudio,
  onUserOkay,
  onHelpArrived,
}: AlarmBannerProps) {
  if (stage === "IDLE") return null;

  return (
    <div
      role="alert"
      className="space-y-4 rounded-2xl border-2 border-[#6D28D9] bg-[#6D28D9]/[0.07] p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="animate-pulse rounded-xl bg-[#6D28D9] p-2.5 text-white">
            <BellRing className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="inline-block rounded bg-[#6D28D9] px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase text-white">
              SIMULATION / TEST MODE ALARM — CHIME ACTIVE
            </span>
            <h3 className="mt-1 text-base font-bold text-[#19343A]">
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
          {audioSuspended && onResumeAudio && (
            <button
              type="button"
              onClick={onResumeAudio}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#123B43] px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#19343A]"
            >
              <Volume2 className="h-4 w-4" />
              Tap to Resume Alarm Sound
            </button>
          )}
          <button
            type="button"
            onClick={onUserOkay}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E83] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#06686C]"
          >
            <CheckCircle2 className="h-4 w-4" />
            I&apos;m Okay — Stop Alarm
          </button>
          <button
            type="button"
            onClick={onHelpArrived}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#5b21b6]"
          >
            <ShieldCheck className="h-4 w-4" />
            Help Has Arrived — Stop Alarm
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-[1.5fr_1fr]">
        <div className="rounded-xl border border-[#087E83]/25 bg-white p-4">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#087E83]">
            <HeartPulse className="h-4 w-4" />
            Offline Smart Action Plan — {actionPlan.title}
          </h4>
          <p className="mt-1.5 text-xs font-bold text-[#19343A]">
            Rescue Medication: {actionPlan.rescueMedication}
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-[#19343A]">
            {actionPlan.immediateSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-2 text-xs font-semibold text-[#DC2626]">
            {actionPlan.callEmergencyNote}
          </p>
        </div>

        {emergencyContacts.length > 0 && (
          <div className="rounded-xl border border-[#123B43]/15 bg-white p-4">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#123B43]">
              <Phone className="h-3.5 w-3.5 text-[#087E83]" />
              Emergency Contacts
            </h4>
            <ul className="mt-2.5 space-y-2 text-xs">
              {emergencyContacts.map((c) => (
                <li
                  key={`${c.name}-${c.phone}`}
                  className="rounded-lg bg-[#F5F8F7] p-2.5"
                >
                  <p className="font-semibold text-[#19343A]">
                    {c.name}{" "}
                    <span className="font-normal text-[#6D8185]">({c.relation})</span>
                  </p>
                  <a
                    href={`tel:${c.phone.replace(/[^+\d]/g, "")}`}
                    className="mt-0.5 inline-block font-mono font-semibold text-[#087E83] hover:underline"
                  >
                    {c.phone}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
