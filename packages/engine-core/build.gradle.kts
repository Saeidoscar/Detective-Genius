import org.jetbrains.kotlin.gradle.ExperimentalKotlinGradlePluginApi
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    kotlin("multiplatform") version "2.5.0"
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
    /*
     * The engine uses kotlin.time.Clock, which needs an explicit opt-in on the
     * older stdlib but not on the pinned 2.5 toolchain. Declaring it here keeps
     * the source honest on both.
     */
    compilerOptions {
        optIn.add("kotlin.time.ExperimentalTime")
        /*
         * `jsMain` exports the pass-the-phone host to JavaScript
         * (`com.detectivegenius.bridge.LocalTable`). `@JsExport` is still an
         * experimental annotation, so the whole module opts in rather than each
         * file carrying the same opt-in line.
         */
        optIn.add("kotlin.js.ExperimentalJsExport")
    }

    jvm {
        compilerOptions {
            jvmTarget.set(JvmTarget.JVM_17)
        }
    }

    js(IR) {
        nodejs()
        binaries.library()
        /*
         * Executable output is what makes V-1 testable: the library target only
         * proves the engine *compiles* to JS, which was never in doubt.
         */
        binaries.executable()
    }

    @OptIn(ExperimentalKotlinGradlePluginApi::class)
    wasmJs {
        nodejs()
        binaries.library()
        binaries.executable()
    }

    sourceSets {
        commonTest.dependencies {
            implementation(kotlin("test"))
        }

        /*
         * The verification suite is compiled into the JS/Wasm executables so the
         * *same assertions* run on Node instead of being rewritten per platform.
         *
         * This is the point of V-1: the engine's behaviour must be identical off
         * the JVM, so the test must be the same test. Duplicating it would prove
         * only that a copy agrees with itself.
         */
        /*
         * The verification suite is compiled *into* the JS/Wasm executables, so
         * the exact assertions and simulation that run on the JVM run here too.
         *
         * A dependsOn(commonTest) would put the suite's `main()` in a separate
         * module, and a Kotlin/JS executable cannot resolve which main to call
         * across modules. Compiling the sources in keeps exactly one entry point:
         * the suite's own.
         */
        sourceSets.named("jsMain").configure {
            kotlin.srcDir("src/commonTest/kotlin")
            dependencies { implementation(kotlin("test")) }
        }
        sourceSets.named("wasmJsMain").configure {
            kotlin.srcDir("src/commonTest/kotlin")
            dependencies { implementation(kotlin("test")) }
        }
    }
}
