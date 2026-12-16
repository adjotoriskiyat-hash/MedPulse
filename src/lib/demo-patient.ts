import type { PatientProfile } from "./types";

export const DEMO_PATIENT_ID = "demo-adaora-okafor";
export const DEMO_TUNDE_ID = "demo-tunde-bakare";
export const DEMO_ZAINAB_ID = "demo-zainab-musa";
export const DEMO_PATIENT_PIN = "2468";

export interface DemoProfilePreset {
  id: string;
  name: string;
  age: number;
  bloodGroup: string;
  summary: string;
  clinicPassPin: string;
  create: () => PatientProfile;
}

export function createDemoPatient(): PatientProfile {
  return {
    patientId: DEMO_PATIENT_ID,
    name: "Adaora Okafor",
    age: 31,
    bloodGroup: "O+",
    allergies: ["Penicillin", "Ibuprofen"],
    chronicConditions: ["Moderate Persistent Asthma"],
    medications: [
      {
        name: "Salbutamol Inhaler (Reliever)",
        dosage: "100 mcg, 2 puffs",
        frequency: "As needed for shortness of breath",
      },
      {
        name: "Budesonide Inhaler (Preventer)",
        dosage: "200 mcg, 1 puff",
        frequency: "Twice daily",
      },
    ],
    emergencyContacts: [
      {
        name: "Chidi Okafor",
        relation: "Brother",
        phone: "+234 803 555 0142",
      },
      {
        name: "Dr. Ngozi Eze",
        relation: "Respiratory Clinician",
        phone: "+234 809 555 0199",
      },
    ],
    smartActionPlan: {
      title: "Acute Asthma Rescue Protocol",
      triggers: [
        "SpO2 below 92% or sudden wheezing",
        "Unable to speak in full sentences",
        "Exposure to NSAIDs / Ibuprofen or dust",
      ],
      immediateSteps: [
        "Sit upright immediately; loosen tight clothing around neck and chest.",
        "Administer 2 to 4 puffs of Salbutamol reliever inhaler via spacer if available.",
        "Repeat 2 puffs every 4 minutes up to 10 puffs whilst awaiting medical help.",
        "Do NOT give Ibuprofen, Aspirin, Beta-blockers, or Penicillin antibiotics.",
      ],
      rescueMedication: "Salbutamol 100 mcg Inhaler (Blue reliever)",
      callEmergencyNote:
        "Seek urgent emergency care if SpO2 remains under 92% or breathing fails to improve after rescue puffs.",
    },
    version: 1,
    updatedAt: new Date().toISOString(),
    passPin: DEMO_PATIENT_PIN,
    hasPinConfigured: true,
  };
}

export function createTundeDemoPatient(): PatientProfile {
  return {
    patientId: DEMO_TUNDE_ID,
    name: "Tunde Bakare",
    age: 54,
    bloodGroup: "A+",
    allergies: ["Sulfa"],
    chronicConditions: ["Hypertension", "Peptic Ulcer"],
    medications: [
      {
        name: "Amlodipine",
        dosage: "5 mg",
        frequency: "Once daily in the morning",
      },
      {
        name: "Omeprazole",
        dosage: "20 mg",
        frequency: "Once daily before breakfast",
      },
    ],
    emergencyContacts: [
      {
        name: "Folake Bakare",
        relation: "Spouse",
        phone: "+234 802 555 0184",
      },
      {
        name: "Dr. Ibrahim Sani",
        relation: "Cardiologist",
        phone: "+234 805 555 0117",
      },
    ],
    smartActionPlan: {
      title: "Hypertensive Urgency & GI Bleed Precaution Plan",
      triggers: [
        "Systolic BP above 180 mmHg with severe headache or chest pain",
        "Black tarry stools, coffee-ground vomiting, or acute epigastric pain",
        "Sudden dizziness, visual changes, or shortness of breath",
      ],
      immediateSteps: [
        "Seat or lay patient calmly; loosen restrictive clothing and recheck BP after 5 minutes.",
        "Do NOT administer NSAIDs (Ibuprofen, Diclofenac, Aspirin), oral decongestants, or Sulfa antibiotics.",
        "If severe abdominal pain or GI bleeding is suspected, keep nil by mouth and transfer urgently.",
      ],
      rescueMedication: "Review usual Amlodipine 5 mg schedule with clinician before extra doses",
      callEmergencyNote:
        "Seek urgent emergency hospital care immediately for chest pain, neurological symptoms, or suspected GI bleeding.",
    },
    version: 1,
    updatedAt: new Date().toISOString(),
    passPin: DEMO_PATIENT_PIN,
    hasPinConfigured: true,
  };
}

