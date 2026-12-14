import type {
  Course,
  Meeting,
  RegisteredCourse,
  SearchFilters,
  Section,
  SimConfig,
  StudentProfile,
} from '../types/registrar';

export const DAY_SHORT_NAMES: Record<string, string> = {
  M: 'Mon',
  T: 'Tue',
  W: 'Wed',
  R: 'Thu',
  F: 'Fri',
  S: 'Sat',
  U: 'Sun',
};

export const DAY_FULL_NAMES: Record<string, string> = {
  M: 'Monday',
  T: 'Tuesday',
  W: 'Wednesday',
  R: 'Thursday',
  F: 'Friday',
  S: 'Saturday',
  U: 'Sunday',
};

export const DAY_ORDER: Record<string, number> = {
  M: 0,
  T: 1,
  W: 2,
  R: 3,
  F: 4,
  S: 5,
  U: 6,
};

export function createEmptyFilters(): SearchFilters {
  return {
    school: '',
    instructor: '',
    subject: '',
    query: '',
    availableOnly: false,
    days: {
      M: false,
      T: false,
      W: false,
      R: false,
      F: false,
      S: false,
      U: false,
    },
  };
}

export function getSectionEnrolled(
  section: Section,
  seatCounts: Record<string, number>,
): number {
  return seatCounts[section.id] ?? section.initialEnrolled;
}

export function isSectionAvailable(
  section: Section,
  seatCounts: Record<string, number>,
): boolean {
  if (section.capacity <= 0) return true;
  return getSectionEnrolled(section, seatCounts) < section.capacity;
}

export function isCourseAvailable(
  course: Course,
  seatCounts: Record<string, number>,
): boolean {
  if (course.components.length === 0) return false;
  return course.components.every((comp) =>
    comp.sections.some((sec) => isSectionAvailable(sec, seatCounts)),
  );
}

/**
 * Matches NU Registrar's Course Filter rules:
 * - Wildcard support in Course Title/Code (e.g. "WLL 2*", "161", "eng 1", "calculus")
 * - Cross-listed subjects (e.g. "WCS 150/ASC 100" matches both WCS and ASC)
 */
export function filterCourses(
  courses: Course[],
  filters: SearchFilters,
  seatCounts: Record<string, number>,
): Course[] {
  const queryRaw = filters.query.trim();
  const activeDays = (Object.entries(filters.days) as Array<[string, boolean]>)
    .filter(([, checked]) => checked)
    .map(([day]) => day);

  let queryRegex: RegExp | null = null;
  if (queryRaw.includes('*')) {
    const escaped = queryRaw
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*');
    queryRegex = new RegExp(escaped, 'i');
  }
  const queryLower = queryRaw.toLowerCase();

  return courses.filter((course) => {
    if (filters.school && course.school !== filters.school) {
      return false;
    }

    if (filters.subject) {
      const courseSubjects = course.abbr
        .split('/')
        .map((part) => part.trim().match(/^([A-Z]+)/i)?.[1]?.toUpperCase() ?? '');
      if (
        course.subject.toUpperCase() !== filters.subject.toUpperCase() &&
        !courseSubjects.includes(filters.subject.toUpperCase())
      ) {
        return false;
      }
    }

    if (filters.instructor) {
      const target = filters.instructor.toLowerCase();
      const hasInstructor = course.components.some((comp) =>
        comp.sections.some((sec) => sec.faculty.toLowerCase().includes(target)),
      );
      if (!hasInstructor) return false;
    }

    if (queryRaw) {
      const haystack = `${course.abbr} ${course.title}`;
      if (queryRegex) {
        if (!queryRegex.test(course.abbr) && !queryRegex.test(course.title)) {
          return false;
        }
      } else {
        const compactQuery = queryLower.replace(/\s+/g, '');
        const compactAbbr = course.abbr.toLowerCase().replace(/\s+/g, '');
        if (
          !haystack.toLowerCase().includes(queryLower) &&
          !compactAbbr.includes(compactQuery)
        ) {
          return false;
        }
      }
    }

    if (filters.availableOnly && !isCourseAvailable(course, seatCounts)) {
      return false;
    }

    if (activeDays.length > 0) {
      const courseDays = new Set<string>();
      for (const comp of course.components) {
        for (const sec of comp.sections) {
          for (const m of sec.meetings) {
            if (m.day) courseDays.add(m.day);
          }
        }
      }
      const matchesDays = activeDays.every((d) => courseDays.has(d));
      if (!matchesDays) return false;
    }

    return true;
  });
}

