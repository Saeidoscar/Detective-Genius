import org.jetbrains.kotlin.gradle.ExperimentalKotlinGradlePluginApi
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    kotlin("multiplatform") version "2.1.20"
}

/**
 * The canonical Detective Genius rules, as a multiplatform library.
 *
 * Targets:
 *  - `jvm`    — the host server (networking), Android, and the JVM test runner.
 *  - `js`     — a browser client via Kotlin/JS.
 *  - `wasmJs` — the target chosen for the V2 React client (decision D-1).
 *
 * There is no Android target on purpose: the V2 Android app is a Capacitor
 * shell around the web client, and the host is JVM. An Android target would
 * drag in AGP for no consumer.
 *
 * `commonMain` must contain no `java.*`, no `kotlinx.*` and no `synchronized`.
 * Platform needs enter through seams (`com.detectivegenius.platform.Lock`,
 * `kotlin.time.Clock`) rather than through `expect`/`actual`, so the same
 * sources compile under the plain `kotlinc` pipeline the legacy APK uses.
 */
kotlin {
    jvm {
        compilerOptions {
            jvmTarget.set(JvmTarget.JVM_17)
        }
    }

    js(IR) {
        nodejs()
        binaries.library()
    }

    @OptIn(ExperimentalKotlinGradlePluginApi::class)
    wasmJs {
        nodejs()
        binaries.library()
    }

    sourceSets {
        commonTest.dependencies {
            implementation(kotlin("test"))
        }
    }
}
