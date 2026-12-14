import { create } from 'zustand';
import {
  createEmptyFilters,
  filterCourses,
  getSectionEnrolled,
  validateRegistration,
} from '../engine/rules';
import {
  ManifestSchema,
  TermDataSchema,
  type Course,
  type LatencyPreset,
  type Manifest,
  type RegisteredCourse,
  type RegistrarPage,
  type SearchFilters,
  type SeatCompetitionMode,
  type SimConfig,
  type SpeedrunRecord,
  type StatusModalState,
  type StudentProfile,
  type TermData,
} from '../types/registrar';

const STORAGE_KEY = 'nu_registrar_sim_v1';

interface PersistedState {
  termId: string;
  selectedCourseIds: string[];
  registeredCourses: RegisteredCourse[];
  advisingStatus: 'Waiting' | 'Sent';
  profile: StudentProfile;
  config: SimConfig;
  records: SpeedrunRecord[];
}

function loadPersisted(): Partial<PersistedState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

function savePersisted(state: PersistedState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function computeLatencyMs(preset: LatencyPreset): number {
  switch (preset) {
    case 'instant':
      return 0;
    case 'fast':
      return 180 + Math.floor(Math.random() * 120);
    case 'realistic':
      return 550 + Math.floor(Math.random() * 650);
    case 'chaos':
      return 1300 + Math.floor(Math.random() * 1600);
  }
}

const DEFAULT_PROFILE: StudentProfile = {
  name: 'Student',
  school: 'SCAI',
  year: 1,
  major: 'Computer Science',
  kazakhLevel: 'C1.1',
  priorityWave: 1,
  completedCourses: [],
};

const DEFAULT_CONFIG: SimConfig = {
  latencyPreset: 'fast',
  seatCompetition: 'off',
  enforceRules: false,
  maxCreditsECTS: 36,
  minAdvisorCreditsECTS: 24,
  targetCourses: [],
};

interface RegistrarState {
  // Data loading
  manifest: Manifest | null;
  termData: TermData | null;
  activeTermId: string;
  bootLoading: boolean;
  bootError: string | null;

  // Navigation & Loading Overlay
  page: RegistrarPage;
  isLoadingOverlay: boolean;
  statusModal: StatusModalState;

  // Search Page State
  filters: SearchFilters;
  hasSearched: boolean;
  searchResults: Course[];
  focusedCourseId: string | null;

  // Selected & Registered State
  selectedCourseIds: string[];
  activeSelectedCourseId: string | null;
  draftSectionIds: Record<string, string>; // componentTypeCode -> sectionId for activeSelectedCourseId
  registeredCourses: RegisteredCourse[];
  advisingStatus: 'Waiting' | 'Sent';
  seatCounts: Record<string, number>;

  // Training & Speedrun State
  profile: StudentProfile;
  config: SimConfig;
  settingsOpen: boolean;
  timerRunning: boolean;
  timerStartedAt: number | null;
  timerElapsedMs: number;
  records: SpeedrunRecord[];

  // Actions
  initApp: () => Promise<void>;
  switchTerm: (termId: string) => Promise<void>;
  navigate: (page: RegistrarPage) => void;

  setFilters: (patch: Partial<SearchFilters>) => void;
  setDayFilter: (day: keyof SearchFilters['days'], checked: boolean) => void;
  resetFilters: () => void;
  runSearch: () => Promise<void>;
  focusCourse: (courseId: string) => Promise<void>;

  addToSelectedCourses: (courseId: string) => Promise<void>;
  removeFromSelectedCourses: (courseId: string) => void;
  openSelectedCoursePicker: (courseId: string) => void;
  pickDraftSection: (componentTypeCode: string, sectionId: string) => void;
  registerActiveCourse: () => Promise<void>;
  dropRegisteredCourse: (courseId: string) => Promise<void>;
  sendToAdvisor: () => Promise<void>;
  closeStatusModal: () => void;

  // Training / Simulation Actions
  setSettingsOpen: (open: boolean) => void;
  updateConfig: (patch: Partial<SimConfig>) => void;
  updateProfile: (patch: Partial<StudentProfile>) => void;
  startTimer: () => void;
  stopTimer: () => void;
  resetRun: (keepTargets?: boolean) => void;
  tickSeatCompetition: () => void;
  clearRecords: () => void;
}

const persisted = loadPersisted();

function buildInitialSeatCounts(termData: TermData): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const course of termData.courses) {
    for (const comp of course.components) {
      for (const sec of comp.sections) {
        counts[sec.id] = sec.initialEnrolled;
      }
    }
  }
  return counts;
}

