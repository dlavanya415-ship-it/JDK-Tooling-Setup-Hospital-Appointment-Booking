package com.hospital.booking;

import com.hospital.booking.BookingValidationException.ErrorCode;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Thread-safe hospital appointment scheduling engine enforcing externalized
 * configuration rules, strict input checks, structured error reporting, and
 * nanosecond timing instrumentation.
 */
public class AppointmentScheduler {

    private static final int MAX_PATIENT_ID_LENGTH = 40;
    private static final int MIN_PATIENT_NAME_LENGTH = 2;
    private static final int MAX_PATIENT_NAME_LENGTH = 100;

    private static final Pattern ALLOWED_PHONE_CHARS = Pattern.compile("^[+()\\d\\s.-]+$");
    private static final Pattern NORMALIZED_PHONE_PATTERN = Pattern.compile("^\\+?[1-9]\\d{9,14}$");
    private static final DateTimeFormatter STRICT_DATE_TIME_FORMATTER =
            DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm[:ss]")
                    .withResolverStyle(ResolverStyle.STRICT);

    private final BookingConfig config;
    private final BookingDiagnosticLogger logger;
    private final TimingReport timingReport;
    private final Clock clock;

    private final Map<SlotKey, List<AppointmentRecord>> slotLedger = new ConcurrentHashMap<>();
    private final List<AppointmentRecord> allAppointments = Collections.synchronizedList(new ArrayList<>());

    private record SlotKey(String department, LocalDateTime slotHour) {
    }

    public AppointmentScheduler(
            BookingConfig config,
            BookingDiagnosticLogger logger,
            TimingReport timingReport) {
        this(config, logger, timingReport, Clock.systemDefaultZone());
    }

    public AppointmentScheduler(
            BookingConfig config,
            BookingDiagnosticLogger logger,
            TimingReport timingReport,
            Clock clock) {
        this.config = Objects.requireNonNull(config, "config must not be null");
        this.logger = Objects.requireNonNull(logger, "logger must not be null");
        this.timingReport = Objects.requireNonNull(timingReport, "timingReport must not be null");
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
    }

    public AppointmentRecord schedule(AppointmentRequest request) throws BookingValidationException {
        long startNanos = TimingReport.startTimer();
        try {
            AppointmentRecord record = validateAndCommit(request);
            long elapsed = TimingReport.elapsedNanos(startNanos);
            timingReport.recordValidBooking(elapsed);
            logger.logBookingSuccess(record, elapsed);
            return record;
        } catch (BookingValidationException ex) {
            long elapsed = TimingReport.elapsedNanos(startNanos);
            timingReport.recordInvalidRejection(elapsed);
            logger.logValidationFailure(ex, elapsed);
            throw ex;
        }
    }

    private AppointmentRecord validateAndCommit(AppointmentRequest request) throws BookingValidationException {
        if (request == null) {
            throw new BookingValidationException(
                    ErrorCode.NULL_REQUEST,
                    "request",
                    "<null>",
                    "AppointmentRequest must not be null");
        }

        String patientId = validateRequiredField(
                request.patientId(),
                "patientId",
                1,
                MAX_PATIENT_ID_LENGTH);

        String patientName = validateRequiredField(
                request.patientName(),
                "patientName",
                MIN_PATIENT_NAME_LENGTH,
                MAX_PATIENT_NAME_LENGTH);

        String normalizedPhone = validatePhone(request.phoneNumber());
        String normalizedDepartment = validateDepartment(request.department());
        LocalDateTime scheduledAt = validateDateTime(request.requestedDateTime());
        String sanitizedNotes = validateNotes(request.clinicalNotes());

        LocalDateTime slotHour = scheduledAt.truncatedTo(ChronoUnit.HOURS);
        SlotKey key = new SlotKey(normalizedDepartment, slotHour);

        AppointmentRecord confirmed = new AppointmentRecord(
                "APT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT),
                patientId,
                patientName,
                normalizedPhone,
                normalizedDepartment,
                scheduledAt,
                sanitizedNotes,
                clock.instant());

        synchronized (slotLedger) {
            List<AppointmentRecord> existingInSlot = slotLedger.computeIfAbsent(key, ignored -> new ArrayList<>());
            boolean duplicatePatient = existingInSlot.stream()
                    .anyMatch(existing -> existing.patientId().equalsIgnoreCase(patientId)
                            && existing.scheduledAt().equals(scheduledAt));
            if (duplicatePatient) {
                throw new BookingValidationException(
                        ErrorCode.DUPLICATE_PATIENT_SLOT,
                        "requestedDateTime",
                        scheduledAt.toString(),
                        "Patient " + patientId + " already holds an appointment in "
                                + normalizedDepartment + " at " + scheduledAt);
            }
            if (existingInSlot.size() >= config.getMaxAppointmentsPerSlot()) {
                throw new BookingValidationException(
                        ErrorCode.SLOT_CAPACITY_EXCEEDED,
                        "requestedDateTime",
                        slotHour.toString(),
                        "Hourly capacity (" + config.getMaxAppointmentsPerSlot()
                                + ") reached for " + normalizedDepartment + " at " + slotHour);
            }
            existingInSlot.add(confirmed);
            allAppointments.add(confirmed);
        }

        return confirmed;
    }

