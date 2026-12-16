"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageSquare, QrCode } from "lucide-react";
import { DEMO_PATIENT_ID, DEMO_PATIENT_PIN } from "@/lib/demo-patient";
import type { AccessLogEntry, ClinicPassSummary, PatientProfile } from "@/lib/types";
import { ActivePassCard } from "./ActivePassCard";
import { PassHistoryGrid } from "./PassHistoryGrid";
import { PassStageExplainer } from "./PassStageExplainer";
import { SmsBypassModal } from "./SmsBypassModal";

interface ClinicPassTabProps {
  patient: PatientProfile;
  isOffline: boolean;
}

export function ClinicPassTab({ patient, isOffline }: ClinicPassTabProps) {
  const [activeTokenPath, setActiveTokenPath] = useState<string | null>(null);
  const [activePass, setActivePass] = useState<ClinicPassSummary | null>(null);
  const [passes, setPasses] = useState<ClinicPassSummary[]>([]);
  const [accessLogs, setAccessLogs] = useState<AccessLogEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [smsOpen, setSmsOpen] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const refreshHistory = useCallback(async () => {
    if (isOffline) return;
    try {
      const res = await fetch(
        `/api/clinic-pass?patientId=${encodeURIComponent(patient.patientId)}`
      );
      if (res.ok) {
        const data = (await res.json()) as {
          passes: ClinicPassSummary[];
          accessLogs: AccessLogEntry[];
        };
        setPasses(data.passes);
        setAccessLogs(data.accessLogs);
      }
    } catch {
      // Offline or transient network error.
    }
  }, [patient.patientId, isOffline]);

  useEffect(() => {
    void refreshHistory();
  }, [refreshHistory]);

  const handleGenerate = async () => {
    if (isOffline) {
      setError(
        "Online connection required to mint a server-verified 15-minute Clinic Pass. Use Manual SMS-Bypass offline."
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/clinic-pass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientId: patient.patientId }),
      });
      const data = (await res.json()) as {
        pass?: ClinicPassSummary;
        passPath?: string;
        error?: string;
      };
      if (!res.ok || !data.pass || !data.passPath) {
        setError(data.error ?? "Unable to generate Clinic Pass.");
      } else {
        setActivePass(data.pass);
        setActiveTokenPath(data.passPath);
        await refreshHistory();
      }
    } catch {
      setError("Network error generating Clinic Pass.");
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (passId: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/clinic-pass/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passId }),
      });
      if (res.ok) {
        if (activePass?.passId === passId) {
          setActivePass({
            ...activePass,
            status: "revoked",
            revokedAt: new Date().toISOString(),
          });
        }
        await refreshHistory();
      }
    } finally {
      setBusy(false);
    }
  };

  const qrUrl = activeTokenPath ? `${origin}${activeTokenPath}` : null;

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#19343A]">
              Protected QR Clinic Pass
            </h2>
            <p className="mt-1 text-xs text-[#6D8185]">
              Zero PHI is encoded in the QR payload — only a single-purpose opaque token
              hashed in MongoDB with a 15-minute expiry
              {patient.patientId === DEMO_PATIENT_ID
                ? ` (Demo PIN: ${DEMO_PATIENT_PIN})`
                : ""}
              .
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E83] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#066569] disabled:opacity-60"
          >
            <QrCode className="h-4 w-4" />
            {busy ? "Generating…" : "Generate 15-Min QR Pass"}
          </button>
        </div>

        <PassStageExplainer />

        {error && (
          <p className="mt-3 rounded-xl bg-[#DC2626]/10 px-3.5 py-2 text-xs font-semibold text-[#DC2626]">
            {error}
          </p>
        )}

        {activePass && activeTokenPath && qrUrl && (
          <ActivePassCard
            activePass={activePass}
            activeTokenPath={activeTokenPath}
            qrUrl={qrUrl}
            busy={busy}
            onRevoke={(id) => void handleRevoke(id)}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
        <div className="max-w-xl">
          <h3 className="text-sm font-bold text-[#19343A]">
            Manual SMS-Bypass (No Internet Required)
          </h3>
          <p className="mt-1 text-xs text-[#6D8185]">
            Compresses blood group, allergies, condition, and rescue action under 160 characters
            and opens your native SMS composer so you confirm and press Send yourself.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSmsOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#087E83] bg-[#DCEFEB]/40 px-4 py-2 text-xs font-semibold text-[#123B43] transition hover:bg-[#DCEFEB]"
        >
          <MessageSquare className="h-4 w-4 text-[#087E83]" />
          Open Pre-Filled SMS to Send (Manual)
        </button>
      </div>

      <PassHistoryGrid
        passes={passes}
        accessLogs={accessLogs}
        onRefresh={() => void refreshHistory()}
        onRevoke={(id) => void handleRevoke(id)}
      />

      {smsOpen && (
        <SmsBypassModal patient={patient} onClose={() => setSmsOpen(false)} />
      )}
    </section>
  );
}
