import { z } from 'zod';

export const MeetingSchema = z.object({
  day: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  startMin: z.number(),
  endMin: z.number(),
  room: z.string(),
});

export const SectionSchema = z.object({
  id: z.string(),
  code: z.string(),
  sectionNumber: z.number(),
  componentCode: z.string(),
  componentType: z.string(),
  capacity: z.number(),
  initialEnrolled: z.number(),
  faculty: z.string(),
  room: z.string(),
  waitlistEnabled: z.boolean(),
  meetings: z.array(MeetingSchema),
});

export const ComponentGroupSchema = z.object({
  typeCode: z.string(),
  typeLabel: z.string(),
  sections: z.array(SectionSchema),
});

export const PrioritiesSchema = z.object({
  first: z.array(z.string()),
  second: z.array(z.string()),
  third: z.array(z.string()),
  fourth: z.array(z.string()),
});

export const PriorityRawSchema = z.object({
  first: z.string(),
  second: z.string(),
  third: z.string(),
  fourth: z.string(),
});

export const CourseSchema = z.object({
  id: z.string(),
  level: z.string(),
  abbr: z.string(),
  subject: z.string(),
  title: z.string(),
  school: z.string(),
  department: z.string(),
  creditsUS: z.number(),
  creditsECTS: z.number(),
  startDate: z.string(),
  endDate: z.string(),
  prereqText: z.string(),
  coreqText: z.string(),
  antireqText: z.string(),
  instructorPermissionOnly: z.boolean(),
  priorities: PrioritiesSchema,
  priorityRaw: PriorityRawSchema,
  components: z.array(ComponentGroupSchema),
});

export const TermDataSchema = z.object({
  schemaVersion: z.number(),
  termId: z.string(),
  label: z.string(),
  generatedAt: z.string(),
  stats: z.object({
    courseCount: z.number(),
    sectionCount: z.number(),
    pdfMatchedUG: z.number(),
  }),
  facets: z.object({
    schools: z.array(z.string()),
    subjects: z.array(z.string()),
    instructors: z.array(z.string()),
    levels: z.array(z.string()),
  }),
  courses: z.array(CourseSchema),
});

export const ManifestEntrySchema = z.object({
  id: z.string(),
  label: z.string(),
  file: z.string(),
  courseCount: z.number(),
  sectionCount: z.number(),
  levels: z.array(z.string()),
  updatedAt: z.string(),
});

export const ManifestSchema = z.object({
  schemaVersion: z.number(),
  defaultTermId: z.string(),
  terms: z.array(ManifestEntrySchema),
});

export type Meeting = z.infer<typeof MeetingSchema>;
export type Section = z.infer<typeof SectionSchema>;
export type ComponentGroup = z.infer<typeof ComponentGroupSchema>;
export type Course = z.infer<typeof CourseSchema>;
export type TermData = z.infer<typeof TermDataSchema>;
export type ManifestEntry = z.infer<typeof ManifestEntrySchema>;
export type Manifest = z.infer<typeof ManifestSchema>;

export type RegistrarPage = 'dashboard' | 'search' | 'selected';
export type LatencyPreset = 'instant' | 'fast' | 'realistic' | 'chaos';
export type SeatCompetitionMode = 'off' | 'normal' | 'rush';

export interface SearchFilters {
  school: string;
  instructor: string;
  subject: string;
  query: string;
  availableOnly: boolean;
  days: Record<'M' | 'T' | 'W' | 'R' | 'F' | 'S' | 'U', boolean>;
}

export interface RegisteredCourse {
  courseId: string;
  abbr: string;
  title: string;
  creditsECTS: number;
  selectedSectionIds: Record<string, string>; // componentTypeCode -> sectionId
}

export interface StudentProfile {
  name: string;
  school: string;
  year: number;
  major: string;
  kazakhLevel: string;
  priorityWave: 1 | 2 | 3 | 4;
  completedCourses: string[];
}

export interface SimConfig {
  latencyPreset: LatencyPreset;
  seatCompetition: SeatCompetitionMode;
  enforceRules: boolean;
  maxCreditsECTS: number;
  minAdvisorCreditsECTS: number;
  targetCourses: string[];
}

export interface SpeedrunRecord {
  id: string;
  termId: string;
  termLabel: string;
  durationMs: number;
  courseCount: number;
  creditsECTS: number;
  courses: string[];
  finishedAt: string;
}

export interface StatusModalState {
  open: boolean;
  title: string;
  messages: string[];
  isError?: boolean;
}
