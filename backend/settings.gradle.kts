pluginManagement {
    repositories {
        gradlePluginPortal()
        mavenCentral()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        // The backend needs nothing from google(): it is a server, not an APK.
        mavenCentral()
    }
    versionCatalogs {
        // The same pins the rest of the repository uses. A second catalog would
        // drift; `packages/engine-core` reads the root catalog from its own build too.
        create("libs") { from(files("../gradle/libs.versions.toml")) }
    }
}

rootProject.name = "detective-genius-backend"

// Phase 1 has one module. Later phases add `:application`, `:persistence`, `:auth`,
// `:realtime` beside it — the plan's layout (§2.3) — as siblings of this directory.
include(":server")
