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

#[wasm_bindgen]
pub struct BrowserAnimal { inner: universe_core::animal::Animal }
#[wasm_bindgen]
impl BrowserAnimal {
    #[wasm_bindgen(constructor)]
    pub fn new(energy:f64, price:f64, exploration_period:u32)->Result<BrowserAnimal,JsError> {
        let inner=universe_core::animal::Animal::new(&[Topology::Circular,Topology::Linear,Topology::Mobius],energy,price,u64::from(exploration_period))
            .ok_or_else(||JsError::new("Invalid animal configuration"))?;
        Ok(Self{inner})
    }
    pub fn step(&mut self,bits:Vec<u8>,contexts:Vec<u8>)->Result<f64,JsError>{
        if bits.iter().any(|&b|b>1){return Err(JsError::new("Expected binary observations"));}
        let observations:Vec<bool>=bits.into_iter().map(|b|b==1).collect();
        self.inner.step(&observations,&contexts).map(|s|s.prediction).map_err(|e|JsError::new(&format!("{e:?}")))
    }
    pub fn energy(&self)->f64{self.inner.ledger().active()}
    pub fn residual(&self)->f64{self.inner.ledger().residual()}
    pub fn purchases(&self)->f64{self.inner.purchases() as f64}
    pub fn selected(&self)->i32{self.inner.last_choice().map(|i|i as i32).unwrap_or(-1)}
}

#[cfg(target_arch = "wasm32")]
mod ui;
