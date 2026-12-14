import { type FormEvent, useMemo } from 'react';
import {
  formatSectionComponentSummary,
  getSectionEnrolled,
  isCourseAvailable,
  isSectionAvailable,
} from '../engine/rules';
import { useRegistrarStore } from '../store/useRegistrarStore';
import type { Course, SearchFilters } from '../types/registrar';

const DAY_CHECKBOXES: Array<{ key: keyof SearchFilters['days']; label: string }> = [
  { key: 'M', label: 'Mon' },
  { key: 'T', label: 'Tue' },
  { key: 'W', label: 'Wed' },
  { key: 'R', label: 'Thu' },
  { key: 'F', label: 'Fri' },
  { key: 'S', label: 'Sat' },
  { key: 'U', label: 'Sun' },
];

export function SearchPage() {
  const termData = useRegistrarStore((s) => s.termData);
  const filters = useRegistrarStore((s) => s.filters);
  const hasSearched = useRegistrarStore((s) => s.hasSearched);
  const searchResults = useRegistrarStore((s) => s.searchResults);
  const focusedCourseId = useRegistrarStore((s) => s.focusedCourseId);
  const selectedCourseIds = useRegistrarStore((s) => s.selectedCourseIds);
  const registeredCourses = useRegistrarStore((s) => s.registeredCourses);
  const advisingStatus = useRegistrarStore((s) => s.advisingStatus);
  const seatCounts = useRegistrarStore((s) => s.seatCounts);
  const profile = useRegistrarStore((s) => s.profile);

  const setFilters = useRegistrarStore((s) => s.setFilters);
  const setDayFilter = useRegistrarStore((s) => s.setDayFilter);
  const resetFilters = useRegistrarStore((s) => s.resetFilters);
  const runSearch = useRegistrarStore((s) => s.runSearch);
  const focusCourse = useRegistrarStore((s) => s.focusCourse);
  const addToSelectedCourses = useRegistrarStore((s) => s.addToSelectedCourses);
  const navigate = useRegistrarStore((s) => s.navigate);

  const enrolledCredits = useMemo(
    () => registeredCourses.reduce((sum, c) => sum + c.creditsECTS, 0),
    [registeredCourses],
  );

  const focusedCourse: Course | null = useMemo(() => {
    if (!termData || !focusedCourseId) return null;
    return termData.courses.find((c) => c.id === focusedCourseId) ?? null;
  }, [termData, focusedCourseId]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch();
  };

  if (!termData) return null;

  const getCourseNote = (course: Course) => {
    if (registeredCourses.some((r) => r.courseId === course.id)) {
      return { label: 'REGISTERED', tone: 'bg-emerald-100 text-emerald-800' };
    }
    if (selectedCourseIds.includes(course.id)) {
      return { label: 'SELECTED COURSE', tone: 'bg-sky-100 text-sky-800' };
    }
    if (course.instructorPermissionOnly) {
      return { label: 'INSTRUCTOR PERM', tone: 'bg-amber-100 text-amber-800' };
    }
    if (!isCourseAvailable(course, seatCounts)) {
      return { label: 'FULL', tone: 'bg-red-100 text-red-800' };
    }
    return { label: 'OPEN', tone: 'bg-slate-100 text-slate-700' };
  };

  const isFocusedSelected =
    focusedCourse !== null && selectedCourseIds.includes(focusedCourse.id);
  const isFocusedRegistered =
    focusedCourse !== null &&
    registeredCourses.some((r) => r.courseId === focusedCourse.id);

  return (
    <main className="px-5 pb-10 pt-4">
      <h1 className="mb-4 text-center text-[20px] font-bold tracking-tight text-slate-900">
        Registration for {termData.label}
      </h1>

      {/* Top section: Filter panel + Student info */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Course Filter Panel */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 pb-3.5 pt-3 shadow-xs lg:col-span-6"
        >
          <div className="mb-2.5 text-[12px] font-bold uppercase tracking-wider text-[#17529b]">
            Course Filter
          </div>

          <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-12">
            {/* Left column selects */}
            <div className="space-y-2 sm:col-span-6">
              <div className="flex items-center gap-2">
                <label className="w-[70px] shrink-0 text-[12.5px] font-medium text-slate-700">
                  School:
                </label>
                <select
                  value={filters.school}
                  onChange={(e) => setFilters({ school: e.target.value })}
                  className="nu-input w-full"
                >
                  <option value="">All Schools</option>
                  {termData.facets.schools.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label className="w-[70px] shrink-0 text-[12.5px] font-medium text-slate-700">
                  Instructor:
                </label>
                <select
                  value={filters.instructor}
                  onChange={(e) => setFilters({ instructor: e.target.value })}
                  className="nu-input w-full"
                >
                  <option value="">Any Instructor</option>
                  {termData.facets.instructors.map((inst) => (
                    <option key={inst} value={inst}>
                      {inst}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label className="w-[70px] shrink-0 text-[12.5px] font-medium text-slate-700">
                  Subject:
                </label>
                <select
                  value={filters.subject}
                  onChange={(e) => setFilters({ subject: e.target.value })}
                  className="nu-input w-full"
                >
                  <option value="">All Subjects</option>
                  {termData.facets.subjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Right column query + seats */}
            <div className="space-y-1.5 sm:col-span-6">
              <div className="flex items-center gap-2">
                <label className="w-[68px] shrink-0 text-[12.5px] font-medium leading-tight text-slate-700">
                  Course Title/Code:
                </label>
                <input
                  type="text"
                  autoFocus
                  value={filters.query}
                  onChange={(e) => setFilters({ query: e.target.value })}
                  className="nu-input w-full"
                  placeholder="e.g. 161, MATH 1*"
                />
              </div>

              <p className="text-[11px] leading-snug text-slate-500">
                (type course subject and at least one digit to find by abbr,
                e.g. WLL 2* )
              </p>

              <label className="flex items-center gap-2 pt-1 text-[12.5px] font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.availableOnly}
                  onChange={(e) => setFilters({ availableOnly: e.target.checked })}
                  className="h-3.5 w-3.5 rounded accent-blue-600"
                />
                <span>Show available seats only</span>
              </label>
            </div>
          </div>

          {/* Class Meetings Row */}
          <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-slate-200/80 pt-2.5 text-[12.5px] text-slate-700">
            <span className="font-medium">Class Meetings:</span>
            {DAY_CHECKBOXES.map((d) => (
              <label
                key={d.key}
                className="flex items-center gap-1 cursor-pointer select-none hover:text-slate-950"
              >
                <span>{d.label}</span>
                <input
                  type="checkbox"
                  checked={filters.days[d.key]}
                  onChange={(e) => setDayFilter(d.key, e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-blue-600"
                />
              </label>
            ))}
          </div>

          {/* Filter Action Buttons */}
          <div className="mt-3 flex justify-center gap-2.5 sm:justify-end">
            <button
              type="submit"
              className="nu-btn-blue min-w-[114px] px-4 py-1.5 text-[13px]"
            >
              Show courses
            </button>
            <button
              type="button"
              onClick={resetFilters}
              className="nu-btn-silver min-w-[106px] px-4 py-1.5 text-[13px]"
            >
              Reset Filters
            </button>
          </div>
        </form>

        {/* Right Info Panel + Go to Selected Courses */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs lg:col-span-6">
          <div className="grid grid-cols-1 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                <span className="text-slate-500">Registration status:</span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11.5px] font-semibold text-emerald-800">
                  Open
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                <span className="text-slate-500">Kazakh language level:</span>
                <span className="font-semibold text-slate-900">
                  {profile.kazakhLevel || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                <span className="text-slate-500">Advisor 1:</span>
                <span className="text-slate-600">—</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Advisor 2:</span>
                <span className="text-slate-600">—</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                <span className="text-slate-500">Registration hold:</span>
                <span className="font-semibold text-slate-900">No</span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                <span className="text-slate-500">Advising status:</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${
                    advisingStatus === 'Sent'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {advisingStatus}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Enrolled credits (ECTS):</span>
                <span className="text-[15px] font-bold text-[#17529b] tabular-nums">
                  {enrolledCredits}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => navigate('selected')}
              className="nu-btn-blue px-4 py-2 text-[13px]"
            >
              Go to Selected Courses
              {selectedCourseIds.length > 0
                ? ` (${selectedCourseIds.length})`
                : ''}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Split Panel: Search Results Table + Course Details */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Results Table */}
        <div
          className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs ${
            focusedCourse ? 'lg:col-span-6' : 'lg:col-span-12'
          }`}
        >
          <div className="max-h-[470px] overflow-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="sticky top-0 z-10">
                <tr className="nu-table-header text-[12px] font-semibold uppercase tracking-wide text-slate-600">
                  <th className="w-9 px-2.5 py-2.5"></th>
                  <th className="w-[108px] px-2.5 py-2.5">Code</th>
                  <th className="px-2.5 py-2.5">Course title</th>
                  <th className="w-[82px] px-2.5 py-2.5 text-center">ECTS</th>
                  <th className="w-[138px] px-2.5 py-2.5">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!hasSearched ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-10 text-center text-[13px] text-slate-400"
                    >
                      No data to display — use the Course Filter above and click
                      &quot;Show courses&quot;
                    </td>
                  </tr>
                ) : searchResults.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-10 text-center text-[13px] text-slate-500"
                    >
                      No courses found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  searchResults.map((course, idx) => {
                    const isActive = course.id === focusedCourseId;
                    const available = isCourseAvailable(course, seatCounts);
                    const note = getCourseNote(course);

                    return (
                      <tr
                        key={course.id}
                        onClick={() => void focusCourse(course.id)}
                        className={`cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-[#1d63b8] text-white'
                            : idx % 2 === 1
                              ? 'bg-slate-50/75 hover:bg-sky-50'
                              : 'bg-white hover:bg-sky-50'
                        }`}
                      >
                        <td className="px-2.5 py-2 text-center">
                          <span
                            className={
                              available ? 'nu-dot-green' : 'nu-dot-red'
                            }
                            title={available ? 'Seats available' : 'Full'}
                          />
                        </td>
                        <td className="px-2.5 py-2 font-semibold whitespace-nowrap">
                          {course.abbr}
                        </td>
                        <td className="px-2.5 py-2">{course.title}</td>
                        <td className="px-2.5 py-2 text-center tabular-nums">
                          {course.creditsECTS}
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : note.tone
                            }`}
                          >
                            {note.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Course Details Panel */}
        {focusedCourse && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">
                  {focusedCourse.school}
                  {focusedCourse.department
                    ? ` · ${focusedCourse.department}`
                    : ''}{' '}
                  · {focusedCourse.creditsECTS} ECTS
                </div>
                <h2 className="mt-0.5 text-[16px] font-bold text-slate-900">
                  {focusedCourse.abbr} {focusedCourse.title}
                </h2>
              </div>

              {isFocusedRegistered ? (
                <button
                  type="button"
                  onClick={() => navigate('selected')}
                  className="nu-btn-blue px-3.5 py-1.5 text-[13px]"
                >
                  Registered — View Timetable
                </button>
              ) : isFocusedSelected ? (
                <button
                  type="button"
                  onClick={() => navigate('selected')}
                  className="nu-btn-blue px-3.5 py-1.5 text-[13px]"
                >
                  Go to Selected Courses
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void addToSelectedCourses(focusedCourse.id)}
                  className="nu-btn-green px-3.5 py-1.5 text-[13px]"
                >
                  Add to Selected Courses
                </button>
              )}
            </div>

            <div className="mt-3 max-h-[395px] space-y-4 overflow-auto pr-1">
              {/* Course Components */}
              <div>
                <h3 className="mb-1.5 text-[12px] font-bold uppercase tracking-wider text-slate-600">
                  Course Components
                </h3>
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70">
                  <table className="w-full border-collapse text-[12.5px]">
                    <tbody className="divide-y divide-slate-200/80">
                      {focusedCourse.components.map((comp) =>
                        comp.sections.map((sec, sIdx) => {
                          const summary = formatSectionComponentSummary(sec);
                          const enrolled = getSectionEnrolled(sec, seatCounts);
                          const avail = isSectionAvailable(sec, seatCounts);
                          return (
                            <tr
                              key={sec.id}
                              className="align-top hover:bg-white/80"
                            >
                              <td className="px-2.5 py-2 whitespace-nowrap font-medium text-slate-700">
                                {sIdx === 0
                                  ? `${comp.typeLabel} ${sec.sectionNumber}`
                                  : sec.sectionNumber}
                              </td>
                              <td className="px-2 py-2 font-semibold text-slate-900">
                                {summary.daysText}
                              </td>
                              <td className="px-2 py-2 font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                                {summary.timeText}
                              </td>
                              <td className="px-2 py-2 text-slate-700">
                                {summary.roomText}
                              </td>
                              <td className="px-2 py-2 text-slate-800">
                                {sec.faculty}
                              </td>
                              <td className="px-2.5 py-2 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-2">
                                  <div className="leading-tight">
                                    <div className="font-semibold text-slate-900 tabular-nums">
                                      {enrolled}/{sec.capacity}
                                    </div>
                                    <div
                                      className={`text-[10.5px] font-bold ${
                                        sec.waitlistEnabled
                                          ? 'text-emerald-700'
                                          : 'text-slate-400 line-through'
                                      }`}
                                    >
                                      WL
                                    </div>
                                  </div>
                                  <span
                                    className={
                                      avail ? 'nu-dot-green' : 'nu-dot-red'
                                    }
                                  />
                                </div>
                              </td>
                            </tr>
                          );
                        }),
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Course Requirements */}
              <div>
                <h3 className="mb-1.5 text-[12px] font-bold uppercase tracking-wider text-slate-600">
                  Course Requirements
                </h3>
                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[12.5px] text-slate-800">
                  <div>
                    <span className="font-semibold text-slate-900">
                      Prerequisites:{' '}
                    </span>
                    <span>{focusedCourse.prereqText || 'None'}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">
                      Corequisites:{' '}
                    </span>
                    <span>{focusedCourse.coreqText || 'None'}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">
                      Antirequisites:{' '}
                    </span>
                    <span>{focusedCourse.antireqText || 'None'}</span>
                  </div>
                </div>
              </div>

              {/* Course Information & Priorities */}
              <div>
                <h3 className="mb-1.5 text-[12px] font-bold uppercase tracking-wider text-slate-600">
                  Course Information
                </h3>
                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[12.5px] text-slate-800">
                  <div>
                    <span className="font-semibold text-slate-900">
                      Credits:{' '}
                    </span>
                    <span>
                      {focusedCourse.creditsUS} US / {focusedCourse.creditsECTS}{' '}
                      ECTS
                    </span>
                  </div>
                  {focusedCourse.instructorPermissionOnly ? (
                    <div className="font-semibold text-red-700">
                      Instructor&apos;s Permission Required. Registration
                      through Add Course form only!
                    </div>
                  ) : (
                    (focusedCourse.priorityRaw.first ||
                      focusedCourse.priorityRaw.second ||
                      focusedCourse.priorityRaw.third) && (
                      <div className="space-y-1 pt-1">
                        <div className="font-semibold text-slate-900">
                          Registration Priorities:
                        </div>
                        {focusedCourse.priorityRaw.first && (
                          <div>
                            <span className="font-semibold text-slate-700">
                              1st:
                            </span>{' '}
                            {focusedCourse.priorityRaw.first}
                          </div>
                        )}
                        {focusedCourse.priorityRaw.second && (
                          <div>
                            <span className="font-semibold text-slate-700">
                              2nd:
                            </span>{' '}
                            {focusedCourse.priorityRaw.second}
                          </div>
                        )}
                        {focusedCourse.priorityRaw.third && (
                          <div>
                            <span className="font-semibold text-slate-700">
                              3rd:
                            </span>{' '}
                            {focusedCourse.priorityRaw.third}
                          </div>
                        )}
                        {focusedCourse.priorityRaw.fourth && (
                          <div>
                            <span className="font-semibold text-slate-700">
                              4th:
                            </span>{' '}
                            {focusedCourse.priorityRaw.fourth}
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
