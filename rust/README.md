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
