package com.hospital.booking;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Objects;
import java.util.Properties;
import java.util.Set;

/**
 * Externalized clinic configuration loaded from {@code clinic.properties}
 * with deterministic defaults and strict numeric bounds checking.
 */
public final class BookingConfig {

    public static final String DEFAULT_RESOURCE_NAME = "/clinic.properties";

    public static final String DEFAULT_CLINIC_NAME = "St. Jude Regional Medical Center";
    public static final Set<String> DEFAULT_DEPARTMENTS = Set.of(
            "CARDIOLOGY",
            "NEUROLOGY",
            "ORTHOPEDICS",
            "PEDIATRICS",
            "GENERAL_MEDICINE",
            "DERMATOLOGY");
    public static final int DEFAULT_OPEN_HOUR = 8;
    public static final int DEFAULT_CLOSE_HOUR = 18;
    public static final int DEFAULT_MAX_APPOINTMENTS_PER_SLOT = 3;
    public static final int DEFAULT_MAX_ADVANCE_DAYS = 90;
    public static final int DEFAULT_MAX_NOTE_LENGTH = 500;
    public static final boolean DEFAULT_ALLOW_WEEKEND_BOOKINGS = false;

    public static final int MIN_OPEN_HOUR = 0;
    public static final int MAX_OPEN_HOUR = 22;
    public static final int MAX_CLOSE_HOUR = 23;
    public static final int MIN_SLOT_CAPACITY = 1;
    public static final int MAX_SLOT_CAPACITY = 100;
    public static final int MIN_ADVANCE_DAYS = 1;
    public static final int MAX_ADVANCE_DAYS = 365;
    public static final int MIN_NOTE_LENGTH = 50;
    public static final int MAX_NOTE_LENGTH = 2000;

    private final String clinicName;
    private final Set<String> supportedDepartments;
    private final int openHour;
    private final int closeHour;
    private final int maxAppointmentsPerSlot;
    private final int maxAdvanceDays;
    private final int maxNoteLength;
    private final boolean allowWeekendBookings;

    private BookingConfig(
            String clinicName,
            Set<String> supportedDepartments,
            int openHour,
            int closeHour,
            int maxAppointmentsPerSlot,
            int maxAdvanceDays,
            int maxNoteLength,
            boolean allowWeekendBookings) {
        this.clinicName = clinicName;
        this.supportedDepartments = Collections.unmodifiableSet(new LinkedHashSet<>(supportedDepartments));
        this.openHour = openHour;
        this.closeHour = closeHour;
        this.maxAppointmentsPerSlot = maxAppointmentsPerSlot;
        this.maxAdvanceDays = maxAdvanceDays;
        this.maxNoteLength = maxNoteLength;
        this.allowWeekendBookings = allowWeekendBookings;
    }

    public static BookingConfig loadFromClasspath(BookingDiagnosticLogger logger) {
        return loadFromClasspath(DEFAULT_RESOURCE_NAME, logger);
    }

    public static BookingConfig loadFromClasspath(String resourcePath, BookingDiagnosticLogger logger) {
        Properties props = new Properties();
        String effectivePath = Objects.requireNonNull(resourcePath, "resourcePath must not be null");
        try (InputStream stream = BookingConfig.class.getResourceAsStream(effectivePath)) {
            if (stream != null) {
                props.load(stream);
            } else if (logger != null) {
                logger.logConfigBoundAdjustment("resource", effectivePath, "defaults (resource missing)");
            }
        } catch (IOException ex) {
            if (logger != null) {
                logger.logConfigBoundAdjustment("resource", effectivePath, "defaults (IO error: " + ex.getMessage() + ")");
            }
        }
        return fromProperties(props, logger);
    }

    public static BookingConfig loadFromFile(Path filePath, BookingDiagnosticLogger logger) throws IOException {
        Properties props = new Properties();
        try (InputStream stream = Files.newInputStream(Objects.requireNonNull(filePath, "filePath must not be null"))) {
            props.load(stream);
        }
        return fromProperties(props, logger);
    }

