set -eu
mkdir -p "$HOME/.gradle/init.d"
cat > "$HOME/.gradle/init.d/qa-maven.gradle" <<'GRADLE'
beforeSettings { cfg ->
    cfg.pluginManagement.repositories {
        maven { url = uri('https://maven-central.storage-download.googleapis.com/maven2/') }
        google()
        gradlePluginPortal()
    }
    cfg.dependencyResolutionManagement.repositories {
        maven { url = uri('https://maven-central.storage-download.googleapis.com/maven2/') }
        google()
    }
}
gradle.beforeProject { p ->
    p.buildscript.repositories {
        maven { url = uri('https://maven-central.storage-download.googleapis.com/maven2/') }
        google()
    }
    if (p.name == 'app') {
      p.repositories {
        maven { url = uri('https://maven-central.storage-download.googleapis.com/maven2/') }
        google()
      }
    }
}
GRADLE
