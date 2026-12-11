# Qurier — Project Rules

## Product & Audience
- **Pitch**: "Can you deliver one qubit from Chennai to Delhi?" Users build a quantum repeater network on a 3D map of India.
- **Topics**: fibre loss, no-cloning theorem, entanglement & teleportation, entanglement swapping, memory decoherence, entanglement purification.
- **Audience**: First-year students with zero quantum background. Every screen must be understandable without prior knowledge; each level teaches one idea.

## Hard Rules
- Runs fully in the browser as a static Vite build (no backend, no API keys).
- Every number shown comes from the pure-TypeScript physics engine in `src/physics/`. The engine has zero React or Three.js imports and is fully unit-tested.
- Pair quality is stored internally as Werner parameter `w`; convert to fidelity `F` only for display and for purification.
- All physical constants live in `src/physics/constants.ts`. No magic numbers anywhere else.
- Never encode fidelity with colour alone: always pair it with a text label and line thickness or dash.
- Target 60 fps on a mid-range laptop:
  - Use instanced meshes for particles.
  - Run Monte Carlo simulations and parameter sweeps in a Web Worker.
  - Drive 3D and HUD animations imperatively in `useFrame` / `requestAnimationFrame` via refs, never through React state re-renders.
- Do NOT draw a country outline; use the stylised dot-grid constellation ground.

## Tech Stack
- Vite 5 + React 18 + TypeScript (`strict`, `noUnusedLocals`, `noUnusedParameters`)
- `three` ~0.169, `@react-three/fiber` ^8.17, `@react-three/drei` ^9.117, `@react-three/postprocessing` ^2.16 (stay on Fiber v8 for React 18)
- `zustand` ^4.5, `recharts` ^2.13, `katex` ^0.16, `tailwindcss` ^3.4, `vitest` ^2
- Define Tailwind theme colours as hex in `tailwind.config.js` (never `var(--x)`, which breaks Tailwind v3 opacity modifiers like `bg-panel/95`).
- Type Web Worker `self` with a small local interface, never `/// <reference lib="webworker">`.
