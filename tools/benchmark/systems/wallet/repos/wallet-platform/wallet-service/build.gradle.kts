plugins {
    kotlin("jvm") version "2.0.21"
    id("org.springframework.boot") version "3.3.5"
}

group = "com.example.wallet"
version = file("../VERSION").readText().trim()

kotlin { jvmToolchain(21) }

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-web")
    implementation("org.springframework.boot:spring-boot-starter-jdbc")
    implementation("net.devh:grpc-server-spring-boot-starter:3.1.0.RELEASE")
    runtimeOnly("org.postgresql:postgresql")
}
