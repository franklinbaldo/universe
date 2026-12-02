# Rust migration vertical slice

Provisional implementation of the public TypeScript baseline's tape/context update, with fixed neutral initialization. It is not a port of private papers code. Single-observation Beta KL (before evidence decay) and an aggregate simulated energy ledger are implemented. The browser demo starts with 100 SEU and rejects unaffordable steps without mutating machine state. Full snapshots, animal graph, Babylon renderer, and complete frontend migration are not implemented. The generated static shell and a small JS browser bridge run one machine in a WASM worker.

From repository root:

```sh
cargo test --manifest-path rust/Cargo.toml
cargo run --manifest-path rust/Cargo.toml -p universe-site -- dist-rust
wasm-pack build rust/universe-web --target web --out-dir "$(pwd)/dist-rust/pkg"
python3 -m http.server 8080 --directory dist-rust
```

Open http://localhost:8080. Requires Rust, wasm-pack, and wasm32 target. No server-side simulation. Existing TypeScript application remains unchanged. No claim of native/WASM or canonical parity until pinned differential fixtures are executed.

## Provisional multi-machine animal

`universe_core::animal::Animal` and `BrowserAnimal` share a budget across a local predictor and candidate sensor machines. Purchased reports update a Beta reliability posterior; a conservative Cantelli lower bound gates non-exploratory purchases by estimated Brier improvement minus price. Round-robin probes preserve exploration. Communication price is consumed as sensory cost, not an organ-to-organ balance transfer. No inter-animal exchange. All machines still learn independently each tick; this prototype does not yet save their learning costs through selective activation. The API assumes causal inputs supplied by the caller; no physical sensor timing enforcement yet. No claim of calibrated utility, canonical policy, or measured benefit. BrowserAnimal is exported but the existing single-machine page is unchanged. Added tests cover invalid inputs, atomic budget failure, conservation, abstention and informative sensors. Tests not executed here.

## Rust-only application path

The static generator now emits a minimal WASM bootstrap. DOM interaction, simulation state, event callbacks and display formatting are in Rust via web-sys. The old hand-written worker has been removed from this demo; this single-machine interactive path runs on the browser main thread and is not appropriate for large populations yet. A Rust WASM worker and GPU renderer are future layers. The TypeScript application remains a separate legacy control, not a dependency of this build. No new physics or scientific policy introduced here. Canonical readiness remains false.
