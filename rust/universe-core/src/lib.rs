//! Provisional Rust reference, not a certified papers implementation.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Topology { Linear, Circular, Mobius }
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Cell { pub alpha: f64, pub beta: f64, pub updates: u64 }
#[derive(Clone, Debug, PartialEq)]
pub struct Machine {
    pub topology: Topology,
    pub tape: [f64; 16],
    pub cells: [Cell; 8],
    pub head: usize,
    pub direction: i32,
    pub twist: bool,
    pub quality: f64,
    pub ticks: u64,
}
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Step { pub prediction: f64, pub surprise: f64, pub observed: bool }
impl Machine {
    pub fn new(topology: Topology) -> Self {
        Self { topology, tape: [0.5; 16], cells: [Cell { alpha: 1.0, beta: 1.0, updates: 0 }; 8],
            head: 0, direction: 1, twist: false, quality: 0.75, ticks: 0 }
    }
    pub fn step(&mut self, bit: bool, context: u8, coupled: Option<bool>) -> Step {
        let idx = match coupled { Some(b) => ((context << 1) | u8::from(b)) & 7, None => context & 7 } as usize;
        let observed = bit ^ (self.topology == Topology::Mobius && self.twist);
        let cell = &mut self.cells[idx];
        let prior = self.tape[self.head];
        let weight = (0.55 + cell.updates.min(20) as f64 * 0.013).min(0.82);
        let prediction = (weight * cell.alpha / (cell.alpha + cell.beta) + (1.0-weight)*prior).clamp(0.0001, 0.9999);
        let surprise = -(if observed { prediction } else { 1.0-prediction }).log2();
        if observed { cell.alpha += 1.0; } else { cell.beta += 1.0; }
        if cell.alpha + cell.beta > 120.0 { cell.alpha *= 0.94; cell.beta *= 0.94; }
        cell.updates += 1;
        self.tape[self.head] = prior * 0.72 + cell.alpha / (cell.alpha + cell.beta) * 0.28;
        let next = self.head as i32 + if observed { self.direction } else { -self.direction };
        match self.topology {
            Topology::Linear => {
                if next >= 16 { self.head = 15; self.direction = -1; }
                else if next < 0 { self.head = 0; self.direction = 1; }
                else { self.head = next as usize; }
            }
            Topology::Circular | Topology::Mobius => {
                if self.topology == Topology::Mobius && !(0..16).contains(&next) { self.twist = !self.twist; }
                self.head = next.rem_euclid(16) as usize;
            }
        }
        let error = u8::from(observed) as f64 - prediction;
        self.quality = self.quality * 0.92 + (1.0-error*error)*0.08;
        self.ticks += 1;
        Step { prediction, surprise, observed }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn posterior_and_prediction() {
        let mut m = Machine::new(Topology::Circular);
        assert_eq!(m.step(true, 0, None).prediction, 0.5);
        assert_eq!(m.cells[0].alpha, 2.0);
        m.step(false, 0, None);
        assert_eq!(m.cells[0].beta, 2.0);
        assert_eq!(m.head, 0);
    }
    #[test] fn mobius_seam() {
        let mut m = Machine::new(Topology::Mobius);
        m.head = 15;
        m.step(true, 0, None);
        assert_eq!(m.head, 0);
        assert!(m.twist);
        assert!(!m.step(true, 0, None).observed);
        assert_eq!(m.head, 15);
        assert!(!m.twist);
    }
    #[test] fn replay_and_bounded_evidence() {
        let mut a = Machine::new(Topology::Linear);
        for i in 0..256 { a.step(i%3==0, 0, None); }
        let mut b = a.clone();
        for i in 0..512 {
            assert_eq!(a.step(i%2==0, 0, None), b.step(i%2==0, 0, None));
        }
        assert_eq!(a,b);
        assert!(a.cells[0].alpha+a.cells[0].beta <= 120.0);
    }
    #[test] fn coupling_selects_context() {
        let mut m = Machine::new(Topology::Circular);
        m.step(true, 3, Some(true));
        assert_eq!(m.cells[7].updates, 1);
        assert_eq!(m.cells[3].updates, 0);
    }
}
