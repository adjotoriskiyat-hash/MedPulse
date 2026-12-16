# PulsePass (MedPulse)

**Offline-First Personal Medical Vault, Drug Safety Guard, Protected QR Clinic Pass, and PulseGuard Wearable Simulator.**

Built as a Progressive Web App (PWA) designed for low-connectivity clinical settings: patient data remains usable in IndexedDB offline, vital signs sync idempotently to MongoDB Atlas on reconnect, and simulated wearable alerts stay strictly isolated from real clinical records.

---

## Core Features

1. **Offline-First Medical Vault (`Dexie.js` + MongoDB Atlas):**
   - Stores allergies, blood group, chronic conditions, medications, emergency contacts, and an offline Smart Action Plan.
   - Supports one-click **Load Demo Patient** (*Adaora Okafor*, Demo Clinic Pass PIN: `2468`) online or offline.
   - Optimistic concurrency control (`version` field) returns **HTTP 409** with a side-by-side `VersionConflictModal` instead of silently overwriting clinical updates.

2. **Drug Safety Guard & Clinician Override Audit:**
   - Offline-first rule engine checking allergies, conditions, and drug-drug interactions, enriched online via the **OpenFDA Drug Label API**.
   - Never displays *"Safe to take."* — always shows a clinical verification disclaimer when no demo rule matches.
   - Requires clinician name, role, and written rationale for overrides, persisted to MongoDB (`AuditEvent`).

3. **Protected Two-Stage QR Clinic Pass & Manual SMS-Bypass:**
   - QR URL encodes **zero PHI** — only a high-entropy opaque token whose SHA-256 hash is stored in MongoDB with a 15-minute TTL index (`expireAfterSeconds: 0`) and instant revocation.
   - **Stage 1** exposes only the Emergency Strip (blood group, critical allergies, Smart Action Plan).
   - **Stage 2** unlocks full medications, conditions, contacts, and non-simulated clinical vitals with a 4-digit PIN (server-side rate-limited to **HTTP 429** after 5 wrong attempts) and records every view in the Pass Access Log.
   - **Manual SMS-Bypass** compresses critical facts under 160 characters and opens the native `sms:` composer for explicit user-confirmed sending.

4. **PulseGuard Simulator & Doctor Dashboard (`SIMULATION / TEST MODE`):**
   - Clearly marked with Electric Violet (`#6D28D9`) `SIMULATION / TEST MODE` banners and `isSimulated: true` tags strictly isolated from real clinical history.
   - Triggers a repeating Web Audio API two-tone chime after 3 consecutive abnormal readings through a 15-second grace countdown and escalation until explicitly acknowledged from either the Simulator or Doctor Dashboard (synced via both `/api/alerts` polling and `BroadcastChannel`).
   - Supports Network Blackout / real Airplane Mode queueing with UUID `clientEventId` idempotent `bulkWrite` (`$setOnInsert`) sync.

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

### Open-Source Libraries
- **Next.js** — React full-stack framework, App Router, and serverless API routes
- **React** — UI component architecture
- **Tailwind CSS** — Utility-first responsive styling
- **Dexie.js** — Client-side IndexedDB wrapper for offline vault and vitals queue persistence
- **Mongoose** — MongoDB ODM for schema validation, unique `clientEventId` indexing, and TTL expiry
- **qrcode.react** — SVG QR code rendering for zero-PHI Clinic Pass tokens
- **Recharts** — Real-time simulated vitals trend charting
- **Lucide React** — Accessible clinical and interface icons
- **Zod** & **Vitest** — Runtime payload validation and automated test suite

### External Data APIs
- **OpenFDA Drug Label API** (`https://api.fda.gov/drug/label.json`) — Optional online drug label and boxed-warning enrichment (local clinical safety rules remain authoritative offline)

### AI Tools Disclosure (Zura Hack Rule 03)
- AI coding assistance (**Google Antigravity** / **Gemini** models) was used during architecture planning, implementation, automated test authoring, and pre-deployment auditing, with all code and clinical safety guarantees reviewed and verified directly against live MongoDB Atlas and automated checks.
