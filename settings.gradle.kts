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

