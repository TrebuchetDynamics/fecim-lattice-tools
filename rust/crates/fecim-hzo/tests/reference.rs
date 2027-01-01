use std::process::Command;

const REFERENCE: &str = include_str!("../../../../validation/rusthzo/testdata/hzo-loop-v1.tsv");

// Compare the serialized channels, not floating-point equality (not even for zero).
fn compare(actual: &str) -> Result<(), String> {
    fn rows(text: &str) -> impl Iterator<Item = &str> {
        text.strip_suffix('\n')
            .expect("missing final LF")
            .split('\n')
    }
    let mut got = rows(actual);
    let mut want = rows(REFERENCE);
    assert_eq!(got.next(), want.next(), "header");
    let mut first = None;
    let mut count = 0;
    for (i, row) in want.enumerate() {
        let (e, p) = got
            .next()
            .expect("missing row")
            .split_once('\t')
            .expect("missing tab");
        let (expected_e, expected_p) = row.split_once('\t').unwrap();
        for (channel, expected, value) in [("E_V_m", expected_e, e), ("P_C_m2", expected_p, p)] {
            if value != expected {
                count += 1;
                first.get_or_insert_with(|| {
                    format!("sample {i} {channel}: expected {expected}, got {value}")
                });
            }
        }
    }
    assert!(got.next().is_none(), "extra row");
    match first {
        Some(diff) => Err(format!("{diff}; differing channels: {count}")),
        None => Ok(()),
    }
}

#[test]
fn binary_matches_go() -> Result<(), String> {
    let output = Command::new(env!("CARGO_BIN_EXE_hzo-loop"))
        .output()
        .unwrap();
    assert!(output.status.success(), "{output:?}");
    compare(std::str::from_utf8(&output.stdout).unwrap())
}

#[test]
fn reports_first_bit_difference_and_counts_both_channels() {
    let changed = REFERENCE.replacen(
        "c1ac9c3800000000\tbfd31bc48eaba6d8",
        "c1ac9c3800000001\tbfd31bc48eaba6d9",
        1,
    );
    assert_eq!(
        compare(&changed).unwrap_err(),
        "sample 0 E_V_m: expected c1ac9c3800000000, got c1ac9c3800000001; differing channels: 2"
    );
}

#[test]
fn saturated_sweep_reverses_once_and_resets() {
    let samples = fecim_hzo::hzo_loop();
    assert_eq!(samples.len(), 401);
    for (i, sample) in samples.iter().enumerate() {
        assert_eq!(sample.field, -2.4e8 + i.min(400 - i) as f64 * 2.4e6);
        assert!(sample.polarization.is_finite());
    }
    assert!(samples[0].polarization < -0.29);
    assert!(samples[200].polarization > 0.28);
    assert!(samples[400].polarization < -0.28);
    assert!(samples[100].polarization < 0.0 && samples[300].polarization > 0.0);
    assert_eq!(
        samples.map(|s| s.bits()),
        fecim_hzo::hzo_loop().map(|s| s.bits())
    );
}

#[test]
fn signed_zero_and_si_text() {
    let sample = fecim_hzo::Sample {
        field: -0.0,
        polarization: 0.25,
    };
    assert_eq!(sample.bits(), [1 << 63, 0x3fd0000000000000]);
    assert_eq!(sample.to_string(), "E = -0 V/m, P = 0.25 C/m²");
}

#[test]
fn module_one_golden_rms() {
    // TestGoldenHysteresisLoopData uses this older 401-point golden, not the TSV.
    const GOLDEN: &str = include_str!(
        "../../../../module1-hysteresis/pkg/ferroelectric/testdata/golden_loop_default_hzo.json"
    );
    let samples = fecim_hzo::hzo_loop();
    let rms = |key: &str, channel: fn(&fecim_hzo::Sample) -> f64| {
        let (_, array) = GOLDEN.split_once(key).unwrap();
        let (values, _) = array.split_once(']').unwrap();
        let expected: Vec<f64> = values
            .split(',')
            .map(|s| s.trim().parse().unwrap())
            .collect();
        assert_eq!(expected.len(), samples.len());
        let sum = samples
            .iter()
            .map(channel)
            .zip(expected)
            .map(|(a, b)| (a - b) * (a - b))
            .sum::<f64>();
        (sum / samples.len() as f64).sqrt()
    };
    let e = rms("\"E\": [", |s| s.field);
    let p = rms("\"P\": [", |s| s.polarization);
    assert!(e <= 0.02 * 2.4e8, "E RMS {e} V/m");
    assert!(p <= 0.02 * 0.3, "P RMS {p} C/m²");
}
