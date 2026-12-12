//go:build !windows

package main

import (
	"fmt"
	"os"
)

func main() {
	// Validate the exact URL in the staging/build workflow before generating PE.
	if len(os.Args) == 2 {
		if _, err := pinnedTarget(os.Args[1], buildMode); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	fmt.Fprintln(os.Stderr, "El lanzador se ejecuta en Windows.")
	os.Exit(2)
}
