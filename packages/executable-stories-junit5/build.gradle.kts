plugins {
    kotlin("jvm") version "2.4.21"
    id("com.vanniktech.maven.publish") version "0.30.0"
    id("org.jlleitschuh.gradle.ktlint") version "14.2.0"
    id("io.gitlab.arturbosch.detekt") version "1.23.8"
}

group = "io.github.jagreehal"
version = "0.1.0"

java {
    sourceCompatibility = JavaVersion.VERSION_21
    targetCompatibility = JavaVersion.VERSION_21
}

mavenPublishing {
    publishToMavenCentral(com.vanniktech.maven.publish.SonatypeHost.CENTRAL_PORTAL)
    // Sign only when a signing key is configured. The release workflow sets
    // ORG_GRADLE_PROJECT_signingInMemoryKey, so Maven Central publishes are
    // signed; local `publishToMavenLocal` (dev shells, the devcontainer's
    // postCreate) has no key and does not need signatures, so it just works.
    if (project.findProperty("signingInMemoryKey") != null) {
        signAllPublications()
    }

    pom {
        name.set("executable-stories-junit5")
        description.set("JUnit 5 adapter for executable-stories BDD documentation.")
        url.set("https://github.com/jagreehal/executable-stories")

        licenses {
            license {
                name.set("Apache-2.0")
                url.set("https://www.apache.org/licenses/LICENSE-2.0")
            }
        }

        developers {
            developer {
                id.set("jagreehal")
                name.set("Jag Reehal")
            }
        }

        scm {
            url.set("https://github.com/jagreehal/executable-stories")
            connection.set("scm:git:https://github.com/jagreehal/executable-stories.git")
            developerConnection.set("scm:git:ssh://git@github.com/jagreehal/executable-stories.git")
        }
    }
}

repositories {
    mavenCentral()
}

kotlin {
    jvmToolchain(21)
}

dependencies {
    implementation("com.fasterxml.jackson.core:jackson-databind:2.23.1")
    implementation("com.fasterxml.jackson.module:jackson-module-kotlin:2.23.1")

    compileOnly("org.junit.jupiter:junit-jupiter:5.14.5")
    compileOnly("org.junit.platform:junit-platform-launcher:1.14.5")
    compileOnly("io.opentelemetry:opentelemetry-api:1.69.1")

    testImplementation("org.junit.jupiter:junit-jupiter:5.14.5")
    testImplementation("org.junit.platform:junit-platform-launcher:1.14.5")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher:1.14.5")
}

tasks.test {
    useJUnitPlatform()
}

tasks.withType<org.jetbrains.kotlin.gradle.tasks.KotlinCompile>().configureEach {
    compilerOptions {
        allWarningsAsErrors.set(true)
    }
}

detekt {
    buildUponDefaultConfig = true
    baseline = file("detekt-baseline.xml")
}
