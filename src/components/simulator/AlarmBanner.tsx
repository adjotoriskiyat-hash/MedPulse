"use client";

import {
  BellRing,
  CheckCircle2,
  HeartPulse,
  PhoneForwarded,
  ShieldCheck,
  Volume2,
} from "lucide-react";
import type {
  AlarmEscalationLog,
  EmergencyContact,
  SmartActionPlan,
  VitalReading,
} from "@/lib/types";
import { EmergencyContactsActionCard } from "./EmergencyContactsActionCard";

export type AlarmStage =
  | "IDLE"
  | "GRACE_COUNTDOWN"
  | "ESCALATED"
  | "CALL_ESCALATED";

interface AlarmBannerProps {
  stage: AlarmStage;
  countdownSeconds: number;
  callCountdownSeconds?: number;
  triggerReason: string;
  patientName?: string;
  latestVital?: VitalReading | null;
  escalationLog?: AlarmEscalationLog | null;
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
  callCountdownSeconds = 10,
  triggerReason,
  patientName = "Patient",
  latestVital,
  escalationLog,
  actionPlan,
  emergencyContacts = [],
  audioSuspended = false,
  onResumeAudio,
  onUserOkay,
  onHelpArrived,
}: AlarmBannerProps) {
  if (stage === "IDLE") return null;

  const hasContacts = emergencyContacts.length > 0;
  const headline =
    stage === "GRACE_COUNTDOWN"
      ? `Stage 1 (Grace Period): 3 Consecutive Abnormal Readings — Escalating in ${countdownSeconds}s`
      : stage === "ESCALATED"
        ? hasContacts
          ? `Stage 2: Doctor Notified & SMS Dispatched — Auto-Call Escalation in ${callCountdownSeconds}s`
          : "Stage 2: Doctor Notified (No emergency contacts saved) — Alarm Still Sounding"
        : "Stage 3: Automated Emergency Call Escalation Queued — Alarm Still Sounding";

  return (
    <div
      role="alert"
      className="space-y-4 rounded-2xl border-2 border-[#6D28D9] bg-[#6D28D9]/[0.07] p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="animate-pulse rounded-xl bg-[#6D28D9] p-2.5 text-white">
            <BellRing className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="inline-block rounded bg-[#6D28D9] px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase text-white">
              SIMULATION / TEST MODE ALARM — CHIME ACTIVE
            </span>
            <h3 className="mt-1 text-sm font-bold text-[#19343A] sm:text-base">
              {headline}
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

      {/* 3-Stage Escalation Ladder Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#6D28D9]/25 bg-white px-3.5 py-2.5 text-[11px]">
        <span className="rounded-full bg-[#087E83] px-2.5 py-0.5 font-bold text-white">
          1. Grace ({stage === "GRACE_COUNTDOWN" ? `${countdownSeconds}s` : "Done"})
        </span>
        <span className="text-[#6D8185]">→</span>
        <span
          className={`rounded-full px-2.5 py-0.5 font-bold ${
            stage === "GRACE_COUNTDOWN"
              ? "bg-[#F5F8F7] text-[#6D8185]"
              : "bg-[#6D28D9] text-white"
          }`}
        >
          2. Doctor + SMS ({stage === "GRACE_COUNTDOWN" ? "Pending" : hasContacts ? "Dispatched" : "Doctor Only"})
        </span>
        <span className="text-[#6D8185]">→</span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
            stage === "CALL_ESCALATED"
              ? "bg-[#DC2626] text-white"
              : stage === "ESCALATED" && hasContacts
                ? "bg-[#FEF3C7] text-[#92400E]"
                : "bg-[#F5F8F7] text-[#6D8185]"
          }`}
        >
          <PhoneForwarded className="h-3 w-3" aria-hidden="true" />
          {stage === "CALL_ESCALATED"
            ? "3. Auto-Call Queued (Sim)"
            : stage === "ESCALATED"
              ? hasContacts
                ? `No response yet — Auto-Call Escalation in ${callCountdownSeconds}s...`
                : "3. Auto-Call (No contacts saved)"
              : "3. Auto-Call (10s)"}
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-[1.35fr_1fr]">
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

        <EmergencyContactsActionCard
          patientName={patientName}
          triggerReason={triggerReason}
          latestVital={latestVital}
          contacts={emergencyContacts}
          escalationLog={escalationLog}
        />
      </div>
    </div>
  );
}
