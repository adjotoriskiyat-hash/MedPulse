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
      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#087E83]">
              Patient Readiness Summary
            </p>
            <h2 className="mt-1 text-xl font-bold text-[#19343A]">
              Welcome back, {patient.name}
            </h2>
            <p className="mt-1 text-xs text-[#6D8185]">
              Age {patient.age} · Blood Group <strong className="text-[#DC2626]">{patient.bloodGroup}</strong> · Vault v{patient.version}
              {patient.patientId === DEMO_PATIENT_ID && (
                <> · Demo Pass PIN: <strong className="text-[#19343A]">{DEMO_PATIENT_PIN}</strong></>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCEFEB] px-3 py-1 text-xs font-semibold text-[#123B43]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#087E83]" />
              Vault Ready ({readinessPct}%)
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F8F7] px-3 py-1 text-xs font-medium text-[#6D8185]">
              <Clock className="h-3.5 w-3.5" />
              {effectiveOffline ? `Offline · ${queuedCount} queued` : lastSyncNote ?? `Sync: ${syncStatus}`}
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#19343A]">Latest Vital Snapshot</h3>
            {latestVital?.isSimulated && (
              <span className="rounded-full bg-[#6D28D9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                TEST MODE
              </span>
            )}
          </div>
          {latestVital ? (
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#F5F8F7] p-3">
                <p className="text-[11px] font-medium text-[#6D8185]">Pulse</p>
                <p className="mt-0.5 text-lg font-bold text-[#19343A]">{latestVital.pulseBpm} <span className="text-[11px] font-normal text-[#6D8185]">BPM</span></p>
              </div>
              <div className="rounded-xl bg-[#F5F8F7] p-3">
                <p className="text-[11px] font-medium text-[#6D8185]">SpO2</p>
                <p className={`mt-0.5 text-lg font-bold ${latestVital.spo2Pct < 92 ? "text-[#DC2626]" : "text-[#19343A]"}`}>{latestVital.spo2Pct}%</p>
              </div>
              <div className="rounded-xl bg-[#F5F8F7] p-3">
                <p className="text-[11px] font-medium text-[#6D8185]">Blood Pressure</p>
                <p className="mt-0.5 text-lg font-bold text-[#19343A]">{latestVital.systolicBp}/{latestVital.diastolicBp}</p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-[#6D8185]">
              No vital readings recorded yet. Open PulseGuard to start a simulated stream.
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#19343A]">Alert &amp; Escalation Status</h3>
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${hasActiveAlert ? "bg-[#6D28D9] text-white" : "bg-[#DCFCE7] text-[#15803D]"}`}>
              <BellRing className="h-3 w-3" />
              {hasActiveAlert ? "TEST MODE Alert Active" : "All Clear"}
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#6D8185]">
            {hasActiveAlert
              ? "A simulated abnormal streak or escalated alert is currently active. Open PulseGuard or Doctor View to acknowledge and silence the alarm."
              : "No active emergency escalations. PulseGuard monitors 3 consecutive abnormal readings before triggering the 15-second grace chime."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => onNavigate("simulator")} className="rounded-lg bg-[#087E83] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066569]">
              Open PulseGuard
            </button>
            <Link href="/doctor" className="rounded-lg border border-[#123B43]/20 bg-[#F5F8F7] px-3 py-1.5 text-xs font-semibold text-[#123B43] hover:bg-[#DCEFEB]">
              Open Doctor View
            </Link>
          </div>
        </div>
      </div>

      <OverviewQuickActions onNavigate={onNavigate} />

      <OverviewActivityCard
        recentLogs={recentLogs}
        recentAudits={recentAudits}
      />
    </section>
  );
}
