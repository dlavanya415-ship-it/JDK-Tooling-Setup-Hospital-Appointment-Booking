import {AlertTriangle, RotateCcw} from 'lucide-react';
import {
  BookingConfigData,
  CONFIG_BOUNDS,
  CONFIG_DEFAULTS,
  RawClinicProperties,
} from '../lib/bookingEngine';

interface ConfigViewProps {
  rawProps: RawClinicProperties;
  resolvedConfig: BookingConfigData;
  onUpdateRawProps: (next: RawClinicProperties) => void;
}

export function ConfigView({rawProps, resolvedConfig, onUpdateRawProps}: ConfigViewProps) {
  const updateField = (key: keyof RawClinicProperties, value: string) => {
    onUpdateRawProps({...rawProps, [key]: value});
  };

  const applyOutOfBoundsTest = () => {
    onUpdateRawProps({
      clinicName: '   ',
      departmentsCsv: '',
      openHour: '-12',
      closeHour: '99',
      maxAppointmentsPerSlot: '5000',
      maxAdvanceDays: '0',
      maxNoteLength: '99999',
      allowWeekendBookings: 'maybe',
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Externalized Clinic Configuration
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Settings live outside source code in{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">
              src/main/resources/clinic.properties
            </code>{' '}
            and are clamped safely by{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">
              BookingConfig.java
            </code>
            .
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={applyOutOfBoundsTest}
            className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap shrink-0"
          >
            Simulate Out-of-Bounds Properties
          </button>
          <button
            type="button"
            onClick={() => onUpdateRawProps(CONFIG_DEFAULTS)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore Defaults
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-900">
            Editable clinic.properties Values
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Modify values below (including invalid strings or extreme numbers) to verify safe bounds
            clamping.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label className="block font-mono text-xs font-medium text-slate-700">
                clinic.name
              </label>
              <input
                type="text"
                value={rawProps.clinicName}
                onChange={(e) => updateField('clinicName', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-mono text-xs font-medium text-slate-700">
                clinic.departments
              </label>
              <input
                type="text"
                value={rawProps.departmentsCsv}
                onChange={(e) => updateField('departmentsCsv', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block font-mono text-xs font-medium text-slate-700">
                  clinic.openHour ({CONFIG_BOUNDS.MIN_OPEN_HOUR}..{CONFIG_BOUNDS.MAX_OPEN_HOUR})
                </label>
                <input
                  type="text"
                  value={rawProps.openHour}
                  onChange={(e) => updateField('openHour', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono text-xs font-medium text-slate-700">
                  clinic.closeHour (open+1..{CONFIG_BOUNDS.MAX_CLOSE_HOUR})
                </label>
                <input
                  type="text"
                  value={rawProps.closeHour}
                  onChange={(e) => updateField('closeHour', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block font-mono text-xs font-medium text-slate-700">
                  clinic.maxAppointmentsPerSlot ({CONFIG_BOUNDS.MIN_SLOT_CAPACITY}..
                  {CONFIG_BOUNDS.MAX_SLOT_CAPACITY})
                </label>
                <input
                  type="text"
                  value={rawProps.maxAppointmentsPerSlot}
                  onChange={(e) => updateField('maxAppointmentsPerSlot', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono text-xs font-medium text-slate-700">
                  clinic.maxAdvanceDays ({CONFIG_BOUNDS.MIN_ADVANCE_DAYS}..
                  {CONFIG_BOUNDS.MAX_ADVANCE_DAYS})
                </label>
                <input
                  type="text"
                  value={rawProps.maxAdvanceDays}
                  onChange={(e) => updateField('maxAdvanceDays', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block font-mono text-xs font-medium text-slate-700">
                  clinic.maxNoteLength ({CONFIG_BOUNDS.MIN_NOTE_LENGTH}..
                  {CONFIG_BOUNDS.MAX_NOTE_LENGTH})
                </label>
                <input
                  type="text"
                  value={rawProps.maxNoteLength}
                  onChange={(e) => updateField('maxNoteLength', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono text-xs font-medium text-slate-700">
                  clinic.allowWeekendBookings
                </label>
                <input
                  type="text"
                  value={rawProps.allowWeekendBookings}
                  onChange={(e) => updateField('allowWeekendBookings', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>

        <div className="space-y-6 lg:col-span-6">
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Resolved Runtime BookingConfig
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="px-4 py-2.5">Property</th>
                    <th className="px-4 py-2.5">Safe Bounds</th>
                    <th className="px-4 py-2.5 text-right">Effective Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-xs">
                  <tr>
                    <td className="px-4 py-2.5 text-slate-700">clinicName</td>
                    <td className="px-4 py-2.5 text-slate-500">Non-blank</td>
                    <td className="px-4 py-2.5 text-right text-slate-900">
                      {resolvedConfig.clinicName}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-slate-700">openHour</td>
                    <td className="px-4 py-2.5 text-slate-500">0 .. 22</td>
                    <td className="px-4 py-2.5 text-right text-slate-900">
                      {resolvedConfig.openHour}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-slate-700">closeHour</td>
                    <td className="px-4 py-2.5 text-slate-500">openHour+1 .. 23</td>
                    <td className="px-4 py-2.5 text-right text-slate-900">
                      {resolvedConfig.closeHour}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-slate-700">maxAppointmentsPerSlot</td>
                    <td className="px-4 py-2.5 text-slate-500">1 .. 100</td>
                    <td className="px-4 py-2.5 text-right text-slate-900">
                      {resolvedConfig.maxAppointmentsPerSlot}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-slate-700">maxAdvanceDays</td>
                    <td className="px-4 py-2.5 text-slate-500">1 .. 365</td>
                    <td className="px-4 py-2.5 text-right text-slate-900">
                      {resolvedConfig.maxAdvanceDays}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-slate-700">maxNoteLength</td>
                    <td className="px-4 py-2.5 text-slate-500">50 .. 2000</td>
                    <td className="px-4 py-2.5 text-right text-slate-900">
                      {resolvedConfig.maxNoteLength}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-slate-700">allowWeekendBookings</td>
                    <td className="px-4 py-2.5 text-slate-500">true | false</td>
                    <td className="px-4 py-2.5 text-right text-slate-900">
                      {String(resolvedConfig.allowWeekendBookings)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-slate-700">supportedDepartments</td>
                    <td className="px-4 py-2.5 text-slate-500">Non-empty CSV</td>
                    <td className="px-4 py-2.5 text-right text-slate-900">
                      {resolvedConfig.supportedDepartments.length} wards
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-semibold text-slate-900">Bounds Clamping Diagnostics</h3>
            {resolvedConfig.adjustments.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                All properties are within safe bounds; no clamping adjustments applied.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {resolvedConfig.adjustments.map((adj, idx) => (
                  <div
                    key={`${adj.property}-${idx}`}
                    className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                    <div className="font-mono">
                      {adj.property}: raw="{adj.rawValue}" clamped to "{adj.clampedTo}"
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
