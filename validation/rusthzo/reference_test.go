package rusthzo_test

import (
	"bytes"
	"fmt"
	"math"
	"os"
	"os/exec"
	"testing"

	fe "fecim-lattice-tools/module1-hysteresis/pkg/ferroelectric"
)

const header = "E_V_m\tP_C_m2\n"

// Compare with the canonical stream, not parsed floats: even signed zero matters.
func mismatch(want, got []byte) string {
	if !bytes.HasPrefix(got, []byte(header)) {
		return "header"
	}
	for i := len(header); i < len(want); i++ {
		if i < len(got) && got[i] == want[i] {
			continue
		}
		offset := i - len(header)
		channel := "E_V_m"
		if offset%34 >= 17 {
			channel = "P_C_m2"
		}
		return fmt.Sprintf("sample %d %s (byte %d)", offset/34, channel, i)
	}
	if len(got) > len(want) {
		return "sample 401 E_V_m (extra data)"
	}
	return ""
}

func TestReference(t *testing.T) {
	mat := fe.DefaultHZO()
	if mat.Ec != 1.2e8 {
		t.Fatalf("Ec = %g", mat.Ec)
	}
	var expected bytes.Buffer
	expected.WriteString(header)
	e, p := fe.NewPreisachModel(mat).GetHysteresisLoop(2*mat.Ec, 100)
	if len(e) != 401 || len(p) != 401 {
		t.Fatalf("lengths E=%d P=%d", len(e), len(p))
	}
	for i, x := range e {
		field := -2.4e8 + float64(min(i, 400-i))*2.4e6
		if x != field {
			t.Fatalf("sample %d E_V_m = %g, want %g", i, x, field)
		}
		if math.IsNaN(p[i]) || math.IsInf(p[i], 0) {
			t.Fatalf("sample %d P_C_m2 nonfinite", i)
		}
		fmt.Fprintf(&expected, "%016x\t%016x\n", math.Float64bits(x), math.Float64bits(p[i]))
	}
	if !(p[0] < 0 && p[200] > 0 && p[400] < 0 && p[100] != p[300]) {
		t.Fatal("missing polarization reversal or hysteresis")
	}
	t.Run("fixture", func(t *testing.T) {
		data, err := os.ReadFile("testdata/hzo-loop-v1.tsv")
		if err != nil {
			t.Fatal(err)
		}
		if diff := mismatch(expected.Bytes(), data); diff != "" {
			t.Fatal(diff)
		}
	})
	t.Run("fresh exports", func(t *testing.T) {
		for range 2 {
			cmd := exec.Command("go", "run", "./cmd/export")
			cmd.Stderr = os.Stderr
			data, err := cmd.Output()
			if err != nil {
				t.Fatal(err)
			}
			if diff := mismatch(expected.Bytes(), data); diff != "" {
				t.Fatal(diff)
			}
		}
	})
}

func TestRejectCorruption(t *testing.T) {
	data, err := os.ReadFile("testdata/hzo-loop-v1.tsv")
	if err != nil {
		t.Fatal(err)
	}
	start := len(header) + 34
	if len(data) != len(header)+401*34 {
		t.Fatal("invalid fixture size")
	}
	altered := bytes.Clone(data)
	altered[start+32] ^= 1
	rows := bytes.SplitAfter(data, []byte("\n"))
	for _, tc := range []struct {
		name     string
		got      []byte
		location string
	}{
		{"empty", nil, "header"},
		{"truncated", data[:len(data)-1], "sample 400 P_C_m2"},
		{"reordered", bytes.Replace(data, bytes.Join(rows[2:4], nil), bytes.Join([][]byte{rows[3], rows[2]}, nil), 1), "sample 1 E_V_m"},
		{"duplicate", bytes.Replace(data, rows[2], rows[1], 1), "sample 1 E_V_m"},
		{"nonfinite", bytes.Replace(data, rows[2][17:33], []byte("7ff0000000000000"), 1), "sample 1 P_C_m2"},
		{"swapped", bytes.Replace(data, rows[2], fmt.Appendf(nil, "%s\t%s\n", rows[2][17:33], rows[2][:16]), 1), "sample 1 E_V_m"},
		{"bit", altered, "sample 1 P_C_m2"},
		{"extra", append(bytes.Clone(data), '\n'), "sample 401 E_V_m"},
	} {
		if diff := mismatch(data, tc.got); !bytes.HasPrefix([]byte(diff), []byte(tc.location)) {
			t.Errorf("%s: got %q, want %q", tc.name, diff, tc.location)
		}
	}
}
