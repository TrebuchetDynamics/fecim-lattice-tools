use fecim_hzo::{hzo_loop, trace_tsv};
use std::io::{self, Write};

fn main() -> io::Result<()> {
    io::stdout()
        .lock()
        .write_all(trace_tsv(&hzo_loop()).as_bytes())
}
