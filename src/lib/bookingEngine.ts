export type ErrorCode =
  | 'NULL_REQUEST'
  | 'BLANK_OR_NULL_FIELD'
  | 'FIELD_TOO_LONG'
  | 'INVALID_PHONE_FORMAT'
  | 'UNSUPPORTED_DEPARTMENT'
  | 'MALFORMED_DATE_TIME'
  | 'OUT_OF_RANGE_DATE_TIME'
  | 'OUTSIDE_CLINIC_HOURS'
  | 'WEEKEND_CLOSED'
  | 'SLOT_CAPACITY_EXCEEDED'
  | 'DUPLICATE_PATIENT_SLOT';

export class BookingValidationError extends Error {
  readonly errorCode: ErrorCode;
  readonly fieldName: string;
  readonly rejectedValue: string;
  readonly occurredAt: string;

  constructor(
    errorCode: ErrorCode,
    fieldName: string,
    rejectedValue: string | null | undefined,
    message: string,
  ) {
    super(message);
    this.errorCode = errorCode;
    this.fieldName = fieldName;
    this.rejectedValue = BookingValidationError.sanitizeForStorage(rejectedValue);
    this.occurredAt = new Date().toISOString();
  }

  private static sanitizeForStorage(value: string | null | undefined): string {
    if (value == null) return '<null>';
    const singleLine = value.replace(/\r/g, '\\r').replace(/\n/g, '\\n');
    return singleLine.length > 64 ? singleLine.slice(0, 61) + '...' : singleLine;
  }

  toStructuredSummary(): string {
    return `code=${this.errorCode} field=${this.fieldName} value=${this.rejectedValue} message="${this.message}"`;
  }
}

export interface RawClinicProperties {
  clinicName: string;
  departmentsCsv: string;
  openHour: string;
  closeHour: string;
  maxAppointmentsPerSlot: string;
  maxAdvanceDays: string;
  maxNoteLength: string;
  allowWeekendBookings: string;
}

export interface BookingConfigData {
  clinicName: string;
  supportedDepartments: string[];
  openHour: number;
  closeHour: number;
  maxAppointmentsPerSlot: number;
  maxAdvanceDays: number;
  maxNoteLength: number;
  allowWeekendBookings: boolean;
  adjustments: Array<{property: string; rawValue: string; clampedTo: string}>;
}

export const CONFIG_DEFAULTS: RawClinicProperties = {
  clinicName: 'St. Jude Regional Medical Center',
  departmentsCsv: 'CARDIOLOGY,NEUROLOGY,ORTHOPEDICS,PEDIATRICS,GENERAL_MEDICINE,DERMATOLOGY',
  openHour: '8',
  closeHour: '18',
  maxAppointmentsPerSlot: '3',
  maxAdvanceDays: '90',
  maxNoteLength: '500',
  allowWeekendBookings: 'false',
};

export const CONFIG_BOUNDS = {
  MIN_OPEN_HOUR: 0,
  MAX_OPEN_HOUR: 22,
  MAX_CLOSE_HOUR: 23,
  MIN_SLOT_CAPACITY: 1,
  MAX_SLOT_CAPACITY: 100,
  MIN_ADVANCE_DAYS: 1,
  MAX_ADVANCE_DAYS: 365,
  MIN_NOTE_LENGTH: 50,
  MAX_NOTE_LENGTH: 2000,
};

const DEFAULT_DEPTS = [
  'CARDIOLOGY',
  'NEUROLOGY',
  'ORTHOPEDICS',
  'PEDIATRICS',
  'GENERAL_MEDICINE',
  'DERMATOLOGY',
];

function clampInt(
  raw: string,
  property: string,
  defaultVal: number,
  minBound: number,
  maxBound: number,
  adjustments: BookingConfigData['adjustments'],
): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    const safe = Math.max(minBound, Math.min(maxBound, defaultVal));
    adjustments.push({property, rawValue: '<blank>', clampedTo: String(safe)});
    return safe;
  }
  if (!/^-?\d+$/.test(trimmed)) {
    const safe = Math.max(minBound, Math.min(maxBound, defaultVal));
    adjustments.push({property, rawValue: trimmed, clampedTo: String(safe)});
    return safe;
  }
  const parsed = Number.parseInt(trimmed, 10);
  const clamped = Math.max(minBound, Math.min(maxBound, parsed));
  if (clamped !== parsed) {
    adjustments.push({property, rawValue: trimmed, clampedTo: String(clamped)});
  }
  return clamped;
}

