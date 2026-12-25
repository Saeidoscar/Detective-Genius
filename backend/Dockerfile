# The online backend, as an image.
#
# Build from the **repository root**, because the backend is a Gradle build of its own that reaches
# up for the version catalog and across for the engine:
#
#   docker build -f backend/Dockerfile -t detective-genius-backend .
#
# Two stages, and the split is the point: the first one needs a JDK, a Gradle and the whole source
# tree; the second one needs a JRE and a directory of jars. Nothing from the build stage — caches,
# sources, the Kotlin compiler — reaches the shipped image.
#
# Pinned base tags, like every other version in this repository: `21-jdk` and `21-jre` follow a
# moving major, but the Gradle version is exact so a rebuild of the same commit produces the same
# jars. Updating either is a deliberate act, not a Tuesday.

# --- build -------------------------------------------------------------------------------------
FROM gradle:8.14-jdk21 AS build

WORKDIR /workspace

# The Gradle image runs as `gradle`, so the tree it builds has to belong to it: Gradle writes
# `.gradle/` next to every settings file it loads and `build/` next to every project.
RUN chown gradle:gradle /workspace

# Only what the build reads. Copying the repository would put `apps/`, the Android shell and the
# tests into the image layer, and a layer keeps what was baked into it.
COPY --chown=gradle:gradle gradle/libs.versions.toml gradle/libs.versions.toml
COPY --chown=gradle:gradle backend/ backend/
COPY --chown=gradle:gradle packages/engine-core/ packages/engine-core/

# `installDist` is the application plugin's distribution: a start script and `lib/*.jar`. It is
# preferred over a fat jar because the jars stay separate (a stack trace names the library) and the
# runtime image can be inspected without unpacking anything.
RUN gradle -p backend --no-daemon --console=plain :server:installDist

# --- runtime ------------------------------------------------------------------------------------
FROM eclipse-temurin:21-jre-alpine

# A dedicated user: nothing in this image needs to be root, and a process that cannot write to its
# own tree cannot be made to keep state that a restart would then resurrect.
RUN addgroup -g 10001 -S app && adduser -u 10001 -S -G app -h /app app

WORKDIR /app
COPY --from=build /workspace/backend/server/build/install/server /app
USER 10001

# Documented, not required: the deployment chooses its own port through APP_PORT.
EXPOSE 8080

# Liveness only — readiness needs the database and answers 503 while migrations run, which is a
# reason to keep routing traffic away, not a reason to restart the container.
HEALTHCHECK --interval=15s --timeout=3s --start-period=40s --retries=4 \
    CMD wget -q -O - http://127.0.0.1:8080/health/live > /dev/null || exit 1

# The start script the application plugin generates; `JAVA_OPTS` reaches the JVM through it.
ENTRYPOINT ["/app/bin/server"]
