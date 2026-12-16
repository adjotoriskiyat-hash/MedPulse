"use client";

import { AlertTriangle } from "lucide-react";
import type { PatientProfile } from "@/lib/types";

interface VersionConflictModalProps {
  serverPatient: PatientProfile;
  clientPatient: PatientProfile;
  resolving: boolean;
  onKeepServer: () => void;
  onKeepLocal: () => void;
  onCancel: () => void;
}

export function VersionConflictModal({
  serverPatient,
  clientPatient,
  resolving,
  onKeepServer,
  onKeepLocal,
  onCancel,
}: VersionConflictModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflict-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#123B43]/60 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DC2626]/30 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-[#DC2626]/10 p-2 text-[#DC2626]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <h2 id="conflict-title" className="text-lg font-bold text-[#19343A]">
              Version Conflict Detected (HTTP 409)
            </h2>
            <p className="mt-1 text-sm text-[#6D8185]">
              Another device saved version <strong className="text-[#19343A]">v{serverPatient.version}</strong>{" "}
              whilst you were editing <strong className="text-[#19343A]">v{clientPatient.version}</strong>.
              PulsePass never silently overwrites medical data — choose which
              version to keep.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#123B43]/15 bg-[#F5F8F7] p-4">
            <p className="text-xs font-bold uppercase text-[#087E83]">
              Your Local Draft (from v{clientPatient.version})
            </p>
            <dl className="mt-2 space-y-1.5 text-xs text-[#19343A]">
              <div>
                <dt className="font-semibold">Name &amp; Blood Group</dt>
                <dd>
                  {clientPatient.name} ({clientPatient.bloodGroup})
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Allergies</dt>
                <dd>{clientPatient.allergies.join(", ") || "None"}</dd>
              </div>
              <div>
                <dt className="font-semibold">Conditions</dt>
                <dd>{clientPatient.chronicConditions.join(", ") || "None"}</dd>
              </div>
              <div>
                <dt className="font-semibold">Rescue Medication</dt>
                <dd>{clientPatient.smartActionPlan.rescueMedication}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-[#087E83]/30 bg-white p-4">
            <p className="text-xs font-bold uppercase text-[#19343A]">
              Latest Server Version (v{serverPatient.version})
            </p>
            <dl className="mt-2 space-y-1.5 text-xs text-[#19343A]">
              <div>
                <dt className="font-semibold">Name &amp; Blood Group</dt>
                <dd>
                  {serverPatient.name} ({serverPatient.bloodGroup})
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Allergies</dt>
                <dd>{serverPatient.allergies.join(", ") || "None"}</dd>
              </div>
              <div>
                <dt className="font-semibold">Conditions</dt>
                <dd>{serverPatient.chronicConditions.join(", ") || "None"}</dd>
              </div>
              <div>
                <dt className="font-semibold">Rescue Medication</dt>
                <dd>{serverPatient.smartActionPlan.rescueMedication}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={resolving}
            className="rounded-xl border border-[#123B43]/20 px-4 py-2 text-xs font-semibold text-[#19343A] hover:bg-[#F5F8F7]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onKeepServer}
            disabled={resolving}
            className="rounded-xl border border-[#087E83] bg-white px-4 py-2 text-xs font-semibold text-[#087E83] hover:bg-[#DCEFEB]/50"
          >
            Keep Server Version (v{serverPatient.version})
          </button>
          <button
            type="button"
            onClick={onKeepLocal}
            disabled={resolving}
            className="rounded-xl bg-[#087E83] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066569]"
          >
            {resolving
              ? "Saving…"
              : `Keep My Draft (Save as v${serverPatient.version + 1})`}
          </button>
        </div>
      </div>
    </div>
  );
}
