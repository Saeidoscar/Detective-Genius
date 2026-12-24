plugins {
    // No version, on purpose. The root `build.gradle.kts` declares both Kotlin
    // plugins with `apply false`, which puts them on the build's plugin classpath;
    // a subproject that names its own version then fails with "already on the
    // classpath with a different version (2.0.0)". Declaring the id alone uses the
    // version the build already resolved, which is what `networking/` gets from the
    // catalog alias and what this module gets from the same classpath entry.
    id("org.jetbrains.kotlin.jvm")
    id("org.jetbrains.kotlin.plugin.serialization")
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

    implementation(libs.kotlinx.serialization.json)
    implementation(libs.logback.classic)

    implementation(libs.hikari)
    implementation(libs.postgresql)
    implementation(libs.flyway.core)
    implementation(libs.flyway.postgresql)

    testImplementation(kotlin("test"))
    testImplementation(libs.ktor.server.test.host)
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
    testLogging {
        events("passed", "skipped", "failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    }
}