export function meetingsOverlap(a: Meeting, b: Meeting): boolean {
  if (!a.day || !b.day || a.day !== b.day) return false;
  if (a.startMin < 0 || b.startMin < 0 || a.endMin < 0 || b.endMin < 0) {
    return false;
  }
  return a.startMin < b.endMin && b.startMin < a.endMin;
}

export interface TimeConflict {
  withCourseAbbr: string;
  withCourseTitle: string;
  withSectionLabel: string;
  day: string;
  timeRange: string;
}

export function findTimeConflicts(
  candidateSections: Section[],
  registeredCourses: RegisteredCourse[],
  coursesById: Map<string, Course>,
  ignoreCourseId?: string,
): TimeConflict[] {
  const conflicts: TimeConflict[] = [];

  // 1. Check internal conflicts between the candidate's own components (e.g. Lecture vs Lab)
  for (let i = 0; i < candidateSections.length; i++) {
    for (let j = i + 1; j < candidateSections.length; j++) {
      const sA = candidateSections[i];
      const sB = candidateSections[j];
      for (const mA of sA.meetings) {
        for (const mB of sB.meetings) {
          if (meetingsOverlap(mA, mB)) {
            conflicts.push({
              withCourseAbbr: 'Selected Component',
              withCourseTitle: `${sA.componentType} ${sA.sectionNumber} & ${sB.componentType} ${sB.sectionNumber}`,
              withSectionLabel: `${sB.componentType} ${sB.sectionNumber}`,
              day: mA.day,
              timeRange: `${mA.startTime}-${mA.endTime}`,
            });
          }
        }
      }
    }
  }

  // 2. Check against already registered courses
  for (const reg of registeredCourses) {
    if (reg.courseId === ignoreCourseId) continue;
    const regCourse = coursesById.get(reg.courseId);
    if (!regCourse) continue;

    const regSections = getRegisteredSections(regCourse, reg.selectedSectionIds);
    for (const cand of candidateSections) {
      for (const existing of regSections) {
        for (const mC of cand.meetings) {
          for (const mE of existing.meetings) {
            if (meetingsOverlap(mC, mE)) {
              conflicts.push({
                withCourseAbbr: reg.abbr,
                withCourseTitle: reg.title,
                withSectionLabel: `${existing.componentType} ${existing.sectionNumber}`,
                day: mC.day,
                timeRange: `${mE.startTime}-${mE.endTime}`,
              });
            }
          }
        }
      }
    }
  }

  return conflicts;
}

export function getRegisteredSections(
  course: Course,
  selectedSectionIds: Record<string, string>,
): Section[] {
  const result: Section[] = [];
  for (const comp of course.components) {
    const secId = selectedSectionIds[comp.typeCode];
    if (!secId) continue;
    const sec = comp.sections.find((s) => s.id === secId);
    if (sec) result.push(sec);
  }
  return result;
}

/**
 * Evaluates NU PDF boolean requirement expressions (AND / OR / parentheses / course codes / Subject ranges / KLL).
 * Example: "(MATH 161 Calculus I (118) (C- and above) OR MATH 162 ...) AND CSCI 151 ..."
 */
