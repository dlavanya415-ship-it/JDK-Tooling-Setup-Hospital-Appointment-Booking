package com.hospital.booking;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Main entry point for the Hospital Appointment Booking system.
 * Loads externalized clinic configuration, executes representative valid and
 * invalid booking workflows with structured error handling, runs a measured
 * timing pass, and prints the System.nanoTime() benchmark report.
 */
public class HospitalBookingApplication {

    private static final DateTimeFormatter ISO_MINUTE = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");

    public static void main(String[] args) {
        BookingDiagnosticLogger logger = new BookingDiagnosticLogger();
        TimingReport timingReport = new TimingReport();

        long configStart = TimingReport.startTimer();
        BookingConfig config = BookingConfig.loadFromClasspath(logger);
        long configDuration = TimingReport.elapsedNanos(configStart);
        timingReport.recordConfigLoad(configDuration);
        logger.logConfigLoaded(config, configDuration);

        AppointmentScheduler scheduler = new AppointmentScheduler(config, logger, timingReport);
        LocalDate nextWeekday = findNextWeekday(LocalDate.now().plusDays(2));
        String validSlotOne = LocalDateTime.of(nextWeekday, java.time.LocalTime.of(10, 30)).format(ISO_MINUTE);
        String validSlotTwo = LocalDateTime.of(nextWeekday, java.time.LocalTime.of(14, 15)).format(ISO_MINUTE);

        System.out.println("=== " + config.getClinicName() + " - Appointment Booking CLI ===");
        System.out.println("Supported Departments: " + config.getSupportedDepartments());
        System.out.printf("Clinic Hours: %02d:00 - %02d:00 | Slot Capacity: %d | Max Note Length: %d%n%n",
                config.getOpenHour(),
                config.getCloseHour(),
                config.getMaxAppointmentsPerSlot(),
                config.getMaxNoteLength());

        List<AppointmentRequest> demoRequests = List.of(
                new AppointmentRequest(
                        "PAT-1001",
                        "Elena Vance",
                        "+1 (415) 555-0142",
                        "CARDIOLOGY",
                        validSlotOne,
                        "Annual resting ECG and blood pressure review."),
                new AppointmentRequest(
                        "PAT-1002",
                        "Marcus Sterling",
                        "+14155550198",
                        "ORTHOPEDICS",
                        validSlotTwo,
                        "Right knee follow-up after physical therapy."),
                new AppointmentRequest(
                        "   ",
                        "Blank Patient",
                        "+14155550111",
                        "GENERAL_MEDICINE",
                        validSlotOne,
                        "Should fail blank patientId check."),
                new AppointmentRequest(
                        "PAT-1003",
                        "Invalid Phone Case",
                        "555-CALL-DOC",
                        "DERMATOLOGY",
                        validSlotOne,
                        "Should fail phone format validation."),
                new AppointmentRequest(
                        "PAT-1004",
                        "Unknown Dept Case",
                        "+14155550177",
                        "ASTROLOGY",
                        validSlotOne,
                        "Should fail unsupported department validation."),
                new AppointmentRequest(
                        "PAT-1005",
                        "Malformed Date Case",
                        "+14155550166",
                        "NEUROLOGY",
                        "2026/12/15 10:30",
                        "Should fail strict ISO date-time validation."),
                new AppointmentRequest(
                        "PAT-1006",
                        "Oversized Note Case",
                        "+14155550155",
                        "PEDIATRICS",
                        validSlotOne,
                        "N".repeat(config.getMaxNoteLength() + 150))
        );

        for (AppointmentRequest request : demoRequests) {
            try {
                AppointmentRecord confirmed = scheduler.schedule(request);
                System.out.printf("[CONFIRMED] %s | %s (%s) -> %s at %s%n",
                        confirmed.bookingId(),
                        confirmed.patientName(),
                        confirmed.patientId(),
                        confirmed.department(),
                        confirmed.scheduledAt());
            } catch (BookingValidationException ex) {
                System.out.printf("[REJECTED]  %s%n", ex.toStructuredSummary());
            }
        }

        // Warmed micro-benchmark pass for repeatable timing numbers
        runTimingBenchmarkPass(config, nextWeekday);

        System.out.println();
        System.out.print(timingReport.renderSummary());
    }

    private static void runTimingBenchmarkPass(BookingConfig config, LocalDate nextWeekday) {
        BookingDiagnosticLogger silentLogger = new BookingDiagnosticLogger();
        TimingReport benchReport = new TimingReport();
        for (int i = 0; i < 20; i++) {
            long start = TimingReport.startTimer();
            BookingConfig.loadFromClasspath(silentLogger);
            benchReport.recordConfigLoad(TimingReport.elapsedNanos(start));
        }

        AppointmentScheduler benchScheduler = new AppointmentScheduler(config, silentLogger, benchReport);
        for (int i = 0; i < 100; i++) {
            LocalDate day = findNextWeekday(nextWeekday.plusDays(i / 4));
            String slot = LocalDateTime.of(day, java.time.LocalTime.of(9 + (i % 8), 0)).format(ISO_MINUTE);
            try {
                benchScheduler.schedule(new AppointmentRequest(
                        "BENCH-" + i,
                        "Benchmark Patient " + i,
                        "+1415555" + String.format("%04d", 1000 + i),
                        "GENERAL_MEDICINE",
                        slot,
                        "Routine checkup benchmark entry."));
            } catch (BookingValidationException ignored) {
                // Handled inside scheduler timing metrics
            }

            try {
                benchScheduler.schedule(new AppointmentRequest(
                        "BENCH-BAD-" + i,
                        "Invalid Benchmark",
                        "BAD-PHONE",
                        "CARDIOLOGY",
                        slot,
                        "Invalid benchmark case."));
            } catch (BookingValidationException ignored) {
                // Expected rejection measured by scheduler timing metrics
            }
        }

        System.out.println("\n--- Warmed Micro-Benchmark (20 Config Loads, 100 Valid Bookings, 100 Rejections) ---");
        System.out.print(benchReport.renderSummary());
    }

    private static LocalDate findNextWeekday(LocalDate candidate) {
        LocalDate current = candidate;
        while (current.getDayOfWeek() == DayOfWeek.SATURDAY || current.getDayOfWeek() == DayOfWeek.SUNDAY) {
            current = current.plusDays(1);
        }
        return current;
    }
}
