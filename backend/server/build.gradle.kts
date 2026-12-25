plugins {
    // This module belongs to `backend/`, which is its own Gradle build (see
    // `backend/settings.gradle.kts`), exactly like `packages/engine-core`. It is not
    // a subproject of the repository root: that build exists to produce the Android
    // APK, its plugin classpath is AGP and the shell's toolchain, and a Ktor server
    // needs none of it. Being separate also means the backend never inherits the
    // root build's Kotlin 2.0.0 — it uses 2.5.0, the compiler `engine-core` already
    // pins, so Phase 4 can consume the engine without a version bridge.
    kotlin("jvm") version "2.5.0"
    kotlin("plugin.serialization") version "2.5.0"
    application
}

/**
 * The online backend's HTTP server (Phase 1 of the online plan).
 *
 * It is a plain JVM application — Ktor on Netty — and it does **not** depend on
 * `networking/`. The LAN host is a different deployment: it binds cleartext on
 * `0.0.0.0:8099` and is deliberately never exposed to the internet. Phase 4 is
 * where the two meet, through `DetectiveHostServer`, which this module will
 * consume as a library so the rules stay in `packages/engine-core`.
 *
 * Toolchain: Java 21, the JDK pin the Android shell job already uses in CI. The
 * Kotlin plugin version comes from the version catalog like `networking/`, so
 * this module compiles with the same compiler the rest of the JVM build does.
 */
kotlin {
    jvmToolchain(21)
}

application {
    mainClass.set("com.detectivegenius.backend.MainKt")
    applicationDefaultJvmArgs = listOf("-XX:+ExitOnOutOfMemoryError")
}

dependencies {
    implementation(libs.ktor.server.core)
    implementation(libs.ktor.server.netty)
    implementation(libs.ktor.server.content.negotiation)
    implementation(libs.ktor.serialization.kotlinx.json)
    implementation(libs.ktor.server.call.logging)
    implementation(libs.ktor.server.call.id)
    implementation(libs.ktor.server.default.headers)
    implementation(libs.ktor.server.status.pages)
    implementation(libs.ktor.server.cors)
    /* Phase 6: the socket. Same Ktor version as the rest, from the one catalog. */
    implementation(libs.ktor.server.websockets)

    implementation(libs.kotlinx.serialization.json)
    implementation(libs.logback.classic)

    /*
     * The canonical rules (Phase 4). Consumed from `packages/engine-core` through the
     * composite build in `backend/settings.gradle.kts`; nothing about the game is
     * re-implemented here. Same Kotlin 2.5.0 compiler on both sides, which is why this is a
     * substitution and not a version bridge.
     */
    implementation("com.detectivegenius:engine-core")

    implementation(libs.hikari)
    implementation(libs.postgresql)
    implementation(libs.flyway.core)
    implementation(libs.flyway.postgresql)

    testImplementation(kotlin("test"))
    testImplementation(libs.ktor.server.test.host)
    testImplementation(libs.ktor.client.websockets)
    testImplementation(libs.kotlinx.coroutines.core)
}

tasks.withType<Test>().configureEach {
    useJUnitPlatform()
    // The database integration test opts in by finding these; without them it is
    // skipped rather than passing vacuously. CI supplies them from a service
    // container (see .github/workflows/ci.yml, job `backend`).
    listOf("DATABASE_URL", "DATABASE_USER", "DATABASE_PASSWORD").forEach { name ->
        System.getenv(name)?.let { environment(name, it) }
    }
    // A test that waits for something that never arrives should fail in a minute and a half,
    // not hold the job open until the workflow's own timeout. The socket suite waits on frames, so
    // "the frame never came" is a normal way for it to be wrong; this makes that a failure with a
    // name on it instead of a 40-minute silence.
    systemProperty("junit.jupiter.execution.timeout.default", "90 s")
    testLogging {
        events("passed", "skipped", "failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    }
}
