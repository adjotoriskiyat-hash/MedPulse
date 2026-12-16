"use client";

import { useCallback, useEffect, useState } from "react";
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
      {error && (
        <p className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 px-4 py-2.5 text-xs font-semibold text-[#DC2626]">
          {error}
        </p>
      )}

      <ActivePassCard
        patientId={patient.patientId}
        activePass={activePass}
        activeTokenPath={activeTokenPath}
        qrUrl={qrUrl}
        busy={busy}
        onGenerate={() => void handleGenerate()}
        onRevoke={(id) => void handleRevoke(id)}
        onOpenSms={() => setSmsOpen(true)}
      />

      <PassStageExplainer />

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
