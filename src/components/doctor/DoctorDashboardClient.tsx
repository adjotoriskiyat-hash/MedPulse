"use client";

import { useState } from "react";
import { ArrowRight, BellRing, ClipboardList, LayoutDashboard } from "lucide-react";
import { useDoctorData } from "@/hooks/useDoctorData";
import { DEMO_PATIENT_ID } from "@/lib/demo-patient";
import {
  getDoctorTabVisibility,
  type DoctorSection,
} from "@/lib/doctor-offline";
import { AppHeader } from "../AppHeader";
import { AppShell, type ShellNavItem } from "../AppShell";
import { SimulationBanner } from "../SimulationBanner";
import { VitalMetricsStrip } from "../simulator/VitalMetricsStrip";
import { VitalsChart } from "../simulator/VitalsChart";
import { AlertCardList } from "./AlertCardList";
import { DoctorActivityPanel } from "./DoctorActivityPanel";
import { DoctorKpiStrip } from "./DoctorKpiStrip";
import { DoctorPreAlertBanner } from "./DoctorPreAlertBanner";

interface DoctorDashboardClientProps {
  patientId?: string;
}

export function DoctorDashboardClient({
  patientId = DEMO_PATIENT_ID,
}: DoctorDashboardClientProps) {
  const [section, setSection] = useState<DoctorSection>("overview");
  const data = useDoctorData(patientId);

  const activeAlertsCount = data.alerts.filter((a) => a.status === "ACTIVE").length;
  const visibility = getDoctorTabVisibility(section);

  const navItems: ShellNavItem[] = [
    {
      id: "overview",
      label: "Clinical Overview",
      mobileLabel: "Overview",
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: "alerts",
      label: "Alert Queue",
      mobileLabel: "Alerts",
      icon: <BellRing className="h-4 w-4" />,
      badge: activeAlertsCount > 0 ? String(activeAlertsCount) : undefined,
      badgeTone: "violet",
    },
    {
      id: "activity",
      label: "Pass & Audit Activity",
      mobileLabel: "Activity",
      icon: <ClipboardList className="h-4 w-4" />,
    },
  ];

  const subtitle =
    data.browserOffline || data.usingLocalCache
      ? `Offline · Local Dexie Cache · Updated ${data.lastRefreshed || "now"}`
      : `Live /api/alerts polling + BroadcastChannel · Updated ${data.lastRefreshed || "now"}`;

  return (
    <AppShell
      workspace="doctor"
      navItems={navItems}
      activeNavId={section}
      onSelectNav={(id) => setSection(id as DoctorSection)}
      header={
        <AppHeader
          pageTitle="Doctor & Family Dashboard"
          pageSubtitle={subtitle}
          workspace="doctor"
          isOffline={data.browserOffline}
          networkBlackout={false}
          queuedVitalsCount={0}
          syncStatus="Synced"
          storageMode={data.storageMode}
        />
      }
    >
      <SimulationBanner subtitle="Doctor / Family Dashboard — Displaying simulated TEST MODE alerts and synced simulated vitals isolated from real clinical history." />
      <DoctorPreAlertBanner
        preAlert={data.preAlert}
        onDismiss={data.dismissPreAlert}
      />

      {visibility.showOverview && (
        <>
          <DoctorKpiStrip
            activeAlertsCount={activeAlertsCount}
            totalAlertsCount={data.alerts.length}
            syncedVitalsCount={data.vitals.length}
            browserOffline={data.browserOffline}
            usingLocalCache={data.usingLocalCache}
            storageMode={data.storageMode}
            lastRefreshed={data.lastRefreshed}
          />

          {activeAlertsCount > 0 && (
            <button
              type="button"
              onClick={() => setSection("alerts")}
              className="flex w-full items-center justify-between gap-2 rounded-xl bg-[#6D28D9] px-4 py-2.5 text-left text-xs font-bold text-white shadow-xs transition hover:bg-[#5B21B6]"
            >
              <span className="flex items-center gap-2">
                <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {activeAlertsCount}{" "}
                  {activeAlertsCount === 1 ? "Active Alert" : "Active Alerts"} — View &amp; Respond in Alerts
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          )}

          <VitalMetricsStrip
            latestVital={data.vitals[data.vitals.length - 1] ?? null}
            abnormalStreak={activeAlertsCount > 0 || data.preAlert ? 3 : 0}
          />

          <div className="rounded-xl border border-[#DCE6E4] bg-white p-4 shadow-xs sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#19343A]">
                {data.browserOffline || data.usingLocalCache
                  ? "Cached Simulated Vital Trends"
                  : "Synced Simulated Vital Trends"}
              </h3>
              <span className="rounded-full bg-[#6D28D9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                TEST MODE
              </span>
            </div>
            <VitalsChart vitals={data.vitals} />
          </div>
        </>
      )}

      {visibility.showAlertsQueue && (
        <AlertCardList
          alerts={data.alerts}
          onRefresh={() => void data.pollServer()}
          onAcknowledge={(id) => void data.acknowledgeAlert(id)}
        />
      )}

      {visibility.showActivity && (
        <DoctorActivityPanel
          accessLogs={data.accessLogs}
          auditEvents={data.auditEvents}
        />
      )}
    </AppShell>
  );
}