export function buildBookingConfig(raw: RawClinicProperties): {
  config: BookingConfigData;
  durationNs: number;
} {
  const start = performance.now();
  const adjustments: BookingConfigData['adjustments'] = [];

  const clinicName = raw.clinicName.trim() || CONFIG_DEFAULTS.clinicName;
  if (!raw.clinicName.trim()) {
    adjustments.push({
      property: 'clinic.name',
      rawValue: raw.clinicName || '<blank>',
      clampedTo: clinicName,
    });
  }

  const parsedDepts = Array.from(
    new Set(
      raw.departmentsCsv
        .split(',')
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean),
    ),
  );
  const supportedDepartments = parsedDepts.length > 0 ? parsedDepts : [...DEFAULT_DEPTS];
  if (parsedDepts.length === 0) {
    adjustments.push({
      property: 'clinic.departments',
      rawValue: raw.departmentsCsv || '<blank>',
      clampedTo: DEFAULT_DEPTS.join(','),
    });
  }

  const openHour = clampInt(
    raw.openHour,
    'clinic.openHour',
    8,
    CONFIG_BOUNDS.MIN_OPEN_HOUR,
    CONFIG_BOUNDS.MAX_OPEN_HOUR,
    adjustments,
  );

  const rawCloseHour = clampInt(
    raw.closeHour,
    'clinic.closeHour',
    18,
    openHour + 1,
    CONFIG_BOUNDS.MAX_CLOSE_HOUR,
    adjustments,
  );
  const closeHour = Math.max(openHour + 1, Math.min(CONFIG_BOUNDS.MAX_CLOSE_HOUR, rawCloseHour));

  const maxAppointmentsPerSlot = clampInt(
    raw.maxAppointmentsPerSlot,
    'clinic.maxAppointmentsPerSlot',
    3,
    CONFIG_BOUNDS.MIN_SLOT_CAPACITY,
    CONFIG_BOUNDS.MAX_SLOT_CAPACITY,
    adjustments,
  );

  const maxAdvanceDays = clampInt(
    raw.maxAdvanceDays,
    'clinic.maxAdvanceDays',
    90,
    CONFIG_BOUNDS.MIN_ADVANCE_DAYS,
    CONFIG_BOUNDS.MAX_ADVANCE_DAYS,
    adjustments,
  );

  const maxNoteLength = clampInt(
    raw.maxNoteLength,
    'clinic.maxNoteLength',
    500,
    CONFIG_BOUNDS.MIN_NOTE_LENGTH,
    CONFIG_BOUNDS.MAX_NOTE_LENGTH,
    adjustments,
  );

  const boolNorm = raw.allowWeekendBookings.trim().toLowerCase();
  let allowWeekendBookings = false;
  if (boolNorm === 'true') {
    allowWeekendBookings = true;
  } else if (boolNorm !== 'false') {
    adjustments.push({
      property: 'clinic.allowWeekendBookings',
      rawValue: raw.allowWeekendBookings || '<blank>',
      clampedTo: 'false',
    });
  }

  const durationNs = Math.max(1000, Math.round((performance.now() - start) * 1_000_000));
  return {
    config: {
      clinicName,
      supportedDepartments,
      openHour,
      closeHour,
      maxAppointmentsPerSlot,
      maxAdvanceDays,
      maxNoteLength,
      allowWeekendBookings,
      adjustments,
    },
    durationNs,
  };
}

export interface AppointmentRequestInput {
  patientId: string | null | undefined;
  patientName: string | null | undefined;
  phoneNumber: string | null | undefined;
  department: string | null | undefined;
  requestedDateTime: string | null | undefined;
  clinicalNotes: string | null | undefined;
}

