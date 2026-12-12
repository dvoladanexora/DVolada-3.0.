package main

import (
	"os"
	"testing"
)

func TestPinnedProductionTarget(t *testing.T) {
	good := []string{"https://pulpe.nexorasystems.com/", "https://pulpe-go.example-site.com/pulpe-go/", "https://dvoladanexora.github.io/DVolada-3.0./pulpe-go/"}
	for _, raw := range good {
		if got, err := pinnedTarget(raw, "release"); err != nil || got != raw {
			t.Errorf("valid %q gave %q %v", raw, got, err)
		}
	}
	bad := []string{"", "https://pulpe.nexorasystems.com", "http://pulpe.nexorasystems.com/", "https://127.0.0.1/",
		"https://localhost/", "https://pulpe.local/", "https://pulpe.test/", "https://example.com/",
		"https://user@pulpe.nexorasystems.com/", "https://pulpe.nexorasystems.com:443/",
		"https://pulpe.nexorasystems.com//", "https://pulpe.nexorasystems.com/%2F/",
		"https://pulpe.nexorasystems.com/?token=x", "https://pulpe.nexorasystems.com/#",
		"https://pulpe.nexorasystems.com/../", "file:///C:/pulpe/", testURL, cashQATarget, "https://" + cashQAHost + "/"}
	for _, raw := range bad {
		if _, err := pinnedTarget(raw, "release"); err == nil {
			t.Errorf("accepted unsafe target %q", raw)
		}
	}
}

func TestPinnedTestTarget(t *testing.T) {
	if got, err := pinnedTarget(testURL, "fixture"); got != testURL || err != nil {
		t.Errorf("%q %v", got, err)
	}
	for _, raw := range []string{"http://localhost:4177/", testURL + "secret/", "https://pulpe.nexorasystems.com/"} {
		if _, err := pinnedTarget(raw, "fixture"); err == nil {
			t.Errorf("test build accepted unapproved target %q", raw)
		}
	}
}

func TestReleaseBuildTarget(t *testing.T) {
	raw, ok := os.LookupEnv("PULPE_PWA_URL")
	if ok {
		if _, err := pinnedTarget(raw, "release"); err != nil {
			t.Fatal(err)
		}
	}
}

func TestPinnedConnectedQATarget(t *testing.T) {
	if got, err := pinnedTarget(cashQATarget, "connected-qa"); err != nil || got != cashQATarget {
		t.Fatalf("%q %v", got, err)
	}
	for _, raw := range []string{
		testURL, "https://nexpunto.nexorasystems.com/", "https://" + cashQAHost + "/",
		cashQATarget + "?debug=1", cashQATarget + "#checkout",
	} {
		if _, err := pinnedTarget(raw, "connected-qa"); err == nil {
			t.Errorf("QA accepted an unapproved target %q", raw)
		}
	}
	if _, err := pinnedTarget(cashQATarget, "unknown"); err == nil {
		t.Fatal("accepted unknown build mode")
	}
}
