package com.hospital.booking;

import java.time.Instant;
import java.util.Objects;

/**
 * Structured checked exception raised whenever an appointment booking request
 * fails domain validation or clinic capacity constraints.
 */
public class BookingValidationException extends Exception {

    public enum ErrorCode {
        NULL_REQUEST,
        BLANK_OR_NULL_FIELD,
        FIELD_TOO_LONG,
        INVALID_PHONE_FORMAT,
        UNSUPPORTED_DEPARTMENT,
        MALFORMED_DATE_TIME,
        OUT_OF_RANGE_DATE_TIME,
        OUTSIDE_CLINIC_HOURS,
        WEEKEND_CLOSED,
        SLOT_CAPACITY_EXCEEDED,
        DUPLICATE_PATIENT_SLOT
    }

    private final ErrorCode errorCode;
    private final String fieldName;
    private final String rejectedValue;
    private final Instant occurredAt;

    public BookingValidationException(
            ErrorCode errorCode,
            String fieldName,
            String rejectedValue,
            String message) {
        super(Objects.requireNonNull(message, "message must not be null"));
        this.errorCode = Objects.requireNonNull(errorCode, "errorCode must not be null");
        this.fieldName = fieldName == null ? "unknown" : fieldName;
        this.rejectedValue = sanitizeForStorage(rejectedValue);
        this.occurredAt = Instant.now();
    }

    public ErrorCode getErrorCode() {
        return errorCode;
    }

    public String getFieldName() {
        return fieldName;
    }

    public String getRejectedValue() {
        return rejectedValue;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }

    public String toStructuredSummary() {
        return String.format(
                "code=%s field=%s value=%s message=\"%s\" timestamp=%s",
                errorCode.name(),
                fieldName,
                rejectedValue,
                getMessage(),
                occurredAt);
    }

    private static String sanitizeForStorage(String value) {
        if (value == null) {
            return "<null>";
        }
        String singleLine = value.replace("\r", "\\r").replace("\n", "\\n");
        if (singleLine.length() > 64) {
            return singleLine.substring(0, 61) + "...";
        }
        return singleLine;
    }
}
