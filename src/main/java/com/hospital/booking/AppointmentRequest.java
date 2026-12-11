package com.hospital.booking;

/**
 * Immutable incoming appointment booking request DTO.
 */
public record AppointmentRequest(
        String patientId,
        String patientName,
        String phoneNumber,
        String department,
        String requestedDateTime,
        String clinicalNotes) {
}
