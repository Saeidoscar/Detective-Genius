/*
 * A standalone build for this module.
 *
 * Why it exists: the repository root build includes :app, which needs the Android
 * SDK and AGP. Proving that the engine *executes* on JS/Wasm has nothing to do
 * with Android, so this lets `gradle -p packages/engine-core jsNodeRun` run on a
 * machine with no Android tooling at all — including the CI job that proves V-1.
 *
 * The root build ignores this file, so `./gradlew :engine-core:...` still works.
 */
pluginManagement {
    repositories {
        gradlePluginPortal()
        mavenCentral()
        google()
    }
}

dependencyResolutionManagement {
    repositories {
        mavenCentral()
        google()
    }
}

rootProject.name = "engine-core"
