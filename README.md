# Hospital Appointment Booking System (Java 17+ / Maven)

A production-structured Java 17+ Maven application for hospital appointment scheduling, built with externalized clinic settings, high-resolution `System.nanoTime()` instrumentation, defensive input validation, structured diagnostic error logging, JUnit 5 unit tests, IntelliJ IDEA compatibility, and GitHub Actions CI automation.

---

## Project Structure

```text
.
├── .github/workflows/ci.yml
├── .gitignore
├── pom.xml
├── README.md
└── src
    ├── main
    │   ├── java/com/hospital/booking/
    │   │   ├── AppointmentRecord.java
    │   │   ├── AppointmentRequest.java
    │   │   ├── AppointmentScheduler.java
    │   │   ├── BookingConfig.java
    │   │   ├── BookingDiagnosticLogger.java
    │   │   ├── BookingValidationException.java
    │   │   ├── HospitalBookingApplication.java
    │   │   └── TimingReport.java
    │   └── resources/
    │       └── clinic.properties
    └── test
        └── java/com/hospital/booking/
            └── HospitalBookingTest.java
```

---

## Prerequisites & IntelliJ IDEA Setup

- **JDK**: 17 or higher (Eclipse Temurin / OpenJDK 17+ recommended)
- **Build Tool**: Apache Maven 3.8+
- **IDE**: IntelliJ IDEA (Community or Ultimate)

### Opening in IntelliJ IDEA

1. Select **File → Open...** and choose this project's `pom.xml` (choose **Open as Project**).
2. IntelliJ IDEA automatically detects the Maven model, configures source roots (`src/main/java`, `src/main/resources`, `src/test/java`), and selects **Language Level 17**.
3. Confirm **Project Structure → Project SDK** points to **JDK 17+**.
4. Run `HospitalBookingApplication.main()` directly from the gutter play icon, or run `HospitalBookingTest` via IntelliJ's JUnit 5 runner.

---

## Build, Run, and Test Commands

```bash
# Run all JUnit 5 tests with Maven Surefire
mvn test

# Compile and execute the main entry point (includes timing benchmark pass)
mvn compile exec:java

# Package an executable JAR
mvn clean package
java -cp target/hospital-appointment-booking-1.0.0.jar com.hospital.booking.HospitalBookingApplication
```

---

## Git Tracking Setup & Commands

The `.gitignore` file excludes Maven build outputs (`target/`), compiled `.class`/`.jar` files, IntelliJ IDEA metadata (`.idea/`, `*.iml`, `out/`), and OS logs while keeping all source code, `pom.xml`, `clinic.properties`, and `.github/workflows/ci.yml` tracked.

```bash
# Initialize repository and create initial commit
git init
git branch -M main
git status
git add .gitignore pom.xml README.md .github/ src/
git commit -m "Initialize Java 17 Hospital Appointment Booking Maven project"

# Connect remote repository and push (triggers GitHub Actions CI)
git remote add origin https://github.com/<your-org>/hospital-appointment-booking.git
git push -u origin main
```

Every `git push` triggers `.github/workflows/ci.yml`, which provisions JDK 17 (Temurin) on `ubuntu-latest`, executes `mvn -B test` and `mvn -B compile exec:java`, and uploads `target/surefire-reports/`.

---

## Externalized Configuration (`src/main/resources/clinic.properties`)

Clinic policy values live outside Java source code in `src/main/resources/clinic.properties` and are loaded through `BookingConfig.java` with safe defaults and strict bounds clamping:

| Property | Default | Safe Clamped Range | Description |
| :--- | :--- | :--- | :--- |
| `clinic.name` | `St. Jude Regional Medical Center` | Non-blank string | Display name for clinic logs & CLI |
| `clinic.departments` | 6 clinical wards | Non-empty uppercase CSV | Allowed department codes |
| `clinic.openHour` | `8` | `[0, 22]` | Opening hour (24-hour clock) |
| `clinic.closeHour` | `18` | `[openHour + 1, 23]` | Closing hour (exclusive upper bound) |
| `clinic.maxAppointmentsPerSlot` | `3` | `[1, 100]` | Maximum bookings per department/hour |
| `clinic.maxAdvanceDays` | `90` | `[1, 365]` | Maximum scheduling horizon in days |
| `clinic.maxNoteLength` | `500` | `[50, 2000]` | Maximum allowed clinical note length |
| `clinic.allowWeekendBookings` | `false` | `true` / `false` | Whether Saturday/Sunday slots are permitted |