export const useRegistrarStore = create<RegistrarState>((set, get) => {
  const persistCurrent = () => {
    const s = get();
    savePersisted({
      termId: s.activeTermId,
      selectedCourseIds: s.selectedCourseIds,
      registeredCourses: s.registeredCourses,
      advisingStatus: s.advisingStatus,
      profile: s.profile,
      config: s.config,
      records: s.records,
    });
  };

  const withSimulatedLatency = async <T,>(fn: () => T): Promise<T> => {
    const ms = computeLatencyMs(get().config.latencyPreset);
    if (ms > 0) {
      set({ isLoadingOverlay: true });
      await new Promise((resolve) => setTimeout(resolve, ms));
      set({ isLoadingOverlay: false });
    }
    return fn();
  };

  return {
    manifest: null,
    termData: null,
    activeTermId: persisted.termId ?? '',
    bootLoading: true,
    bootError: null,

    page: 'dashboard',
    isLoadingOverlay: false,
    statusModal: { open: false, title: 'Status', messages: [] },

    filters: createEmptyFilters(),
    hasSearched: false,
    searchResults: [],
    focusedCourseId: null,

    selectedCourseIds: persisted.selectedCourseIds ?? [],
    activeSelectedCourseId: null,
    draftSectionIds: {},
    registeredCourses: persisted.registeredCourses ?? [],
    advisingStatus: persisted.advisingStatus ?? 'Waiting',
    seatCounts: {},

    profile: { ...DEFAULT_PROFILE, ...(persisted.profile ?? {}) },
    config: { ...DEFAULT_CONFIG, ...(persisted.config ?? {}) },
    settingsOpen: false,
    timerRunning: false,
    timerStartedAt: null,
    timerElapsedMs: 0,
    records: persisted.records ?? [],

    initApp: async () => {
      set({ bootLoading: true, bootError: null });
      try {
        const res = await fetch('./data/manifest.json');
        if (!res.ok) throw new Error(`Failed to load manifest.json (${res.status})`);
        const rawManifest = await res.json();
        const manifest = ManifestSchema.parse(rawManifest);

        const targetId =
          persisted.termId && manifest.terms.some((t) => t.id === persisted.termId)
            ? persisted.termId
            : manifest.defaultTermId;

        set({ manifest });
        await get().switchTerm(targetId);
        set({ bootLoading: false });
      } catch (err) {
        set({
          bootLoading: false,
          bootError: err instanceof Error ? err.message : String(err),
        });
      }
    },

    switchTerm: async (termId: string) => {
      const { manifest, activeTermId } = get();
      if (!manifest) return;
      const entry = manifest.terms.find((t) => t.id === termId);
      if (!entry) return;

      set({ bootLoading: true, bootError: null });
      try {
        const res = await fetch(`./${entry.file}`);
        if (!res.ok) throw new Error(`Failed to load term data (${res.status})`);
        const rawTerm = await res.json();
        const termData = TermDataSchema.parse(rawTerm);

        const termChanged = activeTermId && activeTermId !== termId;
        const validCourseIds = new Set(termData.courses.map((c) => c.id));
        const nextSelected = termChanged
          ? []
          : get().selectedCourseIds.filter((id) => validCourseIds.has(id));
        const nextRegistered = termChanged
          ? []
          : get().registeredCourses.filter((r) => validCourseIds.has(r.courseId));

        // Seed seats with realistic starting enrollments if initialEnrolled is all 0 (like pre-registration XLS)
        const baseCounts = buildInitialSeatCounts(termData);
        for (const reg of nextRegistered) {
          for (const secId of Object.values(reg.selectedSectionIds)) {
            baseCounts[secId] = (baseCounts[secId] ?? 0) + 1;
          }
        }

        set({
          termData,
          activeTermId: termId,
          seatCounts: baseCounts,
          selectedCourseIds: nextSelected,
          registeredCourses: nextRegistered,
          activeSelectedCourseId: null,
          draftSectionIds: {},
          filters: createEmptyFilters(),
          hasSearched: false,
          searchResults: [],
          focusedCourseId: null,
          advisingStatus: termChanged ? 'Waiting' : get().advisingStatus,
          bootLoading: false,
        });
        persistCurrent();
      } catch (err) {
        set({
          bootLoading: false,
          bootError: err instanceof Error ? err.message : String(err),
        });
      }
    },

    navigate: (page) => {
      const state = get();
      // Auto-start stopwatch when entering Course Registration from Dashboard if not yet started
      if (
        state.page === 'dashboard' &&
        page === 'search' &&
        !state.timerRunning &&
        state.timerElapsedMs === 0 &&
        state.registeredCourses.length === 0
      ) {
        set({
          page,
          timerRunning: true,
          timerStartedAt: performance.now(),
        });
        return;
      }
      set({ page, activeSelectedCourseId: null, draftSectionIds: {} });
    },

    setFilters: (patch) => {
      set((s) => ({ filters: { ...s.filters, ...patch } }));
    },

    setDayFilter: (day, checked) => {
      set((s) => ({
        filters: {
          ...s.filters,
          days: { ...s.filters.days, [day]: checked },
        },
      }));
    },

    resetFilters: () => {
      set({
        filters: createEmptyFilters(),
        hasSearched: false,
        searchResults: [],
        focusedCourseId: null,
      });
    },

    runSearch: async () => {
      const { termData, filters, seatCounts } = get();
      if (!termData) return;
      await withSimulatedLatency(() => {
        const results = filterCourses(termData.courses, filters, seatCounts);
        set({
          hasSearched: true,
          searchResults: results,
          focusedCourseId: results.length === 1 ? results[0].id : null,
        });
      });
    },

    focusCourse: async (courseId: string) => {
      if (get().focusedCourseId === courseId) return;
      await withSimulatedLatency(() => {
        set({ focusedCourseId: courseId });
      });
    },

    addToSelectedCourses: async (courseId: string) => {
      const { selectedCourseIds, registeredCourses } = get();
      if (
        selectedCourseIds.includes(courseId) ||
        registeredCourses.some((r) => r.courseId === courseId)
      ) {
        return;
      }
      await withSimulatedLatency(() => {
        set((s) => ({
          selectedCourseIds: [...s.selectedCourseIds, courseId],
        }));
        persistCurrent();
      });
    },

    removeFromSelectedCourses: (courseId: string) => {
      set((s) => ({
        selectedCourseIds: s.selectedCourseIds.filter((id) => id !== courseId),
        activeSelectedCourseId:
          s.activeSelectedCourseId === courseId ? null : s.activeSelectedCourseId,
        draftSectionIds:
          s.activeSelectedCourseId === courseId ? {} : s.draftSectionIds,
      }));
      persistCurrent();
    },

    openSelectedCoursePicker: (courseId: string) => {
      if (get().activeSelectedCourseId === courseId) return;
      set({
        activeSelectedCourseId: courseId,
        draftSectionIds: {},
      });
    },

    pickDraftSection: (componentTypeCode: string, sectionId: string) => {
      set((s) => ({
        draftSectionIds: {
          ...s.draftSectionIds,
          [componentTypeCode]: sectionId,
        },
      }));
    },

    registerActiveCourse: async () => {
      const state = get();
      const { termData, activeSelectedCourseId, draftSectionIds } = state;
      if (!termData || !activeSelectedCourseId) return;

      const course = termData.courses.find((c) => c.id === activeSelectedCourseId);
      if (!course) return;

      await withSimulatedLatency(() => {
        const fresh = get();
        const coursesById = new Map(termData.courses.map((c) => [c.id, c]));
        const validation = validateRegistration({
          course,
          selectedSectionIds: draftSectionIds,
          registeredCourses: fresh.registeredCourses,
          coursesById,
          seatCounts: fresh.seatCounts,
          config: fresh.config,
          profile: fresh.profile,
        });

        if (!validation.ok) {
          set({
            statusModal: {
              open: true,
              title: 'Status',
              messages: validation.errors,
              isError: true,
            },
          });
          return;
        }

        const nextSeatCounts = { ...fresh.seatCounts };
        for (const secId of Object.values(draftSectionIds)) {
          nextSeatCounts[secId] = (nextSeatCounts[secId] ?? 0) + 1;
        }

        const nextRegistered: RegisteredCourse[] = [
          ...fresh.registeredCourses,
          {
            courseId: course.id,
            abbr: course.abbr,
            title: course.title,
            creditsECTS: course.creditsECTS,
            selectedSectionIds: { ...draftSectionIds },
          },
        ];

        const nextSelected = fresh.selectedCourseIds.filter((id) => id !== course.id);

        // Check if target checklist is completely registered -> auto-record speedrun split
        const targets = fresh.config.targetCourses;
        let nextTimerRunning = fresh.timerRunning;
        let nextElapsed = fresh.timerElapsedMs;
        let nextRecords = fresh.records;

        if (
          targets.length > 0 &&
          targets.every((abbr) => nextRegistered.some((r) => r.abbr === abbr)) &&
          fresh.timerRunning &&
          fresh.timerStartedAt !== null
        ) {
          nextElapsed = fresh.timerElapsedMs + (performance.now() - fresh.timerStartedAt);
          nextTimerRunning = false;
          const totalCredits = nextRegistered.reduce((acc, r) => acc + r.creditsECTS, 0);
          nextRecords = [
            {
              id: `${Date.now()}`,
              termId: termData.termId,
              termLabel: termData.label,
              durationMs: Math.round(nextElapsed),
              courseCount: nextRegistered.length,
              creditsECTS: totalCredits,
              courses: nextRegistered.map((r) => r.abbr),
              finishedAt: new Date().toISOString(),
            },
            ...fresh.records,
          ].slice(0, 20);
        }

        set({
          seatCounts: nextSeatCounts,
          registeredCourses: nextRegistered,
          selectedCourseIds: nextSelected,
          activeSelectedCourseId: null,
          draftSectionIds: {},
          timerRunning: nextTimerRunning,
          timerStartedAt: nextTimerRunning ? fresh.timerStartedAt : null,
          timerElapsedMs: nextElapsed,
          records: nextRecords,
          statusModal: {
            open: true,
            title: 'Status',
            messages: [
              'You have registered for new courses. Please submit advising request to adviser after completing entire schedule',
              'Registration Successful',
            ],
            isError: false,
          },
        });
        persistCurrent();
      });
    },

    dropRegisteredCourse: async (courseId: string) => {
      const reg = get().registeredCourses.find((r) => r.courseId === courseId);
      if (!reg) return;

      await withSimulatedLatency(() => {
        set((s) => {
          const nextSeats = { ...s.seatCounts };
          for (const secId of Object.values(reg.selectedSectionIds)) {
            nextSeats[secId] = Math.max(0, (nextSeats[secId] ?? 1) - 1);
          }
          return {
            seatCounts: nextSeats,
            registeredCourses: s.registeredCourses.filter((r) => r.courseId !== courseId),
            advisingStatus: 'Waiting',
            statusModal: {
              open: true,
              title: 'Status',
              messages: [`Course ${reg.abbr} (${reg.title}) has been dropped.`],
              isError: false,
            },
          };
        });
        persistCurrent();
      });
    },

    sendToAdvisor: async () => {
      const state = get();
      const totalCredits = state.registeredCourses.reduce(
        (sum, r) => sum + r.creditsECTS,
        0,
      );
      if (totalCredits < state.config.minAdvisorCreditsECTS) {
        set({
          statusModal: {
            open: true,
            title: 'Status',
            messages: [
              `Minimum ${state.config.minAdvisorCreditsECTS} ECTS credits required before submitting to advisor (currently ${totalCredits} ECTS).`,
            ],
            isError: true,
          },
        });
        return;
      }

      await withSimulatedLatency(() => {
        const fresh = get();
        let finalElapsed = fresh.timerElapsedMs;
        if (fresh.timerRunning && fresh.timerStartedAt !== null) {
          finalElapsed += performance.now() - fresh.timerStartedAt;
        }

        const newRecords =
          finalElapsed > 0 && fresh.termData
            ? [
                {
                  id: `${Date.now()}`,
                  termId: fresh.termData.termId,
                  termLabel: fresh.termData.label,
                  durationMs: Math.round(finalElapsed),
                  courseCount: fresh.registeredCourses.length,
                  creditsECTS: totalCredits,
                  courses: fresh.registeredCourses.map((r) => r.abbr),
                  finishedAt: new Date().toISOString(),
                },
                ...fresh.records,
              ].slice(0, 20)
            : fresh.records;

        set({
          advisingStatus: 'Sent',
          timerRunning: false,
          timerStartedAt: null,
          timerElapsedMs: finalElapsed,
          records: newRecords,
          statusModal: {
            open: true,
            title: 'Status',
            messages: [
              'Your schedule has been sent to your academic advisor for approval.',
              finalElapsed > 0
                ? `Speedrun time: ${(finalElapsed / 1000).toFixed(2)}s (${fresh.registeredCourses.length} courses, ${totalCredits} ECTS)`
                : `Total registered: ${fresh.registeredCourses.length} courses (${totalCredits} ECTS)`,
            ],
            isError: false,
          },
        });
        persistCurrent();
      });
    },

    closeStatusModal: () => {
      set((s) => ({ statusModal: { ...s.statusModal, open: false } }));
    },

    setSettingsOpen: (open) => set({ settingsOpen: open }),

    updateConfig: (patch) => {
      set((s) => ({ config: { ...s.config, ...patch } }));
      persistCurrent();
    },

    updateProfile: (patch) => {
      set((s) => ({ profile: { ...s.profile, ...patch } }));
      persistCurrent();
    },

    startTimer: () => {
      set({ timerRunning: true, timerStartedAt: performance.now() });
    },

    stopTimer: () => {
      const s = get();
      if (!s.timerRunning || s.timerStartedAt === null) return;
      set({
        timerRunning: false,
        timerStartedAt: null,
        timerElapsedMs: s.timerElapsedMs + (performance.now() - s.timerStartedAt),
      });
    },

    resetRun: (keepTargets = true) => {
      const { termData, config } = get();
      const freshCounts = termData ? buildInitialSeatCounts(termData) : {};
      set({
        page: 'dashboard',
        selectedCourseIds: [],
        activeSelectedCourseId: null,
        draftSectionIds: {},
        registeredCourses: [],
        advisingStatus: 'Waiting',
        seatCounts: freshCounts,
        filters: createEmptyFilters(),
        hasSearched: false,
        searchResults: [],
        focusedCourseId: null,
        timerRunning: false,
        timerStartedAt: null,
        timerElapsedMs: 0,
        statusModal: { open: false, title: 'Status', messages: [] },
        config: keepTargets ? config : { ...config, targetCourses: [] },
      });
      persistCurrent();
    },

    tickSeatCompetition: () => {
      const { termData, config, seatCounts, page } = get();
      if (!termData || config.seatCompetition === 'off' || page === 'dashboard') return;

      const mode: SeatCompetitionMode = config.seatCompetition;
      const fillChance = mode === 'rush' ? 0.25 : 0.08;
      const maxJump = mode === 'rush' ? 5 : 2;

      // Bias seat-filling toward currently visible or selected courses so the trainee feels real urgency
      const focusedPool = new Set<string>([
        ...get().selectedCourseIds,
        ...(get().focusedCourseId ? [get().focusedCourseId!] : []),
        ...get().searchResults.slice(0, 12).map((c) => c.id),
      ]);

      const nextCounts = { ...seatCounts };
      let changed = false;

      for (const course of termData.courses) {
        const inFocus = focusedPool.has(course.id);
        const p = inFocus ? fillChance * 1.8 : fillChance * 0.25;
        if (Math.random() > p) continue;

        for (const comp of course.components) {
          for (const sec of comp.sections) {
            if (sec.capacity <= 0) continue;
            const curr = getSectionEnrolled(sec, nextCounts);
            if (curr < sec.capacity && Math.random() < (inFocus ? 0.55 : 0.2)) {
              const inc = 1 + Math.floor(Math.random() * maxJump);
              nextCounts[sec.id] = Math.min(sec.capacity, curr + inc);
              changed = true;
            }
          }
        }
      }

      if (changed) {
        set({ seatCounts: nextCounts });
      }
    },

    clearRecords: () => {
      set({ records: [] });
      persistCurrent();
    },
  };
});
