import { useRegistrarStore } from '../store/useRegistrarStore';

export function DashboardPage() {
  const navigate = useRegistrarStore((s) => s.navigate);
  const termData = useRegistrarStore((s) => s.termData);
  const setSettingsOpen = useRegistrarStore((s) => s.setSettingsOpen);

  const openInfoNotice = (moduleName: string) => {
    useRegistrarStore.setState({
      statusModal: {
        open: true,
        title: 'Simulator Notice',
        messages: [
          `The "${moduleName}" module is a placeholder outside the course registration flow.`,
          'Click "COURSE REGISTRATION" to practice searching, selecting sections (L/R/Lab), and registering.',
        ],
        isError: false,
      },
    });
  };

  const notifications = [
    {
      text: `Course Registration Training is active for ${termData?.label ?? 'Spring 2027'} (${termData?.stats.courseCount ?? 0} UG courses, ${termData?.stats.sectionCount ?? 0} sections loaded). Click "COURSE REGISTRATION" to auto-start the speedrun stopwatch.`,
      date: '14.12.2026',
    },
    {
      text: 'Want realistic registration-day pressure? Open Training Settings in the top bar to enable Server Latency ("Loading..."), Live Seat Competition, or Strict PDF Prerequisite & Priority checks.',
      date: '14.12.2026',
    },
    {
      text: 'Tip: You can type a course number (e.g. "161"), partial code ("eng 1"), or wildcard ("WLL 2*") in Course Title/Code and press Enter to search quickly.',
      date: '14.12.2026',
    },
    {
      text: 'Everything runs locally in your browser with no account required. Use RESET anytime to clear your schedule and start a new run.',
      date: '14.12.2026',
    },
  ];

  return (
    <main className="px-5 pb-10 pt-5">
      {/* Student Tab */}
      <div className="border-b border-slate-200">
        <div className="inline-flex items-center rounded-t-lg border border-b-0 border-slate-200 bg-white px-5 py-2 text-[13.5px] font-semibold text-slate-900 shadow-[0_1px_0_#fff]">
          Student
        </div>
      </div>

      {/* Two-Column Dashboard Grid */}
      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Module Cards */}
        <div className="space-y-4 lg:col-span-6">
          {/* CHECK GRADES */}
          <button
            type="button"
            onClick={() => openInfoNotice('Check Grades')}
            className="nu-card-gradient flex w-full items-center gap-5 px-5 py-4 text-left cursor-pointer"
          >
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
                <rect x="9" y="3" width="6" height="4" rx="1" />
                <path d="M9 12l2 2 4-4" />
                <line x1="9" y1="17" x2="15" y2="17" />
              </svg>
            </div>
            <div>
              <div className="text-[15px] font-bold tracking-wide text-[#17529b]">
                CHECK GRADES
              </div>
              <p className="mt-0.5 text-[13px] text-slate-600">
                Provides midterm and final grades
              </p>
            </div>
          </button>

          {/* CHECKOUT LIST */}
          <button
            type="button"
            onClick={() => openInfoNotice('Checkout List')}
            className="nu-card-gradient flex w-full items-center gap-5 px-5 py-4 text-left cursor-pointer"
          >
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600 ring-1 ring-teal-200/70">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
                <rect x="9" y="3" width="6" height="4" rx="1" />
                <line x1="9" y1="12" x2="15" y2="12" />
                <line x1="9" y1="16" x2="13" y2="16" />
              </svg>
            </div>
            <div>
              <div className="text-[15px] font-bold tracking-wide text-[#17529b]">
                CHECKOUT LIST
              </div>
              <p className="mt-0.5 text-[13px] text-slate-600">
                View clearance checklist items
              </p>
            </div>
          </button>

          {/* COURSE REGISTRATION (Primary Interactive Card) */}
          <button
            type="button"
            onClick={() => navigate('search')}
            className="nu-card-gradient flex w-full items-center gap-5 border-sky-300 bg-gradient-to-r from-sky-50/70 to-white px-5 py-4 text-left cursor-pointer ring-1 ring-sky-200/70"
          >
            <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-blue-700 text-center text-white shadow-md">
              <span className="text-[8.5px] font-bold tracking-wider opacity-90">
                REGISTER
              </span>
              <span className="text-[13px] font-extrabold leading-none">
                NOW!
              </span>
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-bold tracking-wide text-[#17529b]">
                  COURSE REGISTRATION
                </span>
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                  Start Training →
                </span>
              </div>
              <p className="mt-0.5 text-[13px] text-slate-600">
                The module &quot;Course registration&quot; is intended to
                provide students with Course registration.
              </p>
            </div>
          </button>

          {/* FINAL EXAM SCHEDULE */}
          <button
            type="button"
            onClick={() => openInfoNotice('Final Exam Schedule')}
            className="nu-card-gradient flex w-full items-center gap-5 px-5 py-4 text-left cursor-pointer"
          >
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 ring-1 ring-slate-200">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <polyline points="12 7 12 12 15.5 14" />
              </svg>
            </div>
            <div>
              <div className="text-[15px] font-bold tracking-wide text-[#17529b]">
                FINAL EXAM SCHEDULE
              </div>
              <p className="mt-0.5 text-[13px] text-slate-600">
                Provides schedule of final examinations of current term
              </p>
            </div>
          </button>
        </div>

        {/* Right: Notifications Panel */}
        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="nu-notif-header flex items-center gap-3 px-4 py-3 text-white">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400/20 text-[15px] font-extrabold text-amber-300 ring-1 ring-amber-300/60">
                !
              </span>
              <h2 className="text-[15px] font-semibold tracking-tight">
                Notifications
              </h2>
            </div>

            <div className="divide-y divide-slate-200">
              {notifications.map((item, idx) => (
                <div
                  key={idx}
                  className={`px-4 py-3.5 text-[13.5px] leading-relaxed text-slate-700 ${
                    idx % 2 === 0 ? 'bg-slate-50/70' : 'bg-white'
                  }`}
                >
                  <p>
                    {item.text}{' '}
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="font-semibold text-[#1d63b8] hover:underline cursor-pointer"
                    >
                      more
                    </button>
                  </p>
                  <div className="mt-1.5 text-right text-[12px] font-semibold text-slate-500 tabular-nums">
                    {item.date}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