export interface ConfirmedAppointment {
  bookingId: string;
  patientId: string;
  patientName: string;
  phoneNumber: string;
  department: string;
  scheduledAt: string;
  clinicalNotes: string;
  createdAt: string;
  durationNs: number;
}

export interface DiagnosticLogEntry {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN';
  event: string;
  code: string;
  field: string;
  detail: string;
  durationNs?: number;
}

export interface PhaseTimingStats {
  phaseName: string;
  sampleCount: number;
  minNanos: number;
  avgNanos: number;
  p95Nanos: number;
  maxNanos: number;
}

const ALLOWED_PHONE_CHARS = /^[+()\d\s.-]+$/;
const NORMALIZED_PHONE_PATTERN = /^\+?[1-9]\d{9,14}$/;
const ISO_DATE_TIME_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

function parseStrictIsoLocalDateTime(raw: string): Date {
  const match = ISO_DATE_TIME_REGEX.exec(raw);
  if (!match) {
    throw new BookingValidationError(
      'MALFORMED_DATE_TIME',
      'requestedDateTime',
      raw,
      "requestedDateTime must use strict ISO-8601 format yyyy-MM-dd'T'HH:mm",
    );
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) {
    throw new BookingValidationError(
      'MALFORMED_DATE_TIME',
      'requestedDateTime',
      raw,
      "requestedDateTime must use strict ISO-8601 format yyyy-MM-dd'T'HH:mm",
    );
  }
  const candidate = new Date(year, month - 1, day, hour, minute, second, 0);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    throw new BookingValidationError(
      'MALFORMED_DATE_TIME',
      'requestedDateTime',
      raw,
      `Calendar date ${match[1]}-${match[2]}-${match[3]} does not exist`,
    );
  }
  return candidate;
}

