use universe_core::{Machine, Topology};
use wasm_bindgen::prelude::*;
#[wasm_bindgen]
pub struct BrowserMachine { inner: Machine }
#[wasm_bindgen]
impl BrowserMachine {
    #[wasm_bindgen(constructor)]
    pub fn new(topology: u8) -> Result<BrowserMachine, JsError> {
        let topology = match topology {
            0 => Topology::Linear, 1 => Topology::Circular, 2 => Topology::Mobius,
            _ => return Err(JsError::new("Invalid topology"))
        };
        Ok(Self { inner: Machine::new(topology) })
    }
    pub fn step(&mut self, bit: bool, context: u8) -> f64 {
        self.inner.step(bit, context, None).prediction
    }
    pub fn head(&self) -> usize { self.inner.head }
    pub fn twist(&self) -> bool { self.inner.twist }
    pub fn quality(&self) -> f64 { self.inner.quality }
    pub fn tape(&self) -> Vec<f64> { self.inner.tape.to_vec() }
}