    public static BookingConfig fromProperties(Properties props, BookingDiagnosticLogger logger) {
        Properties source = props == null ? new Properties() : props;

        String rawClinicName = source.getProperty("clinic.name");
        String clinicName = (rawClinicName == null || rawClinicName.isBlank())
                ? DEFAULT_CLINIC_NAME
                : rawClinicName.trim();
        if (rawClinicName != null && rawClinicName.isBlank() && logger != null) {
            logger.logConfigBoundAdjustment("clinic.name", rawClinicName, clinicName);
        }

        Set<String> departments = parseDepartments(source.getProperty("clinic.departments"), logger);

        int openHour = parseAndClampInt(
                source,
                "clinic.openHour",
                DEFAULT_OPEN_HOUR,
                MIN_OPEN_HOUR,
                MAX_OPEN_HOUR,
                logger);

        int rawCloseHour = parseAndClampInt(
                source,
                "clinic.closeHour",
                DEFAULT_CLOSE_HOUR,
                openHour + 1,
                MAX_CLOSE_HOUR,
                logger);
        int closeHour = Math.max(openHour + 1, Math.min(MAX_CLOSE_HOUR, rawCloseHour));

        int maxAppointmentsPerSlot = parseAndClampInt(
                source,
                "clinic.maxAppointmentsPerSlot",
                DEFAULT_MAX_APPOINTMENTS_PER_SLOT,
                MIN_SLOT_CAPACITY,
                MAX_SLOT_CAPACITY,
                logger);

        int maxAdvanceDays = parseAndClampInt(
                source,
                "clinic.maxAdvanceDays",
                DEFAULT_MAX_ADVANCE_DAYS,
                MIN_ADVANCE_DAYS,
                MAX_ADVANCE_DAYS,
                logger);

        int maxNoteLength = parseAndClampInt(
                source,
                "clinic.maxNoteLength",
                DEFAULT_MAX_NOTE_LENGTH,
                MIN_NOTE_LENGTH,
                MAX_NOTE_LENGTH,
                logger);

        boolean allowWeekendBookings = parseBoolean(
                source.getProperty("clinic.allowWeekendBookings"),
                DEFAULT_ALLOW_WEEKEND_BOOKINGS,
                logger);

        return new BookingConfig(
                clinicName,
                departments,
                openHour,
                closeHour,
                maxAppointmentsPerSlot,
                maxAdvanceDays,
                maxNoteLength,
                allowWeekendBookings);
    }

    private static Set<String> parseDepartments(String rawValue, BookingDiagnosticLogger logger) {
        if (rawValue == null || rawValue.isBlank()) {
            if (rawValue != null && logger != null) {
                logger.logConfigBoundAdjustment("clinic.departments", rawValue, String.join(",", DEFAULT_DEPARTMENTS));
            }
            return DEFAULT_DEPARTMENTS;
        }
        Set<String> parsed = new LinkedHashSet<>();
        for (String token : rawValue.split(",")) {
            String normalized = token.trim().toUpperCase(Locale.ROOT);
            if (!normalized.isEmpty()) {
                parsed.add(normalized);
            }
        }
        if (parsed.isEmpty()) {
            if (logger != null) {
                logger.logConfigBoundAdjustment("clinic.departments", rawValue, String.join(",", DEFAULT_DEPARTMENTS));
            }
            return DEFAULT_DEPARTMENTS;
        }
        return parsed;
    }

    private static int parseAndClampInt(
            Properties props,
            String key,
            int defaultValue,
            int minBound,
            int maxBound,
            BookingDiagnosticLogger logger) {
        String raw = props.getProperty(key);
        if (raw == null || raw.isBlank()) {
            return Math.max(minBound, Math.min(maxBound, defaultValue));
        }
        try {
            int parsed = Integer.parseInt(raw.trim());
            int clamped = Math.max(minBound, Math.min(maxBound, parsed));
            if (clamped != parsed && logger != null) {
                logger.logConfigBoundAdjustment(key, raw, String.valueOf(clamped));
            }
            return clamped;
        } catch (NumberFormatException ex) {
            int safeDefault = Math.max(minBound, Math.min(maxBound, defaultValue));
            if (logger != null) {
                logger.logConfigBoundAdjustment(key, raw, String.valueOf(safeDefault));
            }
            return safeDefault;
        }
    }

    private static boolean parseBoolean(String raw, boolean defaultValue, BookingDiagnosticLogger logger) {
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        String trimmed = raw.trim().toLowerCase(Locale.ROOT);
        if ("true".equals(trimmed)) {
            return true;
        }
        if ("false".equals(trimmed)) {
            return false;
        }
        if (logger != null) {
            logger.logConfigBoundAdjustment("clinic.allowWeekendBookings", raw, String.valueOf(defaultValue));
        }
        return defaultValue;
    }

    public String getClinicName() {
        return clinicName;
    }

    public Set<String> getSupportedDepartments() {
        return supportedDepartments;
    }

    public int getOpenHour() {
        return openHour;
    }

    public int getCloseHour() {
        return closeHour;
    }

    public int getMaxAppointmentsPerSlot() {
        return maxAppointmentsPerSlot;
    }

    public int getMaxAdvanceDays() {
        return maxAdvanceDays;
    }

    public int getMaxNoteLength() {
        return maxNoteLength;
    }

    public boolean isAllowWeekendBookings() {
        return allowWeekendBookings;
    }
}
