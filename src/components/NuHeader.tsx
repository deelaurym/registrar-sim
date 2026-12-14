import { useRegistrarStore } from '../store/useRegistrarStore';

export function NuHeader() {
  const page = useRegistrarStore((s) => s.page);
  const profile = useRegistrarStore((s) => s.profile);
  const navigate = useRegistrarStore((s) => s.navigate);
  const resetRun = useRegistrarStore((s) => s.resetRun);

  return (
    <header>
      <div className="nu-header-bg flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-white">
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="flex items-center gap-3 text-left cursor-pointer group"
          title="Return to MyRegistrar"
        >
          {/* Generic clean schedule/grid emblem (no university trademark) */}
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/25 transition-colors group-hover:bg-white/20">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="17" rx="2" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
              <path d="M9 15l2 2 4-4" />
            </svg>
          </div>

          <div className="leading-tight">
            <div className="text-[19px] font-bold tracking-tight text-white">
              Registrar Simulator
            </div>
            <div className="text-[12px] font-medium text-sky-200/90">
              Course Registration Training Portal
            </div>
          </div>
        </button>

        <div className="flex items-center gap-4">
          <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-sky-100 ring-1 ring-white/25">
            Training Sandbox
          </span>

          <div className="flex items-center gap-3 text-[13px] text-sky-100">
            <span>
              Welcome,{' '}
              <strong className="font-semibold text-white">
                {profile.name || 'Student'}
              </strong>
            </span>
            <span className="text-white/30">|</span>
            <button
              type="button"
              onClick={() => resetRun(true)}
              className="rounded px-2 py-0.5 text-[12px] font-semibold tracking-wide text-white/95 hover:bg-white/15 cursor-pointer transition-colors"
              title="Reset your local registration session"
            >
              RESET
            </button>
          </div>
        </div>
      </div>

      {/* Breadcrumbs */}
      <nav className="border-b border-slate-200 bg-slate-50/80 px-5 py-2 text-[11.5px] font-medium tracking-wide text-slate-600">
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="text-slate-700 hover:text-blue-700 hover:underline cursor-pointer"
        >
          HOME
        </button>
        <span className="mx-2 text-slate-400">/</span>
        {page === 'dashboard' ? (
          <span className="text-slate-900 font-semibold">MYREGISTRAR</span>
        ) : (
          <>
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="text-slate-700 hover:text-blue-700 hover:underline cursor-pointer"
            >
              MYREGISTRAR
            </button>
            <span className="mx-2 text-slate-400">/</span>
            <span className="text-slate-900 font-semibold">
              COURSE REGISTRATION
            </span>
          </>
        )}
      </nav>
    </header>
  );
}
