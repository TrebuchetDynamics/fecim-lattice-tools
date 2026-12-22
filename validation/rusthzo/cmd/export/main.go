// Command export writes the hzo-loop-v1 reference to stdout.
package main

import (
	"bytes"
	"fmt"
	"math"
	"os"

	fe "fecim-lattice-tools/module1-hysteresis/pkg/ferroelectric"
	"fecim-lattice-tools/shared/logging"
)

func main() {
	logging.SetVerbosity(logging.VerbosityOff)
	mat := fe.DefaultHZO()
	e, p := fe.NewPreisachModel(mat).GetHysteresisLoop(2*mat.Ec, 100)
	if mat.Ec != 1.2e8 || len(e) != 401 || len(p) != 401 {
		fmt.Fprintln(os.Stderr, "unexpected HZO coercive field or sample count")
		os.Exit(1)
	}
	var out bytes.Buffer
	out.WriteString("E_V_m\tP_C_m2\n")
	for i, x := range e {
		if math.IsNaN(x) || math.IsInf(x, 0) || math.IsNaN(p[i]) || math.IsInf(p[i], 0) {
			fmt.Fprintf(os.Stderr, "nonfinite sample %d\n", i)
			os.Exit(1)
		}
		fmt.Fprintf(&out, "%016x\t%016x\n", math.Float64bits(x), math.Float64bits(p[i]))
	}
	if _, err := out.WriteTo(os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
