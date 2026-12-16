"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import type { PatientProfile } from "@/lib/types";

interface PatientEditFormProps {
  patient: PatientProfile;
  saving: boolean;
  onSave: (updated: PatientProfile) => void;
  onCancel: () => void;
}

export function PatientEditForm({
  patient,
  saving,
  onSave,
  onCancel,
}: PatientEditFormProps) {
  const [name, setName] = useState(patient.name);
  const [age, setAge] = useState(String(patient.age));
  const [bloodGroup, setBloodGroup] = useState(patient.bloodGroup);
  const [allergiesText, setAllergiesText] = useState(patient.allergies.join(", "));
  const [conditionsText, setConditionsText] = useState(
    patient.chronicConditions.join(", ")
  );
  const [rescueMed, setRescueMed] = useState(
    patient.smartActionPlan.rescueMedication
  );
  const [stepsText, setStepsText] = useState(
    patient.smartActionPlan.immediateSteps.join("\n")
  );
  const [newPin, setNewPin] = useState("");
  const [simulateStale, setSimulateStale] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const allergies = allergiesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const chronicConditions = conditionsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const immediateSteps = stepsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const effectiveVersion =
      simulateStale && patient.version > 1
        ? patient.version - 1
        : simulateStale
          ? 999
          : patient.version;

    onSave({
      ...patient,
      name: name.trim() || patient.name,
      age: Number(age) || patient.age,
      bloodGroup: bloodGroup.trim() || patient.bloodGroup,
      allergies,
      chronicConditions,
      smartActionPlan: {
        ...patient.smartActionPlan,
        rescueMedication: rescueMed.trim(),
        immediateSteps:
          immediateSteps.length > 0
            ? immediateSteps
            : patient.smartActionPlan.immediateSteps,
      },
      version: effectiveVersion,
      passPin: /^\d{4}$/.test(newPin.trim()) ? newPin.trim() : undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-xs font-semibold text-[#19343A]">
          Full Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-white px-3 py-2 text-sm text-[#19343A]"
          />
        </label>
        <label className="block text-xs font-semibold text-[#19343A]">
          Age
          <input
            type="number"
            min={0}
            max={130}
            value={age}
            onChange={(e) => setAge(e.target.value)}
            required
            className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-white px-3 py-2 text-sm text-[#19343A]"
          />
        </label>
        <label className="block text-xs font-semibold text-[#19343A]">
          Blood Group
          <select
            value={bloodGroup}
            onChange={(e) => setBloodGroup(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-white px-3 py-2 text-sm text-[#19343A]"
          >
            {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-semibold text-[#19343A]">
          Allergies (comma-separated)
          <input
            value={allergiesText}
            onChange={(e) => setAllergiesText(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-white px-3 py-2 text-sm text-[#19343A]"
          />
        </label>
        <label className="block text-xs font-semibold text-[#19343A]">
          Chronic Conditions (comma-separated)
          <input
            value={conditionsText}
            onChange={(e) => setConditionsText(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-white px-3 py-2 text-sm text-[#19343A]"
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-semibold text-[#19343A]">
          Rescue Medication
          <input
            value={rescueMed}
            onChange={(e) => setRescueMed(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-white px-3 py-2 text-sm text-[#19343A]"
          />
        </label>
        <label className="block text-xs font-semibold text-[#19343A]">
          Update 4-Digit Clinic Pass PIN (optional)
          <input
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="Leave blank to keep current PIN"
            inputMode="numeric"
            className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-white px-3 py-2 text-sm text-[#19343A]"
          />
        </label>
      </div>

      <label className="block text-xs font-semibold text-[#19343A]">
        Smart Action Plan Steps (one per line)
        <textarea
          rows={3}
          value={stepsText}
          onChange={(e) => setStepsText(e.target.value)}
          className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-white px-3 py-2 text-sm text-[#19343A]"
        />
      </label>

      <label className="flex items-center gap-2 text-xs text-[#6D8185]">
        <input
          type="checkbox"
          checked={simulateStale}
          onChange={(e) => setSimulateStale(e.target.checked)}
          className="rounded border-[#123B43]/30 accent-[#087E83]"
        />
        Test optimistic concurrency (send a stale version number to trigger HTTP 409)
      </label>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-[#123B43]/20 px-4 py-2 text-xs font-semibold text-[#19343A] hover:bg-[#F5F8F7]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E83] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066569] disabled:opacity-60"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Saving…" : `Save Profile (v${patient.version})`}
        </button>
      </div>
    </form>
  );
}
