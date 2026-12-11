package com.hospital.booking;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.logging.Level;
import java.util.logging.Logger;

/**
 * Structured diagnostic logger built on java.util.logging that records
 * configuration loading, bounds clamping, successful bookings, and validation
 * failures in a consistent key=value format.
 */
public class BookingDiagnosticLogger {

    private static final Logger JUL_LOGGER = Logger.getLogger(BookingDiagnosticLogger.class.getName());
    private final List<String> recentEntries = Collections.synchronizedList(new ArrayList<>());

    public void logConfigLoaded(BookingConfig config, long durationNanos) {
        String entry = formatEntry(
                "INFO",
                "CONFIG_LOADED",
                "NONE",
                "clinic.properties",
                String.format(
                        Locale.ROOT,
                        "clinic=\"%s\" hours=%02d-%02d maxSlot=%d maxAdvanceDays=%d maxNoteLength=%d departments=%d durationNs=%d",
                        config.getClinicName(),
                        config.getOpenHour(),
                        config.getCloseHour(),
                        config.getMaxAppointmentsPerSlot(),
                        config.getMaxAdvanceDays(),
                        config.getMaxNoteLength(),
                        config.getSupportedDepartments().size(),
                        durationNanos));
        recordAndEmit(Level.INFO, entry);
    }

    public void logConfigBoundAdjustment(String property, String rawValue, String safeValue) {
        String entry = formatEntry(
                "WARN",
                "CONFIG_BOUNDS_ADJUSTED",
                "OUT_OF_BOUNDS_CONFIG",
                property,
                String.format(
                        "raw=\"%s\" clampedTo=\"%s\"",
                        sanitize(rawValue),
                        sanitize(safeValue)));
        recordAndEmit(Level.WARNING, entry);
    }

    public void logBookingSuccess(AppointmentRecord record, long durationNanos) {
        String entry = formatEntry(
                "INFO",
                "APPOINTMENT_SCHEDULED",
                "NONE",
                "bookingId",
                String.format(
                        Locale.ROOT,
                        "bookingId=%s patientId=%s department=%s scheduledAt=%s durationNs=%d",
                        record.bookingId(),
                        record.patientId(),
                        record.department(),
                        record.scheduledAt(),
                        durationNanos));
        recordAndEmit(Level.INFO, entry);
    }

    public void logValidationFailure(BookingValidationException ex, long durationNanos) {
        String entry = formatEntry(
                "WARN",
                "VALIDATION_REJECTED",
                ex.getErrorCode().name(),
                ex.getFieldName(),
                String.format(
                        Locale.ROOT,
                        "rejectedValue=\"%s\" detail=\"%s\" durationNs=%d",
                        sanitize(ex.getRejectedValue()),
                        sanitize(ex.getMessage()),
                        durationNanos));
        recordAndEmit(Level.WARNING, entry);
    }

    public void logInfo(String event, String detail) {
        String entry = formatEntry("INFO", sanitize(event), "NONE", "application", sanitize(detail));
        recordAndEmit(Level.INFO, entry);
    }

    public List<String> getRecentEntries() {
        synchronized (recentEntries) {
            return List.copyOf(recentEntries);
        }
    }

    private void recordAndEmit(Level level, String entry) {
        recentEntries.add(entry);
        if (JUL_LOGGER.isLoggable(level)) {
            JUL_LOGGER.log(level, entry);
        }
    }

    private static String formatEntry(String level, String event, String code, String field, String detail) {
        return String.format(
                "[BOOKING-DIAG] ts=%s level=%s event=%s code=%s field=%s %s",
                Instant.now(),
                level,
                event,
                code,
                field,
                detail);
    }

    private static String sanitize(String input) {
        if (input == null) {
            return "<null>";
        }
        String normalized = input.replace("\r", " ").replace("\n", " ").trim();
        if (normalized.length() > 96) {
            return normalized.substring(0, 93) + "...";
        }
        return normalized;
    }
}
