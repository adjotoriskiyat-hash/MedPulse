"use client";

import { MessageSquare, Phone, PhoneCall } from "lucide-react";
import {
  buildEmergencySmsBody,
  buildSmsHref,
  buildTelHref,
} from "@/lib/alarm-escalation";
import type {
  AlarmEscalationLog,
  EmergencyContact,
  VitalReading,
} from "@/lib/types";

interface EmergencyContactsActionCardProps {
  patientName: string;
  triggerReason: string;
  latestVital?: VitalReading | null;
  contacts: EmergencyContact[];
  escalationLog?: AlarmEscalationLog | null;
}

export function EmergencyContactsActionCard({
  patientName,
  triggerReason,
  latestVital,
  contacts,
  escalationLog,
}: EmergencyContactsActionCardProps) {
  if (contacts.length === 0) {
    return (
      <div className="rounded-xl border border-[#123B43]/15 bg-white p-4">
        <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#123B43]">
          <Phone className="h-3.5 w-3.5 text-[#087E83]" />
          Emergency Contacts
        </h4>
        <p className="mt-2.5 rounded-lg border border-[#DCE6E4] bg-[#F5F8F7] p-3 text-xs text-[#6D8185]">
          No emergency contacts saved — add contacts in Medical Vault to enable
          simulated SMS/Auto-Call escalation and 1-tap bystander Call/SMS.
        </p>
      </div>
    );
  }

  const smsDispatched = Boolean(
    escalationLog?.smsDispatchedAt && escalationLog.smsRecipients.length > 0
  );
  const callEscalated = Boolean(
    escalationLog?.callEscalatedAt && escalationLog.callRecipients.length > 0
  );
  const smsBody =
    escalationLog?.smsMessage ??
    buildEmergencySmsBody(patientName, triggerReason, latestVital);

  return (
    <div className="rounded-xl border border-[#123B43]/15 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#123B43]">
          <Phone className="h-3.5 w-3.5 text-[#087E83]" />
          Emergency Contacts
        </h4>
        <span className="text-[10px] font-semibold text-[#6D8185]">
          Bystander 1-Tap Ready
        </span>
      </div>

      <ul className="mt-2.5 space-y-2.5 text-xs">
        {contacts.map((c) => (
          <li
            key={`${c.name}-${c.phone}`}
            className="space-y-2 rounded-lg border border-[#DCE6E4] bg-[#F5F8F7] p-2.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-1.5">
              <div className="min-w-0">
                <p className="font-semibold text-[#19343A]">
                  {c.name}{" "}
                  <span className="font-normal text-[#6D8185]">({c.relation})</span>
                </p>
                <p className="font-mono text-[11px] font-semibold text-[#123B43]">
                  {c.phone}
                </p>
              </div>
              {(smsDispatched || callEscalated) && (
                <div className="flex flex-wrap gap-1">
                  {smsDispatched && (
                    <span className="rounded-full bg-[#087E83]/15 px-2 py-0.5 text-[10px] font-bold text-[#087E83]">
                      SMS Dispatched (Sim)
                    </span>
                  )}
                  {callEscalated && (
                    <span className="rounded-full bg-[#6D28D9] px-2 py-0.5 text-[10px] font-bold text-white">
                      Auto-Call Queued (Sim)
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={buildTelHref(c.phone)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#123B43] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#19343A]"
              >
                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                Call Now
              </a>
              <a
                href={buildSmsHref(c.phone, smsBody)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#087E83] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#06686C]"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                Send SMS
              </a>
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-2.5 text-[10px] leading-relaxed text-[#6D8185]">
        Simulated dispatch in Test Mode — browsers block silent native SIM calls/SMS;
        production triggers server-side SMS/Voice webhooks (e.g., Termii/Twilio) while
        bystander Call/SMS buttons work immediately.
      </p>
    </div>
  );
}
