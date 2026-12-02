use universe_core::{EnergyLedger, Machine, Topology};
use wasm_bindgen::prelude::*;
#[wasm_bindgen]
pub struct BrowserMachine { inner: Machine, ledger: EnergyLedger, last_kl: f64 }
#[wasm_bindgen]
impl BrowserMachine {
    #[wasm_bindgen(constructor)]
    pub fn new(topology: u8) -> Result<BrowserMachine, JsError> {
        let topology = match topology {
            0 => Topology::Linear, 1 => Topology::Circular, 2 => Topology::Mobius,
            _ => return Err(JsError::new("Invalid topology"))
        };
        Ok(Self { inner: Machine::new(topology), ledger: EnergyLedger::new(100.0).unwrap(), last_kl: 0.0 })
    }
    pub fn step(&mut self, bit: bool, context: u8) -> Result<f64, JsError> {
        let mut candidate = self.inner.clone();
        let step = candidate.step(bit, context, None);
        if !self.ledger.consume(1, step.learning_cost) { return Err(JsError::new("Insufficient simulated energy")); }
        self.inner = candidate;
        self.last_kl = step.kl_bits;
        Ok(step.prediction)
    }
    pub fn energy(&self) -> f64 { self.ledger.active() }
    pub fn energy_residual(&self) -> f64 { self.ledger.residual() }
    pub fn kl_bits(&self) -> f64 { self.last_kl }
    pub fn cumulative_learning_cost(&self) -> f64 { self.inner.cumulative_learning_cost }
    pub fn head(&self) -> usize { self.inner.head }
    pub fn twist(&self) -> bool { self.inner.twist }
    pub fn quality(&self) -> f64 { self.inner.quality }
    pub fn tape(&self) -> Vec<f64> { self.inner.tape.to_vec() }
}
