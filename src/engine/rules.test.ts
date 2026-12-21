import { describe, expect, it } from 'vitest';
import manifestJson from '../../public/data/manifest.json';
import spring2027Json from '../../public/data/terms/2027-spring.json';
import {
  checkPriorityEligibility,
  createEmptyFilters,
  evaluateRequirementExpression,
  filterCourses,
  findTimeConflicts,
  formatSectionRadioSchedule,
  getMeetingHourRows,
  meetingsOverlap,
  validateRegistration,
} from './rules';
import {
  ManifestSchema,
  TermDataSchema,
  type Course,
  type RegisteredCourse,
  type SimConfig,
  type StudentProfile,
} from '../types/registrar';

const sampleMath: Course = {
  id: 'UG:MATH 161',
  level: 'UG',
  abbr: 'MATH 161',
  subject: 'MATH',
  title: 'Calculus I',
  school: 'SCAI',
  department: 'Mathematics',
  creditsUS: 4,
  creditsECTS: 8,
  startDate: '11-JAN-27',
  endDate: '23-APR-27',
  prereqText: '',
  coreqText: '',
  antireqText: '',
  instructorPermissionOnly: false,
  priorities: {
    first: ['1 year UG SCAI', '1 year UG SoE'],
    second: ['GSB', 'SCAI', 'SSH', 'SoE', 'SoM'],
    third: [],
    fourth: [],
  },
  priorityRaw: {
    first: '1 year UG SCAI, 1 year UG SoE',
    second: 'GSB, SCAI, SSH, SoE, SoM',
    third: '',
    fourth: '',
  },
  components: [
    {
      typeCode: 'L',
      typeLabel: 'Lecture',
      sections: [
        {
          id: 'MATH 161__1L',
          code: '1L',
          sectionNumber: 1,
          componentCode: 'L',
          componentType: 'Lecture',
          capacity: 250,
          initialEnrolled: 10,
          faculty: 'Yerlan Amanbek',
          room: 'Orange Hall',
          waitlistEnabled: true,
          meetings: [
            { day: 'T', startTime: '13:30', endTime: '14:45', startMin: 810, endMin: 885, room: 'Orange Hall' },
            { day: 'R', startTime: '13:30', endTime: '14:45', startMin: 810, endMin: 885, room: 'Orange Hall' },
          ],
        },
      ],
    },
    {
      typeCode: 'R',
      typeLabel: 'Recitation',
      sections: [
        {
          id: 'MATH 161__1R',
          code: '1R',
          sectionNumber: 1,
          componentCode: 'R',
          componentType: 'Recitation',
          capacity: 50,
          initialEnrolled: 5,
          faculty: 'Samat Kassabek',
          room: '7E.529',
          waitlistEnabled: true,
          meetings: [
            { day: 'W', startTime: '15:00', endTime: '15:50', startMin: 900, endMin: 950, room: '7E.529' },
          ],
        },
      ],
    },
  ],
};

const samplePhys: Course = {
  ...sampleMath,
  id: 'UG:PHYS 161',
  abbr: 'PHYS 161',
  subject: 'PHYS',
  title: 'Physics I for Scientists and Engineers with Laboratory',
  school: 'SSH',
  prereqText: 'MATH 161 Calculus I (118) (C and above)',
  components: [
    {
      typeCode: 'L',
      typeLabel: 'Lecture',
      sections: [
        {
          id: 'PHYS 161__1L',
          code: '1L',
          sectionNumber: 1,
          componentCode: 'L',
          componentType: 'Lecture',
          capacity: 200,
          initialEnrolled: 200, // Full
          faculty: 'Kyunghwan Oh',
          room: 'Blue Hall',
          waitlistEnabled: true,
          meetings: [
            { day: 'T', startTime: '14:00', endTime: '15:15', startMin: 840, endMin: 915, room: 'Blue Hall' },
          ],
        },
        {
          id: 'PHYS 161__2L',
          code: '2L',
          sectionNumber: 2,
          componentCode: 'L',
          componentType: 'Lecture',
          capacity: 200,
          initialEnrolled: 20,
          faculty: 'Ernazar Abdikamalov',
          room: 'Blue Hall',
          waitlistEnabled: true,
          meetings: [
            { day: 'M', startTime: '11:00', endTime: '11:50', startMin: 660, endMin: 710, room: 'Blue Hall' },
          ],
        },
      ],
    },
  ],
};

const defaultConfig: SimConfig = {
  latencyPreset: 'instant',
  seatCompetition: 'off',
  enforceRules: false,
  maxCreditsECTS: 36,
  minAdvisorCreditsECTS: 24,
  targetCourses: [],
};

const defaultProfile: StudentProfile = {
  name: 'Student',
  school: 'SCAI',
  year: 1,
  major: 'Computer Science',
  kazakhLevel: 'C1.1',
  priorityWave: 1,
  completedCourses: [],
};

