//! Fixed evaluation order from shared/physics/{nls,tanh_everett}.go and
//! Go 1.26 math/{exp,tanh}.go. Keep the source constants and separate f64
//! operations: platform exp/tanh and fused multiply-add can change low bits.
#![allow(clippy::excessive_precision)]

// exp: Original constants/algorithm Copyright (C) 2004 Sun Microsystems, Inc.
// Permission to use, copy, modify, and distribute this software is freely
// granted, provided that this notice is preserved.
//
// tanh: Cephes Math Library Release 2.8 (June 2000).
// Copyright 1984, 1987, 1989, 1992, 2000 by Stephen L. Moshier.
// What you see here may be used freely but it comes with no support or guarantee.
//
// Copyright 2009 The Go Authors.
//
// Redistribution and use in source and binary forms, with or without
// modification, are permitted provided that the following conditions are
// met:
//
//    * Redistributions of source code must retain the above copyright
// notice, this list of conditions and the following disclaimer.
//    * Redistributions in binary form must reproduce the above
// copyright notice, this list of conditions and the following disclaimer
// in the documentation and/or other materials provided with the
// distribution.
//    * Neither the name of Google LLC nor the names of its
// contributors may be used to endorse or promote products derived from
// this software without specific prior written permission.
//
// THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
// "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
// LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
// A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
// OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
// SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
// LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
// DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
// THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
// (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
// OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

pub(super) fn exp(x: f64) -> f64 {
    const LN2_HI: f64 = 6.93147180369123816490e-01;
    const LN2_LO: f64 = 1.90821492927058770002e-10;
    if x > 7.09782712893383973096e+02 {
        return f64::INFINITY;
    }
    if x < -7.45133219101941108420e+02 {
        return 0.0;
    }
    if x.abs() < 1.0 / (1 << 28) as f64 {
        return 1.0 + x;
    }

    let k = (std::f64::consts::LOG2_E * x + 0.5_f64.copysign(x)) as i32;
    let hi = x - k as f64 * LN2_HI;
    let lo = k as f64 * LN2_LO;
    let r = hi - lo;
    let t = r * r;
    let mut p = -1.65339022054652515390e-06 + t * 4.13813679705723846039e-08;
    p = 6.61375632143793436117e-05 + t * p;
    p = -2.77777777770155933842e-03 + t * p;
    p = 1.66666666666666657415e-01 + t * p;
    let c = r - t * p;
    let y = 1.0 - ((lo - r * c / (2.0 - c)) - hi);

    // Ldexp(y, k): split the scale into two normal powers of two so only
    // the final multiplication can overflow or round to a subnormal.
    let pow2 = |n: i32| f64::from_bits(((n + 1023) as u64) << 52);
    let scale = k.clamp(-1022, 1023);
    y * pow2(k - scale) * pow2(scale)
}

pub(super) fn tanh(x: f64) -> f64 {
    let z = x.abs();
    if z > 0.5 * 8.8029691931113054295988e+01 {
        return 1.0_f64.copysign(x);
    }
    if z >= 0.625 {
        return (1.0 - 2.0 / (exp(2.0 * z) + 1.0)).copysign(x);
    }
    if x == 0.0 {
        return x;
    }
    let s = x * x;
    let p =
        (-9.64399179425052238628e-1 * s - 9.92877231001918586564e1) * s - 1.61468768441708447952e3;
    let q = ((s + 1.12811678491632931402e2) * s + 2.23548839060100448583e3) * s
        + 4.84406305325125486048e3;
    x + x * s * p / q
}
