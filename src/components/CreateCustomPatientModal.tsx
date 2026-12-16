"use client";

import { useEffect, useState } from "react";
import { UserPlus, X } from "lucide-react";
import { DEMO_PATIENT_PIN } from "@/lib/demo-patient";
import {
  ALLERGY_CHIPS,
  BLOOD_GROUPS,
  CONDITION_CHIPS,
  validateAndBuildCustomPatient,
  type CustomPatientFormValues,
} from "@/lib/patient-client";
import type { PatientProfile } from "@/lib/types";
import { FactorChipSelector } from "./FactorChipSelector";

interface CreateCustomPatientModalProps {
  open: boolean;
  onClose: () => void;
  onCreatePatient: (profile: PatientProfile) => Promise<void>;
}

const INITIAL_FORM: CustomPatientFormValues = {
  name: "",
  age: "35",
  bloodGroup: "O+",
  conditions: [],
  customConditions: "",
  allergies: [],
  customAllergies: "",
  contactName: "",
  contactPhone: "",
};

const toggle = (list: string[], item: string) =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

export function CreateCustomPatientModal({
  open,
  onClose,
  onCreatePatient,
}: CreateCustomPatientModalProps) {
  const [form, setForm] = useState<CustomPatientFormValues>(INITIAL_FORM);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const validated = validateAndBuildCustomPatient(form);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }

    setSaving(true);
    try {
      await onCreatePatient(validated.profile);
      setForm(INITIAL_FORM);
      onClose();
    } catch {
      setError("Unable to save custom patient profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#123B43]/50 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-patient-modal-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#DCE6E4] bg-white p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="custom-patient-modal-title" className="flex items-center gap-2 text-base font-bold text-[#19343A]">
              <UserPlus className="h-4 w-4 text-[#087E83]" aria-hidden="true" />
              Create Custom Test Patient
            </h2>
            <p className="mt-0.5 text-xs text-[#6D8185]">
              Drives Medical Vault, Drug Safety Watchlist, OpenFDA screening &amp; QR Pass (PIN {DEMO_PATIENT_PIN}).
            </p>
          </div>
          <button type="button" aria-label="Close modal" onClick={onClose} className="rounded-lg p-1 text-[#6D8185] hover:bg-[#F5F8F7] hover:text-[#19343A]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3.5 text-xs">
          <div className="grid gap-3 sm:grid-cols-12">
            <label className="block font-semibold text-[#19343A] sm:col-span-6">
              Patient Name *
              <input required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g., Chinedu Osei" className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-[#F5F8F7] px-3 py-2 text-xs text-[#19343A]" />
            </label>
            <label className="block font-semibold text-[#19343A] sm:col-span-3">
              Age
              <input type="number" min={0} max={130} value={form.age} onChange={(e) => setForm((f) => ({ ...f, age: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-[#F5F8F7] px-3 py-2 text-xs text-[#19343A]" />
            </label>
            <label className="block font-semibold text-[#19343A] sm:col-span-3">
              Blood Group
              <select value={form.bloodGroup} onChange={(e) => setForm((f) => ({ ...f, bloodGroup: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-[#F5F8F7] px-2.5 py-2 text-xs text-[#19343A]">
                {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
              </select>
            </label>
          </div>

          <FactorChipSelector
            label="Chronic Conditions"
            chips={CONDITION_CHIPS}
            selected={form.conditions}
            customValue={form.customConditions}
            placeholder="Other conditions (comma-separated, e.g., COPD, Epilepsy)"
            customInputLabel="Additional custom conditions"
            tone="navy"
            onToggle={(item) => setForm((f) => ({ ...f, conditions: toggle(f.conditions, item) }))}
            onCustomChange={(v) => setForm((f) => ({ ...f, customConditions: v }))}
          />

          <FactorChipSelector
            label="Drug Allergies"
            chips={ALLERGY_CHIPS}
            selected={form.allergies}
            customValue={form.customAllergies}
            placeholder="Other allergies (comma-separated, e.g., Latex, Codeine)"
            customInputLabel="Additional custom allergies"
            tone="red"
            onToggle={(item) => setForm((f) => ({ ...f, allergies: toggle(f.allergies, item) }))}
            onCustomChange={(v) => setForm((f) => ({ ...f, customAllergies: v }))}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block font-semibold text-[#19343A]">
              Emergency Contact Name (Optional)
              <input value={form.contactName} onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))} placeholder="e.g., Amaka Osei" className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-[#F5F8F7] px-3 py-2 text-xs text-[#19343A]" />
            </label>
            <label className="block font-semibold text-[#19343A]">
              Emergency Contact Phone (Optional)
              <input value={form.contactPhone} onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))} placeholder="e.g., +234 803 555 0100" className="mt-1 w-full rounded-xl border border-[#123B43]/20 bg-[#F5F8F7] px-3 py-2 text-xs text-[#19343A]" />
            </label>
          </div>

          {error && <p role="alert" className="rounded-lg bg-[#DC2626]/10 px-3 py-2 font-semibold text-[#DC2626]">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="rounded-xl border border-[#123B43]/20 px-3.5 py-2 text-xs font-semibold text-[#19343A] hover:bg-[#F5F8F7]">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#087E83] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#06686C] disabled:opacity-60">
              {saving ? "Creating Profile…" : "Create & Activate Patient"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
