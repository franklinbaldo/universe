//! Provisional internal market. No cross-animal trades and no canonical claims.
use crate::{EnergyLedger, Machine, Topology};

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Credit { pub wins: f64, pub losses: f64 }
impl Default for Credit { fn default()->Self { Self { wins:1.0, losses:1.0 } } }
impl Credit {
    // Conservative posterior bound via Cantelli's inequality (not a credible quantile).
    pub fn lower(&self)->f64 {
        let n=self.wins+self.losses;
        let p=self.wins/n;
        (p-(9.0*p*(1.0-p)/(n+1.0)).sqrt()).max(0.0)
    }
    fn observe(&mut self, correct:bool) {
        if correct { self.wins+=1.0; } else { self.losses+=1.0; }
    }
}
#[derive(Clone, Debug, PartialEq)]
pub struct Animal {
    machines: Vec<Machine>,
    credit: Vec<Credit>,
    ledger: EnergyLedger,
    tick: u64,
    price: f64,
    exploration_period: u64,
    purchases: u64,
    last_choice: Option<usize>,
}
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct AnimalStep {
    pub prediction: f64, pub selected: Option<usize>, pub exploratory: bool,
    pub learning_cost: f64, pub communication_cost: f64,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AnimalError { InvalidInput, InsufficientEnergy }
impl Animal {
    // Machine zero is the local predictor; remaining machines are candidate sensors.
    // Price is a real communication expenditure, not a zero-sum transfer.
    pub fn new(topologies:&[Topology], energy:f64, price:f64, exploration_period:u64)->Option<Self> {
        if topologies.is_empty() || !price.is_finite() || price<=0.0 || exploration_period==0 {return None;}
        Some(Self { machines:topologies.iter().copied().map(Machine::new).collect(),
            credit:vec![Credit::default();topologies.len()-1],
            ledger:EnergyLedger::new(energy)?, tick:0, price, exploration_period,
            purchases:0,last_choice:None })
    }
    pub fn machines(&self)->&[Machine] { &self.machines }
    pub fn credit(&self)->&[Credit] { &self.credit }
    pub fn ledger(&self)->&EnergyLedger { &self.ledger }
    pub fn purchases(&self)->u64 { self.purchases }
    pub fn tick(&self)->u64 { self.tick }
    pub fn last_choice(&self)->Option<usize> { self.last_choice }
    // Inputs: each machine's own current observation and prior context. Candidate
    // sensors report a contemporaneous bit before the target is revealed. Only
    // purchased sensors receive credit. The caller must enforce temporal ordering.
    // A full tick is transactional, including credit and exploration schedule.
    pub fn step(&mut self, bits:&[bool], contexts:&[u8])->Result<AnimalStep,AnimalError> {
        if bits.len()!=self.machines.len() || contexts.len()!=bits.len() || contexts.iter().any(|&c|c>7) {return Err(AnimalError::InvalidInput);}
        let mut next=self.clone();
        let local=&self.machines[0];
        let c=&local.cells[contexts[0] as usize];
        let weight=(0.55+c.updates.min(20) as f64*0.013).min(0.82);
        let p=(weight*c.alpha/(c.alpha+c.beta)+(1.0-weight)*local.tape[local.head]).clamp(0.0001,0.9999);
        // Convert the local machine's effective Möbius frame to the external bit.
        let base=if local.topology==Topology::Mobius && local.twist {1.0-p} else {p};
        let baseline_loss=base*(1.0-base);
        let mut choice=None;
        let mut best=0.0;
        for (i,c) in self.credit.iter().enumerate() {
            let r=c.lower();
            // Expected Brier loss of predicting sensor bit with calibrated reliability r.
            // Unit exchange rate is 1 SEU per unit of expected Brier improvement.
            let gain=if r>0.5 {baseline_loss-r*(1.0-r)-self.price} else {0.0};
            if gain>best {best=gain;choice=Some(i);}
        }
        let exploratory=!self.credit.is_empty() && self.tick%self.exploration_period==0;
        if exploratory {choice=Some(((self.tick/self.exploration_period) as usize)%self.credit.len());}
        let mut prediction=base;
        let mut communication_cost=0.0;
        if let Some(i)=choice {
            if next.ledger.consume(3,self.price) {
                communication_cost=self.price;
                let c=self.credit[i];
                let r=c.wins/(c.wins+c.losses);
                prediction=if bits[i+1] {r} else {1.0-r};
                next.credit[i].observe(bits[i+1]==bits[0]);
                next.purchases+=1;
            } else {choice=None;}
        }
        let mut learning_cost=0.0;
        for (i,m) in next.machines.iter_mut().enumerate() {
            // Local learning remains independent of the market; purchased information
            // changes the externally reported prediction, not the tape update.
            learning_cost+=m.step(bits[i],contexts[i],None).learning_cost;
        }
        if !next.ledger.consume(1,learning_cost) {return Err(AnimalError::InsufficientEnergy);}
        next.tick+=1;
        next.last_choice=choice.map(|i|i+1);
        *self=next;
        Ok(AnimalStep {prediction,selected:self.last_choice,exploratory:exploratory&&choice.is_some(),learning_cost,communication_cost})
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn empty_and_invalid_inputs() {
        assert!(Animal::new(&[],100.0,0.01,8).is_none());
        let mut a=Animal::new(&[Topology::Linear],100.0,0.01,8).unwrap();
        let before=a.clone();
        assert_eq!(a.step(&[],&[]),Err(AnimalError::InvalidInput));
        assert_eq!(a,before);
    }
    #[test] fn atomic_energy_failure() {
        let mut a=Animal::new(&[Topology::Linear,Topology::Mobius],0.001,0.01,8).unwrap();
        let before=a.clone();
        assert_eq!(a.step(&[true,true],&[0,0]),Err(AnimalError::InsufficientEnergy));
        assert_eq!(a,before);
    }
    #[test] fn exploration_and_conservation() {
        let mut a=Animal::new(&[Topology::Linear,Topology::Circular],100.0,0.01,4).unwrap();
        assert!(a.step(&[true,true],&[0,0]).unwrap().exploratory);
        assert_eq!(a.purchases(),1);
        assert!(a.ledger().residual().abs()<1e-10);
        assert_eq!(a.machines()[0].ticks,1);
        assert_eq!(a.machines()[1].ticks,1);
    }
    #[test] fn noisy_sensor_abstains_between_probes() {
        let mut a=Animal::new(&[Topology::Circular,Topology::Linear],100.0,0.01,4).unwrap();
        for t in 0..128 {
            // Probe outcomes alternate, so reliability stays near 1/2.
            let target=t%2==0;
            let sensor=if (t/4)%2==0 {target} else {!target};
            let step=a.step(&[target,sensor],&[0,0]).unwrap();
            assert_eq!(step.selected.is_some(),t%4==0);
        }
        assert_eq!(a.purchases(),32);
    }
    #[test] fn reliable_sensor_can_earn_non_probe_purchase() {
        let mut a=Animal::new(&[Topology::Circular,Topology::Linear],100.0,0.01,4).unwrap();
        let mut exploited=false;
        for t in 0..128 {
            let bit=t%2==0;
            let step=a.step(&[bit,bit],&[0,0]).unwrap();
            exploited|=step.selected.is_some()&&!step.exploratory;
        }
        assert!(exploited);
        assert!(a.ledger().residual().abs()<1e-9);
    }
}
