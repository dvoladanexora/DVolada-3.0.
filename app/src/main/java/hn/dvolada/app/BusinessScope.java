package hn.dvolada.app;

import java.io.File;
import java.util.UUID;

/** Native business data is partitioned by the immutable authenticated ID, never by typed email. */
final class BusinessScope {
    static final String DEVICE = "";
    private BusinessScope() {}

    static String accountId(String id) {
        if (id == null || !UUID.fromString(id).toString().equals(id))
            throw new IllegalArgumentException("Cuenta inválida");
        return id;
    }

    static File file(File root, String account, String name) {
        String folder = account.isEmpty() ? "device" : "account-" + accountId(account);
        return new File(new File(new File(root, "business-v1"), folder), name);
    }

    static boolean ownsCloud(String scope, String authenticated) {
        return !scope.isEmpty() && scope.equals(authenticated);
    }

    static boolean canUseSyncedLegacy(String scope, String legacyOwner, String localHash, String syncedHash) {
        return ownsCloud(scope, legacyOwner) && !localHash.isEmpty() && localHash.equals(syncedHash);
    }

    static boolean currentUi(String presented, int generation) {
        return Integer.toString(generation).equals(presented);
    }
}
