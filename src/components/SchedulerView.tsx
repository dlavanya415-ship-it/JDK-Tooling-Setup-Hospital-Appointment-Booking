import {AlertCircle, CheckCircle2, Clock, Plus, RotateCcw} from 'lucide-react';
import {useMemo, useState} from 'react';
import {
  BookingConfigData,
  BookingValidationError,
  ConfirmedAppointment,
  DiagnosticLogEntry,
  PhaseTimingStats,
  computePhaseStats,
  nextWeekdaySlot,
  validateAndSchedule,
} from '../lib/bookingEngine';

interface SchedulerViewProps {
  config: BookingConfigData;
  appointments: ConfirmedAppointment[];
  logs: DiagnosticLogEntry[];
  validDurationsNs: number[];
  invalidDurationsNs: number[];
  configLoadDurationsNs: number[];
  onAppointmentConfirmed: (appointment: ConfirmedAppointment, durationNs: number) => void;
  onValidationRejected: (error: BookingValidationError, durationNs: number) => void;
  onResetSession: () => void;
}

interface PresetScenario {
  id: string;
  label: string;
  patientId: string;
  patientName: string;
  phoneNumber: string;
  department: string;
  requestedDateTime: string;
  clinicalNotes: string;
}

export function SchedulerView({
  config,
  appointments,
  logs,
  validDurationsNs,
  invalidDurationsNs,
  configLoadDurationsNs,
  onAppointmentConfirmed,
  onValidationRejected,
  onResetSession,
}: SchedulerViewProps) {
  const defaultSlot = useMemo(() => nextWeekdaySlot(2, 10, 30), []);

  const [patientId, setPatientId] = useState('PAT-1003');
  const [patientName, setPatientName] = useState('Clara Henderson');
  const [phoneNumber, setPhoneNumber] = useState('+1 (415) 555-0184');
  const [department, setDepartment] = useState(config.supportedDepartments[0] ?? 'CARDIOLOGY');
  const [requestedDateTime, setRequestedDateTime] = useState(defaultSlot);
  const [clinicalNotes, setClinicalNotes] = useState(
    'Annual resting ECG and blood pressure review.',
  );

  const [lastOutcome, setLastOutcome] = useState<
    | {status: 'confirmed'; record: ConfirmedAppointment; durationNs: number}
    | {status: 'rejected'; code: string; field: string; message: string; durationNs: number}
    | null
  >(null);

  const presets: PresetScenario[] = useMemo(() => {
    const weekdayAfternoon = nextWeekdaySlot(3, 14, 15);
    const d = new Date();
    const daysUntilSaturday = (6 - d.getDay() + 7) % 7 || 7;
    const sat = new Date(d);
    sat.setDate(d.getDate() + daysUntilSaturday);
    const satIso = `${sat.getFullYear()}-${String(sat.getMonth() + 1).padStart(2, '0')}-${String(sat.getDate()).padStart(2, '0')}T11:00`;

    return [
      {
        id: 'valid',
        label: 'Valid Booking',
        patientId: `PAT-${1010 + appointments.length}`,
        patientName: 'Dr. Julian Mercer',
        phoneNumber: '+1 (415) 555-0192',
        department: config.supportedDepartments[0] ?? 'CARDIOLOGY',
        requestedDateTime: weekdayAfternoon,
        clinicalNotes: 'Routine follow-up and diagnostic lab review.',
      },
      {
        id: 'blank',
        label: 'Blank Patient ID',
        patientId: '   ',
        patientName: 'Blank Case',
        phoneNumber: '+14155550111',
        department: config.supportedDepartments[0] ?? 'CARDIOLOGY',
        requestedDateTime: weekdayAfternoon,
        clinicalNotes: 'Triggers BLANK_OR_NULL_FIELD check.',
      },
      {
        id: 'phone',
        label: 'Invalid Phone',
        patientId: 'PAT-2044',
        patientName: 'Nadia Vance',
        phoneNumber: '555-CALL-DOC',
        department: 'DERMATOLOGY',
        requestedDateTime: weekdayAfternoon,
        clinicalNotes: 'Triggers INVALID_PHONE_FORMAT check.',
      },
      {
        id: 'dept',
        label: 'Unsupported Dept',
        patientId: 'PAT-2045',
        patientName: 'Owen Gallagher',
        phoneNumber: '+14155550177',
        department: 'ASTROLOGY',
        requestedDateTime: weekdayAfternoon,
        clinicalNotes: 'Triggers UNSUPPORTED_DEPARTMENT check.',
      },
      {
        id: 'date',
        label: 'Malformed Date',
        patientId: 'PAT-2046',
        patientName: 'Priya Nair',
        phoneNumber: '+14155550166',
        department: 'NEUROLOGY',
        requestedDateTime: '2026-02-30T10:00',
        clinicalNotes: 'Triggers strict calendar date rejection.',
      },
      {
        id: 'notes',
        label: 'Oversized Note',
        patientId: 'PAT-2047',
        patientName: 'Lucas Meyer',
        phoneNumber: '+14155550155',
        department: 'ORTHOPEDICS',
        requestedDateTime: weekdayAfternoon,
        clinicalNotes: 'N'.repeat(config.maxNoteLength + 250),
      },
      {
        id: 'hours',
        label: 'Outside Hours',
        patientId: 'PAT-2048',
        patientName: 'Hannah Brooks',
        phoneNumber: '+14155550148',
        department: 'GENERAL_MEDICINE',
        requestedDateTime: `${weekdayAfternoon.slice(0, 10)}T21:30`,
        clinicalNotes: 'Triggers OUTSIDE_CLINIC_HOURS check.',
      },
      {
        id: 'weekend',
        label: 'Weekend Slot',
        patientId: 'PAT-2049',
        patientName: 'Samuel Ortiz',
        phoneNumber: '+14155550139',
        department: 'PEDIATRICS',
        requestedDateTime: satIso,
        clinicalNotes: 'Triggers WEEKEND_CLOSED when weekend bookings are disabled.',
      },
    ];
  }, [appointments.length, config.maxNoteLength, config.supportedDepartments]);

  const applyPreset = (preset: PresetScenario) => {
    setPatientId(preset.patientId);
    setPatientName(preset.patientName);
    setPhoneNumber(preset.phoneNumber);
    setDepartment(preset.department);
    setRequestedDateTime(preset.requestedDateTime);
    setClinicalNotes(preset.clinicalNotes);
    setLastOutcome(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const start = performance.now();
    try {
      const {appointment, durationNs} = validateAndSchedule(
        {
          patientId,
          patientName,
          phoneNumber,
          department,
          requestedDateTime,
          clinicalNotes,
        },
        config,
        appointments,
      );
      onAppointmentConfirmed(appointment, durationNs);
      setLastOutcome({status: 'confirmed', record: appointment, durationNs});
    } catch (err) {
      const elapsedNs = Math.max(1000, Math.round((performance.now() - start) * 1_000_000));
      if (err instanceof BookingValidationError) {
        onValidationRejected(err, elapsedNs);
        setLastOutcome({
          status: 'rejected',
          code: err.errorCode,
          field: err.fieldName,
          message: err.message,
          durationNs: elapsedNs,
        });
      }
    }
  };

  const timingStats: PhaseTimingStats[] = [
    computePhaseStats('Configuration Loading', configLoadDurationsNs),
    computePhaseStats('Valid Booking Scheduling', validDurationsNs),
    computePhaseStats('Invalid Input Rejection', invalidDurationsNs),
  ];

  const noteOverflow = clinicalNotes.trim().length > config.maxNoteLength;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Appointment Scheduling Workbench
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {config.clinicName} · Hours {String(config.openHour).padStart(2, '0')}:00–
            {String(config.closeHour).padStart(2, '0')}:00 · Slot capacity{' '}
            <span className="font-mono">{config.maxAppointmentsPerSlot}</span> · Max note{' '}
            <span className="font-mono">{config.maxNoteLength}</span> chars
          </p>
        </div>
        <button
          type="button"
          onClick={onResetSession}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Ledger
        </button>
      </div>

      {/* Timing Metrics Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {timingStats.map((stat) => (
          <div
            key={stat.phaseName}
            className="rounded-xl border border-slate-200 bg-white p-4"
          >
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{stat.phaseName}</span>
              <span className="font-mono">{stat.sampleCount} samples</span>
            </div>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="font-mono text-xl font-semibold text-slate-900">
                {stat.sampleCount > 0 ? `${(stat.avgNanos / 1000).toFixed(1)} µs` : '—'}
              </span>
              <span className="font-mono text-xs text-slate-500">
                avg ({stat.avgNanos.toLocaleString()} ns)
              </span>
            </div>
            <div className="mt-1 flex items-center gap-3 font-mono text-xs text-slate-500">
              <span>min {stat.minNanos.toLocaleString()} ns</span>
              <span aria-hidden="true">·</span>
              <span>p95 {stat.p95Nanos.toLocaleString()} ns</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left: Booking Request Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Schedule Appointment</h2>
            <span className="text-xs text-slate-500">Strict validation active</span>
          </div>

          <div className="mt-4">
            <p className="text-xs font-medium text-slate-600">Load test scenario</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-teal-600 hover:bg-teal-50 hover:text-teal-800 whitespace-nowrap shrink-0"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700" htmlFor="patientId">
                  Patient ID
                </label>
                <input
                  id="patientId"
                  type="text"
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  placeholder="PAT-1003"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700" htmlFor="phoneNumber">
                  Phone Number
                </label>
                <input
                  id="phoneNumber"
                  type="text"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  placeholder="+1 (415) 555-0184"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="patientName">
                Patient Full Name
              </label>
              <input
                id="patientName"
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                placeholder="Clara Henderson"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700" htmlFor="department">
                  Department
                </label>
                <input
                  id="department"
                  list="supported-depts-list"
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  placeholder="CARDIOLOGY"
                />
                <datalist id="supported-depts-list">
                  {config.supportedDepartments.map((dept) => (
                    <option key={dept} value={dept} />
                  ))}
                </datalist>
              </div>
              <div>
                <label
                  className="block text-xs font-medium text-slate-700"
                  htmlFor="requestedDateTime"
                >
                  Requested Date &amp; Time (ISO)
                </label>
                <input
                  id="requestedDateTime"
                  type="text"
                  value={requestedDateTime}
                  onChange={(e) => setRequestedDateTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  placeholder="2026-12-15T10:30"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  className="block text-xs font-medium text-slate-700"
                  htmlFor="clinicalNotes"
                >
                  Clinical Notes
                </label>
                <span
                  className={`font-mono text-xs ${
                    noteOverflow ? 'font-semibold text-red-600' : 'text-slate-500'
                  }`}
                >
                  {clinicalNotes.trim().length} / {config.maxNoteLength}
                </span>
              </div>
              <textarea
                id="clinicalNotes"
                rows={3}
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                placeholder="Optional intake notes..."
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Schedule Appointment
            </button>
          </form>

          {lastOutcome && (
            <div
              className={`mt-5 rounded-lg border p-4 text-sm ${
                lastOutcome.status === 'confirmed'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-red-200 bg-red-50 text-red-950'
              }`}
            >
              {lastOutcome.status === 'confirmed' ? (
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">Appointment Confirmed</span>
                      <span className="font-mono text-xs text-emerald-800">
                        {(lastOutcome.durationNs / 1000).toFixed(1)} µs
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-emerald-900">
                      {lastOutcome.record.bookingId} · {lastOutcome.record.department} ·{' '}
                      {lastOutcome.record.scheduledAt}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        Rejected: {lastOutcome.code}
                      </span>
                      <span className="font-mono text-xs text-red-800">
                        {(lastOutcome.durationNs / 1000).toFixed(1)} µs
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-red-900">
                      Field <span className="font-mono font-semibold">{lastOutcome.field}</span>:{' '}
                      {lastOutcome.message}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: Confirmed Ledger + Diagnostic Logger */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Scheduled Appointments Ledger
              </h2>
              <span className="font-mono text-xs text-slate-500">
                {appointments.length} confirmed
              </span>
            </div>

            {appointments.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-slate-500">
                No appointments scheduled yet. Submit a valid booking request on the left.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <th className="px-4 py-2.5">Booking ID</th>
                      <th className="px-4 py-2.5">Patient</th>
                      <th className="px-4 py-2.5">Department</th>
                      <th className="px-4 py-2.5">Scheduled Slot</th>
                      <th className="px-4 py-2.5 text-right">Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {appointments.map((apt) => (
                      <tr key={apt.bookingId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                          {apt.bookingId}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{apt.patientName}</div>
                          <div className="font-mono text-xs text-slate-500">
                            {apt.patientId} · {apt.phoneNumber}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {apt.department}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {apt.scheduledAt}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 whitespace-nowrap">
                          {(apt.durationNs / 1000).toFixed(1)} µs
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-500" />
                <h2 className="text-base font-semibold text-slate-900">
                  BookingDiagnosticLogger Output
                </h2>
              </div>
              <span className="font-mono text-xs text-slate-500">{logs.length} events</span>
            </div>
            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto px-6 py-2 font-mono text-xs">
              {logs.map((entry) => (
                <div key={entry.id} className="py-2.5 leading-relaxed">
                  <span
                    className={
                      entry.level === 'WARN'
                        ? 'font-semibold text-amber-700'
                        : 'font-semibold text-teal-700'
                    }
                  >
                    [{entry.level}]
                  </span>{' '}
                  <span className="text-slate-900">event={entry.event}</span>{' '}
                  <span className="text-slate-600">code={entry.code}</span>{' '}
                  <span className="text-slate-600">field={entry.field}</span>{' '}
                  <span className="text-slate-500">{entry.detail}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
