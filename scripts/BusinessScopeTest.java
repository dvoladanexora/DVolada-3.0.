package hn.dvolada.app;

import java.io.File;
import java.nio.file.Files;
import static java.nio.charset.StandardCharsets.UTF_8;

final class BusinessScopeTest {
    static final String A = "1b415eb4-28ed-43cf-9a3a-c2cb4dad0164";
    static final String B = "786f8524-bf9e-4816-83ec-1fe10b72ced5";
    static void check(boolean ok, String detail) { if (!ok) throw new AssertionError(detail); }
    static File write(File dir, String id, String file, String value) throws Exception {
        File destination = BusinessScope.file(dir, id, file);
        Files.createDirectories(destination.toPath().getParent());
        Files.write(destination.toPath(), value.getBytes(UTF_8));
        return destination;
    }
    public static void main(String[] args) throws Exception {
        File dir = new File(args[0]);
        String db = "dvolada-data.json";
        write(dir, "", db, "proveedor-local");
        write(dir, A, db, "proveedor-A-sin-internet");
        write(dir, B, db, "proveedor-B");
        write(dir, A, "dvolada-recovery-0.json", "copia-A");
        write(dir, B, "dvolada-recovery-0.json", "copia-B");
        check(Files.readString(BusinessScope.file(dir, A, db).toPath()).equals("proveedor-A-sin-internet"), "A retiene su cambio al volver");
        check(Files.readString(BusinessScope.file(dir, B, db).toPath()).equals("proveedor-B"), "B no recibe datos de A");
        check(Files.readString(BusinessScope.file(dir, "", db).toPath()).equals("proveedor-local"), "Cerrar sesión vuelve al espacio local intacto");
        check(Files.readString(BusinessScope.file(dir, B, "dvolada-recovery-0.json").toPath()).equals("copia-B"), "Respaldos separados");
        check(!BusinessScope.ownsCloud("", A) && !BusinessScope.ownsCloud(A, B) && BusinessScope.ownsCloud(A, A), "Solo el dueño sincroniza");
        check(BusinessScope.canUseSyncedLegacy(A,A,"hash","hash"),"La copia vinculada y comprobada se conserva");
        check(!BusinessScope.canUseSyncedLegacy(A,B,"hash","hash") && !BusinessScope.canUseSyncedLegacy(A,A,"pendiente","hash") &&
              !BusinessScope.canUseSyncedLegacy(A,A,"",""),"Archivos ajenos o ambiguos no se adoptan");
        check(BusinessScope.currentUi("3",3) && !BusinessScope.currentUi("2",3) && !BusinessScope.currentUi(null,3), "No acepta escrituras de pantallas anteriores");
        try { BusinessScope.file(dir,"../other",db); throw new AssertionError("Identificador inválido aceptado"); }
        catch (IllegalArgumentException expected) {}
        System.out.println("Aislamiento de dos cuentas y del espacio local, copias, migración y pantalla anterior: correcto");
    }
}
