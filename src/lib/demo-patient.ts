import type { PatientProfile } from "./types";

export const DEMO_PATIENT_ID = "demo-adaora-okafor";
export const DEMO_PATIENT_PIN = "2468";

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