    private static String validateRequiredField(
            String rawValue,
            String fieldName,
            int minLength,
            int maxLength) throws BookingValidationException {
        if (rawValue == null || rawValue.isBlank()) {
            throw new BookingValidationException(
                    ErrorCode.BLANK_OR_NULL_FIELD,
                    fieldName,
                    rawValue,
                    fieldName + " must not be null or blank");
        }
        String trimmed = rawValue.trim();
        if (trimmed.length() < minLength) {
            throw new BookingValidationException(
                    ErrorCode.BLANK_OR_NULL_FIELD,
                    fieldName,
                    trimmed,
                    fieldName + " must contain at least " + minLength + " characters");
        }
        if (trimmed.length() > maxLength) {
            throw new BookingValidationException(
                    ErrorCode.FIELD_TOO_LONG,
                    fieldName,
                    trimmed,
                    fieldName + " exceeds maximum length of " + maxLength + " characters");
        }
        return trimmed;
    }

    private static String validatePhone(String rawPhone) throws BookingValidationException {
        if (rawPhone == null || rawPhone.isBlank()) {
            throw new BookingValidationException(
                    ErrorCode.BLANK_OR_NULL_FIELD,
                    "phoneNumber",
                    rawPhone,
                    "phoneNumber must not be null or blank");
        }
        String trimmed = rawPhone.trim();
        if (!ALLOWED_PHONE_CHARS.matcher(trimmed).matches()) {
            throw new BookingValidationException(
                    ErrorCode.INVALID_PHONE_FORMAT,
                    "phoneNumber",
                    trimmed,
                    "phoneNumber contains unsupported characters; expected 10-15 digits (optional leading +)");
        }
        String compacted = trimmed.replaceAll("[\\s().-]", "");
        if (!NORMALIZED_PHONE_PATTERN.matcher(compacted).matches()) {
            throw new BookingValidationException(
                    ErrorCode.INVALID_PHONE_FORMAT,
                    "phoneNumber",
                    trimmed,
                    "phoneNumber must contain 10-15 digits and cannot begin with 0");
        }
        return compacted;
    }

    private String validateDepartment(String rawDepartment) throws BookingValidationException {
        if (rawDepartment == null || rawDepartment.isBlank()) {
            throw new BookingValidationException(
                    ErrorCode.BLANK_OR_NULL_FIELD,
                    "department",
                    rawDepartment,
                    "department must not be null or blank");
        }
        String normalized = rawDepartment.trim().toUpperCase(Locale.ROOT);
        if (!config.getSupportedDepartments().contains(normalized)) {
            throw new BookingValidationException(
                    ErrorCode.UNSUPPORTED_DEPARTMENT,
                    "department",
                    normalized,
                    "Unsupported department '" + normalized + "'. Supported: " + config.getSupportedDepartments());
        }
        return normalized;
    }

    private LocalDateTime validateDateTime(String rawDateTime) throws BookingValidationException {
        if (rawDateTime == null || rawDateTime.isBlank()) {
            throw new BookingValidationException(
                    ErrorCode.BLANK_OR_NULL_FIELD,
                    "requestedDateTime",
                    rawDateTime,
                    "requestedDateTime must not be null or blank");
        }
        String trimmed = rawDateTime.trim();
        final LocalDateTime parsed;
        try {
            parsed = LocalDateTime.parse(trimmed, STRICT_DATE_TIME_FORMATTER);
        } catch (DateTimeParseException ex) {
            throw new BookingValidationException(
                    ErrorCode.MALFORMED_DATE_TIME,
                    "requestedDateTime",
                    trimmed,
                    "requestedDateTime must use strict ISO-8601 format yyyy-MM-dd'T'HH:mm");
        }

        LocalDateTime now = LocalDateTime.now(clock);
        if (parsed.isBefore(now)) {
            throw new BookingValidationException(
                    ErrorCode.OUT_OF_RANGE_DATE_TIME,
                    "requestedDateTime",
                    trimmed,
                    "requestedDateTime cannot be in the past");
        }
        LocalDateTime maxAllowed = now.plusDays(config.getMaxAdvanceDays());
        if (parsed.isAfter(maxAllowed)) {
            throw new BookingValidationException(
                    ErrorCode.OUT_OF_RANGE_DATE_TIME,
                    "requestedDateTime",
                    trimmed,
                    "requestedDateTime exceeds maxAdvanceDays (" + config.getMaxAdvanceDays() + " days)");
        }

        DayOfWeek day = parsed.getDayOfWeek();
        if (!config.isAllowWeekendBookings()
                && (day == DayOfWeek.SATURDAY || day == DayOfWeek.SUNDAY)) {
            throw new BookingValidationException(
                    ErrorCode.WEEKEND_CLOSED,
                    "requestedDateTime",
                    trimmed,
                    "Clinic is closed for weekend bookings (" + day + ")");
        }

        int hour = parsed.getHour();
        if (hour < config.getOpenHour() || hour >= config.getCloseHour()) {
            throw new BookingValidationException(
                    ErrorCode.OUTSIDE_CLINIC_HOURS,
                    "requestedDateTime",
                    trimmed,
                    String.format(
                            Locale.ROOT,
                            "Appointment hour %02d:00 is outside clinic hours (%02d:00 - %02d:00)",
                            hour,
                            config.getOpenHour(),
                            config.getCloseHour()));
        }
        return parsed;
    }

    private String validateNotes(String rawNotes) throws BookingValidationException {
        if (rawNotes == null) {
            return "";
        }
        String trimmed = rawNotes.trim();
        if (trimmed.length() > config.getMaxNoteLength()) {
            throw new BookingValidationException(
                    ErrorCode.FIELD_TOO_LONG,
                    "clinicalNotes",
                    trimmed,
                    "clinicalNotes length (" + trimmed.length()
                            + ") exceeds configured maxNoteLength (" + config.getMaxNoteLength() + ")");
        }
        return trimmed;
    }

    public List<AppointmentRecord> getScheduledAppointments() {
        synchronized (allAppointments) {
            return List.copyOf(allAppointments);
        }
    }

    public BookingConfig getConfig() {
        return config;
    }
}
