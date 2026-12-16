"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, CheckCircle2, Clock } from "lucide-react";
import { getLocalAudits, getRecentVitalsLocally } from "@/lib/db";
import { DEMO_PATIENT_ID, DEMO_PATIENT_PIN } from "@/lib/demo-patient";
import type {
  AccessLogEntry,
  AuditEventRecord,
  PatientProfile,
  PulseAlertRecord,
  SyncStatus,
  VitalReading,
} from "@/lib/types";
import type { AlarmStage } from "../simulator/AlarmBanner";
import { OverviewActivityCard } from "./OverviewActivityCard";
import { OverviewQuickActions } from "./OverviewQuickActions";
import { OverviewVitalsRow } from "./OverviewVitalsRow";

interface OverviewTabProps {
  patient: PatientProfile;
  effectiveOffline: boolean;
  queuedCount: number;
  syncStatus: SyncStatus;
  lastSyncNote: string | null;
  liveVital: VitalReading | null;
  alarmStage: AlarmStage;
  onNavigate: (tab: "vault" | "drugs" | "pass" | "simulator") => void;
}

export function OverviewTab({
  patient,
  effectiveOffline,
  queuedCount,
  syncStatus,
  lastSyncNote,
  liveVital,
  alarmStage,
  onNavigate,
}: OverviewTabProps) {
  const [storedVital, setStoredVital] = useState<VitalReading | null>(null);
  const [activeAlerts, setActiveAlerts] = useState<PulseAlertRecord[]>([]);
  const [recentLogs, setRecentLogs] = useState<AccessLogEntry[]>([]);
  const [recentAudits, setRecentAudits] = useState<AuditEventRecord[]>([]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [localVitals, localAudits] = await Promise.all([
        getRecentVitalsLocally(patient.patientId, 10),
        getLocalAudits(patient.patientId),
      ]);
      if (!active) return;
      if (localVitals.length > 0) setStoredVital(localVitals[localVitals.length - 1]);
      setRecentAudits(localAudits.slice(0, 3));

      if (effectiveOffline) return;
      const [alertsRes, passRes, auditRes] = await Promise.all([
        fetch(`/api/alerts?simulated=true&patientId=${encodeURIComponent(patient.patientId)}`, { cache: "no-store" }).catch(() => null),
        fetch(`/api/clinic-pass?patientId=${encodeURIComponent(patient.patientId)}`, { cache: "no-store" }).catch(() => null),
        fetch(`/api/audit-events?patientId=${encodeURIComponent(patient.patientId)}`, { cache: "no-store" }).catch(() => null),
      ]);
      if (!active) return;
      if (alertsRes?.ok) {
        const d = (await alertsRes.json()) as { alerts: PulseAlertRecord[] };
        setActiveAlerts(d.alerts.filter((a) => a.status === "ACTIVE"));
      }
      if (passRes?.ok) {
        const d = (await passRes.json()) as { accessLogs: AccessLogEntry[] };
        setRecentLogs(d.accessLogs.slice(0, 4));
      }
      if (auditRes?.ok) {
        const d = (await auditRes.json()) as { events: AuditEventRecord[] };
        if (d.events.length > 0) setRecentAudits(d.events.slice(0, 3));
      }
    })();
    return () => {
      active = false;
    };
  }, [patient.patientId, effectiveOffline]);

  const latestVital = liveVital ?? storedVital;
  const firstName = patient.name.trim().split(/\s+/)[0] || patient.name;
  const readinessChecks = [
    patient.allergies.length > 0,
    patient.medications.length > 0,
    patient.emergencyContacts.length > 0,
    patient.smartActionPlan.immediateSteps.length > 0,
  ];
  const readinessPct = Math.round(
    (readinessChecks.filter(Boolean).length / readinessChecks.length) * 100
  );
  const hasActiveAlert = alarmStage !== "IDLE" || activeAlerts.length > 0;

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-[#19343A]">
          Good morning, {firstName}
        </h2>
        <p className="mt-1 text-xs text-[#6D8185]">
          {patient.name} · Age {patient.age} · Blood Group{" "}
          <strong className="text-[#DC2626]">{patient.bloodGroup}</strong> · Vault v{patient.version}
          {patient.patientId === DEMO_PATIENT_ID && (
            <> · Demo Pass PIN: <strong className="text-[#19343A]">{DEMO_PATIENT_PIN}</strong></>
          )}
        </p>
      </div>

      <OverviewVitalsRow latestVital={latestVital} />

      {/* Your Health Information Readiness & Offline Sync Card */}
      <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#19343A]">Your health information</h3>
            <p className="mt-1 text-xs text-[#6D8185]">
              {patient.allergies.length} documented allergies · {patient.medications.length} active medications ·{" "}
              {patient.emergencyContacts.length} emergency contacts · Saved locally for offline emergencies.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCEFEB] px-3 py-1 text-xs font-semibold text-[#123B43]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#087E83]" />
              Vault Ready ({readinessPct}%)
            </span>
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${hasActiveAlert ? "bg-[#6D28D9] text-white" : "bg-[#DCFCE7] text-[#15803D]"}`}>
              <BellRing className="h-3 w-3" />
              {hasActiveAlert ? "TEST MODE Alert Active" : "No Active Alerts"}
            </span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE6E4] pt-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[#6D8185]">
            <Clock className="h-3.5 w-3.5" />
            {effectiveOffline ? `Offline Mode · ${queuedCount} vital logs queued in Dexie` : lastSyncNote ?? `Sync status: ${syncStatus}`}
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate("simulator")}
              className="rounded-lg bg-[#087E83] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#06686C]"
            >
              Open PulseGuard
            </button>
            <Link
              href="/doctor"
              className="rounded-lg bg-[#123B43] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#19343A]"
            >
              Switch to Doctor View
            </Link>
          </div>
        </div>
      </div>

      <OverviewQuickActions onNavigate={onNavigate} />

      <OverviewActivityCard recentLogs={recentLogs} recentAudits={recentAudits} />
    </section>
  );
}
