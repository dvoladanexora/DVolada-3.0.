package main

import (
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

type winGUID struct {
	Data1 uint32
	Data2 uint16
	Data3 uint16
	Data4 [8]byte
}

var knownProgramFilesX86 = winGUID{0x7C5A40EF, 0xA0FB, 0x4BFC, [8]byte{0x87, 0x4A, 0xC0, 0xF2, 0xE0, 0xB9, 0xFA, 0x8E}}
var knownProgramFiles = winGUID{0x905E63B6, 0xC1BF, 0x494E, [8]byte{0xB2, 0x9C, 0x65, 0xB7, 0x32, 0xD3, 0xD2, 0x1A}}
var knownLocalAppData = winGUID{0xF1B32785, 0x6FBA, 0x4FCF, [8]byte{0x9D, 0x55, 0x7B, 0x8E, 0x7F, 0x15, 0x70, 0x91}}

func windowsSystemDir() (string, error) {
	kernel := syscall.NewLazyDLL("kernel32.dll") // Windows Known DLL.
	p := kernel.NewProc("GetSystemDirectoryW")
	b := make([]uint16, 32768)
	n, _, err := p.Call(uintptr(unsafe.Pointer(&b[0])), uintptr(len(b)))
	if n == 0 || n >= uintptr(len(b)) {
		return "", err
	}
	dir := syscall.UTF16ToString(b[:n])
	if !filepath.IsAbs(dir) {
		return "", errors.New("No se pudo identificar el directorio del sistema de Windows.")
	}
	return dir, nil
}

func knownFolder(system string, folder *winGUID) (string, error) {
	get := syscall.NewLazyDLL(filepath.Join(system, "shell32.dll")).NewProc("SHGetKnownFolderPath")
	free := syscall.NewLazyDLL(filepath.Join(system, "ole32.dll")).NewProc("CoTaskMemFree")
	var path *uint16
	hr, _, _ := get.Call(uintptr(unsafe.Pointer(folder)), 0, 0, uintptr(unsafe.Pointer(&path)))
	if hr != 0 || path == nil {
		return "", errors.New("No se pudo encontrar una carpeta de Windows necesaria para NexPunto.")
	}
	defer free.Call(uintptr(unsafe.Pointer(path)))
	max := 32768
	n := 0
	for n < max && *(*uint16)(unsafe.Add(unsafe.Pointer(path), uintptr(n)*2)) != 0 {
		n++
	}
	if n == max {
		return "", errors.New("Ruta de Windows demasiado larga.")
	}
	d := syscall.UTF16ToString(unsafe.Slice(path, n))
	if !filepath.IsAbs(d) {
		return "", errors.New("Windows devolvió una ruta no válida.")
	}
	return d, nil
}

func hasEdgeProfilePolicy() bool {
	const key = "SOFTWARE\\Policies\\Microsoft\\Edge"
	p, _ := syscall.UTF16PtrFromString(key)
	name, _ := syscall.UTF16PtrFromString("UserDataDir")
	for _, root := range []syscall.Handle{syscall.HKEY_CURRENT_USER, syscall.HKEY_LOCAL_MACHINE} {
		for _, flag := range []uint32{0x0100, 0x0200} { // 64- and 32-bit registry views.
			var opened syscall.Handle
			err := syscall.RegOpenKeyEx(root, p, 0, syscall.KEY_QUERY_VALUE|flag, &opened)
			if err == syscall.ERROR_FILE_NOT_FOUND || err == syscall.ERROR_PATH_NOT_FOUND {
				continue
			}
			if err != nil {
				// Registry view flags are ignored on most modern Windows systems; do not
				// claim isolation if organization policy cannot be checked.
				return true
			}
			var dataSize uint32
			err = syscall.RegQueryValueEx(opened, name, nil, nil, nil, &dataSize)
			_ = syscall.RegCloseKey(opened)
			if err != syscall.ERROR_FILE_NOT_FOUND {
				return true
			}
		}
	}
	return false
}

func message(system, msg string) {
	caption := "NexPunto"
	if buildMode == "connected-qa" {
		caption = "NexPunto · Caja de pruebas"
	}
	title, _ := syscall.UTF16PtrFromString(caption)
	body, _ := syscall.UTF16PtrFromString(msg)
	if system == "" {
		return
	}
	proc := syscall.NewLazyDLL(filepath.Join(system, "user32.dll")).NewProc("MessageBoxW")
	_, _, _ = proc.Call(0, uintptr(unsafe.Pointer(body)), uintptr(unsafe.Pointer(title)), 0x30)
}

func launch(system string) error {
	target, err := pinnedTarget(targetURL, buildMode)
	if err != nil {
		return err
	}
	if hasEdgeProfilePolicy() {
		return errors.New("Una política de Edge redirige o bloquea el perfil separado. Usá NexPunto en la PWA desde un navegador autorizado.")
	}
	var edge string
	for _, folder := range []*winGUID{&knownProgramFilesX86, &knownProgramFiles} {
		dir, err := knownFolder(system, folder)
		if err != nil {
			continue
		}
		candidate := filepath.Join(dir, "Microsoft", "Edge", "Application", "msedge.exe")
		if info, err := os.Stat(candidate); err == nil && info.Mode().IsRegular() {
			edge = candidate
			break
		}
	}
	if edge == "" {
		return errors.New("Instalá o actualizá Microsoft Edge estable y volvé a abrir NexPunto.")
	}
	local, err := knownFolder(system, &knownLocalAppData)
	if err != nil {
		return err
	}
	suffix := "Edge"
	switch buildMode {
	case "fixture":
		suffix = "Edge-Pruebas"
	case "connected-qa":
		suffix = "Edge-Caja-Pruebas"
	}
	profile := filepath.Join(local, "Nexora Systems", "NexPunto", suffix)
	if err := os.MkdirAll(profile, 0700); err != nil {
		return errors.New("No se pudo preparar el perfil de esta cuenta de Windows.")
	}
	cmd := exec.Command(edge, "--app="+target, "--user-data-dir="+profile, "--no-first-run")
	cmd.Dir = filepath.Dir(edge)
	if err := cmd.Start(); err != nil {
		return errors.New("No se pudo abrir NexPunto en Microsoft Edge.")
	}
	_ = cmd.Process.Release()
	return nil
}

func main() {
	system, err := windowsSystemDir()
	if err == nil {
		if err = launch(system); err != nil {
			message(system, err.Error())
			os.Exit(1)
		}
	}
}
