<p align="left">
  <img src="public/brand/logo-light.png" alt="PulsePass Logo" width="88" />
</p>

# PulsePass (MedPulse)

**Offline-First Personal Medical Vault, Clinical Drug Safety Guard, Zero-PHI QR Clinic Pass, and 3-Stage PulseGuard Wearable Simulator.**

- **Live Deployment:** [https://med-pulse-delta.vercel.app](https://med-pulse-delta.vercel.app)
- **GitHub Repository:** [https://github.com/adjotoriskiyat-hash/MedPulse](https://github.com/adjotoriskiyat-hash/MedPulse)

---

## Clinical & Engineering Problem Statement

In low-connectivity clinics and acute emergencies, patients frequently lack instant access to accurate medication lists, allergy records, and emergency action plans—while cloud-only health apps fail completely during network blackouts or silently overwrite clinical records on reconnect.

**PulsePass (MedPulse)** bridges **clinical pharmacology** and **resilient offline-first distributed systems** inside an installable Progressive Web App (PWA): critical allergy/condition drug screening runs deterministically offline in the browser, patient records sync safely with optimistic concurrency conflict detection, emergency responders access minimal life-saving records via zero-PHI QR tokens, and simulated wearable crisis alerts escalate reliably across routes and devices.

---

## System Architecture & Engineering Highlights

- **Offline-First Persistence & Conflict Resolution:** Patient vaults persist locally in IndexedDB (`Dexie.js`) and sync to MongoDB Atlas with integer `version` optimistic concurrency control—stale writes return **HTTP 409** and open a side-by-side `VersionConflictModal` instead of silently overwriting clinical data.
- **Idempotent Telemetry Queue:** PulseGuard queues vital signs locally with client-generated UUIDs (`clientEventId`) and replays them on reconnect via MongoDB `bulkWrite` (`$setOnInsert` upsert) so retries never duplicate readings.
- **3-Stage PulseGuard Escalation Ladder & Cross-Route Sync:**
  - Triggered only after **3 consecutive abnormal readings** (avoiding single-sample false alarms):
    1. **Stage 1 (15s Grace Period):** Continuous two-tone Web Audio API chime with `I'm Okay — Stop Alarm` cancellation (logged in patient history as *Stopped during Grace Period*).
    2. **Stage 2 (Auto-Escalation + Emergency SMS Dispatch):** Escalates to `/doctor`, records simulated Auto-SMS dispatch to all saved emergency contacts (`mode: "simulated"`), and starts a **10-second Stage 3 countdown**.
    3. **Stage 3 (Auto-Call Escalation + Bystander 1-Tap Actions):** Queues simulated automated emergency call escalation for all saved contacts while keeping the chime active until acknowledged, paired with immediate **1-Tap Call (`tel:`)** and **1-Tap SMS (`sms:`)** bystander buttons.
  - Synchronises live via `/api/alerts` + `BroadcastChannel`, bridges in-flight Stage 1/Stage 2 countdowns across route switches, hydrates `/doctor` from local Dexie cache when offline (`Offline · Local Dexie Cache`), and tracks the last 5 events in **Recent Alarm & Escalation Activity** on the Patient Overview tab.
- **Optional On-Device Optical Biosignal Preview:** Collapsed-by-default hardware preview inside PulseGuard running 100% locally in the browser (video frames never uploaded, strictly isolated from alarms and sync) with dual modes: contactless webcam rPPG (`@elata-biosciences/rppg-web`, WebAssembly) and rear-camera fingertip + flash PPG (`@sontakey/ppg-js`).
- **Zero-PHI QR Token & Two-Stage Emergency Access (`/pass/[token]`):** Generates high-entropy random tokens stored only as SHA-256 hashes in MongoDB with 15-minute TTL expiry, instant revocation, and an audited Pass Access Log. The QR URL itself contains **zero PHI**:
  - **Stage 1 (Emergency Strip):** Reveals only life-saving data (blood group, critical allergies, Smart Action Plan).
  - **Stage 2 (Full Clinical Record):** Gates medications, chronic conditions, emergency contacts, and non-simulated vitals behind a 4-digit PIN (server-side rate-limited to **HTTP 429** after 5 failed attempts).

---

## Biochemical & Pharmacological Screening Logic

PulsePass's offline deterministic rule engine screens queried drugs against documented patient allergies, chronic conditions, and current medications before enriching online via the **OpenFDA Drug Label API**:

- **NSAIDs (e.g., Ibuprofen, Diclofenac, Aspirin) + Asthma:** Screens for **Aspirin-Exacerbated Respiratory Disease (AERD)** risk—COX-1 inhibition shunts arachidonic acid metabolism toward 5-lipoxygenase production of bronchoconstrictive cysteinyl leukotrienes.
- **NSAIDs + Peptic Ulcer / Gastritis:** Flags gastric mucosal injury and bleeding risk caused by COX-1 blockade depleting gastroprotective prostaglandins ($\text{PGE}_2$ / $\text{PGI}_2$).
- **Sulfonamides + Sulfa Allergy & Beta-Lactams + Penicillin Allergy:** Performs IgE- and T-cell-mediated hypersensitivity cross-reactivity screening, paired with UK/Nigerian brand-to-generic alias resolution (e.g., `Augmentin` → *amoxicillin clavulanate*, `Bonadol` → *acetaminophen*, `Piriton` → *chlorpheniramine*, `Cataflam` → *diclofenac*, `Septrin` → *sulfamethoxazole trimethoprim*), live OpenFDA Drug Label checks, and an audited **Clinician Override** workflow (`AuditEvent`).
- **Nephrotoxic Agents + Mild Kidney Impairment:** Flags reduced renal clearance and drug accumulation risk (e.g., NSAIDs, renally cleared agents) requiring dose adjustment or safer alternatives.

*Clinical safety guarantee:* PulsePass never displays *"Safe to take."* When no rule matches, it always renders a mandatory verification notice directing review with a licensed clinician or pharmacist.

---

## Application Views & Core Capabilities

### Patient Workspace (`/`) — 5 Views
1. **Overview:** Health readiness summary, latest vitals strip, offline sync status, quick actions, **Recent Alarm & Escalation Activity** (online & offline), and live Pass / Clinician Override activity. One-click demo profiles include fictional patients *Adaora Okafor* (`O+`, Penicillin & Ibuprofen allergies, Moderate Persistent Asthma, Demo Clinic Pass PIN: `2468`), *Tunde Balogun*, and *Zainab Musa*, plus custom local/cloud profiles.
2. **Medical Vault:** Offline-first patient profile persisted in IndexedDB (`Dexie.js`) and synced to MongoDB Atlas with **HTTP 409** optimistic concurrency conflict resolution.
3. **Drug Safety:** Offline pharmacology rule engine + proactive condition/allergy watchlist + online OpenFDA label enrichment + audited Clinician Override log.
4. **PulseGuard (`SIMULATION / TEST MODE`):** Electric Violet (`#6D28D9`) simulated wearable monitor with Recharts trends, one-click crisis presets (*Normal*, *Asthma Crisis*, *BP Spike*), **Network Blackout (Offline Mode)** toggle, 3-stage escalation ladder, and collapsed-by-default **Live Optical Pulse Preview**.
5. **Medical Pass:** Two-stage zero-PHI QR Clinic Pass (`/pass/[token]`), Pass Access Log, and `<160`-character **Manual SMS-Bypass** modal launching the native `sms:` composer.

### Doctor & Family Dashboard (`/doctor`)
- Dedicated Electric Violet **`SIMULATION / TEST MODE`** clinical responder view with strictly split **Overview** (compact KPIs, active-alert jump strip, latest vitals & trends), **Alerts** (Priority Alert Queue with Stage 2/3 escalation badges and **"Help Has Arrived — Stop Alarm"** acknowledgement), and **Activity** (Pass Access Logs & Clinician Override Audits) tabs.
- Hydrates seamlessly from local Dexie cache (`Offline · Local Dexie Cache`) when offline on the same device.

---

## Future Health Data Science & Interoperability Roadmap (Post-Hackathon v2)

- **HL7 FHIR R4 Export:** Generate standards-compliant `Patient`, `AllergyIntolerance`, `Condition`, `Observation`, and `AuditEvent` JSON bundles for EHR interoperability.
- **Standardized Clinical Coding:** Normalise drug aliases to **RxNorm** concepts and map patient conditions/allergies to **ICD-10** and **SNOMED CT** subsets.
- **Client-Side Zero-Knowledge Encryption:** Encrypt sensitive IndexedDB fields locally using the **Web Crypto API** (`PBKDF2` key derivation + `AES-GCM`).
- **Hardware & PWA Resilience:** Direct **Web Bluetooth API (`0x180D`)** heart-rate monitor pairing, **Screen Wake Lock API** session stability, and production server-side SMS/Voice telephony webhooks (e.g., Termii / Twilio) replacing simulated Test Mode dispatch.
- **De-Identified Emergency Response Analytics:** Aggregate anonymised time-to-acknowledgement and escalation-stage latency metrics to improve emergency response workflows.

---

## Prototype Boundaries & Clinical Safety Notice

- **Fictional demo data only:** All pre-loaded profiles represent fictional test patients; do not enter real patient PHI into this hackathon prototype.
- **Not a medical device:** Drug screening rules are a transparent demo subset and never confirm medication safety; always verify with a licensed clinician or pharmacist.
- **Strict simulation isolation:** All PulseGuard telemetry and alerts are tagged `isSimulated: true` with a `simulationSessionId`, visually isolated in Electric Violet (`#6D28D9`), and excluded from Stage 2 clinical vitals history.
- **Honest Manual SMS-Bypass & Test Mode Dispatch:** PulsePass never dispatches real SMS or phone calls silently from the browser; Manual SMS-Bypass opens the native messaging composer for user review, and PulseGuard Stage 2/3 dispatch runs in `mode: "simulated"` during Test Mode while 1-tap bystander `tel:`/`sms:` buttons work immediately.

---

## Local Setup & Verification

Configure `.env.local` with your MongoDB Atlas connection string (`MONGODB_URI=...`, see `.env.example`), then run:

```bash
npm install
npm test
npm run typecheck
npm run lint
npm run build
npm run dev
```

---

## Open-Source Libraries, External APIs & AI Credits (Zura Hack Rule 03)

### Open-Source Libraries & Tooling
- **Next.js** — Full-stack React framework, App Router, and API routes
- **React & React DOM** — UI component architecture
- **TypeScript** — Static typing across client, API, and database layers
- **Tailwind CSS (`@tailwindcss/postcss`)** — Utility-first responsive styling
- **Dexie.js** — Client-side IndexedDB wrapper for offline vault and vitals queue persistence
- **Mongoose** — MongoDB ODM for schema validation, unique `clientEventId` indexing, and TTL expiry
- **qrcode.react** — SVG QR code rendering for zero-PHI Clinic Pass tokens
- **Recharts** — Real-time simulated vitals trend charting
- **Lucide React** — Accessible clinical and interface icons
- **Zod** — Runtime API payload validation
- **@sontakey/ppg-js (MIT)** — On-device fingertip + flash contact optical PPG preview powering the optional HTTPS browser preview of the planned PulseGuard wristband
- **@elata-biosciences/rppg-web (MIT)** — On-device WebAssembly contactless face-camera rPPG preview powering the optional HTTPS browser preview of the planned PulseGuard wristband
- **Vitest & ESLint (`eslint-config-next`)** — Automated testing and static code quality checks

### External Data APIs
- **OpenFDA Drug Label API** (`https://api.fda.gov/drug/label.json`) — Optional online drug label and boxed-warning enrichment (local clinical safety rules remain authoritative offline)

### AI Tools Disclosure (Zura Hack Rule 03)
- AI coding assistance (**Google Antigravity** / **Gemini** models) was used during architecture planning, implementation, automated test authoring, and pre-deployment auditing, with all code and clinical safety guarantees reviewed and verified directly against live MongoDB Atlas and automated checks.
