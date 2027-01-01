# FeCIM Physics Validation Report

> **Note:** This file was previously located at `docs/PHYSICS_VALIDATION_REPORT.md`. It has moved to `docs/research/physics-validation.md`.

**Date:** 2026-02-07  
**Validator:** FeCIM Physics Validator (Subagent)  
**Scope:** Landau-Khalatnikov and Preisach model implementations  
**Status:** Historical simulation checks (2026-02-07). Device validation for α-In₂Se₃: **not assessed**. See [L09 validation limitations](#l09-validation-limitations).

---

## Executive Summary

The 2026-02-07 review compared the **Landau-Khalatnikov (L-K)** and **Preisach** implementations with equations and numerical references. Its findings, snippets and PASS listings below describe that review, not current coverage of every preset. They do not verify device parameters, channel currents or inference accuracy. In particular, the [α-In₂Se₃ preset](#preset-inputs) has an area discrepancy and an unresolved β convention.

### Key Findings (historical review)

| Aspect | Status | Notes |
|--------|--------|-------|
| Landau-Khalatnikov Dynamics | ✅ Correct | Proper Landau free energy + depolarization field |
| Preisach Hysteresis Model | ✅ Correct | Classical wipe-out + Everett function implementation |
| Units & Constants | SI conventions reviewed | Not a check of every YAML value against its comment; see [area](#preset-inputs) |
| Numerical Stability | ✅ Robust | RK4 + implicit fallback for stiff regimes |
| Temperature Scaling | ✅ Physical | Curie-Weiss law for α(T), proper Tc behavior |
| Test Coverage | ✅ Good | Regression tests, property tests, fuzz tests |

---

## 1. Landau-Khalatnikov Implementation

### Location
- `shared/physics/landau.go`

### Governing Equation (Verified)

The implementation correctly uses the first-order Landau-Khalatnikov equation:

```
ρ_eff × dP/dt = E_eff - dG/dP + noise
```

Where:
- `ρ_eff` = effective viscosity (includes series resistance if enabled)
- `E_eff = E_applied - E_dep` = effective field including depolarization
- `E_dep = K_dep × P` = depolarization field
- `dG/dP = 2αP + 4βP³ + 6γP⁵` = Landau free energy gradient

**Code verification (landau.go:233-248):**
```go
func (s *LKSolver) dPdT(t, P, E_applied, noise, rhoEff float64) float64 {
    E_depolarization := s.K_dep * P
    E_eff := E_applied - E_depolarization
    P2 := P * P
    P3 := P2 * P
    P5 := P3 * P2
    dG_dP := (2 * s.Alpha * P) + (4 * s.Beta * P3) + (6 * s.Gamma * P5)
    return (E_eff + noise - dG_dP) / rhoEff
}
```

### Literature Validation

| Parameter | Implementation | Literature Reference | Status |
|-----------|---------------|---------------------|--------|
| Landau polynomial | 2αP + 4βP³ + 6γP⁵ | Devonshire (1949), first-order expansion | ✅ |
| L-K dynamics | ρ×dP/dt = driving force | Khalatnikov (1950) | ✅ |
| Depolarization | E_dep = K_dep × P | Standard electrostatic treatment | ✅ |
| Curie-Weiss α(T) | (T-Tc)/(2ε₀C) | Landau theory standard | ✅ |
| Electrostriction | α(T,σ) - 2Q₁₂σ | Park et al., J. Appl. Phys. 2015 | ✅ |
| Effective viscosity | ρ + R×A/d | Chatterjee et al., UC Berkeley 2018 | ✅ |

### Numerical Method

The solver uses **RK4 with adaptive fallback to implicit stepping** for stiff regimes:
- RK4 for standard conditions (accurate, efficient)
- Implicit Newton step when stiffness threshold exceeded
- Rate clamping to prevent overflow (|dP/dt| ≤ 10¹²)
- State clamping within 1.2×PMax bounds

### Test Results

```
TestLKSolver_dPdT_Equation                    PASS
TestLKSolver_effectiveRho                     PASS
TestLKSolver_SwitchesUnderStrongField         PASS
TestLKSolver_TableDriven_Properties           PASS
TestFuzz_LKStep_NoNaNsAndBounds               PASS
TestPhysicsRegressionCurves/lk_loop_default   PASS (RMS=0, Max=0)
```

### Performance
- **69.92 ns/op** per solver step
- **0 allocations** per step (stack-only)

---

## 2. Preisach Hysteresis Model Implementation

### Locations
- `shared/physics/preisach.go` - Core Preisach stack
- `module1-hysteresis/pkg/ferroelectric/preisach.go` - Extended model with tanh Everett

### Core Algorithm (Verified)

The implementation correctly uses the **classical Preisach model** with:
1. **Turning point stack** to track field history
2. **Wipe-out property** - new extremes erase nested loops
3. **Everett function** for polarization computation

**Wipe-out implementation (preisach.go:59-77):**
```go
if direction == 1 { // Ascending
    for len(ps.Stack) >= 2 {
        maxPoint := ps.Stack[len(ps.Stack)-2]
        if maxPoint.Type == 1 && E >= maxPoint.E {
            ps.Stack = ps.Stack[:len(ps.Stack)-2]  // Pop nested loop
        } else {
            break
        }
    }
}
```

### Everett Function (Tanh Model)

The implementation uses a **tanh-based Everett function** for smooth hysteresis loops:

```go
func (t *TanhEverett) Calculate(alpha, beta float64) float64 {
    valAlpha := math.Tanh((alpha - t.Ec) / t.Delta)
    valBeta := math.Tanh((beta + t.Ec) / t.Delta)
    val := (valAlpha - valBeta) * 0.5 * t.Ps
    // Clamp to physical range
    if val < 0 { return 0 }
    if val > t.Ps { return t.Ps }
    return val
}
```

### Literature Validation

| Feature | Implementation | Literature Reference | Status |
|---------|---------------|---------------------|--------|
| Hysteron representation | (α,β) threshold pairs | Preisach (1935), Mayergoyz (1986) | ✅ |
| Wipe-out property | Stack-based removal | Mayergoyz (1991) | ✅ |
| Everett function | Integral over density | Everett (1955) | ✅ |
| Minor loops | Automatic via stack | Classical Preisach | ✅ |
| Reversible component | tanh(E/Ec) relaxation | Standard dielectric treatment | ✅ |

### Δ (Delta) Tuning

The Delta parameter is **auto-tuned** to match material Pr/Ps ratio:
- Binary search to find Delta that reproduces target Pr at E=0
- Ensures loop shape matches material specifications

### Test Results

```
TestFuzz_PreisachUpdate_NoNaNsAndStackSanity  PASS
TestHysteresisLoopExists                       PASS
TestHysteresisAsymmetry                        PASS
TestCoerciveFieldSwitching                     PASS
TestPhysicsRegressionCurves/preisach_loop     PASS (RMS=0, Max=0)
```

---

## 3. Units and Constants Verification

### SI Units (typical values, not preset validation)

| Quantity | Unit | Code Variable | Typical Value |
|----------|------|---------------|---------------|
| Polarization P | C/m² | `.P`, `.Pr`, `.Ps` | 0.25-0.50 |
| Electric Field E | V/m | `.Ec`, `E_applied` | 1.0-1.2 × 10⁸ |
| Viscosity ρ | Ω·m | `.Rho` | 0.05 |
| Landau β | J·m⁵/C⁴ | `.Beta` | -2.16 × 10⁸ |
| Landau γ | J·m⁹/C⁶ | `.Gamma` | 1.65 × 10¹⁰ |
| Depolarization K_dep | V·m/C | `.K_dep` | 2.5 × 10⁸ |
| Temperature | K | `.Temperature` | 300 |
| Curie constant C | K | `.CurieConst` | 1.5 × 10⁵ |
| Electrostriction Q₁₂ | m⁴/C² | `.Q12` | -0.026 |
| Stress | Pa | `.Stress` | 1.0 × 10⁹ |

### Physical Constants (Verified)

| Constant | Code Value | Standard Value | Status |
|----------|------------|----------------|--------|
| ε₀ (vacuum permittivity) | 8.854e-12 F/m | 8.8541878e-12 F/m | ✅ |
| kB (Boltzmann) | 1.380649e-23 J/K | 1.380649e-23 J/K | ✅ (exact) |
| kB in eV/K | 8.617e-5 eV/K | 8.617333e-5 eV/K | ✅ |

---

## 4. Material Parameters Validation

### Default HZO (Si-doped)

| Parameter | Code Value | Literature Range | Reference | Status |
|-----------|------------|------------------|-----------|--------|
| Pr | 25 µC/cm² | 20-35 µC/cm² | Park 2015 | ✅ |
| Ps | 30 µC/cm² | 25-40 µC/cm² | Park 2015 | ✅ |
| Ec | 1.2 MV/cm | 0.8-1.5 MV/cm | Park 2015 | ✅ |
| Curie Temp | 723 K | 700-800 K | Literature | ✅ |
| Endurance | 10¹⁰ cycles | 10⁹-10¹¹ | Verified | ✅ |

### Literature Superlattice (Cheema 2020)

| Parameter | Code Value | Literature | Status |
|-----------|------------|------------|--------|
| Pr | 45 µC/cm² | 45 µC/cm² | ✅ Matches |
| Ec | 0.8 MV/cm | 0.6-1.0 MV/cm | ✅ |

---

## 5. Physics Tests Summary

### Reported passes on 2026-02-07

This historical list does not distinguish omitted materials or skipped subtests. A parent PASS can include both; see [how to interpret the material check](#reading-the-test-results).

```
=== Shared Physics Tests ===
TestFuzz_LKStep_NoNaNsAndBounds                          PASS
TestFuzz_PreisachUpdate_NoNaNsAndStackSanity             PASS
TestLKSolver_dPdT_Equation                               PASS
TestLKSolver_effectiveRho                                PASS
TestLKSolver_SetState_Clamp                              PASS
TestLKSolver_SwitchesUnderStrongField                    PASS
TestLKSolver_TableDriven_Properties                      PASS
  - Bounds/finite test                                   PASS
  - Monotonic switching test                             PASS
  - Odd symmetry test                                    PASS
  - Energy/work sanity test                              PASS

=== Module 1 Hysteresis Tests ===
TestHysteresisLoopExists                                 PASS
TestHysteresisAsymmetry                                  PASS
TestCoerciveFieldSwitching                               PASS
TestDiscreteStatesCount                                  PASS
TestMaterialParameters                                   PASS
TestCoerciveFieldTemperatureDependence                   PASS
TestPolarizationTemperatureDependence                    PASS
TestSwitchingTimeTemperatureDependence                   PASS
TestRetentionVsTemperature                               PASS
TestEnduranceAtCycles                                    PASS
TestCurieTemperatureBehavior                             PASS

=== Regression Tests ===
TestPhysicsRegressionCurves/preisach_loop_default_hzo    PASS (RMS=0)
TestPhysicsRegressionCurves/lk_loop_default              PASS (RMS=0)
TestGoldenHysteresisLoopData                             PASS
TestGoldenTemperatureSweepData                           PASS
```

---

## 6. Minor Issues & Recommendations

### Scope of the original finding

The review reported no discrepancies in the checks it listed. That finding does not resolve the [β and area questions](#preset-inputs) or establish agreement with measured α-In₂Se₃ devices.

### Acknowledged Simplifications (Documented in PHYSICS_REALISM_AUDIT.md)

| Simplification | Impact | Documented? |
|----------------|--------|-------------|
| Quasi-static Preisach (no rate dependence) | Captures memory, not frequency effects | ✅ Yes |
| 1D Landau (single domain) | No spatial effects | ✅ Yes |
| Empirical NLS time constants | Uncalibrated to specific materials | ✅ Yes |
| Linear stress scaling | Qualitative only | ✅ Yes |

### Recommendations for Future Work

1. **FORC Calibration**: Replace tanh Everett with experimentally-derived Preisach distribution from First-Order Reversal Curves
2. **KAI Dynamics in Real-Time**: The switching time τ~10ns is defined but not used in real-time visualization (acceptable for quasi-static approximation at ~60 FPS)
3. **Multi-domain Phase Field**: For higher fidelity, consider coupling multiple LK domains

---

## 7. Benchmark Results Against Known Values

### Hysteresis Loop Shape

The golden regression tests verify P-E loop characteristics:
- **Loop closure**: Verified (returns to starting point)
- **Remanent polarization**: Matches material Pr at E=0
- **Saturation behavior**: Approaches Ps at high fields
- **Coercive field crossing**: P sign change occurs near ±Ec

### Temperature Dependence

```
-40°C (cold start): Ec = 0.99 MV/cm
27°C (room temp):   Ec = 0.92 MV/cm
85°C (standard):    Ec = 0.85 MV/cm
150°C (extreme):    Ec = 0.77 MV/cm
```

Follows Curie-Weiss scaling: Ec(T) = Ec₀ × (1 - T/Tc)^0.5 ✅

### Retention Modeling

```
27°C: 10-year retention = 100% of initial Pr
85°C: 10-year retention = 99% of initial Pr
150°C: 10-year retention = 90% of initial Pr
```

Uses Arrhenius acceleration with proper activation energy ✅

---

## 8. Conclusion

The 2026 review supported educational use of the Landau-Khalatnikov and Preisach models. It considered:
- Standard ferroelectric physics equations
- Proper SI units and physical constants
- Appropriate numerical methods for stability
- Temperature and stress dependence
- Memory (hysteresis) behavior

The original report described 50+ passing physics tests and agreement with golden data. Numerical agreement is regression evidence, not a measurement. Neither a passing suite nor a generated loop validates the α-In₂Se₃ FET.

---

## L09 validation limitations

This supplement to the dated report addresses [claims matrix L09](validation/claims/scientific-claims-matrix.md#l09-comparison). The [Shin–Tour scan](literature-review/shin-in2se3/report.md) of [10.1002/aelm.202400603](https://doi.org/10.1002/aelm.202400603) distinguishes a **reported device measurement** (gate-pulse responses in fabricated α-In₂Se₃ flake FETs) from a **reported network estimate** (single-layer MNIST). Both remain unverified under the [honesty audit](honesty-audit.md). The [evidence grid](literature-review/shin-in2se3/evidence-grid.csv) supplies neither parameter fits nor matched array data.

### When the preset is available

[Config `Load`](../../config/physics/physics.go#L425) caches its first result. It searches `config`, `../config`, then `../../config` relative to the working directory for a split-config probe such as `constants.yaml`. **`materials.yaml` alone is not a probe.** The first matching root supplies the split files. A missing file falls back to its embedded counterpart, not a merge of individual keys. Without a split root the loader tries legacy `physics.yaml` in those locations, then embedded defaults.

The checkout's [split materials](../../config/materials.yaml#L694) include `in2se3`; the [embedded materials](../../config/physics/defaults/materials.yaml) do not. In [shared/physics/material.go](../../shared/physics/material.go), `AllMaterialsFromConfig` lists the key in display order but appends it only if `GetMaterial` returns a material. An absent key is silently omitted. `AllMaterials` also caches its list; its hardcoded fallback on load failure or empty configuration has no such preset. If missing, start a fresh process from the checkout with the complete split configuration.

### Preset inputs

Each source below is a field under `materials.in2se3` in the split YAML. Citation numbers describe **YAML comments**, not verified measurements. `MaterialFromConfig` converts the decoded `Material` to `HZOMaterial`. For L-K, the table follows the single-domain path through [`ConfigureFromMaterial`](../../shared/physics/landau.go#L221). Matching an input by construction is not independent validation.

| Source field | SI value or count | Consumer or unused on this path | Evidence type and source | Missing evidence and consequence |
|---|---|---|---|---|
| [Pr: `pr_c_m2`](../../config/materials.yaml#L710) | 0.04 C/m² | `PrCM2` → `Pr`; initializes P to −Pr and sets α from Pr, β and γ. `pr_inplane_c_m2` is not copied. | Out-of-plane estimate [26, 28] | Measure remanence on both loop branches; otherwise the initial polarization is assumed. |
| [Ec: `ec_v_m`](../../config/materials.yaml#L720) | 3.0e8 V/m | `EcVM` → `Ec`; may rescale α, β and γ together toward Ec. Thin/thick variants are not selected. | Thin-film assumption | Measure coercive crossings versus thickness and sweep rate; the switching field is a target, not a prediction. |
| [`thickness_m`](../../config/materials.yaml#L738) | 10e-9 m | `ThicknessM` → `Thickness`; `CoerciveVoltage` uses Ec × thickness. | Assumed flake geometry | Measure thickness and voltage drop across the active layer; 3 V from this product is not a measured gate threshold. |
| [`area_m2`](../../config/materials.yaml#L741) | 100e-12 m² | `AreaM2` → `Area`; sets capacitance and, if enabled, the [series term](../../shared/physics/landau_util.go#L80) R × area / thickness in effective viscosity. | Geometry assumption; comment conflicts | Obtain active overlap dimensions; capacitance and damping depend on which area is intended. |
| [β: `thermodynamics.beta_landau`](../../config/materials.yaml#L831) | +3e9 J·m⁵/C⁴ | `BetaLandau` → `Beta` before possible rescaling; contributes 4βP³ to dG/dP. | Derived estimate [42], not a fit here | Require the free-energy convention and an independent fit to matched P–E data; the barrier shape is unresolved. |
| [`conductance.gmin_s`, `gmax_s`](../../config/materials.yaml#L792) | 0.5e-6, 50e-6 S | `GminS`, `GmaxS` → `Gmin`, `Gmax` for `DiscreteLevel`, not L-K. | Assumed window attributed to [18] | Measure drain current versus gate and drain bias after writes; neither endpoint nor transfer shape is established. |
| [`analog_states`](../../config/materials.yaml#L698) | 30 (dimensionless) | `GetNumLevels` → `NumLevels`; configured count takes priority over the global default. Not an L-K output. | Conference demo baseline | Measure retained state distributions and read noise; level count alone gives no usable precision. |
| [`tau_s`, `tau0_s`](../../config/materials.yaml#L747) | 10e-9, 1e-13 s | `Tau` seeds [adaptive ISPP](../../shared/physics/ispp.go#L25) pulse width; `Tau0` enters `SwitchingTime(T)`. Neither sets the L-K time step. | Demo switching estimate and assumed attempt time | Measure switching transients versus field and temperature; latency is unknown. |
| [`nls.tau_inf_s`](../../config/materials.yaml#L863) | 1e-12 s | `Tau0NLS` → L-K `TauInf` for nucleation-limited switching, distinct from `Tau`. | Estimated attempt time | Measure switching-time distributions to constrain the rate model. |
| [`synaptic.pulse_width_s`, `pulse_voltage_v`, `potentiation_pulses`, `depression_pulses`](../../config/materials.yaml#L782) | 1e-6 s, 3 V, 100 and 100 pulses | Decoded into `Synaptic` but not copied by `MaterialFromConfig` or applied by L-K. | YAML attribution to FWF work; grid reports repeated pulses only | Obtain the actual pulse train and read delays; selecting the preset does not replay the experiment. |

**Area check:** 1 nm² = 10⁻¹⁸ m², so 100e-12 m² = 1e-10 m² = 10⁸ nm², **not** the comment's 100 nm². The discrepancy is a factor of 10⁶. Neither a dimension nor a β sign should be changed by inference.

**Polarization is not channel current.** L-K evolves P under an applied field. `DiscreteLevel` instead maps a level index to normalized polarization. With no `conductance.model` or `k_vt` here, [model selection](../../shared/physics/conductance.go#L64) and [transfer](../../shared/physics/transfer.go#L21) interpolate in log conductance between the assumed bounds. This is not a measured FET transfer function relating drain current to gate bias, drain bias and write history.

### Reading the test results

From the checkout root, run `go test -count=1 -v ./shared/physics -run '^TestMaterial_LandauCoefficients$'` and inspect the **named subtest**, not just the exit code.

- **Absent:** with only embedded defaults there is no `α-In₂Se₃` subtest. The [test](../../shared/physics/material_validation_test.go#L59) also bypasses zero-β entries before creating subtests.
- **Skipped:** with the checkout's split config, `TestMaterial_LandauCoefficients/α-In₂Se₃` reports `KNOWN ISSUE: α-In₂Se₃ has positive BetaLandau (3.000000e+09), expected negative for first-order transition`. The test assumes β < 0 for first order, whereas the YAML comment uses β > 0. `t.Skipf` stops before the γ and viscosity checks. This mismatch does not determine the physical sign.
- **Passed:** seven other subtests and the parent passed in the split-config check. This covers their executed assertions only. The [2026-02-16 Preisach golden](../../module1-hysteresis/pkg/ferroelectric/testdata/golden_loop__In2Se3__preisach.json) stores a generated P–E loop, not channel data. [TestGoldenHysteresisLoopData](../../module1-hysteresis/pkg/ferroelectric/golden_regression_test.go#L74) uses default HZO.

[TestQuantizeTo30Levels](../../shared/physics/quantization_test.go#L33) counts unique simulated outputs. [TestMVMMatrixVectorMultiply](../../shared/crossbar/physics_test.go#L527) checks a simulated 4 × 4 call and output length; deviations from the manual dot products are **logged, not failed**. Neither test measures the device or sets a calibration tolerance.

### Comparison protocol

**Not assessed.** Reopen each stage only with the data below and a tolerance justified in advance by measurement uncertainty and the intended use. Missing data or an unjustified tolerance means **not assessed**, not a pass. Never fit parameters to the estimated ~87% accuracy.

1. **Match the devices.** Record device IDs, α phase, stacking, flake and gate geometry, contacts and temperature. Record initialization, gate pulse polarity, amplitude, width, spacing, order and count, read delay and gate/drain read biases. Without these, field and history are ambiguous. Keep raw units and convert µC/cm² × 10⁻² to C/m², MV/cm × 10⁸ to V/m, nm × 10⁻⁹ to m, ns × 10⁻⁹ and µs × 10⁻⁶ to s, µA × 10⁻⁶ to A and µS × 10⁻⁶ to S. Distinguish Pr from the full branch separation (2Pr for a symmetric loop).
2. **Fit and test independently.** Require measured potentiation and depression conductance curves versus pulse number, corresponding currents, retention over time and repeated cycles across devices. Define conductance at the stated bias (e.g. `I_D / V_DS` at nonzero `V_DS`, not a differential slope). Split by **device** before fitting; reserve all cycles of independent devices for holdout. Fit polarization and channel response separately on fit devices only. Freeze parameters and report held-out current residuals (predicted − measured), bias and RMSE by direction, bias point and delay, with instrument uncertainty and intervals across devices and cycles. Without holdout, generalization is unknown.
3. **Test the array.** Require measured weighted sums for held-out input vectors and known programmed weights. Match array size, weight encoding, read voltage, DAC/ADC range and resolution, sensing gain, line resistance, leakage, noise and drift. Report per-column current errors and RMSE with uncertainty against measured outputs; single-cell fits cannot establish MVM accuracy.
4. **Compare networks last.** Require the same single-layer architecture, MNIST preprocessing and train/test split, training procedure, weight mapping, quantization, readout model and random seeds. Report held-out accuracy and spread across seeds separately from any hardware measurements. Without that protocol the hidden-layer CLI baseline and the abstract's estimate are not comparable.

---

## References

1. Preisach, F. "Über die magnetische Nachwirkung." Z. Phys. 94, 277 (1935)
2. Mayergoyz, I.D. "Mathematical Models of Hysteresis." Springer (1991)
3. Devonshire, A.F. "Theory of ferroelectrics." Adv. Phys. 3, 85 (1954)
4. Khalatnikov, I.M. "On the theory of superfluidity." JETP 5, 542 (1957)
5. Park, M.H. et al. Adv. Mater. 27, 1811 (2015) - HZO ferroelectricity
6. Cheema, S.S. et al. Nature 580, 478 (2020) - Superlattice enhancement
7. Hoffmann, M. et al. J. Appl. Phys. 118, 072006 (2015) - L-K parameters
8. Chatterjee, K. et al. UC Berkeley EECS-2018-131 (2018) - Series resistance

---

*Report generated by FeCIM Physics Validator subagent*
