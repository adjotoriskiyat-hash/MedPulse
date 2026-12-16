"use client";

import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { saveAuditLocally } from "@/lib/db";
import type { AuditEventRecord } from "@/lib/types";

interface ClinicianOverrideFormProps {
  patientId: string;
  medicationQueried: string;
  matchedRuleIds: string[];
  isOffline: boolean;
  onRecorded: (event: AuditEventRecord) => void;
}

export function ClinicianOverrideForm({
  patientId,
  medicationQueried,
  matchedRuleIds,
  isOffline,
  onRecorded,
}: ClinicianOverrideFormProps) {
  const [open, setOpen] = useState(false);
  const [clinicianName, setClinicianName] = useState("");
  const [clinicianRole, setClinicianRole] = useState("Attending Physician");
  const [overrideReason, setOverrideReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const payload = {
      patientId,
      medicationQueried,
      matchedRuleIds,
      clinicianName: clinicianName.trim(),
      clinicianRole: clinicianRole.trim(),
      overrideReason: overrideReason.trim(),
    };

    try {
      if (isOffline) {
        const localEvent: AuditEventRecord = {
          id: `local-${Date.now()}`,
          eventType: "CLINICIAN_OVERRIDE",
          ...payload,
          createdAt: new Date().toISOString(),
        };
        await saveAuditLocally(localEvent);
        onRecorded(localEvent);
      } else {
        const response = await fetch("/api/audit-events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await response.json()) as {
          event?: AuditEventRecord;
          error?: string;
        };
        if (!response.ok || !data.event) {
          setError(data.error ?? "Unable to save override audit.");
          setSubmitting(false);
          return;
        }
        await saveAuditLocally(data.event);
        onRecorded(data.event);
      }

      setClinicianName("");
      setOverrideReason("");
      setOpen(false);
    } catch {
      setError("Network error whilst logging override.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DC2626] bg-white px-3 py-1.5 text-xs font-bold text-[#DC2626] transition hover:bg-[#DC2626]/5"
      >
        <ClipboardCheck className="h-3.5 w-3.5" />
        Clinician Override (Requires Audit Reason)
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-3 space-y-3 rounded-xl border border-[#DC2626]/30 bg-white p-4"
    >
      <p className="text-xs font-bold uppercase text-[#DC2626]">
        Document Clinician Override — Saved to AuditEvent Log
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-semibold text-[#19343A]">
          Clinician Name
          <input
            required
            minLength={2}
            value={clinicianName}
            onChange={(e) => setClinicianName(e.target.value)}
            placeholder="e.g., Dr. Ngozi Eze"
            className="mt-1 w-full rounded-xl border border-[#123B43]/20 px-3 py-2 text-xs text-[#19343A]"
          />
        </label>
        <label className="block text-xs font-semibold text-[#19343A]">
          Clinician Role
          <input
            required
            minLength={2}
            value={clinicianRole}
            onChange={(e) => setClinicianRole(e.target.value)}
            placeholder="e.g., Emergency Physician / Pharmacist"
            className="mt-1 w-full rounded-xl border border-[#123B43]/20 px-3 py-2 text-xs text-[#19343A]"
          />
        </label>
      </div>
      <label className="block text-xs font-semibold text-[#19343A]">
        Written Clinical Rationale
        <textarea
          required
          minLength={5}
          rows={2}
          value={overrideReason}
          onChange={(e) => setOverrideReason(e.target.value)}
          placeholder="Document benefit-risk assessment and monitoring plan..."
          className="mt-1 w-full rounded-xl border border-[#123B43]/20 px-3 py-2 text-xs text-[#19343A]"
        />
      </label>
      {error && <p className="text-xs font-semibold text-[#DC2626]">{error}</p>}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-xl border border-[#123B43]/20 px-3 py-1.5 text-xs font-semibold text-[#19343A] hover:bg-[#F5F8F7]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-[#DC2626] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#b91c1c] disabled:opacity-60"
        >
          {submitting ? "Logging Override…" : "Confirm & Log Override"}
        </button>
      </div>
    </form>
  );
}