export function createZainabDemoPatient(): PatientProfile {
  return {
    patientId: DEMO_ZAINAB_ID,
    name: "Zainab Musa",
    age: 47,
    bloodGroup: "B+",
    allergies: [],
    chronicConditions: ["Type 2 Diabetes", "Mild Kidney Impairment"],
    medications: [
      {
        name: "Metformin",
        dosage: "500 mg",
        frequency: "Twice daily with meals",
      },
      {
        name: "Lisinopril",
        dosage: "10 mg",
        frequency: "Once daily",
      },
    ],
    emergencyContacts: [
      {
        name: "Musa Abdullahi",
        relation: "Spouse",
        phone: "+234 806 555 0163",
      },
      {
        name: "Dr. Amina Bello",
        relation: "Endocrinologist",
        phone: "+234 809 555 0128",
      },
    ],
    smartActionPlan: {
      title: "Diabetes & Renal Safety Action Plan",
      triggers: [
        "Confusion, sweating, shakiness, or capillary glucose below 3.9 mmol/L",
        "Persistent vomiting, dehydration, or reduced urine output",
        "Fever or acute illness requiring temporary sick-day medication review",
      ],
      immediateSteps: [
        "If conscious and hypoglycaemic, give 15 g fast-acting glucose and recheck after 15 minutes.",
        "Avoid NSAIDs (Ibuprofen, Diclofenac, Naproxen) and unprescribed potassium supplements due to renal risk.",
        "Review Metformin and Lisinopril with a clinician during acute dehydration or kidney stress.",
      ],
      rescueMedication: "15 g oral glucose gel or dextrose tablets",
      callEmergencyNote:
        "Call emergency services immediately if patient becomes drowsy, unresponsive, or unable to swallow safely.",
    },
    version: 1,
    updatedAt: new Date().toISOString(),
    passPin: DEMO_PATIENT_PIN,
    hasPinConfigured: true,
  };
}

export const DEMO_PATIENT_PRESETS: DemoProfilePreset[] = [
  {
    id: DEMO_PATIENT_ID,
    name: "Adaora Okafor",
    age: 31,
    bloodGroup: "O+",
    summary: "Moderate Persistent Asthma · Penicillin & Ibuprofen allergies",
    clinicPassPin: DEMO_PATIENT_PIN,
    create: createDemoPatient,
  },
  {
    id: DEMO_TUNDE_ID,
    name: "Tunde Bakare",
    age: 54,
    bloodGroup: "A+",
    summary: "Hypertension & Peptic Ulcer · Sulfa allergy",
    clinicPassPin: DEMO_PATIENT_PIN,
    create: createTundeDemoPatient,
  },
  {
    id: DEMO_ZAINAB_ID,
    name: "Zainab Musa",
    age: 47,
    bloodGroup: "B+",
    summary: "Type 2 Diabetes & Mild Kidney Impairment · No known drug allergy",
    clinicPassPin: DEMO_PATIENT_PIN,
    create: createZainabDemoPatient,
  },
];

export function isDemoPatientId(patientId: string): boolean {
  return DEMO_PATIENT_PRESETS.some((preset) => preset.id === patientId);
}

export function createDemoPatientById(presetId?: string): PatientProfile {
  const match = DEMO_PATIENT_PRESETS.find((preset) => preset.id === presetId);
  return match ? match.create() : createDemoPatient();
}

export interface CustomPatientInput {
  name: string;
  age: number;
  bloodGroup: string;
  chronicConditions: string[];
  allergies: string[];
  emergencyContactName?: string;
  emergencyContactPhone?: string;
}

export function buildCustomPatientProfile(input: CustomPatientInput): PatientProfile {
  const name = input.name.trim();
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24) || "patient";
  const suffix = Math.random().toString(36).slice(2, 7);
  const allergies = Array.from(
    new Set(input.allergies.map((a) => a.trim()).filter(Boolean))
  );
  const chronicConditions = Array.from(
    new Set(input.chronicConditions.map((c) => c.trim()).filter(Boolean))
  );
  const emergencyContacts =
    input.emergencyContactName?.trim() && input.emergencyContactPhone?.trim()
      ? [
          {
            name: input.emergencyContactName.trim(),
            relation: "Emergency Contact",
            phone: input.emergencyContactPhone.trim(),
          },
        ]
      : [];

  return {
    patientId: `custom-${slug}-${suffix}`,
    name,
    age: Math.min(130, Math.max(0, Math.round(input.age || 0))),
    bloodGroup: input.bloodGroup.trim() || "O+",
    allergies,
    chronicConditions,
    medications: [],
    emergencyContacts,
    smartActionPlan: {
      title: chronicConditions.length > 0
        ? `${chronicConditions[0]} Emergency Safety Plan`
        : "Personal Clinical Safety Action Plan",
      triggers: [
        "SpO2 below 92% or sudden breathing difficulty",
        "Severe allergic reaction, chest pain, or loss of consciousness",
      ],
      immediateSteps: [
        "Confirm documented allergies and chronic conditions before administering any medication.",
        "Keep patient upright or in recovery position and monitor breathing and pulse.",
        "Share this PulsePass emergency summary with attending clinicians.",
      ],
      rescueMedication: "Verify patient-specific rescue medication in Medical Vault",
      callEmergencyNote:
        "Contact local emergency services immediately if vital signs deteriorate or symptoms worsen.",
    },
    version: 1,
    updatedAt: new Date().toISOString(),
    passPin: DEMO_PATIENT_PIN,
    hasPinConfigured: true,
  };
}