export function evaluateRequirementExpression(
  rawExpr: string,
  satisfiedCourses: Set<string>,
  kazakhLevel: string,
): boolean {
  const expr = rawExpr.trim();
  if (!expr) return true;

  const normalizedCompleted = new Set(
    Array.from(satisfiedCourses).map((c) => c.trim().toUpperCase()),
  );

  // Tokenize parentheses, AND, OR, and atomic clauses
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === '(' || ch === ')') {
      // Only treat parentheses as grouping if they are not part of "(118)" or "(C- and above)"
      const tail = expr.slice(i);
      const isMetaParen =
        /^\(\d+\)/.test(tail) ||
        /^\([A-F][+-]?(?:\s+and\s+above)?\)/i.test(tail) ||
        /^\(P\)/i.test(tail);
      if (isMetaParen) {
        const end = expr.indexOf(')', i);
        if (end !== -1) {
          i = end + 1;
          continue;
        }
      }
      tokens.push(ch);
      i++;
      continue;
    }

    const andMatch = expr.slice(i).match(/^\bAND\b/);
    if (andMatch) {
      tokens.push('AND');
      i += 3;
      continue;
    }

    const orMatch = expr.slice(i).match(/^\bOR\b/);
    if (orMatch) {
      tokens.push('OR');
      i += 2;
      continue;
    }

    // Consume clause until next grouping paren or AND/OR
    let start = i;
    while (i < expr.length) {
      if (expr[i] === '(' || expr[i] === ')') {
        const tail = expr.slice(i);
        const isMetaParen =
          /^\(\d+\)/.test(tail) ||
          /^\([A-F][+-]?(?:\s+and\s+above)?\)/i.test(tail) ||
          /^\(P\)/i.test(tail);
        if (isMetaParen) {
          const end = expr.indexOf(')', i);
          if (end !== -1) {
            i = end + 1;
            continue;
          }
        }
        break;
      }
      if (/^\b(AND|OR)\b/.test(expr.slice(i))) {
        break;
      }
      i++;
    }
    const atom = expr.slice(start, i).trim();
    if (atom) {
      tokens.push(`ATOM:${atom}`);
    }
  }

  function evalAtom(clause: string): boolean {
    // Subject "HST" BETWEEN 100 and 499
    const subjRange = clause.match(
      /Subject\s+"([A-Z]+)"\s+BETWEEN\s+(\d+)\s+and\s+(\d+)/i,
    );
    if (subjRange) {
      const subj = subjRange[1].toUpperCase();
      const lo = Number(subjRange[2]);
      const hi = Number(subjRange[3]);
      for (const code of normalizedCompleted) {
        const m = code.match(/^([A-Z]+)\s+(\d+)/);
        if (m && m[1] === subj) {
          const num = Number(m[2]);
          if (num >= lo && num <= hi) return true;
        }
      }
      return false;
    }

    // KLL "[C1.1] Advanced"
    const kllMatch = clause.match(/KLL\s+"\[([A-C]\d(?:\.\d)?)\]/i);
    if (kllMatch) {
      if (!kazakhLevel) return false;
      const order = ['A1', 'A2', 'B1.1', 'B1.2', 'B2.1', 'B2.2', 'C1.1', 'C1.2', 'C2'];
      const reqIdx = order.findIndex((lvl) =>
        lvl.toUpperCase().startsWith(kllMatch[1].toUpperCase()),
      );
      const stuIdx = order.findIndex((lvl) =>
        kazakhLevel.toUpperCase().includes(lvl.toUpperCase()),
      );
      return reqIdx >= 0 && stuIdx >= reqIdx;
    }

    // Test "IELTS"
    if (/Test\s+"IELTS"/i.test(clause)) {
      return true;
    }

    // Course code(s), including cross-listed like "WCS 150/ASC 100"
    const codeMatches = clause.match(/\b[A-Z]{2,5}\s+\d{3}[A-Z]?\b/g);
    if (codeMatches && codeMatches.length > 0) {
      return codeMatches.some((code) => {
        const norm = code.replace(/\s+/g, ' ').toUpperCase();
        return normalizedCompleted.has(norm);
      });
    }

    return true;
  }

  // Recursive descent parser: expr := term (OR term)* ; term := factor (AND factor)*
  let pos = 0;

  function parseOr(): boolean {
    let left = parseAnd();
    while (pos < tokens.length && tokens[pos] === 'OR') {
      pos++;
      const right = parseAnd();
      left = left || right;
    }
    return left;
  }

  function parseAnd(): boolean {
    let left = parseFactor();
    while (pos < tokens.length && tokens[pos] === 'AND') {
      pos++;
      const right = parseFactor();
      left = left && right;
    }
    return left;
  }

  function parseFactor(): boolean {
    if (pos >= tokens.length) return true;
    const tok = tokens[pos];
    if (tok === '(') {
      pos++;
      const val = parseOr();
      if (tokens[pos] === ')') pos++;
      return val;
    }
    if (tok.startsWith('ATOM:')) {
      pos++;
      return evalAtom(tok.slice(5));
    }
    pos++;
    return true;
  }

  try {
    return parseOr();
  } catch {
    return true;
  }
}

