import {Download} from 'lucide-react';
import {useMemo, useState} from 'react';
import {ConfigView} from './components/ConfigView';
import {SchedulerView} from './components/SchedulerView';
import {SourceExplorerView} from './components/SourceExplorerView';
import {TestSuiteView} from './components/TestSuiteView';
import {
  BookingValidationError,
  CONFIG_DEFAULTS,
  ConfirmedAppointment,
  DiagnosticLogEntry,
  RawClinicProperties,
  buildBookingConfig,
  nextWeekdaySlot,
} from './lib/bookingEngine';
import {PROJECT_SOURCE_FILES} from './lib/projectFiles';
import {buildZipBlob} from './lib/zipBuilder';

type WorkspaceTab = 'scheduler' | 'config' | 'tests' | 'source';

function createInitialSeedAppointments(): ConfirmedAppointment[] {
  const slotOne = nextWeekdaySlot(2, 10, 30);
  const slotTwo = nextWeekdaySlot(2, 14, 15);
  return [
    {
      bookingId: 'APT-4F81A20C',
      patientId: 'PAT-1001',
      patientName: 'Elena Vance',
      phoneNumber: '+14155550142',
      department: 'CARDIOLOGY',
      scheduledAt: slotOne,
      clinicalNotes: 'Annual resting ECG and blood pressure review.',
      createdAt: new Date().toISOString(),
      durationNs: 19200,
    },
    {
      bookingId: 'APT-9B3C71E4',
      patientId: 'PAT-1002',
      patientName: 'Marcus Sterling',
      phoneNumber: '+14155550198',
      department: 'ORTHOPEDICS',
      scheduledAt: slotTwo,
      clinicalNotes: 'Right knee follow-up after physical therapy.',
      createdAt: new Date().toISOString(),
      durationNs: 16800,
    },
  ];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('scheduler');
  const [rawProps, setRawProps] = useState<RawClinicProperties>(CONFIG_DEFAULTS);
  const [appointments, setAppointments] = useState<ConfirmedAppointment[]>(
    createInitialSeedAppointments,
  );
  const [validDurationsNs, setValidDurationsNs] = useState<number[]>([19200, 16800]);
  const [invalidDurationsNs, setInvalidDurationsNs] = useState<number[]>([]);
  const [configLoadDurationsNs, setConfigLoadDurationsNs] = useState<number[]>([94600]);
  const [logs, setLogs] = useState<DiagnosticLogEntry[]>([
    {
      id: 'init-cfg',
      timestamp: new Date().toISOString(),
      level: 'INFO',
      event: 'CONFIG_LOADED',
      code: 'NONE',
      field: 'clinic.properties',
      detail: 'hours=08-18 maxSlot=3 maxAdvanceDays=90 maxNoteLength=500 durationNs=94600',
    },
  ]);

  const {config: resolvedConfig} = useMemo(() => buildBookingConfig(rawProps), [rawProps]);

  const handleUpdateRawProps = (next: RawClinicProperties) => {
    const {config, durationNs} = buildBookingConfig(next);
    setRawProps(next);
    setConfigLoadDurationsNs((prev) => [...prev, durationNs]);

    const newLogs: DiagnosticLogEntry[] = [
      {
        id: `cfg-${Date.now()}`,
        timestamp: new Date().toISOString(),
        level: 'INFO',
        event: 'CONFIG_LOADED',
        code: 'NONE',
        field: 'clinic.properties',
        detail: `hours=${String(config.openHour).padStart(2, '0')}-${String(config.closeHour).padStart(2, '0')} maxSlot=${config.maxAppointmentsPerSlot} maxNoteLength=${config.maxNoteLength} durationNs=${durationNs}`,
      },
      ...config.adjustments.map((adj, idx) => ({
        id: `adj-${Date.now()}-${idx}`,
        timestamp: new Date().toISOString(),
        level: 'WARN' as const,
        event: 'CONFIG_BOUNDS_ADJUSTED',
        code: 'OUT_OF_BOUNDS_CONFIG',
        field: adj.property,
        detail: `raw="${adj.rawValue}" clampedTo="${adj.clampedTo}"`,
      })),
    ];
    setLogs((prev) => [...newLogs, ...prev].slice(0, 60));
  };

  const handleAppointmentConfirmed = (appointment: ConfirmedAppointment, durationNs: number) => {
    setAppointments((prev) => [appointment, ...prev]);
    setValidDurationsNs((prev) => [...prev, durationNs]);
    setLogs((prev) =>
      [
        {
          id: `ok-${Date.now()}`,
          timestamp: new Date().toISOString(),
          level: 'INFO' as const,
          event: 'APPOINTMENT_SCHEDULED',
          code: 'NONE',
          field: 'bookingId',
          detail: `bookingId=${appointment.bookingId} patientId=${appointment.patientId} department=${appointment.department} scheduledAt=${appointment.scheduledAt} durationNs=${durationNs}`,
        },
        ...prev,
      ].slice(0, 60),
    );
  };

  const handleValidationRejected = (error: BookingValidationError, durationNs: number) => {
    setInvalidDurationsNs((prev) => [...prev, durationNs]);
    setLogs((prev) =>
      [
        {
          id: `err-${Date.now()}`,
          timestamp: new Date().toISOString(),
          level: 'WARN' as const,
          event: 'VALIDATION_REJECTED',
          code: error.errorCode,
          field: error.fieldName,
          detail: `rejectedValue="${error.rejectedValue}" durationNs=${durationNs}`,
        },
        ...prev,
      ].slice(0, 60),
    );
  };

  const handleResetSession = () => {
    setAppointments(createInitialSeedAppointments());
    setValidDurationsNs([19200, 16800]);
    setInvalidDurationsNs([]);
    setLogs([
      {
        id: `reset-${Date.now()}`,
        timestamp: new Date().toISOString(),
        level: 'INFO',
        event: 'SESSION_RESET',
        code: 'NONE',
        field: 'ledger',
        detail: 'Restored initial clinical schedule state',
      },
    ]);
  };

  const handleDownloadZip = () => {
    const blob = buildZipBlob(
      PROJECT_SOURCE_FILES.map((file) => ({
        path: `hospital-appointment-booking/${file.path}`,
        content: file.content,
      })),
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'hospital-appointment-booking-java17.zip';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const navItems: Array<{id: WorkspaceTab; label: string}> = [
    {id: 'scheduler', label: 'Scheduler'},
    {id: 'config', label: 'Config & Bounds'},
    {id: 'tests', label: 'Test Suite'},
    {id: 'source', label: 'Java Source'},
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('scheduler');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            St. Jude Booking Engine
          </a>

          <nav className="flex items-center gap-6 overflow-x-auto text-sm font-medium">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-teal-700 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Download Maven ZIP
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {activeTab === 'scheduler' && (
          <SchedulerView
            config={resolvedConfig}
            appointments={appointments}
            logs={logs}
            validDurationsNs={validDurationsNs}
            invalidDurationsNs={invalidDurationsNs}
            configLoadDurationsNs={configLoadDurationsNs}
            onAppointmentConfirmed={handleAppointmentConfirmed}
            onValidationRejected={handleValidationRejected}
            onResetSession={handleResetSession}
          />
        )}

        {activeTab === 'config' && (
          <ConfigView
            rawProps={rawProps}
            resolvedConfig={resolvedConfig}
            onUpdateRawProps={handleUpdateRawProps}
          />
        )}

        {activeTab === 'tests' && <TestSuiteView />}

        {activeTab === 'source' && <SourceExplorerView />}
      </main>

      <footer className="mt-12 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            St. Jude Regional Medical Center · Java 17 Maven Appointment Booking Project
          </span>
          <span className="font-mono">
            pom.xml · JUnit 5 · System.nanoTime() · GitHub Actions CI
          </span>
        </div>
      </footer>
    </div>
  );
}