describe('Registration Rules Engine', () => {
  it('filters courses by partial code, wildcard, and available seats', () => {
    const f1 = { ...createEmptyFilters(), query: '161' };
    expect(filterCourses([sampleMath, samplePhys], f1, {})).toHaveLength(2);

    const f2 = { ...createEmptyFilters(), query: 'MATH 1*' };
    expect(filterCourses([sampleMath, samplePhys], f2, {})).toHaveLength(1);

    const f3 = { ...createEmptyFilters(), school: 'SSH' };
    expect(filterCourses([sampleMath, samplePhys], f3, {})[0].abbr).toBe('PHYS 161');
  });

  it('detects overlapping meeting times across registered courses', () => {
    const registered: RegisteredCourse[] = [
      {
        courseId: sampleMath.id,
        abbr: sampleMath.abbr,
        title: sampleMath.title,
        creditsECTS: 8,
        selectedSectionIds: { L: 'MATH 161__1L', R: 'MATH 161__1R' },
      },
    ];
    const map = new Map([
      [sampleMath.id, sampleMath],
      [samplePhys.id, samplePhys],
    ]);

    const conflicts = findTimeConflicts(
      [samplePhys.components[0].sections[0]],
      registered,
      map,
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].withCourseAbbr).toBe('MATH 161');
    expect(conflicts[0].day).toBe('T');
  });

  it('does not treat non-overlapping meetings in the same hour window as a conflict', () => {
    const first = {
      day: 'T',
      startTime: '12:00',
      endTime: '13:15',
      startMin: 720,
      endMin: 795,
      room: 'Red Hall 1022 (C3)',
    };
    const second = {
      day: 'T',
      startTime: '13:30',
      endTime: '14:45',
      startMin: 810,
      endMin: 885,
      room: '7.105',
    };

    expect(getMeetingHourRows(first)).toEqual([12, 13]);
    expect(getMeetingHourRows(second)).toEqual([13, 14]);
    expect(meetingsOverlap(first, second)).toBe(false);
    expect(meetingsOverlap(second, first)).toBe(false);
  });

  it('evaluates nested boolean prerequisite expressions from NU PDF', () => {
    const expr =
      'ECON 101 Introduction to Microeconomics (379) (C- and above) AND (MATH 161 Calculus I (118) (C- and above) OR MATH 162 Calculus II (170) (C- and above))';
    expect(evaluateRequirementExpression(expr, new Set(['ECON 101']), '')).toBe(false);
    expect(
      evaluateRequirementExpression(expr, new Set(['ECON 101', 'MATH 162']), ''),
    ).toBe(true);

    const subjExpr = 'Subject "HST" BETWEEN 100 and 199';
    expect(evaluateRequirementExpression(subjExpr, new Set(['HST 122']), '')).toBe(true);
    expect(evaluateRequirementExpression(subjExpr, new Set(['HST 320']), '')).toBe(false);
  });

  it('checks priority wave eligibility and enforces full section / missing component validation', () => {
    expect(checkPriorityEligibility(sampleMath, defaultProfile).allowed).toBe(true);
    expect(
      checkPriorityEligibility(sampleMath, { ...defaultProfile, school: 'GSB', year: 3 })
        .allowed,
    ).toBe(false);

    const map = new Map([[sampleMath.id, sampleMath]]);
    const missingRec = validateRegistration({
      course: sampleMath,
      selectedSectionIds: { L: 'MATH 161__1L' },
      registeredCourses: [],
      coursesById: map,
      seatCounts: {},
      config: defaultConfig,
      profile: defaultProfile,
    });
    expect(missingRec.ok).toBe(false);
    expect(missingRec.errors[0]).toContain('Recitation');
  });

  it('formats radio schedules and timetable hour slots matching NU Registrar', () => {
    const sec = sampleMath.components[0].sections[0];
    expect(formatSectionRadioSchedule(sec)).toBe('T - 13:30/14:45; R - 13:30/14:45;');
    expect(getMeetingHourRows(sec.meetings[0])).toEqual([13, 14]);
  });

  it('validates generated Spring 2027 manifest and term JSON against Zod schemas', () => {
    const manifest = ManifestSchema.parse(manifestJson);
    expect(manifest.terms.length).toBeGreaterThan(0);

    const springEntry = manifest.terms.find((t) => t.id === '2027-spring');
    expect(springEntry).toBeDefined();

    const term = TermDataSchema.parse(spring2027Json);
    expect(term.courses.length).toBe(430);

    // Verify multi-component course (PHYS 161: Lecture + Recitation + PhysLab)
    const phys161 = term.courses.find((c) => c.abbr === 'PHYS 161');
    expect(phys161).toBeDefined();
    expect(phys161!.components.map((c) => c.typeLabel)).toEqual([
      'Lecture',
      'Recitation',
      'PhysLab',
    ]);
    expect(phys161!.coreqText).toContain('MATH 161');
  });
});
