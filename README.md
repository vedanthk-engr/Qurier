<div align="center">

# QAgent Studio

**Autonomous Quantum Circuit Compiler, Cryogenic 3D QPU Digital Twin, and Hardware-Aware Error-Mitigation Workbench**

*Built for Quantum-Learn-A-Thon Track 08: Agentic AI in Quantum Computing*

[![Live App](https://img.shields.io/badge/Live%20App-Vercel-10B981?style=flat-square&logo=vercel&logoColor=white)](https://qagent-studio-qurier.vercel.app/)
[![YouTube Demo](https://img.shields.io/badge/YouTube-Video%20Demo-FF0000?style=flat-square&logo=youtube&logoColor=white)](https://youtu.be/qFWzHcf-WyM)
[![Dataset](https://img.shields.io/badge/Dataset-9%2C368%20CSV%20Rows-10B981?style=flat-square&logo=kaggle&logoColor=white)](dataset/qagent_cross_chip_benchmarks.csv)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-18.3-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.169-10B981?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Vitest](https://img.shields.io/badge/Vitest-12%2F12%20Passing-34D399?style=flat-square&logo=vitest&logoColor=white)](https://vitest.dev/)

<br/>

**[Launch Live App (Vercel) →](https://qagent-studio-qurier.vercel.app/)** · **[Watch Video Demo (YouTube) →](https://youtu.be/qFWzHcf-WyM)** · **[Explore Benchmark Dataset (`dataset/`) →](dataset/)**

<br/>

![QAgent Studio — 3D Cryogenic QPU Command Center](docs/screenshots/01-command-center-overview.png)

</div>

---

## Overview

**QAgent Studio** bridges the gap between idealized textbook quantum circuits and physical superconducting hardware. Rather than hiding hardware realities behind black-box cloud backends, QAgent Studio runs a **5-stage autonomous compiler**, an **exact complex density-matrix simulator**, **matrix-inversion readout mitigation**, **Richardson Zero-Noise Extrapolation (ZNE)**, and a **physically grounded 3D dilution cryostat digital twin** entirely inside the browser—verified deterministically to double-precision accuracy with zero backend dependencies.

When a user enters a natural-language objective (e.g., *"Create a 3-qubit GHZ state optimized for linear hardware connectivity"*) or writes semicolon-separated **Inline QASM-DSL** (`h 0; cx 0 2; rz(pi/4) 1`), the autonomous agent:
1. **Parses & Synthesizes** the ideal logical IR (supporting 10 algorithmic families + live custom circuits).
2. **Audits** hardware coupling violations on the active superconducting topology (`Linear-4`, `T-Grid 5Q`, `Cryo-Ring 5Q`, `Hex-Bridge 6Q`).
3. **Routes & Re-Synthesizes** circuits around broken or noisy couplers using exhaustive permutation search ($\le 6! = 720$ candidates), noise-weighted **Dijkstra SWAP routing**, **Prim's MST spanning-tree GHZ synthesis**, and **Clifford algebraic peephole fusion**.
4. **Simulates & Mitigates** the full $2^{n_P} \times 2^{n_P}$ complex density matrix ($\rho \in \mathbb{C}^{2^{n_P} \times 2^{n_P}}$) with depolarizing Kraus channels, tensor-product $M^{-1}$ readout inversion, 4096-shot sampling, and quadratic ZNE folding ($\lambda \in \{1\times, 3\times, 5\times\} \to 0\times$).
5. **Streams Live Telemetry & 3D Execution** onto an interactive dilution cryostat with live Bloch sphere vectors, pairwise quantum mutual information $I(P_i : P_j)$ arcs, and click-to-fault superconducting couplers.

---

## Visual Showcase

### 1. Command Center & Live 3D Cryostat Digital Twin

| Command Center (`Linear-4` · 3Q GHZ) | `Hex-Bridge 6Q` + $I(P_i : P_j)$ Web + Live Circuit Ribbon |
| :---: | :---: |
| ![Command Center Overview](docs/screenshots/01-command-center-overview.png) | ![Hex-Bridge 6Q Entanglement Web and Ribbon](docs/screenshots/02-hex-bridge-entanglement-ribbon.png) |
| *Default 3-qubit GHZ compilation cutting CNOTs `5 → 2`, flanked by Right Telemetry (`98.1%` Fidelity) and the 5-card Bottom Bento Strip.* | *5-qubit entangled cluster mesh executing in 3D with Mutual Information $I(i:j)$ catenary arcs, pulsing microwave gates, and expanded multi-wire ribbon.* |

| Live 3D Fault Injection & Partition Recovery (`T-Grid 5Q` · QEC) | Quick Command Palette (`Ctrl+K` / `⌘K`) |
| :---: | :---: |
| ![Cryo Stack and Fault Injection](docs/screenshots/03-cryo-stack-fault-qec.png) | ![Command Palette Overlay](docs/screenshots/11-command-palette.png) |
| *Click any 3D coupler bridge or telemetry row to inject a hardware fault (`P2↔P3`). Triggers real-time partitioning alerts, Crimson 3D labels, and one-click repair.* | *Instant keyboard-driven navigation across presets, QPU topologies, camera presets (`Iso`/`Top`/`Cryo`/`Macro`), cryo shields, and BYOK LLM settings.* |

### 2. Transpiler Diff IDE, ASAP Pulse Gantt, ZNE & Cross-Chip Benchmarking

| Visual IR Diff (Logical → Naïve → Agent) | ASAP Nanosecond Pulse Gantt Scheduler |
| :---: | :---: |
| ![Transpiler Diff IDE Ribbons](docs/screenshots/04-diff-ide-ribbons.png) | ![Pulse Schedule Gantt](docs/screenshots/05-diff-ide-gantt.png) |
| *Compare Ideal Logical IR (red non-local violations), Naïve SWAP-routed IR, and Agent-Compiled IR alongside live OpenQASM 3.0 / Qiskit export & Noise Sensitivity curves.* | *Exact physical pulse timeline (`35 ns` single-qubit DRAG pulses + `250–460 ns` 2Q cross-resonance couplers) revealing critical-path latency compression (`6515 ns → 4655 ns`).* |

| $3\times$ ZNE Unitary Gate Folding ($G \to G \cdot G^\dagger \cdot G$) | Cross-Architecture Hardware Benchmark |
| :---: | :---: |
| ![ZNE Folded IR](docs/screenshots/06-diff-ide-zne-fold.png) | ![Cross-Chip Bench](docs/screenshots/07-diff-ide-cross-bench.png) |
| *Inspect unitary-equivalent folded IR used to sample $E(3\times)$ and extrapolate zero-noise expectation via quadratic Richardson coefficients.* | *Simultaneous compilation across all 4 QPU architectures comparing CNOT counts, circuit depth, nanosecond span, raw fidelity, and $0\times$ ZNE recovery.* |

| Formal Verification Proofs (KaTeX) |
| :---: |
| ![Formal Proofs](docs/screenshots/08-diff-ide-formal-proofs.png) |
| *Mathematical foundations for SWAP CNOT decomposition, quadratic Richardson extrapolation, and noisy density-matrix state fidelity rendered inline via KaTeX.* |

### 3. Beat Agent Routing Arena (6-Mission Interactive Challenge)

| Interactive Chip Mapper & Output Spectrum | 5-Axis Hardware Compilation Radar |
| :---: | :---: |
| ![Beat Agent Arena Spectrum](docs/screenshots/09-beat-agent-arena.png) | ![Beat Agent 5-Axis Radar](docs/screenshots/10-arena-5axis-radar.png) |
| *Assign logical qubits onto physical transmon pads, toggle edge faults, enable peephole/tree passes, inspect auto-solved permutations, and earn up to 18 persistent stars.* | *Head-to-head radar benchmarking across State Fidelity, Purity $\text{Tr}(\rho^2)$, Hellinger Fidelity, CNOT Efficiency, and Latency Efficiency.* |

---

## System Architecture

```mermaid
flowchart LR
    U["User Prompt / Inline DSL / Visual Gate Editor / BYOK LLM"] --> P["1. Intent Parser & Normalizer"]
    P --> S["2. Logical IR Synthesizer (GHZ, QFT, Grover, QEC, VQE, BV, W, Teleport)"]
    S --> A["3. Topology Auditor (Coupling Violations & Graph Connectivity)"]
    T["Hardware Topology + Live 3D Faults"] --> A
    A --> O["4. Transpiler & Optimizer<br/>Exact Permutation Search · Prim MST GHZ · Dijkstra SWAP · Clifford Fusion"]
    O --> SIM["5. Exact Simulator & Mitigation<br/>Complex Density Matrix ρ · M⁻¹ Inversion · 4096 Shots · ZNE 1×/3×/5× · Jacobi I(i:j)"]
    SIM --> UI["3D Cryostat WebGL Scene + Right Telemetry + 5-Card Bento Dock + Diff IDE + Arena"]
```

---

## Technical Deep Dive

### 1. Hardware Coupling Topologies (`src/quantum/topologies.ts`)

All simulations operate against calibrated hardware noise profiles with per-coupler cross-resonance error rates and gate durations:

| Topology ID | Name | Qubits | Active Links | 2Q Coupler Error Range | 2Q Gate Duration | 1Q / Readout Error | $T_1 / T_2$ Coherence |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `linear-4` | **Linear-4** | 4 (`P0..P3`) | 3 links | `0.90% – 1.40%` | `280 – 320 ns` | `0.10% / 1.40%` | `120 µs / 85 µs` |
| `t-grid-5` | **T-Grid 5Q** | 5 (`P0..P4`) | 4 links | `0.80% – 1.50%` | `260 – 340 ns` | `0.09% / 1.20%` | `140 µs / 95 µs` |
| `ring-5` | **Cryo-Ring 5Q** | 5 (`P0..P4`) | 5 links | `0.80% – 3.60%` (`P2↔P3` noisy) | `260 – 460 ns` | `0.10% / 1.30%` | `130 µs / 90 µs` |
| `heavy-hex-6` | **Hex-Bridge 6Q** | 6 (`P0..P5`) | 7 links | `0.70% – 3.20%` (`P1↔P4` noisy) | `250 – 430 ns` | `0.08% / 1.10%` | `155 µs / 105 µs` |

### 2. Autonomous Compiler & Optimization Passes (`src/quantum/compiler.ts`)

1. **Exhaustive Noise-Aware Initial Layout (`chooseOptimalLayout`)**: Evaluates all injective physical-to-logical placements (up to $6! = 720$ permutations in $< 1\text{ ms}$), minimizing cumulative weighted objective $(h - 1)\cdot 3 + \sum w_e$ where $h$ is hop count along active non-faulted links.
2. **Spanning-Tree GHZ Re-Synthesis (`trySynthesizeTreeGHZ`)**: Recognizes star-structured GHZ circuits ($H_{q_r}$ followed by $\text{CNOT}_{q_r \to q_k}$) and runs **Prim's minimum-error spanning tree** across the live topology—eliminating SWAPs altogether (e.g., cutting `3Q GHZ` on `Linear-4` from `5` CNOTs down to `2` CNOTs).
3. **Dijkstra Fault-Aware SWAP Routing (`shortestPath` + `routeCircuit`)**: Dynamically routes multi-qubit gates around user-faulted coupler edges (`broken: true`) using Dijkstra shortest paths weighted by coupler error, expanding every hardware SWAP into 3 hardware CNOTs (`decomposeSwaps`).
4. **Algebraic Peephole & Clifford Optimizer (`optimizeCircuit`)**: Runs until fixed-point convergence across 4 rules:
   - **Self-inverse cancellation**: Adjacent matching involutions ($H^2 = X^2 = Y^2 = Z^2 = \text{CNOT}^2 = \text{SWAP}^2 = I$) are annihilated.
   - **Parametric rotation merging**: Adjacent `RX`, `RY`, `RZ` gates on the same wire sum angles mod $2\pi$ and drop identities below $10^{-6}\text{ rad}$.
   - **Hadamard conjugation**: $H \cdot Z \cdot H \to X$ and $H \cdot X \cdot H \to Z$.
   - **Clifford phase fusion**: $S \cdot S \to Z$ and $T \cdot T \to S$.

### 3. Exact Physics Engine & Error Mitigation (`src/quantum/simulator.ts`)

- **Full Complex Density-Matrix Kraus Simulator**: Evolves $\rho \in \mathbb{C}^{2^{n_P} \times 2^{n_P}}$ stored as flat `Float64Array` buffers (`rhoRe`, `rhoIm`). After each 1Q unitary ($35\text{ ns}$) or 2Q coupler gate ($e_{ij}, \Delta t$), symmetric single-qubit ($\mathcal{E}_1$) and two-qubit ($\mathcal{E}_2$) depolarizing channels apply exact partial-trace Kraus contraction.
- **Unitary Equivalence & Marginalized State Fidelity**:
  - Traces out unused physical ancilla qubits via bitmask marginalization to reconstruct $\rho_{\text{red}} \in \mathbb{C}^{2^{n_L} \times 2^{n_L}}$.
  - Computes noisy state fidelity $F(\psi, \rho) = \langle \psi_{\text{ideal}} | \rho_{\text{red}} | \psi_{\text{ideal}} \rangle$, global purity $\text{Tr}(\rho_{\text{red}}^2)$, Hellinger fidelity, TVD, and KL divergence.
  - Verifies compiler correctness via exact noiseless unitary overlap $\left|\langle \psi_{\text{ideal}} | \psi_{\text{compiled}}^{\text{noiseless}} \rangle\right|^2 = 1.0000$.
- **Matrix-Inversion Readout Mitigation ($M^{-1}$)**: Applies single-qubit calibrated confusion matrices across bit-planes and analytically applies $M^{-1}$ with determinant scaling $\frac{1}{1 - 2r_{\text{err}}}$ followed by probability simplex projection and a deterministic **4096-shot Mulberry32 multinomial sampler**.
- **Pairwise Quantum Mutual Information $I(P_i : P_j)$**: Performs an exact 2-qubit partial trace into a $4\times 4$ Hermitian matrix, maps it to an $8 \times 8$ real symmetric matrix, and extracts eigenvalues via a 36-sweep **Jacobi diagonalizer** to compute $I(P_i : P_j) = S(\rho_i) + S(\rho_j) - S(\rho_{ij})$.
- **Quadratic Richardson Zero-Noise Extrapolation (ZNE)**: Folds 2-qubit gates via $G \to G \cdot G^\dagger \cdot G$ (`foldCircuitForZne`) at noise scales $\lambda \in \{1, 3, 5\}$ and extrapolates to the zero-noise intercept:
  $$\langle O \rangle_{\text{ZNE}} = \frac{15}{8}E(1) - \frac{5}{4}E(3) + \frac{3}{8}E(5)$$

### 4. 3D Dilution Cryostat & Real-Time PBR Visualization (`src/scene/`)

Built on **Three.js + React Three Fiber + Postprocessing**:
- Procedurally generated PBR canvas textures (`src/scene/pbrTextures.ts`) for brushed OFHC copper/aluminum shielding, fiberglass PCB weave, and patterned dark silicon die.
- 4K / 100 mK / 50 mK / 10 mK dilution plates, 180° cutaway Mu-Metal magnetic shield, 12 vertical superconducting coax looms, copper thermal straps with RuO₂ thermometry status LEDs, oscillating pulse-tube coldhead piston, and twin Traveling-Wave Parametric Amplifier (TWPA) spirals.
- Live instanced particle systems for microwave pulse envelopes, coupling bus sweeps, and entanglement beads driven imperatively in `useFrame` via a lock-free animation clock (`src/scene/qpuClock.ts`)—guaranteeing smooth rendering without React state churn.

### 5. Security & Verification

- **Strict Static Isolation**: Zero backend runtime; enforced via `Content-Security-Policy` in `index.html` restricting `connect-src` strictly to `'self'` and explicit LLM endpoints, paired with `referrerPolicy="no-referrer"`.
- **Optional BYOK LLM Guardrails (`src/agent/llmPlanner.ts`)**: API keys for Gemini 2.0 Flash or OpenAI GPT-4o-mini remain strictly in client RAM (never written to `localStorage` or URL params), protected by a `12 s` `AbortController` timeout, JSON schema validation, target-bounds checking, and OpenQASM/Python comment-injection sanitization (`safeComment`).
- **Deterministic Unit Test Suite (`src/quantum/__tests__/quantum.test.ts`)**: 12 pure-TypeScript tests verifying ideal statevectors, Bloch vectors & purity, `I(i:j)` entanglement entropy, SWAP permutation tracking, $1\times/3\times/5\times$ ZNE folding invariance, Clifford fusion, fault routing/partitioning, `[[3,1,3]]` QEC syndrome extraction, $M^{-1}$ inversion, cross-chip benchmarking, and export sanitization.

---

## Live Deployment, Video Demo & Reproducible Benchmark Dataset

- **Live Web App (Vercel):** https://qagent-studio-qurier.vercel.app/
- **Video Walkthrough (YouTube):** https://youtu.be/qFWzHcf-WyM
- **Dataset Directory (`9,368` simulated CSV rows · `~1.96 MB` total):** [dataset/](dataset/)

All benchmark tables inside [dataset/](dataset/) are generated directly by our pure-TypeScript quantum compiler and exact complex density-matrix simulator across all 4 superconducting QPU architectures (`Linear-4`, `T-Grid 5Q`, `Cryo-Ring 5Q`, `Hex-Bridge 6Q`):

| File | Rows | Size | Description |
| :--- | :---: | :---: | :--- |
| [dataset/qagent_exhaustive_layout_search.csv](dataset/qagent_exhaustive_layout_search.csv) | `3,514` | `360.5 KB` | Exhaustive injective layout permutation benchmarks (`route → decompose → peephole → density sim`) recording SWAP count, depth, latency (`ns`), fidelity, purity, Hellinger, TVD, and entropy. |
| [dataset/qagent_noise_readout_grid.csv](dataset/qagent_noise_readout_grid.csv) | `2,200` | `192.4 KB` | Multi-dimensional sweep across `11` gate-noise multipliers (`0.25×–3.0×`) × `5` readout-error regimes comparing Naïve vs. Agent fidelity, purity, KL divergence, and entanglement entropy. |
| [dataset/qagent_shot_measurement_spectra.csv](dataset/qagent_shot_measurement_spectra.csv) | `1,680` | `116.4 KB` | Basis-state probability distributions comparing ideal, noisy, $M^{-1}$ matrix-inversion mitigated, and 4096-shot sampled probabilities across `0.5× / 1.0× / 2.0×` noise scales. |
| [dataset/qagent_random_variational_circuits.csv](dataset/qagent_random_variational_circuits.csv) | `1,125` | `102.9 KB` | `300` seeded random `2Q–5Q` Clifford+Rotation variational circuits compiled across topologies with Naïve vs. Agent vs. ZNE metrics and unitary equivalence checks. |
| [dataset/qagent_fault_resilience.csv](dataset/qagent_fault_resilience.csv) | `590` | `34.1 KB` | Single-edge and pairwise double-edge hardware coupler fault injections across all circuits & topologies (rerouted CNOTs, latency, fidelity vs. hardware partition). |
| [dataset/qagent_noise_sensitivity_sweep.csv](dataset/qagent_noise_sensitivity_sweep.csv) | `200` | `8.5 KB` | Multi-multiplier (`0.5×–2.5×`) fidelity comparison for Naïve Baseline, Agent Optimized, and Quadratic Richardson ZNE (`0×`). |
| [dataset/qagent_cross_chip_benchmarks.csv](dataset/qagent_cross_chip_benchmarks.csv) | `40` | `7.8 KB` | Complete `10` presets × `4` QPU topologies summary matrix (CNOT compression, SWAPs saved, ASAP nanosecond latency, purity, $T_2$ budget, and ZNE gain). |
| [dataset/qagent_hardware_topologies.csv](dataset/qagent_hardware_topologies.csv) | `19` | `1.2 KB` | Calibrated superconducting coupler specs (`error_rate`, `duration_ns`, single-qubit error, readout error, $T_1$, $T_2$). |
| [dataset/qagent_quantum_benchmarks.json](dataset/qagent_quantum_benchmarks.json) | — | `1.15 MB` | Unified JSON bundle including full hardware graphs, $I(P_i : P_j)$ Mutual Information matrices, and 4-component error attribution budgets. |
| [dataset/dataset-metadata.json](dataset/dataset-metadata.json) | — | `207 B` | Kaggle Dataset upload manifest (`CC0-1.0`). |

---

## Project Structure

```text
Qurier2/
├── dataset/                      # 9,368-row benchmark CSVs, JSON bundle & Kaggle metadata
├── docs/
│   └── screenshots/              # Verified 1440×900 visual captures of every workspace
├── src/
│   ├── agent/
│   │   ├── agent.ts              # 10 presets, intent parser, DSL compiler, 5-stage pipeline & benchmarks
│   │   ├── llmPlanner.ts         # Optional BYOK Gemini/OpenAI planner with strict JSON sanitizer
│   │   └── store.ts              # Zustand global application, QPU execution, fault & UI state
│   ├── quantum/
│   │   ├── topologies.ts         # Linear-4, T-Grid 5Q, Cryo-Ring 5Q, Hex-Bridge 6Q hardware specs
│   │   ├── compiler.ts           # Exhaustive layout, Prim MST GHZ, Dijkstra SWAP, peephole & ZNE folding
│   │   ├── simulator.ts          # Statevector, 2^n density matrix, Kraus noise, M⁻¹, shots & Jacobi I(i:j)
│   │   ├── exportCode.ts         # Sanitized OpenQASM 3.0 & Qiskit Python code generators
│   │   ├── types.ts              # Strict TypeScript domain interfaces
│   │   └── __tests__/quantum.test.ts  # 12 unit tests (Vitest)
│   ├── scene/
│   │   ├── QpuCanvas.tsx         # R3F Canvas, PMREM studio lighting, CameraRig & Bloom postprocessing
│   │   ├── QpuChip.tsx           # 3D dilution cryostat, coax looms, transmons, Bloch cages & I(i:j) arcs
│   │   ├── pbrTextures.ts        # Procedural canvas maps (brushed metal, PCB weave, silicon die)
│   │   └── qpuClock.ts           # Imperative zero-re-render pulse execution clock
│   └── ui/
│       ├── TopBar.tsx            # Workspace navigation, fault/compile ticker, clock & HDR controls
│       ├── CenterCorridor.tsx    # Viewport overlays, preset/DSL bar, camera switch, scrubber & ribbon
│       ├── RightTelemetryColumn.tsx # Fidelity summary, coupler risk rankings & ZNE/Stress/AWG trends
│       ├── BottomAnalyticsDock.tsx  # 5-card Bento telemetry strip (Metrics, M⁻¹, Subsystems, Error, Pads)
│       ├── CircuitDiffView.tsx   # 3-pane Transpiler Diff IDE, Gantt, 3× ZNE, Cross-Bench & KaTeX Proofs
│       ├── ChallengeView.tsx     # 6-mission Beat Agent Arena with SVG mapper, radar & star persistence
│       ├── CommandPalette.tsx    # Ctrl+K / ⌘K fuzzy command switcher
│       ├── GuideModal.tsx        # Architecture & verification reference overlay
│       ├── LlmModal.tsx          # BYOK LLM configuration modal (RAM-only credentials)
│       └── ErrorBoundary.tsx     # WebGL/Viewport fault containment boundary
├── index.html                    # Strict CSP, no-referrer policy & font loading
├── package.json
├── tailwind.config.js            # Tactical emerald-obsidian palette tokens
└── vite.config.ts                # Worker ES format & manualChunks (three, charts, katex)
```

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Run the physics, compiler & simulator unit tests (12/12 passing)
npm run test

# 3. Type-check strictly & build production static assets
npm run build

# 4. Launch the interactive development studio
npm run dev
```

Open `http://localhost:5173/` in any modern WebGL2-enabled desktop browser. Press **`Ctrl+K`** (or click **`⌘K`** in the top bar) to explore presets, hardware architectures, cryogenic camera presets, and workspaces.