export function checkPriorityEligibility(
  course: Course,
  profile: StudentProfile,
): { allowed: boolean; reason?: string } {
  if (course.instructorPermissionOnly) {
    return {
      allowed: false,
      reason:
        "Instructor's Permission Required. Registration through Add Course form only!",
    };
  }

  const waves = [
    course.priorities.first,
    course.priorities.second,
    course.priorities.third,
    course.priorities.fourth,
  ];
  const hasAnyPriority = waves.some((w) => w.length > 0);
  if (!hasAnyPriority) return { allowed: true };

  // Collect all allowed priority tokens up to the current registration wave
  const activeTokens = waves
    .slice(0, profile.priorityWave)
    .flat()
    .map((t) => t.toLowerCase());

  if (activeTokens.length === 0) {
    return {
      allowed: false,
      reason: `Not open in Priority Wave ${profile.priorityWave} for your profile.`,
    };
  }

  const schoolLower = profile.school.toLowerCase();
  const majorLower = profile.major.toLowerCase();
  const yearPrefix = `${profile.year} year`;

  const matches = activeTokens.some((tok) => {
    const mentionsYear = /\b\d\s+year\b/.test(tok);
    const yearOk = !mentionsYear || tok.includes(yearPrefix);
    const schoolOrMajorOk =
      (schoolLower && tok.includes(schoolLower)) ||
      (majorLower && tok.includes(majorLower));
    return yearOk && schoolOrMajorOk;
  });

  if (!matches) {
    return {
      allowed: false,
      reason: `Registration Priority restriction: ${course.abbr} is currently reserved for Priority Wave ${profile.priorityWave} (${waves[profile.priorityWave - 1]?.join(', ') || course.priorityRaw.first}).`,
    };
  }

  return { allowed: true };
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export function validateRegistration(params: {
  course: Course;
  selectedSectionIds: Record<string, string>;
  registeredCourses: RegisteredCourse[];
  coursesById: Map<string, Course>;
  seatCounts: Record<string, number>;
  config: SimConfig;
  profile: StudentProfile;
}): ValidationResult {
  const {
    course,
    selectedSectionIds,
    registeredCourses,
    coursesById,
    seatCounts,
    config,
    profile,
  } = params;

  const errors: string[] = [];

  if (registeredCourses.some((r) => r.courseId === course.id)) {
    errors.push(`You are already registered for ${course.abbr}.`);
    return { ok: false, errors };
  }

  // 1. Check all components selected
  const chosenSections: Section[] = [];
  for (const comp of course.components) {
    const secId = selectedSectionIds[comp.typeCode];
    if (!secId) {
      errors.push(`Please select a section for ${comp.typeLabel}.`);
      continue;
    }
    const sec = comp.sections.find((s) => s.id === secId);
    if (!sec) {
      errors.push(`Invalid section selected for ${comp.typeLabel}.`);
      continue;
    }
    chosenSections.push(sec);

    if (!isSectionAvailable(sec, seatCounts)) {
      errors.push(
        `Section ${sec.sectionNumber} (${comp.typeLabel}) is full (${getSectionEnrolled(sec, seatCounts)}/${sec.capacity}).`,
      );
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  // 2. Credit limit
  const currentCredits = registeredCourses.reduce(
    (sum, r) => sum + r.creditsECTS,
    0,
  );
  if (currentCredits + course.creditsECTS > config.maxCreditsECTS) {
    errors.push(
      `Credit limit exceeded (${currentCredits + course.creditsECTS} > ${config.maxCreditsECTS} ECTS).`,
    );
  }

  // 3. Time conflicts
  const conflicts = findTimeConflicts(
    chosenSections,
    registeredCourses,
    coursesById,
  );
  for (const c of conflicts) {
    errors.push(
      `Time conflict on ${DAY_FULL_NAMES[c.day] ?? c.day} (${c.timeRange}) with ${c.withCourseTitle} (${c.withCourseAbbr}) ${c.withSectionLabel}.`,
    );
  }

  // 4. Optional Realistic Rules (PDF Priority + Prereq + Coreq + Antireq)
  if (config.enforceRules) {
    const prio = checkPriorityEligibility(course, profile);
    if (!prio.allowed && prio.reason) {
      errors.push(prio.reason);
    }

    const completedSet = new Set(profile.completedCourses);
    const activeSet = new Set([
      ...profile.completedCourses,
      ...registeredCourses.map((r) => r.abbr),
    ]);

    if (
      course.prereqText &&
      !evaluateRequirementExpression(
        course.prereqText,
        completedSet,
        profile.kazakhLevel,
      )
    ) {
      errors.push(`Prerequisite not met: ${course.prereqText}`);
    }

    if (
      course.coreqText &&
      !evaluateRequirementExpression(
        course.coreqText,
        activeSet,
        profile.kazakhLevel,
      )
    ) {
      errors.push(`Corequisite not met: ${course.coreqText}`);
    }

    if (
      course.antireqText &&
      evaluateRequirementExpression(
        course.antireqText,
        activeSet,
        profile.kazakhLevel,
      )
    ) {
      errors.push(`Antirequisite conflict: ${course.antireqText}`);
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Formats section schedule like NU Registrar's radio picker:
 * "M - 16:00/16:50; W - 16:00/16:50; F - 16:00/16:50;"
 */
export function formatSectionRadioSchedule(section: Section): string {
  if (section.meetings.length === 0) return 'TBA';
  return section.meetings
    .map((m) => {
      if (!m.day || m.startMin < 0) {
        return m.startTime || 'Online/Distant';
      }
      return `${m.day} - ${m.startTime}/${m.endTime};`;
    })
    .join(' ');
}

/**
 * Groups identical-time meetings for the Course Components detail table:
 * e.g. Days: "Mon Wed Fri", Time: "16:00-16:50"
 */
export function formatSectionComponentSummary(section: Section): {
  daysText: string;
  timeText: string;
  roomText: string;
} {
  if (section.meetings.length === 0) {
    return { daysText: 'TBA', timeText: 'TBA', roomText: section.room };
  }
  const hasTimed = section.meetings.some((m) => m.startMin >= 0 && m.day);
  if (!hasTimed) {
    return {
      daysText: 'Online',
      timeText: section.meetings[0].startTime || 'Online/Distant',
      roomText: section.room || 'online',
    };
  }
  const uniqueDays = Array.from(
    new Set(
      section.meetings
        .filter((m) => m.day)
        .map((m) => DAY_SHORT_NAMES[m.day] ?? m.day),
    ),
  );
  const uniqueTimes = Array.from(
    new Set(
      section.meetings
        .filter((m) => m.startMin >= 0)
        .map((m) => `${m.startTime}-${m.endTime}`),
    ),
  );
  return {
    daysText: uniqueDays.join(' '),
    timeText: uniqueTimes.join(', '),
    roomText: section.room,
  };
}

/**
 * Returns the hour row indices (8..20) that a meeting occupies in the NU timetable grid.
 * Matches NU's authentic block-per-hour rendering (e.g., 13:30-14:45 -> rows 13 and 14; 12:00-14:50 -> 12, 13, 14).
 */
export function getMeetingHourRows(meeting: Meeting): number[] {
  if (!meeting.day || meeting.startMin < 0 || meeting.endMin < 0) return [];
  const startHour = Math.floor(meeting.startMin / 60);
  // End minute exclusive: 13:50 -> 13; 14:00 -> 13; 14:45 -> 14
  const endHour = Math.floor((meeting.endMin - 1) / 60);
  const rows: number[] = [];
  for (let h = Math.max(8, startHour); h <= Math.min(20, endHour); h++) {
    rows.push(h);
  }
  return rows;
}
