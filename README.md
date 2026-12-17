<p align="left">
  <img src="public/brand/logo-light.png" alt="PulsePass Logo" width="88" />
</p>

# PulsePass (MedPulse)

**Offline-First Personal Medical Vault, Drug Safety Guard, Protected QR Clinic Pass, and PulseGuard Wearable Simulator.**

Built as a Progressive Web App (PWA) designed for low-connectivity clinical settings: patient data remains usable in IndexedDB offline, vital signs sync idempotently to MongoDB Atlas on reconnect, and simulated wearable alerts stay strictly isolated from real clinical records.

---

## Application Views & Core Capabilities

### Patient Workspace (`/`) — 5 Views
1. **Overview:** Health readiness summary, latest vitals strip, offline sync status, quick actions, and live Pass / Clinician Override activity. One-click **Load Demo Patient** seeds fictional patient *Adaora Okafor* (`O+`, Penicillin & Ibuprofen allergies, Moderate Persistent Asthma, Smart Action Plan, Demo Clinic Pass PIN: `2468`) online or offline.
2. **Medical Vault:** Offline-first patient profile persisted in IndexedDB (`Dexie.js`) and synced to MongoDB Atlas with integer `version` optimistic concurrency control (**HTTP 409** side-by-side `VersionConflictModal` instead of silent overwrites).
3. **Drug Safety:** Deterministic offline rule engine checking allergies, chronic conditions, and medication interactions, enriched online via the **OpenFDA Drug Label API**. Never displays *"Safe to take."* — always shows the mandatory clinical verification disclaimer when no demo rule matches. Includes a **Clinician Override** workflow requiring clinician name, role, and written rationale persisted to MongoDB (`AuditEvent`).
4. **PulseGuard (`SIMULATION / TEST MODE`):** Electric Violet (`#6D28D9`) simulated wearable monitor with Recharts trends, one-click presets (*Normal*, *Asthma Crisis*, *BP Spike*), and a **Network Blackout (Offline Mode)** switch. Requires 3 consecutive abnormal readings before triggering a continuous two-tone Web Audio API chime across a 15-second grace countdown and escalation until explicitly acknowledged. Queues vitals offline with client-generated UUID `clientEventId` and syncs idempotently via MongoDB `bulkWrite` (`$setOnInsert` upsert).
5. **Medical Pass:** Zero-PHI two-stage QR Clinic Pass (high-entropy token hashed with SHA-256 in MongoDB, 15-minute TTL expiry, instant revocation, and Pass Access Log) plus a `<160`-character **Manual SMS-Bypass** modal launching the native `sms:` composer.
   - **Clinic View (`/pass/[token]`):** Stage 1 reveals only the Emergency Strip (blood group, critical allergies, Smart Action Plan); Stage 2 unlocks full medications, conditions, contacts, and non-simulated clinical vitals with the 4-digit PIN (server-side rate-limited to **HTTP 429** after 5 failed attempts).

### Doctor & Family Dashboard (`/doctor`)
- Dedicated Electric Violet **`SIMULATION / TEST MODE`** clinical responder view with **Clinical Overview**, **Alert Queue**, and **Pass & Audit Activity** sections.
- Polls `/api/alerts` and syncs instantaneously via `BroadcastChannel`, bridges in-flight pre-alert countdowns across route switches, and provides **"Help Has Arrived — Stop Alarm"** acknowledgement that stops the patient chime across routes and devices.

---

## Prototype Boundaries & Clinical Safety Notice

- **Fictional demo data only:** All pre-loaded profiles represent fictional test patients; do not enter real patient PHI into this hackathon prototype.
- **Not a medical device:** Drug screening rules are a transparent demo subset and never confirm medication safety; always verify with a licensed clinician or pharmacist.
- **Strict simulation isolation:** All PulseGuard telemetry and alerts are tagged `isSimulated: true` with a `simulationSessionId`, visually isolated in Electric Violet (`#6D28D9`), and excluded from Stage 2 clinical vitals history.
- **Honest Manual SMS-Bypass:** PulsePass never dispatches SMS messages automatically in the background; the user always reviews the `<160`-character summary and manually taps **Send** in their messaging app.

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
