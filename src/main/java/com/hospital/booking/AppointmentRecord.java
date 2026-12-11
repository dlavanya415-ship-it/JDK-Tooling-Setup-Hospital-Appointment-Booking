package com.hospital.booking;

import java.time.Instant;
import java.time.LocalDateTime;

/**
 * Immutable confirmed appointment record produced by {@link AppointmentScheduler}.
 */
public record AppointmentRecord(
        String bookingId,
        String patientId,
        String patientName,
        String phoneNumber,
        String department,
        LocalDateTime scheduledAt,
        String clinicalNotes,
        Instant createdAt) {
}
