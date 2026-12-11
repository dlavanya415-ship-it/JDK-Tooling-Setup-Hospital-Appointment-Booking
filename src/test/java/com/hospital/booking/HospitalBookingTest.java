package com.hospital.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.hospital.booking.BookingValidationException.ErrorCode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Properties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class HospitalBookingTest {

    // Monday 2026-06-01T09:00:00Z — deterministic weekday anchor for all tests
    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-06-01T09:00:00Z"), ZoneOffset.UTC);

    private BookingDiagnosticLogger logger;
    private TimingReport timingReport;
    private BookingConfig config;
    private AppointmentScheduler scheduler;

    @BeforeEach
    void setUp() {
        logger = new BookingDiagnosticLogger();
        timingReport = new TimingReport();
        config = BookingConfig.loadFromClasspath(logger);
        scheduler = new AppointmentScheduler(config, logger, timingReport, FIXED_CLOCK);
    }

    @Test
    @DisplayName("Valid booking succeeds with normalized department and phone")
    void validBookingSucceeds() throws BookingValidationException {
        AppointmentRequest request = new AppointmentRequest(
                "PAT-9001",
                "Dr. Clara Oswald",
                "+1 (415) 555-0199",
                " cardiology ",
                "2026-06-02T10:30",
                "Follow-up echocardiogram review.");

        AppointmentRecord record = scheduler.schedule(request);

        assertNotNull(record.bookingId());
        assertTrue(record.bookingId().startsWith("APT-"));
        assertEquals("CARDIOLOGY", record.department());
        assertEquals("+14155550199", record.phoneNumber());
        assertEquals(LocalDateTime.of(2026, 6, 2, 10, 30), record.scheduledAt());
        assertEquals(1, timingReport.getValidBookingStats().sampleCount());
        assertTrue(timingReport.getValidBookingStats().minNanos() >= 0L);
    }

    @Test
    @DisplayName("Optional null clinical notes default cleanly to empty string")
    void optionalNullNotesAllowed() throws BookingValidationException {
        AppointmentRequest request = new AppointmentRequest(
                "PAT-9002",
                "Arthur Pendelton",
                "+14155550120",
                "PEDIATRICS",
                "2026-06-03T11:00",
                null);

        AppointmentRecord record = scheduler.schedule(request);

        assertEquals("", record.clinicalNotes());
        assertEquals(1, scheduler.getScheduledAppointments().size());
    }

    @Test
    @DisplayName("Null request throws BookingValidationException with NULL_REQUEST")
    void nullRequestRejected() {
        BookingValidationException ex = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(null));

        assertEquals(ErrorCode.NULL_REQUEST, ex.getErrorCode());
        assertEquals(1, timingReport.getInvalidRejectionStats().sampleCount());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   ", "\t\n"})
    @DisplayName("Blank or null patientName is rejected")
    void blankOrNullPatientNameRejected(String invalidName) {
        AppointmentRequest request = new AppointmentRequest(
                "PAT-9003",
                invalidName,
                "+14155550133",
                "DERMATOLOGY",
                "2026-06-02T11:00",
                "Routine check");

        BookingValidationException ex = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(request));

        assertEquals(ErrorCode.BLANK_OR_NULL_FIELD, ex.getErrorCode());
        assertEquals("patientName", ex.getFieldName());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   ", "12345", "555-CALL-NOW", "0001234567", "+0123456789", "++14155550100"})
    @DisplayName("Invalid and malformed phone numbers are rejected")
    void invalidPhoneFormatsRejected(String invalidPhone) {
        AppointmentRequest request = new AppointmentRequest(
                "PAT-9004",
                "Liam Chen",
                invalidPhone,
                "GENERAL_MEDICINE",
                "2026-06-02T14:00",
                "Annual physical");

        BookingValidationException ex = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(request));

        assertTrue(
                ex.getErrorCode() == ErrorCode.INVALID_PHONE_FORMAT
                        || ex.getErrorCode() == ErrorCode.BLANK_OR_NULL_FIELD);
        assertEquals("phoneNumber", ex.getFieldName());
    }

    @ParameterizedTest
    @ValueSource(strings = {"ASTROLOGY", "UNKNOWN_WARD", "DENTISTRY_99"})
    @DisplayName("Unsupported departments are rejected")
    void unsupportedDepartmentRejected(String badDepartment) {
        AppointmentRequest request = new AppointmentRequest(
                "PAT-9005",
                "Maya Patel",
                "+14155550144",
                badDepartment,
                "2026-06-02T15:00",
                "Consultation");

        BookingValidationException ex = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(request));

        assertEquals(ErrorCode.UNSUPPORTED_DEPARTMENT, ex.getErrorCode());
        assertEquals("department", ex.getFieldName());
    }

    @ParameterizedTest
    @ValueSource(strings = {"2026/06/02 10:30", "02-06-2026T10:30", "2026-02-30T10:00", "not-a-timestamp"})
    @DisplayName("Malformed dates and invalid calendar dates are rejected strictly")
    void malformedDateTimeRejected(String badDate) {
        AppointmentRequest request = new AppointmentRequest(
                "PAT-9006",
                "Noah Brooks",
                "+14155550155",
                "NEUROLOGY",
                badDate,
                "Migraine evaluation");

        BookingValidationException ex = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(request));

        assertEquals(ErrorCode.MALFORMED_DATE_TIME, ex.getErrorCode());
        assertEquals("requestedDateTime", ex.getFieldName());
    }

    @Test
    @DisplayName("Oversized clinicalNotes exceeding maxNoteLength is rejected")
    void oversizedNotesRejected() {
        String hugeNotes = "X".repeat(config.getMaxNoteLength() + 5000);
        AppointmentRequest request = new AppointmentRequest(
                "PAT-9007",
                "Sophia Alvarez",
                "+14155550166",
                "ORTHOPEDICS",
                "2026-06-04T10:00",
                hugeNotes);

        BookingValidationException ex = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(request));

        assertEquals(ErrorCode.FIELD_TOO_LONG, ex.getErrorCode());
        assertEquals("clinicalNotes", ex.getFieldName());
        assertTrue(ex.getRejectedValue().length() <= 64);
    }

    @Test
    @DisplayName("Out-of-range past and far-future dates are rejected")
    void outOfRangeDatesRejected() {
        AppointmentRequest pastRequest = new AppointmentRequest(
                "PAT-9008",
                "Past Patient",
                "+14155550170",
                "CARDIOLOGY",
                "2026-05-20T10:00",
                "Past date");

        BookingValidationException pastEx = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(pastRequest));
        assertEquals(ErrorCode.OUT_OF_RANGE_DATE_TIME, pastEx.getErrorCode());

        AppointmentRequest farFutureRequest = new AppointmentRequest(
                "PAT-9009",
                "Far Future Patient",
                "+14155550171",
                "CARDIOLOGY",
                "2030-06-02T10:00",
                "Beyond maxAdvanceDays");

        BookingValidationException futureEx = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(farFutureRequest));
        assertEquals(ErrorCode.OUT_OF_RANGE_DATE_TIME, futureEx.getErrorCode());
    }

    @Test
    @DisplayName("Outside clinic hours and weekend bookings are rejected")
    void outsideClinicHoursAndWeekendsRejected() {
        AppointmentRequest earlyMorning = new AppointmentRequest(
                "PAT-9010",
                "Early Bird",
                "+14155550180",
                "GENERAL_MEDICINE",
                "2026-06-02T06:30",
                "Before opening hour");

        BookingValidationException earlyEx = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(earlyMorning));
        assertEquals(ErrorCode.OUTSIDE_CLINIC_HOURS, earlyEx.getErrorCode());

        // 2026-06-06 is Saturday
        AppointmentRequest saturday = new AppointmentRequest(
                "PAT-9011",
                "Weekend Visitor",
                "+14155550181",
                "GENERAL_MEDICINE",
                "2026-06-06T11:00",
                "Weekend check");

        BookingValidationException weekendEx = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(saturday));
        assertEquals(ErrorCode.WEEKEND_CLOSED, weekendEx.getErrorCode());
    }

    @Test
    @DisplayName("Slot capacity limit and duplicate patient slot are enforced")
    void slotCapacityAndDuplicateChecksEnforced() throws BookingValidationException {
        String slot = "2026-06-03T13:00";

        for (int i = 1; i <= config.getMaxAppointmentsPerSlot(); i++) {
            scheduler.schedule(new AppointmentRequest(
                    "PAT-CAP-" + i,
                    "Capacity Patient " + i,
                    "+1415555020" + i,
                    "DERMATOLOGY",
                    slot,
                    "Skin check"));
        }

        BookingValidationException dupEx = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(new AppointmentRequest(
                        "PAT-CAP-1",
                        "Capacity Patient 1",
                        "+14155550201",
                        "DERMATOLOGY",
                        slot,
                        "Duplicate")));
        assertEquals(ErrorCode.DUPLICATE_PATIENT_SLOT, dupEx.getErrorCode());

        BookingValidationException capEx = assertThrows(
                BookingValidationException.class,
                () -> scheduler.schedule(new AppointmentRequest(
                        "PAT-CAP-OVER",
                        "Overflow Patient",
                        "+14155550299",
                        "DERMATOLOGY",
                        "2026-06-03T13:15",
                        "Exceeds hourly capacity")));
        assertEquals(ErrorCode.SLOT_CAPACITY_EXCEEDED, capEx.getErrorCode());
    }

    @Test
    @DisplayName("BookingConfig clamps out-of-range externalized properties safely")
    void externalConfigBoundsClampingWorks() {
        Properties extremeProps = new Properties();
        extremeProps.setProperty("clinic.name", "   ");
        extremeProps.setProperty("clinic.departments", "   ");
        extremeProps.setProperty("clinic.openHour", "-10");
        extremeProps.setProperty("clinic.closeHour", "99");
        extremeProps.setProperty("clinic.maxAppointmentsPerSlot", "5000");
        extremeProps.setProperty("clinic.maxAdvanceDays", "0");
        extremeProps.setProperty("clinic.maxNoteLength", "999999");
        extremeProps.setProperty("clinic.allowWeekendBookings", "not-a-boolean");

        BookingDiagnosticLogger boundsLogger = new BookingDiagnosticLogger();
        BookingConfig safeConfig = BookingConfig.fromProperties(extremeProps, boundsLogger);

        assertEquals(BookingConfig.DEFAULT_CLINIC_NAME, safeConfig.getClinicName());
        assertEquals(BookingConfig.DEFAULT_DEPARTMENTS, safeConfig.getSupportedDepartments());
        assertEquals(BookingConfig.MIN_OPEN_HOUR, safeConfig.getOpenHour());
        assertEquals(BookingConfig.MAX_CLOSE_HOUR, safeConfig.getCloseHour());
        assertEquals(BookingConfig.MAX_SLOT_CAPACITY, safeConfig.getMaxAppointmentsPerSlot());
        assertEquals(BookingConfig.MIN_ADVANCE_DAYS, safeConfig.getMaxAdvanceDays());
        assertEquals(BookingConfig.MAX_NOTE_LENGTH, safeConfig.getMaxNoteLength());
        assertFalse(safeConfig.isAllowWeekendBookings());
        assertFalse(boundsLogger.getRecentEntries().isEmpty());
    }

    @Test
    @DisplayName("TimingReport records System.nanoTime() samples for config load, valid booking, and rejection")
    void timingReportRecordsAllPhases() throws BookingValidationException {
        long cfgStart = TimingReport.startTimer();
        BookingConfig loaded = BookingConfig.loadFromClasspath(logger);
        timingReport.recordConfigLoad(TimingReport.elapsedNanos(cfgStart));

        AppointmentScheduler localScheduler = new AppointmentScheduler(loaded, logger, timingReport, FIXED_CLOCK);
        localScheduler.schedule(new AppointmentRequest(
                "PAT-TIME-1",
                "Timing Valid",
                "+14155550901",
                "CARDIOLOGY",
                "2026-06-05T09:30",
                "Timing check"));

        assertThrows(BookingValidationException.class, () -> localScheduler.schedule(new AppointmentRequest(
                "PAT-TIME-2",
                "Timing Invalid",
                "BAD",
                "CARDIOLOGY",
                "2026-06-05T09:30",
                "Timing rejection")));

        assertEquals(1, timingReport.getConfigLoadStats().sampleCount());
        assertEquals(1, timingReport.getValidBookingStats().sampleCount());
        assertEquals(1, timingReport.getInvalidRejectionStats().sampleCount());
        assertTrue(timingReport.renderSummary().contains("Configuration Loading"));
    }
}
