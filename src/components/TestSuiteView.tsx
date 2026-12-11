import {CheckCircle2, Play, XCircle} from 'lucide-react';
import {useMemo, useState} from 'react';
import {TestCaseResult, runInteractiveJUnitMirror} from '../lib/bookingEngine';

export function TestSuiteView() {
  const [results, setResults] = useState<TestCaseResult[]>(() => runInteractiveJUnitMirror());
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  const categories = [
    'All',
    'Normal',
    'Blank / Null',
    'Invalid / Malformed',
    'Out-of-Range / Capacity',
    'Configuration & Timing',
  ];

  const filtered = useMemo(() => {
    if (categoryFilter === 'All') return results;
    return results.filter((r) => r.category === categoryFilter);
  }, [categoryFilter, results]);

  const passedCount = results.filter((r) => r.passed).length;
  const totalDurationUs = results.reduce((sum, r) => sum + r.durationUs, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Automated Test Suite Verification
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live verification of all 16 normal and edge-case assertions defined in{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">
              HospitalBookingTest.java
            </code>{' '}
            · Triggered automatically via{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">
              mvn -B test
            </code>{' '}
            on every push.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setResults(runInteractiveJUnitMirror())}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <Play className="h-3.5 w-3.5" />
          Re-run 16 Tests
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Assertions Passed</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700">
            {passedCount} / {results.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Suite Duration</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900">
            {totalDurationUs} µs
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">CI Trigger</div>
          <div className="mt-1 font-mono text-sm font-medium text-slate-900">
            push &amp; pull_request · JDK 17
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              categoryFilter === cat
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Test Method</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Expected</th>
                <th className="px-4 py-3">Observed</th>
                <th className="px-4 py-3 text-right">Duration</th>
                <th className="px-4 py-3 text-right">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((test) => (
                <tr key={test.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {test.id}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                    {test.name}()
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {test.category}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {test.expectedOutcome}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {test.actualOutcome}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 whitespace-nowrap">
                    {test.durationUs} µs
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {test.passed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                        <XCircle className="h-3.5 w-3.5" />
                        FAIL
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
