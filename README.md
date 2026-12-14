# Registrar Simulator

A client-side course registration simulator built for speedrun and schedule-planning training. Runs 100% locally in each student's browser (no auth, no backend required) with state persisted in `localStorage`.

## Features
- **Complete Registration Workflow:** Dashboard → Course Search & Filter → Course Components & Requirements panel → Selected Courses & Personal Timetable (`Lecture` / `Recitation` / `Lab` / `PhysLab` / `CompLab` / `Seminar` radio pickers) → `Status` & `Loading...` dialogs → `Send to Advisor`.
- **Built-in Speedrun Stopwatch:** Auto-starts when entering Course Registration, tracks Personal Bests, and supports optional Target Course Checklists.
- **Training Controls:** Configurable simulated server latency (`Instant`, `Fast`, `Realistic`, `Reg Day`), live virtual seat competition (`Off`, `Normal`, `Rush`), and optional strict enforcement of PDF prerequisites, corequisites, antirequisites, and priority waves.
- **Sustainable Multi-Term Data Pipeline:** Adding Fall 2027, Spring 2028, etc. takes one command and zero UI code changes.

## Development

```bash
pnpm install
pnpm dev
```

Run tests and production build:

```bash
pnpm test
pnpm build
```

## Adding a Future Semester (e.g., Fall 2027, Spring 2028)

1. Put the term's `.xls`/`.xlsx` (*School Schedule by Term*) and `.pdf` (*Course Requirements and Registration Priorities*) in a local folder (e.g., `imports/2027-fall/`).
2. Run the importer:

```bash
python scripts/import_term.py \
  --xls "imports/2027-fall/school_schedule_by_term.xls" \
  --pdf "imports/2027-fall/course_requirements_fall_2027.pdf" \
  --term-id 2027-fall \
  --label "Fall 2027" \
  --set-default
```

This generates `public/data/terms/2027-fall.json` and updates `public/data/manifest.json`. The new term immediately appears in the simulator's Term Switcher dropdown—just commit `public/data/` and redeploy (Vercel, Cloudflare Pages, or GitHub Pages).