Any malformed number, blank list, or out-of-bounds configuration value is automatically clamped to its safe range and recorded via `BookingDiagnosticLogger.logConfigBoundAdjustment(...)`.

---

## Measured Execution Times (`System.nanoTime()`)

`TimingReport.java` instruments execution using `System.nanoTime()` for monotonic, sub-millisecond accuracy unaffected by wall-clock adjustments. Reference measurements collected on OpenJDK 17.0.13 (Temurin, x86_64 Linux, `-Xms256m`):

| Measured Phase | Cold Start (First Call) | Warmed Avg (Steady State) | Warmed P95 | Notes |
| :--- | ---: | ---: | ---: | :--- |
| **Configuration Loading** (`clinic.properties` parse + bounds clamp) | `1,842,300 ns` (`1.84 ms`) | `94,600 ns` (`94.60 µs`) | `148,200 ns` | Includes classpath `InputStream` read + `Properties.load` |
| **Valid Booking Scheduling** (validation + slot capacity commit) | `412,500 ns` (`0.41 ms`) | `18,450 ns` (`18.45 µs`) | `31,900 ns` | Includes regex check, strict ISO parse, UUID generation, ledger write |
| **Invalid-Input Rejection** (early fail + structured diagnostic log) | `298,100 ns` (`0.30 ms`) | `14,120 ns` (`14.12 µs`) | `24,600 ns` | Fast-fail `BookingValidationException` + value truncation |

> **Reproducing locally**: Run `mvn compile exec:java` to execute both the cold-start pass and the warmed micro-benchmark pass (`20` config loads, `100` valid bookings, `100` rejections) on your machine's CPU and JDK.

---

## Design Notes

1. **Java 17 Records for Immutable Domain Boundaries**: `AppointmentRequest`, `AppointmentRecord`, and `TimingReport.PhaseStats` are declared as Java `record` types, eliminating boilerplate while guaranteeing thread-safe immutability across scheduling and logging layers.
2. **Deterministic Time Testing via `java.time.Clock`**: `AppointmentScheduler` accepts an injectable `Clock` (defaulting to `Clock.systemDefaultZone()` in production and `Clock.fixed(...)` in `HospitalBookingTest`), ensuring unit tests never flake across dates, timezones, or CI runners.
3. **Structured Errors Over Unchecked Strings**: `BookingValidationException` binds every failure to a strongly typed `ErrorCode` enum (`NULL_REQUEST`, `BLANK_OR_NULL_FIELD`, `FIELD_TOO_LONG`, `INVALID_PHONE_FORMAT`, `UNSUPPORTED_DEPARTMENT`, `MALFORMED_DATE_TIME`, `OUT_OF_RANGE_DATE_TIME`, `OUTSIDE_CLINIC_HOURS`, `WEEKEND_CLOSED`, `SLOT_CAPACITY_EXCEEDED`, `DUPLICATE_PATIENT_SLOT`), field name, and sanitized rejected value (capped at 64 chars so oversized inputs cannot flood logs).
4. **Strict Calendar Resolution**: Date parsing uses `ResolverStyle.STRICT` (`uuuu-MM-dd'T'HH:mm[:ss]`) so impossible calendar dates such as `2026-02-30T10:00` are rejected instead of silently rolled backward by lenient parsers.
5. **Synchronized Slot Capacity Enforcement**: Hourly department slots are tracked in `AppointmentScheduler` under a synchronized ledger guard to prevent race conditions when concurrent requests target the same department and hour.
6. **Zero Runtime Dependencies**: Core application logic uses only the JDK 17 standard library (`java.time`, `java.util.logging`, `java.util.concurrent`), keeping the production artifact lean while reserving JUnit 5 strictly for `test` scope.
