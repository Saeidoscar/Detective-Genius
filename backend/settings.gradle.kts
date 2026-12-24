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

/*
 * `packages/engine-core` is a build of its own (it has its own settings file, exactly like
 * this one), so it is consumed as a composite build rather than as a subproject. Phase 4 is
 * where the online backend stops describing the rules and starts calling them: seat counts,
 * readiness and the start conditions come from the engine, not from a copy in this build.
 *
 * The substitution is explicit because the engine project does not publish coordinates: its
 * group is empty, so an implicit match would look for `:engine-core` and find nothing.
 */
includeBuild("../packages/engine-core") {
    dependencySubstitution {
        substitute(module("com.detectivegenius:engine-core")).using(project(":"))
    }
}

rootProject.name = "detective-genius-backend"

// Phase 1 has one module. Later phases add `:application`, `:persistence`, `:auth`,
// `:realtime` beside it — the plan's layout (§2.3) — as siblings of this directory.
include(":server")
