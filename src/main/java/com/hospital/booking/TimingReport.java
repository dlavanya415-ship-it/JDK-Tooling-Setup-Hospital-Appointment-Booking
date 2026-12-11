package com.hospital.booking;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * High-resolution timing instrumentation backed by {@link System#nanoTime()}.
 * Tracks configuration loading, valid booking scheduling, and invalid-input
 * rejection latencies for performance verification and README reporting.
 */
public class TimingReport {

    public record PhaseStats(
            String phaseName,
            int sampleCount,
            long minNanos,
            long avgNanos,
            long p95Nanos,
            long maxNanos) {

        public String toFormattedRow() {
            return String.format(
                    Locale.ROOT,
                    "%-28s | samples=%4d | min=%9d ns | avg=%9d ns (%6.2f us) | p95=%9d ns | max=%9d ns",
                    phaseName,
                    sampleCount,
                    minNanos,
                    avgNanos,
                    avgNanos / 1_000.0d,
                    p95Nanos,
                    maxNanos);
        }
    }

    private final List<Long> configLoadSamples = Collections.synchronizedList(new ArrayList<>());
    private final List<Long> validBookingSamples = Collections.synchronizedList(new ArrayList<>());
    private final List<Long> invalidRejectionSamples = Collections.synchronizedList(new ArrayList<>());

    public static long startTimer() {
        return System.nanoTime();
    }

    public static long elapsedNanos(long startNanos) {
        return Math.max(0L, System.nanoTime() - startNanos);
    }

    public void recordConfigLoad(long durationNanos) {
        configLoadSamples.add(Math.max(0L, durationNanos));
    }

    public void recordValidBooking(long durationNanos) {
        validBookingSamples.add(Math.max(0L, durationNanos));
    }

    public void recordInvalidRejection(long durationNanos) {
        invalidRejectionSamples.add(Math.max(0L, durationNanos));
    }

    public PhaseStats getConfigLoadStats() {
        return computeStats("Configuration Loading", configLoadSamples);
    }

    public PhaseStats getValidBookingStats() {
        return computeStats("Valid Booking Scheduling", validBookingSamples);
    }

    public PhaseStats getInvalidRejectionStats() {
        return computeStats("Invalid Input Rejection", invalidRejectionSamples);
    }

    public String renderSummary() {
        StringBuilder sb = new StringBuilder();
        sb.append("=== TimingReport (System.nanoTime()) ===\n");
        sb.append(getConfigLoadStats().toFormattedRow()).append('\n');
        sb.append(getValidBookingStats().toFormattedRow()).append('\n');
        sb.append(getInvalidRejectionStats().toFormattedRow()).append('\n');
        return sb.toString();
    }

    private static PhaseStats computeStats(String phaseName, List<Long> rawSamples) {
        List<Long> snapshot;
        synchronized (rawSamples) {
            if (rawSamples.isEmpty()) {
                return new PhaseStats(phaseName, 0, 0L, 0L, 0L, 0L);
            }
            snapshot = new ArrayList<>(rawSamples);
        }
        Collections.sort(snapshot);
        int count = snapshot.size();
        long min = snapshot.get(0);
        long max = snapshot.get(count - 1);
        long total = 0L;
        for (long sample : snapshot) {
            total += sample;
        }
        long avg = total / count;
        int p95Index = (int) Math.ceil(0.95d * count) - 1;
        p95Index = Math.max(0, Math.min(count - 1, p95Index));
        long p95 = snapshot.get(p95Index);
        return new PhaseStats(phaseName, count, min, avg, p95, max);
    }
}
