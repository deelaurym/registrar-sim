import { useMemo } from 'react';
import {
  formatSectionRadioSchedule,
  getMeetingHourRows,
  getRegisteredSections,
  getSectionEnrolled,
  isSectionAvailable,
  meetingsOverlap,
} from '../engine/rules';
import { useRegistrarStore } from '../store/useRegistrarStore';
import type { Course, Meeting, Section } from '../types/registrar';

interface TimetableBlock {
  key: string;
  courseId: string;
  abbr: string;
  title: string;
  sectionLabel: string;
  timeRange: string;
  faculty: string;
  room: string;
  isPreview: boolean;
  meeting: Meeting;
}

const BASE_DAYS: Array<{ code: string; label: string }> = [
  { code: 'M', label: 'Monday' },
  { code: 'T', label: 'Tuesday' },
  { code: 'W', label: 'Wednesday' },
  { code: 'R', label: 'Thursday' },
  { code: 'F', label: 'Friday' },
];

export function SelectedCoursesPage() {
  const termData = useRegistrarStore((s) => s.termData);
  const selectedCourseIds = useRegistrarStore((s) => s.selectedCourseIds);
  const activeSelectedCourseId = useRegistrarStore((s) => s.activeSelectedCourseId);
  const draftSectionIds = useRegistrarStore((s) => s.draftSectionIds);
  const registeredCourses = useRegistrarStore((s) => s.registeredCourses);
  const seatCounts = useRegistrarStore((s) => s.seatCounts);
  const config = useRegistrarStore((s) => s.config);
  const advisingStatus = useRegistrarStore((s) => s.advisingStatus);

  const navigate = useRegistrarStore((s) => s.navigate);
  const removeFromSelectedCourses = useRegistrarStore(
    (s) => s.removeFromSelectedCourses,
  );
  const openSelectedCoursePicker = useRegistrarStore(
    (s) => s.openSelectedCoursePicker,
  );
  const pickDraftSection = useRegistrarStore((s) => s.pickDraftSection);
  const registerActiveCourse = useRegistrarStore((s) => s.registerActiveCourse);
  const dropRegisteredCourse = useRegistrarStore((s) => s.dropRegisteredCourse);
  const sendToAdvisor = useRegistrarStore((s) => s.sendToAdvisor);

  const coursesById = useMemo(() => {
    const map = new Map<string, Course>();
    if (termData) {
      for (const c of termData.courses) map.set(c.id, c);
    }
    return map;
  }, [termData]);

  const selectedCourses = useMemo(
    () =>
      selectedCourseIds
        .map((id) => coursesById.get(id))
        .filter((c): c is Course => Boolean(c)),
    [selectedCourseIds, coursesById],
  );

  const activeCourse = activeSelectedCourseId
    ? coursesById.get(activeSelectedCourseId) ?? null
    : null;

  const enrolledCredits = useMemo(
    () => registeredCourses.reduce((sum, r) => sum + r.creditsECTS, 0),
    [registeredCourses],
  );

  const canSendToAdvisor = enrolledCredits >= config.minAdvisorCreditsECTS;

  const { gridMap, showSaturday, maxHour } = useMemo(() => {
    const map = new Map<string, TimetableBlock[]>();
    let sat = false;
    let maxH = 18;

    const pushSection = (course: Course, sec: Section, isPreview: boolean) => {
      for (const m of sec.meetings) {
        if (!m.day || m.startMin < 0) continue;
        if (m.day === 'S') sat = true;
        const rows = getMeetingHourRows(m);
        for (const hr of rows) {
          if (hr > maxH) maxH = hr;
          const cellKey = `${m.day}-${hr}`;
          const list = map.get(cellKey) ?? [];
          list.push({
            key: `${isPreview ? 'pre' : 'reg'}-${course.id}-${sec.id}-${m.day}-${hr}-${m.startMin}`,
            courseId: course.id,
            abbr: course.abbr,
            title: course.title,
            sectionLabel: `${sec.componentType} ${sec.sectionNumber}`,
            timeRange: `${m.startTime}-${m.endTime}`,
            faculty: sec.faculty,
            room: m.room || sec.room,
            isPreview,
            meeting: m,
          });
          map.set(cellKey, list);
        }
      }
    };

    for (const reg of registeredCourses) {
      const course = coursesById.get(reg.courseId);
      if (!course) continue;
      const secs = getRegisteredSections(course, reg.selectedSectionIds);
      for (const sec of secs) pushSection(course, sec, false);
    }

    if (activeCourse) {
      const previewSecs = getRegisteredSections(activeCourse, draftSectionIds);
      for (const sec of previewSecs) pushSection(activeCourse, sec, true);
    }

    return { gridMap: map, showSaturday: sat, maxHour: Math.max(18, maxH) };
  }, [registeredCourses, coursesById, activeCourse, draftSectionIds]);

  const dayColumns = showSaturday
    ? [...BASE_DAYS, { code: 'S', label: 'Saturday' }]
    : BASE_DAYS;

  const hours = useMemo(() => {
    const arr: number[] = [];
    for (let h = 8; h <= maxHour; h++) arr.push(h);
    return arr;
  }, [maxHour]);

  if (!termData) return null;

  return (
    <main className="px-5 pb-10 pt-4">
      <h1 className="text-center text-[20px] font-bold tracking-tight text-slate-900">
        Registration for {termData.label}
      </h1>

      {/* Top right button */}
      <div className="mb-4 mt-1 flex justify-end">
        <button
          type="button"
          onClick={() => navigate('search')}
          className="nu-btn-blue px-4 py-2 text-[13px]"
        >
          Go to search/add classes
        </button>
      </div>

      {/* Main Split: Left Selected Courses Sidebar + Right Picker & Timetable */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* Left Sidebar */}
        <aside className="w-full shrink-0 space-y-3 lg:w-[228px]">
          <h2 className="text-[14px] font-bold uppercase tracking-wide text-slate-700">
            Selected courses
          </h2>

          {selectedCourses.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center text-[12.5px] text-slate-500">
              No pending selected courses.
            </div>
          )}

          <div className="space-y-2.5">
            {selectedCourses.map((course) => {
              const isOpen = course.id === activeSelectedCourseId;
              return (
                <div
                  key={course.id}
                  onClick={() => openSelectedCoursePicker(course.id)}
                  className={`nu-selected-card relative cursor-pointer px-3.5 py-3.5 pr-8 ${
                    isOpen ? 'nu-selected-card-active' : ''
                  }`}
                >
                  <button
                    type="button"
                    aria-label={`Remove ${course.abbr}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromSelectedCourses(course.id);
                    }}
                    className="nu-red-x absolute right-2 top-2"
                    title="Remove from Selected Courses"
                  >
                    ×
                  </button>
                  <div className="text-[13.5px] font-bold leading-snug text-slate-900">
                    {course.title}
                  </div>
                  <div className="mt-1 text-[12.5px] font-medium text-slate-700">
                    {course.abbr} · {course.creditsECTS} ECTS credits
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => void sendToAdvisor()}
              className={`w-full rounded-lg px-4 py-2 text-[13px] font-semibold text-white shadow-xs cursor-pointer transition-colors ${
                canSendToAdvisor
                  ? 'bg-[#dc2626] hover:bg-[#b91c1c]'
                  : 'bg-slate-500 hover:bg-slate-600'
              }`}
              title={
                canSendToAdvisor
                  ? 'Submit completed schedule to advisor'
                  : `Need at least ${config.minAdvisorCreditsECTS} ECTS (currently ${enrolledCredits} ECTS)`
              }
            >
              {advisingStatus === 'Sent' ? 'Sent to Advisor' : 'Send to Advisor'}
            </button>
            <div className="mt-2 flex items-center justify-between text-[12px] text-slate-600">
              <span>Enrolled:</span>
              <strong className="text-slate-900 tabular-nums">
                {enrolledCredits} ECTS ({registeredCourses.length})
              </strong>
            </div>
          </div>

          {/* Optional Target Checklist Progress */}
          {config.targetCourses.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[12px]">
              <div className="mb-1.5 font-bold text-slate-800">
                Speedrun Targets
              </div>
              <ul className="space-y-1">
                {config.targetCourses.map((abbr) => {
                  const done = registeredCourses.some((r) => r.abbr === abbr);
                  return (
                    <li
                      key={abbr}
                      className={`flex items-center gap-1.5 ${
                        done
                          ? 'font-medium text-emerald-700 line-through'
                          : 'text-slate-700'
                      }`}
                    >
                      <span>{done ? '✓' : '○'}</span>
                      <span>{abbr}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </aside>

        {/* Right Area: Component Radio Picker + Personal Timetable */}
        <section className="min-w-0 flex-1">
          {activeCourse && (
            <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                <div>
                  <div className="text-[11.5px] font-bold uppercase tracking-wider text-[#17529b]">
                    Personal Timetable — Section Selection
                  </div>
                  <div className="mt-0.5 text-[15px] font-bold text-slate-900">
                    Selected Course: {activeCourse.title} ({activeCourse.abbr})
                  </div>
                </div>
              </div>

              {/* Side-by-side Component Columns (Lecture | Recitation | PhysLab / Lab / etc.) */}
              <div
                className="grid gap-4"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(
                    Math.max(activeCourse.components.length, 1),
                    3,
                  )}, minmax(0, 1fr))`,
                }}
              >
                {activeCourse.components.map((comp) => {
                  const selectedId = draftSectionIds[comp.typeCode] ?? '';
                  return (
                    <div
                      key={comp.typeCode}
                      className="min-w-0 rounded-lg border border-slate-200 bg-white p-3"
                    >
                      <div className="mb-2 border-b border-slate-100 pb-1.5 text-[13px] font-bold text-slate-900">
                        {comp.typeLabel}
                      </div>

                      <div className="max-h-[280px] space-y-1.5 overflow-y-auto pr-1">
                        {comp.sections.map((sec) => {
                          const enrolled = getSectionEnrolled(sec, seatCounts);
                          const avail = isSectionAvailable(sec, seatCounts);
                          const checked = selectedId === sec.id;
                          return (
                            <label
                              key={sec.id}
                              className={`block cursor-pointer rounded-md border px-2.5 py-2 text-[12.5px] leading-snug transition-colors ${
                                checked
                                  ? 'border-blue-500 bg-blue-50/70'
                                  : 'border-transparent hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="radio"
                                  name={`comp-${activeCourse.id}-${comp.typeCode}`}
                                  checked={checked}
                                  onChange={() =>
                                    pickDraftSection(comp.typeCode, sec.id)
                                  }
                                  className="h-3.5 w-3.5 accent-blue-600"
                                />
                                <span className="font-semibold text-slate-900">
                                  Section: {sec.sectionNumber}
                                </span>
                                <span className="text-slate-600 tabular-nums">
                                  Capacity: {enrolled}/{sec.capacity}
                                </span>
                                <span
                                  className={
                                    avail
                                      ? 'nu-dot-green-sm'
                                      : 'nu-dot-red-sm'
                                  }
                                />
                                <span
                                  className={`text-[11px] font-bold ${
                                    sec.waitlistEnabled
                                      ? 'text-emerald-700'
                                      : 'text-slate-400 line-through'
                                  }`}
                                >
                                  WL
                                </span>
                              </div>
                              <div className="mt-0.5 pl-5 text-[12px] text-slate-600 tabular-nums">
                                {formatSectionRadioSchedule(sec)}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => void registerActiveCourse()}
                  className="nu-btn-green px-5 py-2 text-[13px]"
                >
                  Register
                </button>
              </div>
            </div>
          )}

          {/* Weekly Timetable Grid */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] table-fixed border-collapse text-[12px]">
                <thead>
                  <tr className="nu-table-header text-left text-[12px] font-semibold uppercase tracking-wide text-slate-600">
                    <th className="w-[68px] border-r border-slate-200 px-2 py-2.5"></th>
                    {dayColumns.map((day) => (
                      <th
                        key={day.code}
                        className="border-r border-slate-200 px-2.5 py-2.5 last:border-r-0"
                      >
                        {day.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {hours.map((hour, rowIdx) => (
                    <tr
                      key={hour}
                      className={`border-b border-slate-200/80 align-top ${
                        rowIdx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'
                      }`}
                    >
                      <td className="border-r border-slate-200 px-2 py-2 text-[11.5px] font-medium leading-tight text-slate-500 tabular-nums">
                        <div>{hour}:00–</div>
                        <div>{hour}:50</div>
                      </td>

                      {dayColumns.map((day) => {
                        const blocks = gridMap.get(`${day.code}-${hour}`) ?? [];
                        return (
                          <td
                            key={day.code}
                            className="h-[46px] border-r border-slate-100 p-1 last:border-r-0"
                          >
                            <div className="space-y-1">
                              {blocks.map((block, idx) => {
                                const hasConflict = blocks.some(
                                  (other, otherIdx) =>
                                    otherIdx !== idx &&
                                    meetingsOverlap(block.meeting, other.meeting),
                                );
                                return (
                                  <div
                                    key={block.key}
                                    className={`relative rounded-lg p-2 text-[11.5px] leading-snug shadow-xs ${
                                      block.isPreview
                                        ? hasConflict
                                          ? 'border-2 border-dashed border-red-500 bg-red-100 text-red-950'
                                          : 'border border-slate-400/70 bg-slate-200/90 text-slate-900'
                                        : 'border border-emerald-600/30 bg-emerald-500 text-white'
                                    }`}
                                  >
                                    {!block.isPreview && (
                                      <button
                                        type="button"
                                        aria-label={`Drop ${block.abbr}`}
                                        onClick={() =>
                                          void dropRegisteredCourse(
                                            block.courseId,
                                          )
                                        }
                                        className="nu-red-x absolute right-1.5 top-1.5"
                                        title={`Drop ${block.abbr}`}
                                      >
                                        ×
                                      </button>
                                    )}

                                    <div className="pr-5 font-bold">
                                      {block.title} ({block.abbr})
                                    </div>
                                    <div
                                      className={
                                        block.isPreview
                                          ? 'text-slate-700'
                                          : 'text-emerald-50'
                                      }
                                    >
                                      {block.sectionLabel} ({block.timeRange})
                                    </div>
                                    <div
                                      className={
                                        block.isPreview
                                          ? 'text-slate-700'
                                          : 'text-emerald-50'
                                      }
                                    >
                                      {block.faculty}
                                    </div>
                                    <div
                                      className={
                                        block.isPreview
                                          ? 'text-slate-600'
                                          : 'font-medium text-white'
                                      }
                                    >
                                      {block.isPreview
                                        ? block.room
                                        : `Room: ${block.room}`}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
