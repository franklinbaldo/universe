//! Simulated units, not electrical energy. Transfers conserve active energy.
#[derive(Clone, Debug, PartialEq)]
pub struct EnergyLedger {
    injected: f64,
    active: f64,
    consumed: [f64;4],
    market_volume: f64,
}
impl EnergyLedger {
    pub fn new(initial: f64) -> Option<Self> {
        if !initial.is_finite() || initial<0.0 { return None; }
        Some(Self { injected:initial, active:initial, consumed:[0.0;4], market_volume:0.0 })
    }
    pub fn inject(&mut self, amount:f64)->bool {
        if !amount.is_finite() || amount<0.0 || !(self.injected+amount).is_finite() {return false;}
        self.injected+=amount; self.active+=amount; true
    }
    // Categories: metabolic, learning, motor, sensory.
    pub fn consume(&mut self, category:usize, amount:f64)->bool {
        if category>=4 || !amount.is_finite() || amount<0.0 || amount>self.active {return false;}
        self.active-=amount; self.consumed[category]+=amount; true
    }
    pub fn record_transfer(&mut self, amount:f64)->bool {
        if !amount.is_finite() || amount<0.0 || amount>self.active || !(self.market_volume+amount).is_finite() {return false;}
        self.market_volume+=amount; true
    }
    pub fn active(&self)->f64 {self.active}
    pub fn consumed(&self)->f64 {self.consumed.iter().sum()}
    pub fn residual(&self)->f64 {self.injected-self.active-self.consumed()}
    pub fn market_volume(&self)->f64 {self.market_volume}
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn conservation_and_rejection() {
        let mut e=EnergyLedger::new(500.0).unwrap();
        assert!(e.inject(100.0));
        for (i,a) in [12.5,7.25,5.25,3.0].into_iter().enumerate(){assert!(e.consume(i,a));}
        assert!(e.record_transfer(18.0));
        assert_eq!(e.active(),572.0);
        assert_eq!(e.residual(),0.0);
        assert_eq!(e.market_volume(),18.0);
        let before=e.clone();
        assert!(!e.consume(1,573.0));
        assert!(!e.consume(4,1.0));
        assert!(!e.inject(f64::NAN));
        assert_eq!(e,before);
    }
}
