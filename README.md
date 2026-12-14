# SYNAPTRA — QNX 8.0 Host-Based Artifact & Telemetry Analyzer

> **QNX Hackathon Category:** `Developer Tooling & Host Tools`  
> **QNX Version:** `QNX 8.0 (QNX Neutrino RTOS / QNX Everywhere)`  
> **Target:** `x86_64` / `aarch64le` (QEMU or target hardware)  
> **Host Toolchain:** `QNX SDP 8.0` (`qcc`, `mkifs`, `slog2info`, `pidin`) + `Node.js 20+` / `React` / `Vite`  
> **License:** [MIT License](./LICENSE)

---

## 1. Overview
**SYNAPTRA_QNX** is a host-based developer tool integrated into the SYNAPTRA enterprise operations platform that parses, validates, and visualizes **QNX 8.0** target artifacts from Windows, macOS, or Linux hosts.

Developers targeting QNX 8.0 (on QEMU or hardware) can paste or stream QNX diagnostic outputs into SYNAPTRA to immediately inspect:
- **System Logs (`slog2info`)**: Extracts severity (`CRITICAL`, `ERROR`, `WARN`, `INFO`), buffer, process, and anomaly alerts.
- **Process & Thread Snapshots (`pidin`)**: Parses PID, TID, process name, priority, thread state (`RUNNING`, `RECEIVE`, `REPLY`, `CONDVAR`, `NANOSLEEP`), and blocking relationships.
- **System Image Buildfiles (`.build` / `mkifs`)**: Extracts target architecture (`x86_64`, `aarch64le`) and startup/driver sequences.
- **Compiler Build Logs (`qcc`)**: Extracts `-V` target triples, linked QNX libraries (`-lslog2`, `-lpps`, `-lsocket`), warnings, and errors.

---

## 2. Evidence of QNX 8.0 Use
Reviewers can verify the QNX 8.0 integration directly in the following files:
- **QNX 8.0 Parser & Built-in QEMU `x86_64` Samples:** [`server/src/services/qnxAnalyzerService.js`](server/src/services/qnxAnalyzerService.js)
  - `QNX_SAMPLES` (QNX 8.0.0 `slog2info`, `pidin`, `qnx800-synaptra.build`, `qcc -Vgcc_ntox86_64`)
  - `analyzeSlog2()`, `analyzePidin()`, `analyzeBuildfile()`, `analyzeQcc()`, `analyzeQnxArtifact()`
- **Backend REST API:** [`server/src/routes/api.js`](server/src/routes/api.js)
  - `GET /api/qnx/samples`
  - `POST /api/qnx/analyze`
- **Frontend QNX Analyzer UI:** [`client/src/components/QnxAnalyzerPanel.jsx`](client/src/components/QnxAnalyzerPanel.jsx) (mounted in the **Operations** tab of [`client/src/App.jsx`](client/src/App.jsx))

---

## 3. Build & Run Instructions

### Prerequisites
- **Node.js** `20+` and `npm`
- **MongoDB** (local `127.0.0.1:27017` or MongoDB Atlas URI)
- *(Optional)* **QNX SDP 8.0 (QNX Everywhere)** on QEMU `x86_64` / `aarch64le` to capture live `slog2info`, `pidin`, or `qcc` outputs

### 1. Install Dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### 2. Configure Environment
Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` (and optionally `GEMINI_API_KEY`).

### 3. Run Backend & Frontend
```bash
# Terminal 1: Start Express + QNX Analyzer API (port 5050)
npm --prefix server start

# Terminal 2: Start React + Vite Frontend (port 5175)
npm --prefix client run dev
```
Open `http://127.0.0.1:5175/`, log in (e.g. `System Admin`), and open the **Operations** tab to use the **QNX 8.0 Host-Based Artifact Analyzer**.

### 4. Production Build Check
```bash
npm --prefix client run build
```

---

## 4. License
This project is open source under the [MIT License](./LICENSE).
