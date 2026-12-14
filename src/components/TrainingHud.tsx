import { useEffect, useState } from 'react';
import { useRegistrarStore } from '../store/useRegistrarStore';
import type { LatencyPreset, SeatCompetitionMode } from '../types/registrar';

function formatStopwatch(ms: number): string {
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(2).padStart(5, '0');
  return mins > 0 ? `${mins}:${secs}` : `${secs}s`;
}

export function TrainingHud() {
  const manifest = useRegistrarStore((s) => s.manifest);
  const termData = useRegistrarStore((s) => s.termData);
  const activeTermId = useRegistrarStore((s) => s.activeTermId);
  const config = useRegistrarStore((s) => s.config);
  const profile = useRegistrarStore((s) => s.profile);
  const settingsOpen = useRegistrarStore((s) => s.settingsOpen);
  const timerRunning = useRegistrarStore((s) => s.timerRunning);
  const timerStartedAt = useRegistrarStore((s) => s.timerStartedAt);
  const timerElapsedMs = useRegistrarStore((s) => s.timerElapsedMs);
  const records = useRegistrarStore((s) => s.records);

  const switchTerm = useRegistrarStore((s) => s.switchTerm);
  const setSettingsOpen = useRegistrarStore((s) => s.setSettingsOpen);
  const updateConfig = useRegistrarStore((s) => s.updateConfig);
  const updateProfile = useRegistrarStore((s) => s.updateProfile);
  const startTimer = useRegistrarStore((s) => s.startTimer);
  const stopTimer = useRegistrarStore((s) => s.stopTimer);
  const resetRun = useRegistrarStore((s) => s.resetRun);
  const clearRecords = useRegistrarStore((s) => s.clearRecords);

  const [displayMs, setDisplayMs] = useState(timerElapsedMs);
  const [activeTab, setActiveTab] = useState<'sim' | 'profile' | 'history'>('sim');
  const [targetInput, setTargetInput] = useState('');
  const [completedInput, setCompletedInput] = useState('');

  useEffect(() => {
    if (!timerRunning || timerStartedAt === null) {
      setDisplayMs(timerElapsedMs);
      return;
    }
    let rafId = 0;
    const loop = () => {
      setDisplayMs(timerElapsedMs + (performance.now() - timerStartedAt));
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [timerRunning, timerStartedAt, timerElapsedMs]);

  const personalBest = records.reduce<number | null>(
    (best, r) => (best === null || r.durationMs < best ? r.durationMs : best),
    null,
  );

  const addTargetCourse = () => {
    const clean = targetInput.trim().toUpperCase();
    if (!clean) return;
    if (!config.targetCourses.includes(clean)) {
      updateConfig({ targetCourses: [...config.targetCourses, clean] });
    }
    setTargetInput('');
  };

  const addCompletedCourse = () => {
    const clean = completedInput.trim().toUpperCase();
    if (!clean) return;
    if (!profile.completedCourses.includes(clean)) {
      updateProfile({ completedCourses: [...profile.completedCourses, clean] });
    }
    setCompletedInput('');
  };

  return (
    <>
      {/* Compact Training Bar */}
      <div className="sticky top-0 z-40 border-b border-slate-800 bg-[#0b192c] px-4 py-2 text-[12px] text-slate-100 shadow-sm">
        <div className="mx-auto flex max-w-[1260px] flex-wrap items-center justify-between gap-2">
          {/* Left: Term Switcher + Speedrun Stopwatch */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Term
              </span>
              <select
                value={activeTermId}
                onChange={(e) => void switchTerm(e.target.value)}
                className="rounded-md border border-slate-700 bg-slate-800/90 px-2.5 py-1 text-[12px] font-medium text-white focus:border-sky-400 focus:outline-none"
              >
                {manifest?.terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} ({t.courseCount})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1">
              <span className="font-mono text-[13px] font-bold text-emerald-400 tabular-nums">
                {formatStopwatch(displayMs)}
              </span>
              {timerRunning ? (
                <button
                  type="button"
                  onClick={stopTimer}
                  className="rounded bg-amber-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-amber-500 cursor-pointer"
                >
                  Pause
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startTimer}
                  className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                >
                  Start
                </button>
              )}
              <button
                type="button"
                onClick={() => resetRun(true)}
                className="rounded bg-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-200 hover:bg-slate-600 cursor-pointer"
                title="Reset schedule, seats, and timer"
              >
                Reset Run
              </button>
            </div>

            {personalBest !== null && (
              <span className="hidden text-[11.5px] text-amber-300 md:inline">
                PB:{' '}
                <strong className="font-mono">
                  {formatStopwatch(personalBest)}
                </strong>
              </span>
            )}
          </div>

          {/* Right: Active Mode Pills + Settings */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('sim');
                setSettingsOpen(true);
              }}
              className="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11.5px] hover:border-sky-400 cursor-pointer transition-colors"
            >
              Lag: <strong className="text-sky-300">{config.latencyPreset}</strong>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('sim');
                setSettingsOpen(true);
              }}
              className="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11.5px] hover:border-sky-400 cursor-pointer transition-colors"
            >
              Seats:{' '}
              <strong
                className={
                  config.seatCompetition === 'off'
                    ? 'text-slate-300'
                    : 'text-rose-300'
                }
              >
                {config.seatCompetition}
              </strong>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('profile');
                setSettingsOpen(true);
              }}
              className="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11.5px] hover:border-sky-400 cursor-pointer transition-colors"
            >
              Rules:{' '}
              <strong
                className={
                  config.enforceRules ? 'text-amber-300' : 'text-emerald-300'
                }
              >
                {config.enforceRules ? 'Strict PDF' : 'Free Speedrun'}
              </strong>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="rounded-md bg-sky-600 px-3 py-1 text-[12px] font-semibold text-white hover:bg-sky-500 cursor-pointer transition-colors"
            >
              Training Settings
            </button>
          </div>
        </div>
      </div>

      {/* Settings & Profile Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[88vh] w-full max-w-[680px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="nu-header-bg flex items-center justify-between px-5 py-3.5 text-white">
              <div>
                <h2 className="text-[15.5px] font-bold">
                  Registrar Simulator — Training Settings
                </h2>
                <p className="text-[12px] text-sky-200">
                  Customize server latency, live seat pressure, PDF rules, and
                  target speedrun courses.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[18px] font-bold hover:bg-white/15 cursor-pointer"
              >
                ×
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-5 text-[13px]">
              {(
                [
                  ['sim', 'Simulation & Targets'],
                  ['profile', 'Student Profile & PDF Rules'],
                  ['history', `Speedrun Runs (${records.length})`],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  className={`border-b-2 px-3.5 py-2.5 font-medium cursor-pointer transition-colors ${
                    activeTab === tabId
                      ? 'border-[#1d63b8] text-[#1d63b8]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-5 text-[13px]">
              {activeTab === 'sim' && (
                <div className="space-y-5">
                  <div>
                    <label className="mb-1.5 block font-semibold text-slate-800">
                      Simulated Server Latency (&quot;Loading...&quot;)
                    </label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(
                        [
                          ['instant', 'Instant (0ms)'],
                          ['fast', 'Fast (~0.2s)'],
                          ['realistic', 'Realistic (~0.8s)'],
                          ['chaos', 'Reg Day (~2s)'],
                        ] as Array<[LatencyPreset, string]>
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => updateConfig({ latencyPreset: val })}
                          className={`rounded-lg border px-2.5 py-2 text-center text-[12px] font-medium cursor-pointer transition-colors ${
                            config.latencyPreset === val
                              ? 'border-[#1d63b8] bg-sky-50 text-[#1d63b8]'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-800">
                      Simulated Live Seat Competition
                    </label>
                    <p className="mb-2 text-[12px] text-slate-500">
                      When enabled, virtual students gradually claim seats every
                      few seconds so you practice pivoting when a section fills
                      up.
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ['off', 'Off (Static)'],
                          ['normal', 'Normal Demand'],
                          ['rush', 'Opening Minute Rush'],
                        ] as Array<[SeatCompetitionMode, string]>
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => updateConfig({ seatCompetition: val })}
                          className={`rounded-lg border px-2.5 py-2 text-center text-[12px] font-medium cursor-pointer transition-colors ${
                            config.seatCompetition === val
                              ? 'border-[#1d63b8] bg-sky-50 text-[#1d63b8]'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-800">
                        Max Credits (ECTS)
                      </label>
                      <input
                        type="number"
                        min={12}
                        max={60}
                        value={config.maxCreditsECTS}
                        onChange={(e) =>
                          updateConfig({
                            maxCreditsECTS: Number(e.target.value) || 36,
                          })
                        }
                        className="nu-input w-full"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-800">
                        Min Credits for &quot;Send to Advisor&quot;
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={config.minAdvisorCreditsECTS}
                        onChange={(e) =>
                          updateConfig({
                            minAdvisorCreditsECTS: Number(e.target.value) || 24,
                          })
                        }
                        className="nu-input w-full"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-800">
                      Target Speedrun Courses (Optional Auto-Stop Checklist)
                    </label>
                    <p className="mb-2 text-[12px] text-slate-500">
                      Add course codes (e.g. <code>MATH 161</code>,{' '}
                      <code>PHYS 161</code>, <code>CSCI 151</code>). The
                      stopwatch auto-stops &amp; logs your time once all targets
                      are registered.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        list="sim-course-codes"
                        value={targetInput}
                        onChange={(e) => setTargetInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTargetCourse();
                          }
                        }}
                        placeholder="Type course abbr, e.g. MATH 161"
                        className="nu-input flex-1"
                      />
                      <datalist id="sim-course-codes">
                        {termData?.courses.map((c) => (
                          <option key={c.id} value={c.abbr}>
                            {c.title}
                          </option>
                        ))}
                      </datalist>
                      <button
                        type="button"
                        onClick={addTargetCourse}
                        className="nu-btn-blue px-3.5 py-1.5 text-[12.5px]"
                      >
                        Add
                      </button>
                    </div>
                    {config.targetCourses.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {config.targetCourses.map((abbr) => (
                          <span
                            key={abbr}
                            className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-0.5 text-[12px] font-medium text-sky-900"
                          >
                            {abbr}
                            <button
                              type="button"
                              onClick={() =>
                                updateConfig({
                                  targetCourses: config.targetCourses.filter(
                                    (t) => t !== abbr,
                                  ),
                                })
                              }
                              className="font-bold text-sky-700 hover:text-red-600 cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'profile' && (
                <div className="space-y-4">
                  <label className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.enforceRules}
                      onChange={(e) =>
                        updateConfig({ enforceRules: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 accent-amber-600"
                    />
                    <div>
                      <div className="font-semibold text-amber-950">
                        Enforce PDF Prerequisites, Corequisites, Antirequisites
                        &amp; Registration Priorities
                      </div>
                      <div className="text-[12px] text-amber-900/90">
                        Off by default for pure speedrun muscle-memory training.
                        Turn on to enforce eligibility rules parsed from the
                        requirements PDF.
                      </div>
                    </div>
                  </label>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-800">
                        Display Name
                      </label>
                      <input
                        type="text"
                        value={profile.name}
                        onChange={(e) =>
                          updateProfile({ name: e.target.value })
                        }
                        className="nu-input w-full"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-800">
                        School
                      </label>
                      <select
                        value={profile.school}
                        onChange={(e) =>
                          updateProfile({ school: e.target.value })
                        }
                        className="nu-input w-full"
                      >
                        {['SCAI', 'SoE', 'SSH', 'GSB', 'SoM'].map((sc) => (
                          <option key={sc} value={sc}>
                            {sc}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-800">
                        Year of Study
                      </label>
                      <select
                        value={profile.year}
                        onChange={(e) =>
                          updateProfile({ year: Number(e.target.value) })
                        }
                        className="nu-input w-full"
                      >
                        {[1, 2, 3, 4, 5, 6].map((yr) => (
                          <option key={yr} value={yr}>
                            {yr} year UG
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-800">
                        Major
                      </label>
                      <input
                        type="text"
                        value={profile.major}
                        onChange={(e) =>
                          updateProfile({ major: e.target.value })
                        }
                        placeholder="e.g. Computer Science, Economics"
                        className="nu-input w-full"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-800">
                        Priority Wave
                      </label>
                      <select
                        value={profile.priorityWave}
                        onChange={(e) =>
                          updateProfile({
                            priorityWave: Number(e.target.value) as 1 | 2 | 3 | 4,
                          })
                        }
                        className="nu-input w-full"
                      >
                        <option value={1}>1st Priority Registration</option>
                        <option value={2}>2nd Priority Registration</option>
                        <option value={3}>3rd Priority Registration</option>
                        <option value={4}>4th Priority / Open</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-800">
                        Kazakh Language Level (KLL)
                      </label>
                      <select
                        value={profile.kazakhLevel}
                        onChange={(e) =>
                          updateProfile({ kazakhLevel: e.target.value })
                        }
                        className="nu-input w-full"
                      >
                        <option value="">None / Not set</option>
                        <option value="[B1.2] Intermediate">[B1.2] Intermediate</option>
                        <option value="[B2.2] Upper-Interm.">[B2.2] Upper-Interm.</option>
                        <option value="[C1.1] Advanced">[C1.1] Advanced</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-800">
                      Completed Courses (for Prerequisite Checks)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        list="sim-course-codes"
                        value={completedInput}
                        onChange={(e) => setCompletedInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCompletedCourse();
                          }
                        }}
                        placeholder="e.g. MATH 161, CSCI 151"
                        className="nu-input flex-1"
                      />
                      <button
                        type="button"
                        onClick={addCompletedCourse}
                        className="nu-btn-blue px-3.5 py-1.5 text-[12.5px]"
                      >
                        Add
                      </button>
                    </div>
                    {profile.completedCourses.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {profile.completedCourses.map((abbr) => (
                          <span
                            key={abbr}
                            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-0.5 text-[12px] font-medium text-emerald-900"
                          >
                            {abbr}
                            <button
                              type="button"
                              onClick={() =>
                                updateProfile({
                                  completedCourses:
                                    profile.completedCourses.filter(
                                      (c) => c !== abbr,
                                    ),
                                })
                              }
                              className="font-bold hover:text-red-600 cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'history' && (
                <div>
                  {records.length === 0 ? (
                    <p className="py-10 text-center text-slate-500">
                      No completed speedruns yet. Click &quot;COURSE
                      REGISTRATION&quot; from the dashboard, register your
                      schedule, and click &quot;Send to Advisor&quot; (or finish
                      your Target Checklist) to log a time.
                    </p>
                  ) : (
                    <>
                      <div className="mb-2 flex justify-end">
                        <button
                          type="button"
                          onClick={clearRecords}
                          className="text-[12px] font-medium text-red-600 hover:underline cursor-pointer"
                        >
                          Clear History
                        </button>
                      </div>
                      <table className="w-full border-collapse text-left text-[12.5px]">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                            <th className="p-2.5">Time</th>
                            <th className="p-2.5">Term</th>
                            <th className="p-2.5">Courses</th>
                            <th className="p-2.5">ECTS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {records.map((rec) => (
                            <tr key={rec.id}>
                              <td className="p-2.5 font-mono font-bold text-emerald-700">
                                {formatStopwatch(rec.durationMs)}
                              </td>
                              <td className="p-2.5 text-slate-700">
                                {rec.termLabel}
                              </td>
                              <td className="p-2.5 text-slate-800">
                                {rec.courses.join(', ')}
                              </td>
                              <td className="p-2.5 tabular-nums text-slate-700">
                                {rec.creditsECTS}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="nu-btn-blue px-5 py-1.5 text-[13px]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
