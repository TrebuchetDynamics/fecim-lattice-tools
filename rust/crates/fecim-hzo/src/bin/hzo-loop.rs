use std::io::{self, Write};

fn main() -> io::Result<()> {
    let mut out = io::BufWriter::new(io::stdout().lock());
    writeln!(out, "E_V_m\tP_C_m2")?;
    for sample in fecim_hzo::hzo_loop() {
        let [e, p] = sample.bits();
        writeln!(out, "{e:016x}\t{p:016x}")?;
    }
    out.flush()
}
