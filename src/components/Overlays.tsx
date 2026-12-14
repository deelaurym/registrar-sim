import { useEffect } from 'react';
import { useRegistrarStore } from '../store/useRegistrarStore';

export function Overlays() {
  const isLoadingOverlay = useRegistrarStore((s) => s.isLoadingOverlay);
  const statusModal = useRegistrarStore((s) => s.statusModal);
  const closeStatusModal = useRegistrarStore((s) => s.closeStatusModal);

  useEffect(() => {
    if (!statusModal.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        closeStatusModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [statusModal.open, closeStatusModal]);

  return (
    <>
      {/* Loading Pill Overlay */}
      {isLoadingOverlay && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/15 pb-10 backdrop-blur-[1px]"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-5 py-2.5 text-[13px] font-medium text-slate-800 shadow-lg">
            <span className="nu-spinner" />
            <span>Loading...</span>
          </div>
        </div>
      )}

      {/* Status Dialog */}
      {statusModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sim-status-modal-title"
        >
          <div className="w-full max-w-[560px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            {/* Title bar */}
            <div
              className={`flex items-center justify-between border-b px-5 py-3 ${
                statusModal.isError
                  ? 'border-red-200 bg-red-50/90'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[13px] font-bold ${
                    statusModal.isError
                      ? 'bg-red-100 text-red-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {statusModal.isError ? '!' : '✓'}
                </span>
                <span
                  id="sim-status-modal-title"
                  className={`text-[14px] font-semibold ${
                    statusModal.isError ? 'text-red-900' : 'text-slate-900'
                  }`}
                >
                  {statusModal.title}
                </span>
              </div>
              <button
                type="button"
                onClick={closeStatusModal}
                aria-label="Close"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[16px] text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 cursor-pointer"
              >
                ×
              </button>
            </div>

            {/* Body */}
            <div className="space-y-2.5 px-5 py-5 text-[14px] leading-relaxed text-slate-700">
              {statusModal.messages.map((msg, idx) => (
                <p
                  key={idx}
                  className={
                    statusModal.isError
                      ? 'font-medium text-red-800'
                      : idx === statusModal.messages.length - 1
                        ? 'font-semibold text-slate-900'
                        : ''
                  }
                >
                  {msg}
                </p>
              ))}
            </div>

            {/* Footer OK button */}
            <div className="flex justify-end border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                autoFocus
                onClick={closeStatusModal}
                className="nu-btn-blue min-w-[88px] px-5 py-1.5 text-[13px]"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
