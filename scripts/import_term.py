#!/usr/bin/env python3
"""
Registrar Simulator — Term Data Importer

Ingests:
  1. Term schedule spreadsheet ("school_schedule_by_term.xls")
  2. Requirements & priorities PDF ("Course Requirements and Registration Priorities ... .pdf")

Merges courses, section schedules (L/R/Lab/etc.), prerequisites/corequisites/antirequisites,
and registration priorities into a normalized static JSON term file and updates manifest.json.

Usage:
  python scripts/import_term.py \
    --xls "reference/school_schedule_by_term.xls" \
    --pdf "reference/Course Requirements and Registration Priorities- (Undergraduate), Spring 2027 (1) (1).pdf" \
    --term-id 2027-spring \
    --label "Spring 2027"
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pdfplumber
import xlrd

COMPONENT_LABELS: dict[str, tuple[str, int]] = {
    "L": ("Lecture", 1),
    "S": ("Seminar", 2),
    "R": ("Recitation", 3),
    "T": ("Tutorial", 4),
    "Lb": ("Lab", 5),
    "PLb": ("PhysLab", 6),
    "CLb": ("CompLab", 7),
    "ChLb": ("ChemLab", 8),
    "P": ("Practice", 9),
    "Wsh": ("Workshop", 10),
    "Int": ("Internship", 11),
    "IS": ("Independent Study", 12),
    "CL": ("Clinical Lab", 13),
    "ClinPract": ("Clinical Practice", 14),
    "CP": ("Capstone", 15),
    "Th": ("Thesis", 16),
    "ThDef": ("Thesis Defense", 17),
    "RT": ("Research Thesis", 18),
    "RP": ("Research Project", 19),
    "OCA": ("Off-Campus Activity", 20),
}

DAY_ORDER = {"M": 0, "T": 1, "W": 2, "R": 3, "F": 4, "S": 5, "U": 6}
KNOWN_SCHOOLS = {"GSB", "SoM", "SOM", "SSH", "SoE", "SOE", "SCAI", "SMG", "SEDS", "CPS", "GSE", "GSPP", "DI"}


def normalize_abbr(raw: str) -> str:
    text = re.sub(r"\s+", " ", (raw or "").replace("\n", " ").strip())
    text = re.sub(r"\s*/\s*", "/", text)
    return text


def clean_text(raw: str | None) -> str:
    if not raw:
        return ""
    text = raw.replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n+", " ", text)
    return text.strip()


def clean_room(raw: str) -> str:
    text = clean_text(raw)
    if not text:
        return "TBA"
    # Strip trailing " - cap:38"
    text = re.sub(r"\s*-\s*cap:\s*\d+\s*$", "", text, flags=re.IGNORECASE)
    return text.strip() or "TBA"


def parse_12h_time_range(raw: str) -> tuple[str, str, int, int] | None:
    """Convert '01:30 PM-02:45 PM' -> ('13:30', '14:45', 810, 885)."""
    m = re.match(
        r"^\s*(\d{1,2}):(\d{2})\s*([AP]M)\s*-\s*(\d{1,2}):(\d{2})\s*([AP]M)\s*$",
        raw or "",
        flags=re.IGNORECASE,
    )
    if not m:
        return None

    def to_24(h: int, mn: int, ap: str) -> tuple[str, int]:
        ap = ap.upper()
        if ap == "AM":
            h24 = 0 if h == 12 else h
        else:
            h24 = 12 if h == 12 else h + 12
        return f"{h24:02d}:{mn:02d}", h24 * 60 + mn

    s_str, s_min = to_24(int(m.group(1)), int(m.group(2)), m.group(3))
    e_str, e_min = to_24(int(m.group(4)), int(m.group(5)), m.group(6))
    return s_str, e_str, s_min, e_min


def parse_section_code(st: str) -> tuple[int, str, str]:
    """'12PLb' -> (12, 'PLb', 'PhysLab')."""
    st = st.strip()
    m = re.match(r"^(\d+)(.*)$", st)
    if m:
        num = int(m.group(1))
        suffix = m.group(2).strip() or "L"
    else:
        num = 1
        suffix = st or "L"
    label = COMPONENT_LABELS.get(suffix, (suffix, 99))[0]
    return num, suffix, label


def split_priority_cell(raw: str) -> list[str]:
    text = clean_text(raw)
    if not text:
        return []
    return [part.strip() for part in text.split(",") if part.strip()]


def extract_subject(abbr: str) -> str:
    first = abbr.split("/")[0].strip()
    m = re.match(r"^([A-Z]+)", first)
    return m.group(1) if m else first


def parse_pdf_requirements(pdf_path: Path) -> dict[str, dict[str, Any]]:
    records: dict[str, dict[str, Any]] = {}
    current_school = ""
    current_dept = ""

    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            for table in page.extract_tables():
                for row in table:
                    if not row:
                        continue
                    non_empty = [clean_text(c) for c in row if c and clean_text(c)]
                    if not non_empty:
                        continue

                    # School or department banner row
                    if len(non_empty) == 1 and not non_empty[0].isdigit():
                        banner = non_empty[0]
                        if banner in KNOWN_SCHOOLS:
                            current_school = banner
                        else:
                            current_dept = banner
                        continue

                    c0 = clean_text(row[0])
                    if not c0.isdigit():
                        continue

                    # Pad row to 12 columns if needed
                    cols = [(row[i] if i < len(row) else "") for i in range(12)]
                    abbr = normalize_abbr(cols[1] or "")
                    if not abbr:
                        continue

                    title = clean_text(cols[2])
                    cr_us = float(clean_text(cols[3]) or 0)
                    cr_ects = float(clean_text(cols[4]) or 0)
                    prereq = clean_text(cols[5])
                    coreq = clean_text(cols[6])
                    antireq = clean_text(cols[7])
                    p1_raw = clean_text(cols[8])
                    p2_raw = clean_text(cols[9])
                    p3_raw = clean_text(cols[10])
                    p4_raw = clean_text(cols[11])

                    instructor_perm = "instructor's permission required" in p1_raw.lower()

                    records[abbr] = {
                        "abbr": abbr,
                        "title": title,
                        "school": current_school,
                        "department": current_dept,
                        "creditsUS": cr_us,
                        "creditsECTS": cr_ects,
                        "prereqText": prereq,
                        "coreqText": coreq,
                        "antireqText": antireq,
                        "instructorPermissionOnly": instructor_perm,
                        "priorities": {
                            "first": [] if instructor_perm else split_priority_cell(p1_raw),
                            "second": split_priority_cell(p2_raw),
                            "third": split_priority_cell(p3_raw),
                            "fourth": split_priority_cell(p4_raw),
                        },
                        "priorityRaw": {
                            "first": p1_raw,
                            "second": p2_raw,
                            "third": p3_raw,
                            "fourth": p4_raw,
                        },
                    }
    return records


def load_xls_rows(xls_path: Path) -> tuple[str, list[list[Any]]]:
    ext = xls_path.suffix.lower()
    if ext == ".xls":
        wb = xlrd.open_workbook(str(xls_path), ignore_workbook_corruption=True)
        sh = wb.sheet_by_index(0)
        detected_label = clean_text(str(sh.cell_value(0, 0)))
        rows = [[sh.cell_value(r, c) for c in range(sh.ncols)] for r in range(sh.nrows)]
        return detected_label, rows
    elif ext == ".xlsx":
        import openpyxl

        wb = openpyxl.load_workbook(str(xls_path), data_only=True)
        sh = wb.active
        all_rows = [list(r) for r in sh.iter_rows(values_only=True)]
        detected_label = clean_text(str(all_rows[0][0])) if all_rows and all_rows[0] else ""
        return detected_label, all_rows
    else:
        raise ValueError(f"Unsupported spreadsheet format: {ext}. Expected .xls or .xlsx")


def parse_xls_schedule(xls_path: Path) -> tuple[str, dict[tuple[str, str], dict[str, Any]]]:
    detected_label, rows = load_xls_rows(xls_path)

    # Locate header row containing 'Course Abbr'
    header_idx = 2
    for idx, row in enumerate(rows[:10]):
        if any(clean_text(str(v)).lower() == "course abbr" for v in row):
            header_idx = idx
            break

    courses: dict[tuple[str, str], dict[str, Any]] = {}
    sections_map: dict[tuple[str, str, str], dict[str, Any]] = {}

    for row in rows[header_idx + 1 :]:
        if len(row) < 13:
            continue
        school = clean_text(str(row[0] or ""))
        level = clean_text(str(row[1] or ""))
        abbr = normalize_abbr(str(row[2] or ""))
        st_code = clean_text(str(row[3] or ""))

        if not level or not abbr or not st_code:
            continue

        title = clean_text(str(row[4] or ""))
        try:
            cr_us = float(clean_text(str(row[5] or "0")) or 0)
        except ValueError:
            cr_us = 0.0
        try:
            cr_ects = float(clean_text(str(row[6] or "0")) or 0)
        except ValueError:
            cr_ects = 0.0

        start_date = clean_text(str(row[7] or ""))
        end_date = clean_text(str(row[8] or ""))
        day = clean_text(str(row[9] or "")).upper()
        time_raw = clean_text(str(row[10] or ""))
        try:
            enrolled = int(float(row[11] or 0))
        except (ValueError, TypeError):
            enrolled = 0
        try:
            capacity = int(float(row[12] or 0))
        except (ValueError, TypeError):
            capacity = 0
        faculty = clean_text(str(row[13] or "")) or "TBA"
        room = clean_room(str(row[14] or ""))

        course_key = (level, abbr)
        if course_key not in courses:
            courses[course_key] = {
                "id": f"{level}:{abbr}",
                "level": level,
                "abbr": abbr,
                "subject": extract_subject(abbr),
                "title": title,
                "school": school,
                "department": "",
                "creditsUS": cr_us,
                "creditsECTS": cr_ects,
                "startDate": start_date,
                "endDate": end_date,
                "prereqText": "",
                "coreqText": "",
                "antireqText": "",
                "instructorPermissionOnly": False,
                "priorities": {"first": [], "second": [], "third": [], "fourth": []},
                "priorityRaw": {"first": "", "second": "", "third": "", "fourth": ""},
                "components": [],
            }

        sec_key = (level, abbr, st_code)
        sec_num, suffix, comp_label = parse_section_code(st_code)
        if sec_key not in sections_map:
            sections_map[sec_key] = {
                "id": f"{abbr}__{st_code}",
                "code": st_code,
                "sectionNumber": sec_num,
                "componentCode": suffix,
                "componentType": comp_label,
                "capacity": capacity,
                "initialEnrolled": enrolled,
                "faculty": faculty,
                "rooms": [],
                "waitlistEnabled": True,
                "meetings": [],
            }

        sec = sections_map[sec_key]
        if capacity > sec["capacity"]:
            sec["capacity"] = capacity
        if enrolled > sec["initialEnrolled"]:
            sec["initialEnrolled"] = enrolled
        if room and room not in sec["rooms"]:
            sec["rooms"].append(room)

        parsed_time = parse_12h_time_range(time_raw)
        if parsed_time and day:
            s_str, e_str, s_min, e_min = parsed_time
            meeting = {
                "day": day,
                "startTime": s_str,
                "endTime": e_str,
                "startMin": s_min,
                "endMin": e_min,
                "room": room,
            }
            if meeting not in sec["meetings"]:
                sec["meetings"].append(meeting)
        else:
            # Online/Distant or TBA meeting
            meeting = {
                "day": day or "",
                "startTime": time_raw or "TBA",
                "endTime": "",
                "startMin": -1,
                "endMin": -1,
                "room": room if room != "TBA" else (time_raw or "Online"),
            }
            if meeting not in sec["meetings"]:
                sec["meetings"].append(meeting)

    # Group sections into component buckets per course
    by_course_comp: dict[tuple[str, str], dict[str, list[dict[str, Any]]]] = defaultdict(lambda: defaultdict(list))
    for (level, abbr, _st), sec in sections_map.items():
        sec["meetings"].sort(key=lambda m: (DAY_ORDER.get(m["day"], 99), m["startMin"]))
        sec["room"] = ", ".join(sec["rooms"]) if sec["rooms"] else "TBA"
        del sec["rooms"]
        by_course_comp[(level, abbr)][sec["componentCode"]].append(sec)

    for course_key, comp_dict in by_course_comp.items():
        components_list = []
        sorted_codes = sorted(comp_dict.keys(), key=lambda c: (COMPONENT_LABELS.get(c, (c, 99))[1], c))
        for code in sorted_codes:
            secs = sorted(comp_dict[code], key=lambda s: (s["sectionNumber"], s["code"]))
            label = COMPONENT_LABELS.get(code, (code, 99))[0]
            components_list.append({
                "typeCode": code,
                "typeLabel": label,
                "sections": secs,
            })
        courses[course_key]["components"] = components_list

    return detected_label, courses


def slugify_term(label: str) -> str:
    m = re.match(r"^(Spring|Fall|Summer|Winter)\s+(\d{4})$", label.strip(), re.IGNORECASE)
    if m:
        return f"{m.group(2)}-{m.group(1).lower()}"
    slug = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")
    return slug or "term"


def main() -> None:
    parser = argparse.ArgumentParser(description="Import term XLS + PDF into simulator JSON")
    parser.add_argument("--xls", required=True, help="Path to school_schedule_by_term.xls/.xlsx")
    parser.add_argument("--pdf", help="Path to Course Requirements and Registration Priorities PDF (optional)")
    parser.add_argument("--term-id", help="Term slug (e.g. 2027-spring). Auto-generated from label if omitted.")
    parser.add_argument("--label", help="Display label (e.g. 'Spring 2027'). Auto-detected from XLS if omitted.")
    parser.add_argument("--level", default="UG", help="Default level filter ('UG', 'GrM', 'PhD', 'ALL'). Default: UG")
    parser.add_argument("--out", default="public/data", help="Output data directory (default: public/data)")
    parser.add_argument("--set-default", action="store_true", help="Mark this term as default in manifest.json")
    args = parser.parse_args()

    xls_path = Path(args.xls)
    if not xls_path.exists():
        print(f"ERROR: XLS file not found: {xls_path}", file=sys.stderr)
        sys.exit(1)

    detected_label, courses_map = parse_xls_schedule(xls_path)
    label = args.label or detected_label or "Unknown Term"
    term_id = args.term_id or slugify_term(label)

    pdf_records: dict[str, dict[str, Any]] = {}
    if args.pdf:
        pdf_path = Path(args.pdf)
        if not pdf_path.exists():
            print(f"ERROR: PDF file not found: {pdf_path}", file=sys.stderr)
            sys.exit(1)
        pdf_records = parse_pdf_requirements(pdf_path)

    # Merge PDF metadata into UG courses (and report match stats)
    matched_count = 0
    ug_count = 0
    selected_courses: list[dict[str, Any]] = []

    for (level, abbr), course in sorted(courses_map.items(), key=lambda kv: (kv[0][0], kv[0][1])):
        if args.level != "ALL" and level != args.level:
            continue
        if level == "UG":
            ug_count += 1
            req = pdf_records.get(abbr)
            if req:
                matched_count += 1
                course["department"] = req["department"]
                course["prereqText"] = req["prereqText"]
                course["coreqText"] = req["coreqText"]
                course["antireqText"] = req["antireqText"]
                course["instructorPermissionOnly"] = req["instructorPermissionOnly"]
                course["priorities"] = req["priorities"]
                course["priorityRaw"] = req["priorityRaw"]
                if not course["title"] and req["title"]:
                    course["title"] = req["title"]
        selected_courses.append(course)

    # Collect unique filter facets
    schools = sorted({c["school"] for c in selected_courses if c["school"]})
    subjects = sorted({c["subject"] for c in selected_courses if c["subject"]})
    instructors = sorted({
        name.strip()
        for c in selected_courses
        for comp in c["components"]
        for sec in comp["sections"]
        for name in sec["faculty"].split(",")
        if name.strip() and name.strip() != "TBA" and name.strip() != "TBA TBA"
    })
    levels = sorted({c["level"] for c in selected_courses})
    total_sections = sum(len(comp["sections"]) for c in selected_courses for comp in c["components"])

    term_payload = {
        "schemaVersion": 1,
        "termId": term_id,
        "label": label,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "stats": {
            "courseCount": len(selected_courses),
            "sectionCount": total_sections,
            "pdfMatchedUG": matched_count,
        },
        "facets": {
            "schools": schools,
            "subjects": subjects,
            "instructors": instructors,
            "levels": levels,
        },
        "courses": selected_courses,
    }

    out_dir = Path(args.out)
    terms_dir = out_dir / "terms"
    terms_dir.mkdir(parents=True, exist_ok=True)

    term_file = terms_dir / f"{term_id}.json"
    with term_file.open("w", encoding="utf-8") as f:
        json.dump(term_payload, f, ensure_ascii=False, separators=(",", ":"))

    # Update manifest.json
    manifest_path = out_dir / "manifest.json"
    if manifest_path.exists():
        with manifest_path.open("r", encoding="utf-8") as f:
            manifest = json.load(f)
    else:
        manifest = {"schemaVersion": 1, "defaultTermId": term_id, "terms": []}

    entry = {
        "id": term_id,
        "label": label,
        "file": f"data/terms/{term_id}.json",
        "courseCount": len(selected_courses),
        "sectionCount": total_sections,
        "levels": levels,
        "updatedAt": term_payload["generatedAt"],
    }

    existing_terms = [t for t in manifest.get("terms", []) if t.get("id") != term_id]
    existing_terms.append(entry)
    existing_terms.sort(key=lambda t: t["id"], reverse=True)
    manifest["terms"] = existing_terms

    if args.set_default or not manifest.get("defaultTermId"):
        manifest["defaultTermId"] = term_id

    with manifest_path.open("w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    # Report
    pdf_only = sorted(set(pdf_records.keys()) - {c["abbr"] for c in selected_courses if c["level"] == "UG"})
    size_kb = term_file.stat().st_size / 1024
    print(f"Imported term '{label}' ({term_id}) -> {term_file} ({size_kb:.1f} KB)")
    print(f"  Courses:  {len(selected_courses)} (Levels: {', '.join(levels)})")
    print(f"  Sections: {total_sections}")
    print(f"  Schools:  {len(schools)} | Subjects: {len(subjects)} | Instructors: {len(instructors)}")
    if pdf_records:
        print(f"  PDF match: {matched_count}/{ug_count} UG courses matched ({len(pdf_only)} PDF-only without sections)")
        if pdf_only:
            print(f"  PDF-only courses: {', '.join(pdf_only[:10])}")


if __name__ == "__main__":
    main()
