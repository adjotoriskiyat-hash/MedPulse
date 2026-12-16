"use client";

import { useState } from "react";
import { Check, Copy, MessageSquareWarning, Send } from "lucide-react";
import {
  buildCompactSmsSummary,
  buildManualSmsUri,
  MAX_SMS_CHARS,
} from "@/lib/sms-summary";
import type { PatientProfile } from "@/lib/types";

interface SmsBypassModalProps {
  patient: PatientProfile;
  onClose: () => void;
}

export function SmsBypassModal({ patient, onClose }: SmsBypassModalProps) {
  const [copied, setCopied] = useState(false);
  const summary = buildCompactSmsSummary(patient);
  const primaryPhone = patient.emergencyContacts[0]?.phone;
  const smsHref = buildManualSmsUri(summary, primaryPhone);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable.
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sms-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#123B43]/60 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#DCE6E4] bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-[#DCEFEB] p-2 text-[#087E83]">
            <MessageSquareWarning className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="sms-modal-title" className="text-base font-bold text-[#19343A]">
              Manual SMS-Bypass Preview (Under 160 Characters)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#6D8185]">
              PulsePass never sends SMS messages automatically in the background.
              Review this compressed summary below, open your device&apos;s messaging
              app, and tap <strong className="text-[#19343A]">Send</strong> yourself.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-[#DCE6E4] bg-[#F5F8F7] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#6D8185]">
            <span>Recipient: {primaryPhone || "Choose contact in SMS app"}</span>
            <span className="font-mono text-[#087E83]">
              {summary.length} / {MAX_SMS_CHARS + 1} chars
            </span>
          </div>
          <p className="mt-2 font-mono text-xs leading-relaxed text-[#19343A]">
            {summary}
          </p>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#DCE6E4] bg-white px-3.5 py-2 text-xs font-semibold text-[#19343A] transition hover:bg-[#F5F8F7]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#087E83] bg-white px-3.5 py-2 text-xs font-semibold text-[#087E83] transition hover:bg-[#DCEFEB]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy Text"}
          </button>
          <a
            href={smsHref}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E83] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#06686C]"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            Open SMS App to Send (Manual)
          </a>
        </div>
      </div>
    </div>
  );
}
