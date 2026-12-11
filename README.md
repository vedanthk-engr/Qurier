# QAgent Studio — Autonomous Quantum Circuit Compiler & 3D QPU

Built for **Quantum-Learn-A-Thon Track 08: Agentic AI in Quantum Computing**.

## Core Capabilities

1. **5-Stage Autonomous Compiler & Exact Simulator (`src/quantum/`, `src/agent/`)**:
   - **Algorithms**: `GHZ`, `Bell`, `Teleport`, `QFT`, `Grover`, `Cluster Mesh`, `Bernstein–Vazirani`, `W-State`, `Swap Test`, `[[3,1,3]] Bit-Flip QEC Syndrome`, `VQE Ansatz`, and live semicolon **Inline QASM-DSL**.
   - **Optimization & Verification**: Spanning-tree GHZ synthesis, noise-aware qubit placement, Dijkstra SWAP routing around faulted links, Clifford algebraic phase fusion (`S·S→Z`, `T·T→S`, `H·Z·H→X`, self-inverse cancellation), and exact noiseless unitary equivalence verification.
   - **Noise & Error Mitigation**: Full complex sparse density-matrix simulation ($\rho \in \mathbb{C}^{2^n \times 2^n}$), **Richardson Zero-Noise Extrapolation (ZNE `1× / 3× / 5× → 0×`)**, **Matrix-Inversion Readout Error Mitigation ($M^{-1}$)**, **4096-Shot Multinomial Sampling**, **Pairwise Quantum Mutual Information $I(P_i : P_j)$**, and **ASAP Nanosecond Pulse Scheduling**.
   - **Optional BYOK Live LLM**: Gemini 2.0 Flash / OpenAI GPT-4o-mini via strict timeout, `no-referrer`, and key stored strictly in RAM.

2. **Multi-Tier 3D Dilution Cryostat & QPU Digital Twin (`src/scene/`)**:
   - Multi-plate 4K / 100 mK / 50 mK / 10 mK dilution stack, 180° cutaway Mu-Metal shield, 12 vertical coaxial looms, braided copper straps with RuO₂ thermometry LEDs, oscillating pulse-tube coldhead, Twin TWPA spirals, Xmon transmons with live 3D Bloch sphere cages, animated laser sweep, and `I(i:j)` entanglement web arcs.
   - **Live 3D Fault Injection & Gate Playback**: Break any superconducting coupler bridge on click, scrub or execute gates step-by-step with live intermediate state snapshots and gate-by-gate Bloch tracking, or toggle camera views (`Iso`, `Top`, `Cryo`, `Macro`).

3. **Transpiler Diff IDE, Cross-Chip Benchmark & Beat Agent Arena (`src/ui/`)**:
   - **Circuit Diff & QASM IDE**: 3-pane workspace with pass delta table, click-to-inspect gate matrix/latency, ASAP nanosecond Gantt pulse scheduler, `3× ZNE Folded IR` viewer, Cross-Chip benchmarking across all 4 hardware architectures, and **OpenQASM 3.0 / Qiskit Python** download.
   - **6-Mission Beat Agent Arena**: Interactive SVG topology mapper with persistent `localStorage` stars, fault toggling, player compiler pass toggles, permutation SWAP solver, and 5-axis radar comparison.
   - **Quick Command Palette (`Ctrl+K`)** & WebGL/Viewport `ErrorBoundary`.

## Commands

```bash
npm install
npm run test     # run 12 pure-TS unit tests (simulator, M^-1, QEC, Mutual Info, CLI export, sanitizer)
npm run build    # strict TypeScript check + production Vite bundle
npm run dev      # start local dev server
```
