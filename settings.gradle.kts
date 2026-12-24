pluginManagement {
    repositories {
        gradlePluginPortal()
        google()
        mavenCentral()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "Detective-Genius"
include(":app")
include(":engine-core")
project(":engine-core").projectDir = file("packages/engine-core")
include(":networking")
include(":design-system")

// The online backend (docs/online/ONLINE_ARCHITECTURE.md). `:backend` is the Ktor
// application server; later phases add `:backend-application`, `:backend-persistence`
// and so on as siblings of the same directory. It is deliberately a separate Gradle
// project rather than a source set of `networking/`: the LAN host keeps its own
// tests and its own (cleartext, LAN-only) socket server.
include(":backend")
project(":backend").projectDir = file("backend/server")
