//! Read-only hzo-loop-v1 ABI. Either accessor initializes the instance once.
use fecim_hzo::{hzo_loop, trace_tsv};
use std::{fmt::Write, sync::LazyLock};

static OUTPUT: LazyLock<String> = LazyLock::new(|| {
    let samples = hzo_loop();
    // The fixed ASCII header and lowercase hex contain no other JSON escapes.
    let trace = trace_tsv(&samples)
        .replace('\t', "\\t")
        .replace('\n', "\\n");
    let mut json = format!(r#"{{"version":"hzo-loop-v1","trace":"{trace}","rows":["#);
    for (i, sample) in samples.iter().enumerate() {
        if i != 0 {
            json.push(',');
        }
        write!(
            json,
            r#"{{"e":"{}","p":"{}"}}"#,
            sample.field, sample.polarization
        )
        .unwrap();
    }
    json.push_str("]}");
    assert!(json.len() <= 128 * 1024);
    json
});

#[unsafe(no_mangle)]
pub extern "C" fn hzo_v1_ptr() -> *const u8 {
    OUTPUT.as_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn hzo_v1_len() -> usize {
    OUTPUT.len()
}
