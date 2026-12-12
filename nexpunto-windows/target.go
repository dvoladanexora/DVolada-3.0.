package main

import (
	"errors"
	"net/url"
	"regexp"
	"strings"
)

const testURL = "http://127.0.0.1:4177/"
const cashQATarget = "https://nexpunto-caja-qa.dvoladanexora.workers.dev/caja.html"
const cashQAHost = "nexpunto-caja-qa.dvoladanexora.workers.dev"

var targetURL string // Filled into the executable by the release process, never a runtime CLI argument.
var buildMode = "release"
var fullHost = regexp.MustCompile("^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$")
var plainPath = regexp.MustCompile("^/(?:[A-Za-z0-9_.~-]+/)*$")

func pinnedTarget(raw, mode string) (string, error) {
	switch mode {
	case "connected-qa":
		if raw == cashQATarget {
			return raw, nil
		}
		return "", errors.New("El ejecutable de caja de pruebas solo admite el servidor de pruebas de NexPunto.")
	case "fixture":
		if raw == testURL {
			return raw, nil
		}
		return "", errors.New("El ejecutable de prueba sólo admite la dirección local prevista.")
	case "release":
	default:
		return "", errors.New("Modo de instalación desconocido.")
	}
	u, err := url.Parse(raw)
	// Scope URLs always end with a slash. Exclude escaped forms, path traversal,
	// custom ports, loopback, userinfo, selectors, and token-bearing URLs.
	if err != nil || u.Scheme != "https" || u.Opaque != "" || u.User != nil ||
		u.RawPath != "" || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" ||
		u.String() != raw || strings.ContainsAny(raw, "%?#\\") ||
		u.Host == cashQAHost || !fullHost.MatchString(u.Host) || !plainPath.MatchString(u.Path) ||
		strings.HasSuffix(u.Host, ".invalid") || strings.HasSuffix(u.Host, ".example") ||
		strings.HasSuffix(u.Host, ".test") || strings.HasSuffix(u.Host, ".localhost") ||
		strings.HasSuffix(u.Host, ".local") || strings.HasSuffix(u.Host, ".onion") ||
		u.Host == "example.com" || u.Host == "example.org" || u.Host == "example.net" {
		return "", errors.New("Esta compilación no tiene una dirección HTTPS de NexPunto válida. Solicitá el archivo oficial.")
	}
	for _, segment := range strings.Split(u.Path, "/") {
		if segment == "." || segment == ".." {
			return "", errors.New("El destino HTTPS no puede incluir segmentos . o ...")
		}
	}
	return raw, nil
}
