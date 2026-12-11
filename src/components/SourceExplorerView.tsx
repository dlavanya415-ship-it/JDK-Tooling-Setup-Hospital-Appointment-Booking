import {Check, Copy, FileCode2, Terminal} from 'lucide-react';
import {useState} from 'react';
import {PROJECT_SOURCE_FILES, ProjectSourceFile} from '../lib/projectFiles';

export function SourceExplorerView() {
  const [selectedPath, setSelectedPath] = useState<string>(PROJECT_SOURCE_FILES[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const selectedFile: ProjectSourceFile =
    PROJECT_SOURCE_FILES.find((f) => f.path === selectedPath) ?? PROJECT_SOURCE_FILES[0];

  const categories: ProjectSourceFile['category'][] = [
    'Java Source',
    'Configuration & Build',
    'Tests & CI',
    'Documentation',
  ];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopiedPath(selectedFile.path);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts; ignore silently
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Maven &amp; Java 17 Source Explorer
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect every file in the Maven project ({PROJECT_SOURCE_FILES.length} files), copy
          individual sources, or download the complete IntelliJ-ready ZIP bundle.
        </p>
      </div>

      {/* Quick IntelliJ / Maven / Git Command Reference */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Terminal className="h-4 w-4 text-teal-700" />
          Maven, IntelliJ IDEA &amp; Git Commands
        </div>
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800">
            <div className="mb-1.5 font-sans font-medium text-slate-600">
              Build, Test &amp; Benchmark (JDK 17+)
            </div>
            <div>mvn test</div>
            <div>mvn compile exec:java</div>
            <div>mvn clean package</div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800">
            <div className="mb-1.5 font-sans font-medium text-slate-600">
              Git Tracking &amp; CI Push
            </div>
            <div>git init &amp;&amp; git branch -M main</div>
            <div>git add .gitignore pom.xml README.md .github/ src/</div>
            <div>git commit -m &quot;Add Java 17 Hospital Booking project&quot;</div>
            <div>git push -u origin main</div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <aside className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4">
          <div className="space-y-5">
            {categories.map((cat) => {
              const items = PROJECT_SOURCE_FILES.filter((f) => f.category === cat);
              return (
                <div key={cat}>
                  <div className="px-2 text-xs font-semibold text-slate-500">{cat}</div>
                  <div className="mt-1.5 space-y-1">
                    {items.map((file) => {
                      const active = file.path === selectedFile.path;
                      return (
                        <button
                          key={file.path}
                          type="button"
                          onClick={() => setSelectedPath(file.path)}
                          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-mono text-xs transition-colors ${
                            active
                              ? 'bg-teal-50 font-semibold text-teal-900'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{file.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5">
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-semibold text-slate-900">
                {selectedFile.path}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                {selectedFile.content.split('\n').length} lines · {selectedFile.category}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copiedPath === selectedFile.path ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy File
                </>
              )}
            </button>
          </div>
          <pre className="max-h-[640px] overflow-auto bg-slate-950 p-5 font-mono text-xs leading-relaxed text-slate-100">
            <code>{selectedFile.content}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
