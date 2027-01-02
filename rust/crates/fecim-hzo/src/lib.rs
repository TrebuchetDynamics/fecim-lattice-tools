//! Fixed, quasi-static DefaultHZO Preisach loop (simulation only).

mod math;
use math::{exp, tanh};
use std::fmt;

// Active DefaultHZO parameters (shared/physics/material_presets.go).
const EC: f64 = 1.2e8; // V/m
const PS: f64 = 0.30; // C/m²
const PR: f64 = 0.245; // C/m²
const EPSILON_LF: f64 = 38.0;
const PS_REV: f64 = 8.854e-12 * (EPSILON_LF - 1.0) * EC;
const PS_IRREV: f64 = PS - PS_REV;
const SATURATION: f64 = 5.0 * EC;
const E_MAX: f64 = 2.0 * EC;

#[derive(Clone, Copy, Debug)]
pub struct Sample {
    /// Electric field in V/m.
    pub field: f64,
    /// Polarization in C/m².
    pub polarization: f64,
}

impl Sample {
    /// hzo-loop-v1 channel order, including the sign of zero.
    pub fn bits(self) -> [u64; 2] {
        [self.field.to_bits(), self.polarization.to_bits()]
    }
}

impl fmt::Display for Sample {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "E = {} V/m, P = {} C/m²", self.field, self.polarization)
    }
}

struct PreisachStack {
    delta: f64,
    turns: Vec<f64>, // alternating minima and maxima, starting at negative saturation
    last: f64,
    rising: bool,
}

impl PreisachStack {
    fn new(delta: f64) -> Self {
        Self {
            delta,
            turns: vec![-SATURATION],
            last: -SATURATION,
            rising: true,
        }
    }

    fn everett(&self, alpha: f64, beta: f64) -> f64 {
        let asc = 1.0 + tanh((alpha - EC) / self.delta);
        let desc = 1.0 - tanh((beta + EC) / self.delta);
        asc * desc * PS_IRREV * 0.25
    }

    fn update(&mut self, field: f64) -> f64 {
        if field != self.last {
            let rising = field > self.last;
            if rising != self.rising {
                self.turns.push(self.last);
                self.rising = rising;
            }
            // Wipe out a pair when the excursion reaches its previous extremum.
            while self.turns.len() >= 2 {
                let i = self.turns.len() - 2;
                if (rising && field < self.turns[i]) || (!rising && field > self.turns[i]) {
                    break;
                }
                self.turns.truncate(i);
            }
            self.last = field;
        }

        // Each segment ends at the next reversal or at the applied field.
        let mut sum = 0.0;
        let mut compensation = 0.0;
        for (i, &start) in self.turns.iter().enumerate() {
            let end = self.turns.get(i + 1).copied().unwrap_or(field);
            let term = if i % 2 == 0 {
                self.everett(end, start)
            } else {
                -self.everett(start, end)
            };
            let y = term - compensation;
            let t = sum + y;
            compensation = (t - sum) - y;
            sum = t;
        }
        -self.everett(SATURATION, -SATURATION) + 2.0 * sum
    }
}

fn tune_delta() -> f64 {
    // For DefaultHZO the initial Go bounds already bracket Pr/Ps_irrev.
    let target = PR / PS_IRREV;
    let (mut lo, mut hi) = (EC * 0.05, EC * 2.0);
    for _ in 0..32 {
        let mid = 0.5 * (lo + hi);
        let mut stack = PreisachStack::new(mid);
        stack.update(SATURATION);
        if stack.update(0.0) / PS_IRREV > target {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    0.5 * (lo + hi)
}

// Quasi-static NLS Relax: dt = 1 s, tau0 = 100 ps, Ea = 10 Ec.
fn relax(current: f64, target: f64, field: f64) -> f64 {
    let tau = if field.abs() < 1e-9 {
        1e15
    } else {
        1e-10 * exp(10.0 * EC / field.abs())
    };
    if tau < 1e-6 {
        return target;
    }
    target + (current - target) * exp(-1.0 / tau)
}

/// Fresh GetHysteresisLoop(2*Ec, 100), with one sample at the positive turn.
pub fn hzo_loop() -> [Sample; 401] {
    let mut stack = PreisachStack::new(tune_delta());
    let mut equilibrium = |field| stack.update(field) + PS_REV * tanh(field / EC);
    let mut previous = equilibrium(-E_MAX);
    std::array::from_fn(|i| {
        let field = if i <= 200 {
            -E_MAX + 2.0 * E_MAX * i as f64 / 200.0
        } else {
            E_MAX - 2.0 * E_MAX * (i - 200) as f64 / 200.0
        };
        let target = equilibrium(field);
        let polarization = relax(previous, target, field);
        // Go locks dynamic history for this loop: start from the previous
        // stack + reversible polarization, not the previous relaxed output.
        previous = target;
        Sample {
            field,
            polarization,
        }
    })
}

/// Exact hzo-loop-v1 ASCII trace shared by the native and WASM outputs.
pub fn trace_tsv(samples: &[Sample; 401]) -> String {
    use std::fmt::Write;
    let mut trace = String::from("E_V_m\tP_C_m2\n");
    for sample in samples {
        let [e, p] = sample.bits();
        writeln!(trace, "{e:016x}\t{p:016x}").unwrap();
    }
    trace
}
