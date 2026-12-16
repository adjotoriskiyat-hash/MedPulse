"use client";

import { useCallback, useEffect, useState } from "react";
import { isDemoPatientId } from "@/lib/demo-patient";
import {
  listSavedCustomProfilesClient,
  mergeCustomProfiles,
  removeLocalCustomProfileClient,
} from "@/lib/patient-client";
import type { PatientProfile } from "@/lib/types";

export function useCustomProfiles(
  effectiveOffline: boolean,
  onStorageModeDetected?: (mode: "mongodb" | "memory") => void
) {
  const [customProfiles, setCustomProfiles] = useState<PatientProfile[]>([]);

  const refreshCustomProfiles = useCallback(async () => {
    const list = await listSavedCustomProfilesClient(
      effectiveOffline,
      onStorageModeDetected
    );
    setCustomProfiles(list);
  }, [effectiveOffline, onStorageModeDetected]);

  useEffect(() => {
    void refreshCustomProfiles();
  }, [refreshCustomProfiles]);

  const upsertCustomProfile = useCallback((profile: PatientProfile) => {
    if (isDemoPatientId(profile.patientId)) return;
    setCustomProfiles((prev) => mergeCustomProfiles([profile], prev));
  }, []);

  const removeCustomProfile = useCallback(
    async (patientId: string) => {
      if (isDemoPatientId(patientId)) return;
      await removeLocalCustomProfileClient(patientId, effectiveOffline);
      setCustomProfiles((prev) => prev.filter((p) => p.patientId !== patientId));
    },
    [effectiveOffline]
  );

  return {
    customProfiles,
    refreshCustomProfiles,
    upsertCustomProfile,
    removeCustomProfile,
  };
}
