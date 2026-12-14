import { useEffect } from 'react';
import { DashboardPage } from './components/DashboardPage';
import { NuHeader } from './components/NuHeader';
import { Overlays } from './components/Overlays';
import { SearchPage } from './components/SearchPage';
import { SelectedCoursesPage } from './components/SelectedCoursesPage';
import { TrainingHud } from './components/TrainingHud';
import { useRegistrarStore } from './store/useRegistrarStore';

export default function App() {
  const page = useRegistrarStore((s) => s.page);
  const bootLoading = useRegistrarStore((s) => s.bootLoading);
  const bootError = useRegistrarStore((s) => s.bootError);
  const seatCompetition = useRegistrarStore((s) => s.config.seatCompetition);
  const initApp = useRegistrarStore((s) => s.initApp);
  const tickSeatCompetition = useRegistrarStore((s) => s.tickSeatCompetition);

  useEffect(() => {
    void initApp();
  }, [initApp]);

  useEffect(() => {
    if (seatCompetition === 'off') return;
    const intervalMs = seatCompetition === 'rush' ? 2000 : 4500;
    const id = window.setInterval(() => {
      tickSeatCompetition();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [seatCompetition, tickSeatCompetition]);

  return (
    <div className="min-h-screen bg-[#eef2f6] pb-8">
      <TrainingHud />

      <div className="nu-page-sheet">
        <NuHeader />

        {bootLoading ? (
          <div className="flex items-center justify-center py-24">
            <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-5 py-2.5 text-[13px] font-medium text-slate-700 shadow-sm">
              <span className="nu-spinner" />
              <span>Loading term catalog...</span>
            </div>
          </div>
        ) : bootError ? (
          <div className="p-8 text-center">
            <div className="mx-auto max-w-md rounded border border-red-300 bg-red-50 p-4 text-red-900">
              <div className="font-bold">Failed to load term data</div>
              <p className="mt-1 text-[12.5px]">{bootError}</p>
            </div>
          </div>
        ) : page === 'dashboard' ? (
          <DashboardPage />
        ) : page === 'search' ? (
          <SearchPage />
        ) : (
          <SelectedCoursesPage />
        )}
      </div>

      <Overlays />
    </div>
  );
}