export function validateAndSchedule(
  request: AppointmentRequestInput | null,
  config: BookingConfigData,
  existingAppointments: ConfirmedAppointment[],
  nowOverride?: Date,
): {appointment: ConfirmedAppointment; durationNs: number} {
  const start = performance.now();

  if (request == null) {
    throw new BookingValidationError(
      'NULL_REQUEST',
      'request',
      '<null>',
      'AppointmentRequest must not be null',
    );
  }

  const validateRequired = (
    raw: string | null | undefined,
    fieldName: string,
    minLen: number,
    maxLen: number,
  ): string => {
    if (raw == null || raw.trim().length === 0) {
      throw new BookingValidationError(
        'BLANK_OR_NULL_FIELD',
        fieldName,
        raw,
        `${fieldName} must not be null or blank`,
      );
    }
    const trimmed = raw.trim();
    if (trimmed.length < minLen) {
      throw new BookingValidationError(
        'BLANK_OR_NULL_FIELD',
        fieldName,
        trimmed,
        `${fieldName} must contain at least ${minLen} characters`,
      );
    }
    if (trimmed.length > maxLen) {
      throw new BookingValidationError(
        'FIELD_TOO_LONG',
        fieldName,
        trimmed,
        `${fieldName} exceeds maximum length of ${maxLen} characters`,
      );
    }
    return trimmed;
  };

  const patientId = validateRequired(request.patientId, 'patientId', 1, 40);
  const patientName = validateRequired(request.patientName, 'patientName', 2, 100);

  if (request.phoneNumber == null || request.phoneNumber.trim().length === 0) {
    throw new BookingValidationError(
      'BLANK_OR_NULL_FIELD',
      'phoneNumber',
      request.phoneNumber,
      'phoneNumber must not be null or blank',
    );
  }
  const phoneTrimmed = request.phoneNumber.trim();
  if (!ALLOWED_PHONE_CHARS.test(phoneTrimmed)) {
    throw new BookingValidationError(
      'INVALID_PHONE_FORMAT',
      'phoneNumber',
      phoneTrimmed,
      'phoneNumber contains unsupported characters; expected 10-15 digits (optional leading +)',
    );
  }
  const normalizedPhone = phoneTrimmed.replace(/[\s().-]/g, '');
  if (!NORMALIZED_PHONE_PATTERN.test(normalizedPhone)) {
    throw new BookingValidationError(
      'INVALID_PHONE_FORMAT',
      'phoneNumber',
      phoneTrimmed,
      'phoneNumber must contain 10-15 digits and cannot begin with 0',
    );
  }

  if (request.department == null || request.department.trim().length === 0) {
    throw new BookingValidationError(
      'BLANK_OR_NULL_FIELD',
      'department',
      request.department,
      'department must not be null or blank',
    );
  }
  const normalizedDepartment = request.department.trim().toUpperCase();
  if (!config.supportedDepartments.includes(normalizedDepartment)) {
    throw new BookingValidationError(
      'UNSUPPORTED_DEPARTMENT',
      'department',
      normalizedDepartment,
      `Unsupported department '${normalizedDepartment}'. Supported: ${config.supportedDepartments.join(', ')}`,
    );
  }

  if (request.requestedDateTime == null || request.requestedDateTime.trim().length === 0) {
    throw new BookingValidationError(
      'BLANK_OR_NULL_FIELD',
      'requestedDateTime',
      request.requestedDateTime,
      'requestedDateTime must not be null or blank',
    );
  }
  const dateTrimmed = request.requestedDateTime.trim();
  const parsedDate = parseStrictIsoLocalDateTime(dateTrimmed);
  const now = nowOverride ? new Date(nowOverride.getTime()) : new Date();

  if (parsedDate.getTime() < now.getTime()) {
    throw new BookingValidationError(
      'OUT_OF_RANGE_DATE_TIME',
      'requestedDateTime',
      dateTrimmed,
      'requestedDateTime cannot be in the past',
    );
  }
  const maxAllowed = new Date(now.getTime() + config.maxAdvanceDays * 86_400_000);
  if (parsedDate.getTime() > maxAllowed.getTime()) {
    throw new BookingValidationError(
      'OUT_OF_RANGE_DATE_TIME',
      'requestedDateTime',
      dateTrimmed,
      `requestedDateTime exceeds maxAdvanceDays (${config.maxAdvanceDays} days)`,
    );
  }

  const dayOfWeek = parsedDate.getDay();
  if (!config.allowWeekendBookings && (dayOfWeek === 0 || dayOfWeek === 6)) {
    const dayLabel = dayOfWeek === 0 ? 'SUNDAY' : 'SATURDAY';
    throw new BookingValidationError(
      'WEEKEND_CLOSED',
      'requestedDateTime',
      dateTrimmed,
      `Clinic is closed for weekend bookings (${dayLabel})`,
    );
  }

  const hour = parsedDate.getHours();
  if (hour < config.openHour || hour >= config.closeHour) {
    throw new BookingValidationError(
      'OUTSIDE_CLINIC_HOURS',
      'requestedDateTime',
      dateTrimmed,
      `Appointment hour ${String(hour).padStart(2, '0')}:00 is outside clinic hours (${String(config.openHour).padStart(2, '0')}:00 - ${String(config.closeHour).padStart(2, '0')}:00)`,
    );
  }

  const notes = request.clinicalNotes == null ? '' : request.clinicalNotes.trim();
  if (notes.length > config.maxNoteLength) {
    throw new BookingValidationError(
      'FIELD_TOO_LONG',
      'clinicalNotes',
      notes,
      `clinicalNotes length (${notes.length}) exceeds configured maxNoteLength (${config.maxNoteLength})`,
    );
  }

  const slotKey = dateTrimmed.slice(0, 13);
  const sameSlot = existingAppointments.filter(
    (item) => item.department === normalizedDepartment && item.scheduledAt.slice(0, 13) === slotKey,
  );

  const duplicate = sameSlot.some(
    (item) =>
      item.patientId.toLowerCase() === patientId.toLowerCase() &&
      item.scheduledAt.slice(0, 16) === dateTrimmed.slice(0, 16),
  );
  if (duplicate) {
    throw new BookingValidationError(
      'DUPLICATE_PATIENT_SLOT',
      'requestedDateTime',
      dateTrimmed,
      `Patient ${patientId} already holds an appointment in ${normalizedDepartment} at ${dateTrimmed}`,
    );
  }

  if (sameSlot.length >= config.maxAppointmentsPerSlot) {
    throw new BookingValidationError(
      'SLOT_CAPACITY_EXCEEDED',
      'requestedDateTime',
      `${slotKey}:00`,
      `Hourly capacity (${config.maxAppointmentsPerSlot}) reached for ${normalizedDepartment} at ${slotKey}:00`,
    );
  }

  const durationNs = Math.max(1000, Math.round((performance.now() - start) * 1_000_000));
  const appointment: ConfirmedAppointment = {
    bookingId: `APT-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
    patientId,
    patientName,
    phoneNumber: normalizedPhone,
    department: normalizedDepartment,
    scheduledAt: dateTrimmed.slice(0, 16),
    clinicalNotes: notes,
    createdAt: new Date().toISOString(),
    durationNs,
  };
  return {appointment, durationNs};
}

export function computePhaseStats(phaseName: string, samples: number[]): PhaseTimingStats {
  if (samples.length === 0) {
    return {phaseName, sampleCount: 0, minNanos: 0, avgNanos: 0, p95Nanos: 0, maxNanos: 0};
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const count = sorted.length;
  const total = sorted.reduce((acc, v) => acc + v, 0);
  const p95Idx = Math.max(0, Math.min(count - 1, Math.ceil(0.95 * count) - 1));
  return {
    phaseName,
    sampleCount: count,
    minNanos: sorted[0],
    avgNanos: Math.round(total / count),
    p95Nanos: sorted[p95Idx],
    maxNanos: sorted[count - 1],
  };
}

export function nextWeekdaySlot(daysAhead = 2, hour = 10, minute = 30): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  while (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() + 1);
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export interface TestCaseResult {
  id: string;
  name: string;
  category: 'Normal' | 'Blank / Null' | 'Invalid / Malformed' | 'Out-of-Range / Capacity' | 'Configuration & Timing';
  passed: boolean;
  expectedOutcome: string;
  actualOutcome: string;
  durationUs: number;
}

export function runInteractiveJUnitMirror(): TestCaseResult[] {
  const fixedNow = new Date(2026, 5, 1, 9, 0, 0, 0); // Monday 2026-06-01 09:00
  const {config} = buildBookingConfig(CONFIG_DEFAULTS);
  const results: TestCaseResult[] = [];

  const runCase = (
    id: string,
    name: string,
    category: TestCaseResult['category'],
    fn: () => {passed: boolean; expected: string; actual: string},
  ) => {
    const start = performance.now();
    const res = fn();
    const durationUs = Math.max(1, Math.round((performance.now() - start) * 1000));
    results.push({
      id,
      name,
      category,
      passed: res.passed,
      expectedOutcome: res.expected,
      actualOutcome: res.actual,
      durationUs,
    });
  };

  runCase('T-01', 'validBookingSucceeds', 'Normal', () => {
    const ledger: ConfirmedAppointment[] = [];
    const {appointment} = validateAndSchedule(
      {
        patientId: 'PAT-9001',
        patientName: 'Dr. Clara Oswald',
        phoneNumber: '+1 (415) 555-0199',
        department: ' cardiology ',
        requestedDateTime: '2026-06-02T10:30',
        clinicalNotes: 'Follow-up echocardiogram review.',
      },
      config,
      ledger,
      fixedNow,
    );
    const ok = appointment.department === 'CARDIOLOGY' && appointment.phoneNumber === '+14155550199';
    return {
      passed: ok,
      expected: 'Confirmed APT-* in CARDIOLOGY',
      actual: `${appointment.bookingId} (${appointment.department})`,
    };
  });

  runCase('T-02', 'optionalNullNotesAllowed', 'Normal', () => {
    const {appointment} = validateAndSchedule(
      {
        patientId: 'PAT-9002',
        patientName: 'Arthur Pendelton',
        phoneNumber: '+14155550120',
        department: 'PEDIATRICS',
        requestedDateTime: '2026-06-03T11:00',
        clinicalNotes: null,
      },
      config,
      [],
      fixedNow,
    );
    return {
      passed: appointment.clinicalNotes === '',
      expected: 'Empty normalized notes',
      actual: `notes="${appointment.clinicalNotes}"`,
    };
  });

  const expectError = (
    id: string,
    name: string,
    category: TestCaseResult['category'],
    req: AppointmentRequestInput | null,
    expectedCode: ErrorCode,
    ledger: ConfirmedAppointment[] = [],
  ) => {
    runCase(id, name, category, () => {
      try {
        validateAndSchedule(req, config, ledger, fixedNow);
        return {passed: false, expected: expectedCode, actual: 'Unexpectedly succeeded'};
      } catch (err) {
        if (err instanceof BookingValidationError) {
          return {
            passed: err.errorCode === expectedCode,
            expected: expectedCode,
            actual: `${err.errorCode} (${err.fieldName})`,
          };
        }
        return {passed: false, expected: expectedCode, actual: String(err)};
      }
    });
  };

  expectError('T-03', 'nullRequestRejected', 'Blank / Null', null, 'NULL_REQUEST');
  expectError(
    'T-04',
    'blankPatientNameRejected',
    'Blank / Null',
    {
      patientId: 'PAT-9003',
      patientName: '   ',
      phoneNumber: '+14155550133',
      department: 'DERMATOLOGY',
      requestedDateTime: '2026-06-02T11:00',
      clinicalNotes: 'Checkup',
    },
    'BLANK_OR_NULL_FIELD',
  );
  expectError(
    'T-05',
    'emptyPhoneRejected',
    'Blank / Null',
    {
      patientId: 'PAT-9004',
      patientName: 'Liam Chen',
      phoneNumber: '',
      department: 'GENERAL_MEDICINE',
      requestedDateTime: '2026-06-02T14:00',
      clinicalNotes: 'Physical',
    },
    'BLANK_OR_NULL_FIELD',
  );
  expectError(
    'T-06',
    'invalidPhoneLettersRejected',
    'Invalid / Malformed',
    {
      patientId: 'PAT-9004',
      patientName: 'Liam Chen',
      phoneNumber: '555-CALL-NOW',
      department: 'GENERAL_MEDICINE',
      requestedDateTime: '2026-06-02T14:00',
      clinicalNotes: 'Physical',
    },
    'INVALID_PHONE_FORMAT',
  );
  expectError(
    'T-07',
    'leadingZeroPhoneRejected',
    'Invalid / Malformed',
    {
      patientId: 'PAT-9004',
      patientName: 'Liam Chen',
      phoneNumber: '+0123456789',
      department: 'GENERAL_MEDICINE',
      requestedDateTime: '2026-06-02T14:00',
      clinicalNotes: 'Physical',
    },
    'INVALID_PHONE_FORMAT',
  );
  expectError(
    'T-08',
    'unsupportedDepartmentRejected',
    'Invalid / Malformed',
    {
      patientId: 'PAT-9005',
      patientName: 'Maya Patel',
      phoneNumber: '+14155550144',
      department: 'ASTROLOGY',
      requestedDateTime: '2026-06-02T15:00',
      clinicalNotes: 'Consultation',
    },
    'UNSUPPORTED_DEPARTMENT',
  );
  expectError(
    'T-09',
    'malformedSlashDateRejected',
    'Invalid / Malformed',
    {
      patientId: 'PAT-9006',
      patientName: 'Noah Brooks',
      phoneNumber: '+14155550155',
      department: 'NEUROLOGY',
      requestedDateTime: '2026/06/02 10:30',
      clinicalNotes: 'Evaluation',
    },
    'MALFORMED_DATE_TIME',
  );
  expectError(
    'T-10',
    'impossibleFeb30DateRejected',
    'Invalid / Malformed',
    {
      patientId: 'PAT-9006',
      patientName: 'Noah Brooks',
      phoneNumber: '+14155550155',
      department: 'NEUROLOGY',
      requestedDateTime: '2026-02-30T10:00',
      clinicalNotes: 'Evaluation',
    },
    'MALFORMED_DATE_TIME',
  );
  expectError(
    'T-11',
    'oversizedNotesRejected',
    'Out-of-Range / Capacity',
    {
      patientId: 'PAT-9007',
      patientName: 'Sophia Alvarez',
      phoneNumber: '+14155550166',
      department: 'ORTHOPEDICS',
      requestedDateTime: '2026-06-04T10:00',
      clinicalNotes: 'X'.repeat(5500),
    },
    'FIELD_TOO_LONG',
  );
  expectError(
    'T-12',
    'pastDateRejected',
    'Out-of-Range / Capacity',
    {
      patientId: 'PAT-9008',
      patientName: 'Past Patient',
      phoneNumber: '+14155550170',
      department: 'CARDIOLOGY',
      requestedDateTime: '2026-05-20T10:00',
      clinicalNotes: 'Past',
    },
    'OUT_OF_RANGE_DATE_TIME',
  );
  expectError(
    'T-13',
    'farFutureDateRejected',
    'Out-of-Range / Capacity',
    {
      patientId: 'PAT-9009',
      patientName: 'Far Future Patient',
      phoneNumber: '+14155550171',
      department: 'CARDIOLOGY',
      requestedDateTime: '2030-06-02T10:00',
      clinicalNotes: 'Beyond 90 days',
    },
    'OUT_OF_RANGE_DATE_TIME',
  );
  expectError(
    'T-14',
    'outsideClinicHoursRejected',
    'Out-of-Range / Capacity',
    {
      patientId: 'PAT-9010',
      patientName: 'Early Bird',
      phoneNumber: '+14155550180',
      department: 'GENERAL_MEDICINE',
      requestedDateTime: '2026-06-02T06:30',
      clinicalNotes: 'Before 08:00',
    },
    'OUTSIDE_CLINIC_HOURS',
  );
  expectError(
    'T-15',
    'weekendBookingRejected',
    'Out-of-Range / Capacity',
    {
      patientId: 'PAT-9011',
      patientName: 'Weekend Visitor',
      phoneNumber: '+14155550181',
      department: 'GENERAL_MEDICINE',
      requestedDateTime: '2026-06-06T11:00',
      clinicalNotes: 'Saturday',
    },
    'WEEKEND_CLOSED',
  );

  runCase('T-16', 'slotCapacityAndBoundsClamping', 'Configuration & Timing', () => {
    const ledger: ConfirmedAppointment[] = [];
    for (let i = 1; i <= config.maxAppointmentsPerSlot; i++) {
      const {appointment} = validateAndSchedule(
        {
          patientId: `PAT-CAP-${i}`,
          patientName: `Patient ${i}`,
          phoneNumber: `+1415555020${i}`,
          department: 'DERMATOLOGY',
          requestedDateTime: '2026-06-03T13:00',
          clinicalNotes: 'Skin check',
        },
        config,
        ledger,
        fixedNow,
      );
      ledger.push(appointment);
    }
    let capacityBlocked = false;
    try {
      validateAndSchedule(
        {
          patientId: 'PAT-CAP-OVER',
          patientName: 'Overflow Patient',
          phoneNumber: '+14155550299',
          department: 'DERMATOLOGY',
          requestedDateTime: '2026-06-03T13:15',
          clinicalNotes: 'Overflow',
        },
        config,
        ledger,
        fixedNow,
      );
    } catch (err) {
      capacityBlocked =
        err instanceof BookingValidationError && err.errorCode === 'SLOT_CAPACITY_EXCEEDED';
    }

    const {config: clamped} = buildBookingConfig({
      clinicName: '  ',
      departmentsCsv: '  ',
      openHour: '-10',
      closeHour: '99',
      maxAppointmentsPerSlot: '5000',
      maxAdvanceDays: '0',
      maxNoteLength: '999999',
      allowWeekendBookings: 'invalid',
    });

    const boundsOk =
      clamped.openHour === 0 &&
      clamped.closeHour === 23 &&
      clamped.maxAppointmentsPerSlot === 100 &&
      clamped.maxAdvanceDays === 1 &&
      clamped.maxNoteLength === 2000;

    return {
      passed: capacityBlocked && boundsOk,
      expected: 'SLOT_CAPACITY_EXCEEDED & clamped bounds',
      actual: `capacityBlocked=${capacityBlocked}, maxNote=${clamped.maxNoteLength}`,
    };
  });

  return results;
}
