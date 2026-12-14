# CampusPulse 360 — All Features, AI Engines, Excel Sync, Academic Year & Test Examples Playbook

**Live Portal:** `https://campuspulse360.com` (`https://campuspulse360.com/login`)  
**API Endpoint:** `https://api.campuspulse360.com`  
**Role Playbook Companion:** [CampusPulse_Tenant_All_Roles_Step_By_Step_Guide.md](./CampusPulse_Tenant_All_Roles_Step_By_Step_Guide.md)  
**Architecture Companion:** [CampusPulse_User_Guide.md](./CampusPulse_User_Guide.md)

Use this handbook to operate **every global tool, AI engine, and module** inside CampusPulse 360, complete with **copy-paste test examples** you can run immediately against the pre-seeded **ALPHA** (`Alpha College of Engineering`) or **SIT** (`Sethu Engineering College`) tenants.

> **Evaluation Password for Seeded Multi-Role Accounts:** `pw`  
> Example logins: `hod@alpha.edu`, `mc@alpha.edu`, `bos@alpha.edu`, `faculty@alpha.edu`, `student@alpha.edu`, `hod@sit.edu`, `faculty@sit.edu`, `student@sit.edu`.

---

## Table of Contents
1. [Global Tools: Academic Year Switcher & Excel Sync Hub](#1-global-tools-academic-year-switcher--excel-sync-hub)
   - [1.1 Academic Year Switcher (How It Works + Test Example)](#11-academic-year-switcher-how-it-works--test-example)
   - [1.2 Global Excel Sync Hub Modal (`⚡ Excel Sync Hub`)](#12-global-excel-sync-hub-modal--excel-sync-hub)
   - [1.3 Admissions Dry-Run 3-Sheet Excel Importer (`/admissions`)](#13-admissions-dry-run-3-sheet-excel-importer-admissions)
2. [All AI & Algorithmic Automation Features (With Test Examples)](#2-all-ai--algorithmic-automation-features-with-test-examples)
   - [2.1 AI Outcome Generator & PO-PEO Alignment (`/outcomes`, `/regulations/[id]/outcomes`)](#21-ai-outcome-generator--po-peo-alignment-outcomes-regulationsidoutcomes)
   - [2.2 AI Course Outcomes (CO) Generator & Bloom Refiner (`/courses`)](#22-ai-course-outcomes-co-generator--bloom-refiner-courses)
   - [2.3 AI CO-PO / CO-PSO Mapping Suggester (`/courses/[id]/matrix`)](#23-ai-co-po--co-pso-mapping-suggester-coursesidmatrix)
   - [2.4 AI Question Paper Smart-Tagger (PDF / Text → CO & Bloom K1–K6) (`/assessments/[id]/paper`)](#24-ai-question-paper-smart-tagger-pdf--text--co--bloom-k1k6-assessmentsidpaper)
   - [2.5 AI Question Bank Generator (MCQ / Short / Case Study) (`/assessments/[id]/paper`)](#25-ai-question-bank-generator-mcq--short--case-study-assessmentsidpaper)
   - [2.6 Balanced Blueprint Question Paper Generator (`/examinations`)](#26-balanced-blueprint-question-paper-generator-examinations)
   - [2.7 Anti-Cheating Bipartite Seating Engine (`/examinations`)](#27-anti-cheating-bipartite-seating-engine-examinations)
   - [2.8 Clash-Free Automated Timetable Generator (`/timetable`)](#28-clash-free-automated-timetable-generator-timetable)
   - [2.9 AI Student Remediation & Heatmaps (`/remediation`)](#29-ai-student-remediation--heatmaps-remediation)
   - [2.10 AI CQI Root-Cause & Action Plan Generator (`/cqi`, `/regulations/[id]/cqi`)](#210-ai-cqi-root-cause--action-plan-generator-cqi-regulationsidcqi)
   - [2.11 AI Qualitative NAAC SSR Narrative Writer (`/cqi/ssr`)](#211-ai-qualitative-naac-ssr-narrative-writer-cqissr)
3. [All Modules Usage & Test Cases (Complete Coverage)](#3-all-modules-usage--test-cases-complete-coverage)
   - [3.1 Governance, Billing, Org, Users & Approvals](#31-governance-billing-org-users--approvals)
   - [3.2 Daily Academics (Admissions, SIS, Timetable, Attendance, LMS, Exams)](#32-daily-academics-admissions-sis-timetable-attendance-lms-exams)
   - [3.3 Assessments, Rubrics, Attainment Math, Surveys & Compliance](#33-assessments-rubrics-attainment-math-surveys--compliance)
   - [3.4 Campus ERP (Finance, Library, Catalog, Hostel, Transport, Welfare)](#34-campus-erp-finance-library-catalog-hostel-transport-welfare)
   - [3.5 HR & Payroll, Administration/DMS, Placements, Research & Alumni](#35-hr--payroll-administrationdms-placements-research--alumni)
4. [15-Minute End-to-End QA Walkthrough Sequence](#4-15-minute-end-to-end-qa-walkthrough-sequence)

---

## 1. Global Tools: Academic Year Switcher & Excel Sync Hub

### 1.1 Academic Year Switcher (How It Works + Test Example)
**Where it lives:** Top dark header bar (`📅 Academic Year:` pill dropdown).  
**Available options:**
* `2026-2027 (Active)` *(Default on login)*
* `2025-2026 (Past)`
* `2024-2025 (Archived)`
* `2027-2028 (Upcoming)`

**How it works internally:** Selecting a year saves `obe_academic_year` to `localStorage` and broadcasts a window `academic_year_changed` event so `/dashboard`, `/courses`, `/assessments`, `/attainment`, `/examinations`, `/finance`, `/placements`, and `/compliance` automatically refresh their data for that year.

#### ✅ Test Example — Academic Year Switcher
1. Log in as **`hod@sit.edu`** (password: `pw`).
2. Confirm top bar reads **`2026 - 2027 (Active)`** and open **`/examinations`** → **Scheduled Exam Sessions** tab (or **`/placements`** → Drives/Offers). You will see `2026-2027` sessions (`End Semester Theory Day 1`, `Day 2`, `CAT-II`).
3. Change top-bar dropdown to **`2025 - 2026 (Past)`**.
4. **Expected Result:** Pages listening to `academic_year_changed` immediately refresh (`2025-2026` shows past/empty records for clean year-over-year isolation). Switch back to **`2026 - 2027 (Active)`** and confirm all seeded `2026-2027` records reappear immediately.

---

### 1.2 Global Excel Sync Hub Modal (`⚡ Excel Sync Hub`)
**Where it lives:** Cyan **`⚡ Excel Sync Hub`** button in the top header bar (hidden for Student/Parent portals).  
**Supported Sync Modules inside the modal:**
1. **`🎓 Students Roster`** — Bulk upload student roll numbers, names, emails, and regulation bindings.
2. **`📚 Courses Catalog`** — Bulk upload courses with credits, part, and semester.
3. **`📝 Assessment Marks`** — Download pre-populated marksheet for a specific assessment (`Semester` filter → select Assessment) and upload question-level scores.
4. **`🎯 CO-PO Matrix`** — Filter courses by Semester (`All`, `Sem 1`–`Sem 6`) and download pre-formatted CO-PO Matrix `.xlsx` templates (`copo_matrix_course_<id>.xlsx`).

#### ✅ Test Example 1 — Bulk Student Roster Sync
1. Click **`⚡ Excel Sync Hub`** in the top bar → select **`Students Roster`**.
2. Click **`📥 Download Template`** (`students_template.xlsx`).
3. Open the downloaded `.xlsx` file and add 2 test rows (using a valid Regulation code from `/org`, e.g., for `ALPHA` or `SIT`):
   * Row 1: `Roll No`: `26SI091`, `Name`: `Lakshmi Narayanan`, `Email`: `26si091@sit.edu`, `Phone`: `+91 98400 11191`
   * Row 2: `Roll No`: `26SI092`, `Name`: `Praveen Kumar`, `Email`: `26si092@sit.edu`, `Phone`: `+91 98400 11192`
4. Drop the file into **2. Upload & Sync Spreadsheet** → click **`⚡ Execute Sync`**.
5. **Expected Result:** Green **`Sync Completed Successfully!`** box appears showing **`Created: 2`**, **`Updated: 0`**, **`Total: 2`**; open `/students` to verify both students appear.

#### ✅ Test Example 2 — Semester-Filtered Assessment Marks Sync
1. Open **`⚡ Excel Sync Hub`** → click **`Sem 3`** (or **`All`**) in **Filter by Semester**.
2. Select **`Assessment Marks`** → choose **`SIT301: CAT-1 (2026-Odd)`** (or **`CS101: CAT-1`** on Alpha) from the dropdown.
3. Click **`📥 Download Template`** (`marks_template_<id>.xlsx`).
4. Enter numeric question scores (`0` to `max_marks` per column, e.g., `Q1 = 8.5`, `Q2 = 16`) for listed students and save.
5. Upload the saved `.xlsx` and click **`⚡ Execute Sync`**.
6. **Expected Result:** Summary shows **`Created / Upserted`** count; opening `/assessments/<id>/marks` shows the imported marks populated live, and `/attainment` reflects the recalculated CO levels.

#### ✅ Test Example 3 — Courses Catalog & CO-PO Matrix Template Download
1. Switch to **`Courses Catalog`**, click **`📥 Download Template`**, add one new elective course row, upload, and click **`⚡ Execute Sync`**.
2. Switch to **`CO-PO Matrix`**, select Semester **`Sem 3`** and pick a course, then click **`📥 Download Template`** to export `copo_matrix_course_<id>.xlsx` for offline BoS review.

---

### 1.3 Admissions Dry-Run 3-Sheet Excel Importer (`/admissions`)
**Who uses it:** `IQAC`, `HOD`, Admissions Officer (`admissions.import.manage`).  
**How it works:** Downloads a 3-tab `.xlsx` workbook (`Student Admissions`, `Course Enrollments`, `Live Reference`), validates every row in a **Zero-Write Pre-Flight Dry Run**, flags red errors before writing anything, and commits only when valid.

#### ✅ Test Example — Dry-Run Validation Catch + Commit
1. Log in as **`hod@sit.edu`** → open **`Admissions & Enrolment`** (`/admissions`).
2. Click **`Download College Excel Template`**.
3. On **Sheet 1 (`Student Admissions`)**, add:
   * Valid row using exact Regulation code from Sheet 3 (`Live Reference`), Roll No `26SI099`, Name `Kavitha Rajan`.
   * Intentional bad row using fake regulation code `BAD-REG-999`, Roll No `26SI100`, Name `Bad Row`.
4. Upload into the Dropzone (Pre-Flight Dry Run).
5. **Expected Result:** Dry-run panel highlights `BAD-REG-999` in red without modifying the database. Fix `BAD-REG-999` to the valid code from Sheet 3, re-upload, and click **`Commit Admissions & Enrollments`** → `26SI099` and `26SI100` save cleanly into `/students`.

---

## 2. All AI & Algorithmic Automation Features (With Test Examples)

> **AI Provider Requirement:** LLM-powered assistants (Outcomes AI, CO Generator/Refiner, Mapping Suggester, Smart-Tagger, Question Bank Generator, AI Remediation, AI CQI Draft, AI NAAC SSR Narrative) use the backend's configured `LLMClient` (`GROQ_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`, or Azure OpenAI). Deterministic engines (Blueprint Exam Paper Generator, Anti-Cheating Seating, Auto-Timetable, Attainment Math) run locally with **zero external key required**.

### 2.1 AI Outcome Generator & PO-PEO Alignment (`/outcomes`, `/regulations/[id]/outcomes`)
* **How to use:** Select a Regulation → click **`AI Generate PEOs` / `POs` / `PSOs`** (optionally add stream/guidance text) → review drafted statements → save → click **`AI Map PO-PEO`** to suggest justifications linking POs to PEOs.
* **✅ Test Example:**
  * Regulation: `SIT-R2026-1` (`B.E. Computer Science & Engineering`)
  * Guidance: `"Focus on Cloud Native Systems, Applied AI, and Ethical Software Engineering"`
  * **Expected Result:** Generates structured PEO/PO/PSO draft items ready to accept into the regulation without overwriting existing items, and **`AI Map PO-PEO`** proposes weighted PO ↔ PEO rationales.

### 2.2 AI Course Outcomes (CO) Generator & Bloom Refiner (`/courses`)
* **How to use:** Select a Course with Syllabus text → click **`Generate COs`** (`POST /courses/{id}/cos/generate`) to draft 5–6 Bloom-tagged COs (`K2–K6`), or click **`Refine COs`** to rewrite weak "understand/know" statements into measurable action-verb COs.
* **✅ Test Example:**
  * Syllabus snippet: `"Unit 1: Asymptotic notation, trees, AVL, B-Trees. Unit 2: Graphs, Dijkstra, MST. Unit 3: Dynamic Programming."`
  * Click **`Generate COs`**, then click **`Refine COs`**.
  * **Expected Result:** Returns measurable outcomes like `"CO3: Analyze shortest-path and MST graph algorithms for weighted networks (Bloom K4)"`.

### 2.3 AI CO-PO / CO-PSO Mapping Suggester (`/courses/[id]/matrix`)
* **How to use:** Open any course's **CO-PO Matrix** (`/courses/[id]/matrix`) → ensure COs exist → click **`AI Suggest Mappings`** (`POST /courses/{id}/suggest-mappings`). Review suggested `1` (Low), `2` (Moderate), `3` (High) cells and apply.
* **✅ Test Example:** Open `SIT301` (`Data Structures & Algorithms`) → click **`AI Suggest Mappings`** → **Expected Result:** Suggests `Weight = 3` for `CO3 ↔ PO2 (Problem Analysis)` and `CO4 ↔ PO3 (Design & Development)`, with rationales.

### 2.4 AI Question Paper Smart-Tagger (PDF / Text → CO & Bloom K1–K6) (`/assessments/[id]/paper`)
* **How to use:** Open any Assessment → click **`Question Paper`** (`/assessments/[id]/paper`) → paste raw question text OR upload a `.pdf` exam paper → click **`AI Smart-Tag`** (`POST /courses/{id}/ai/smart-tag`).
* **✅ Test Example (Paste this text):**
  ```text
  Q1. Define time complexity and state Big-O notation. (2 Marks)
  Q2. Analyze Dijkstra's algorithm on a 6-node weighted graph and prove correctness. (10 Marks)
  Q3. Design an LRU cache using hash maps and doubly linked lists. (13 Marks)
  ```
* **Expected Result:** Extracts 3 structured questions with auto-detected marks (`2.0`, `10.0`, `13.0`), Bloom levels (`K1`, `K4`, `K6`), and mapped Course Outcomes (`CO1`, `CO3`, `CO4`).

### 2.5 AI Question Bank Generator (MCQ / Short / Case Study) (`/assessments/[id]/paper`)
* **How to use:** On `/assessments/[id]/paper`, open **AI Question Generator**, choose Target **CO**, **Bloom Level** (`K1–K6`), **Question Type** (`mcq`, `short`, `case_study`), and Topic → click **`Generate Questions`**.
* **✅ Test Example:**
  * CO: `CO3`, Bloom: `K4`, Type: `case_study`, Topic: `"Database Deadlock Recovery in Banking Transactions"`
  * **Expected Result:** Outputs a practical scenario, 2–3 follow-up sub-questions, suggested marks (`10.0`), model answers, and scoring criteria.

### 2.6 Balanced Blueprint Question Paper Generator (`/examinations`)
* **How to use:** Open **`/examinations`** → **Question Paper Generator** tab → pick Course (`SIT301` or `CS101`), Exam Session, Title, Duration (`180` mins), Max Marks (`100`) → click **`Generate Balanced Paper`**.
* **✅ Test Example:**
  * Course: `SIT301 - Data Structures & Algorithms`, Title: `"Model Exam - Sem 3"`, Duration: `180`, Max Marks: `100`
  * **Expected Result:** Instantly saves and renders a structured paper: **Part A** (`10 × 2 = 20 Marks`, `K1–K2`), **Part B** (`5 × 13 = 65 Marks` Either/Or, `K3–K4`), **Part C** (`1 × 15 = 15 Marks`, `K5–K6`), plus a printable PDF letterhead view and Bloom distribution badge.

### 2.7 Anti-Cheating Bipartite Seating Engine (`/examinations`)
* **How to use:** Open **`/examinations`** → **Anti-Cheating Seating** tab → choose an **Exam Session**, check **2 or more concurrent courses**, check target **Halls** (`LH-101`, `LH-102`) → click **`Run Anti-Cheating Seating Algorithm`** → click any Hall badge to view/print the **Door Seating Chart & Invigilator Signature Sheet**.
* **✅ Test Example:**
  * Session: `End Semester Theory Day 1`
  * Courses checked: `SIT301` + `SIT302` (or 2 concurrent `ALPHA` courses)
  * Halls checked: `LH-101`, `LH-102`
  * **Expected Result:** Bench-by-bench Left/Right layout places `SIT301` students beside `SIT302` students so **zero adjacent students share the same exam paper**, and displays candidate count + signature column ready to print.

### 2.8 Clash-Free Automated Timetable Generator (`/timetable`)
* **How to use:** Open **`/timetable`** → ensure **Bell Schedule** (`Seed Defaults`), **Rooms**, and **Sections** exist → open **Weekly Timetable Grid** → click **`🤖 Auto-Generate Timetable`**, specify hours/week + faculty + room per course → generate.
* **✅ Test Example:**
  * Section: `SIT-CSE-A`, Working Days: `MON–FRI`, Courses: `SIT301 (4 hrs, Dr. Senthil Kumar)`, `SIT302 (3 hrs, Prof. Karthik N.)`, Room: `LH-101`
  * **Expected Result:** Generates weekly schedule showing both **Course Code** and **Faculty Name**, guaranteeing zero double-booked teachers, rooms, or sections.

### 2.9 AI Student Remediation & Heatmaps (`/remediation`)
* **How to use:** Open **`/remediation`** → select Regulation & Course → inspect the **At-Risk Students Heatmap** (students below benchmark & weak Bloom levels `K1–K6`) → click **`Generate AI Remediation Plan`** → toggle **Teacher Action Plan** vs **Student Study Topics & Practice Questions**.
* **✅ Test Example:**
  * Log in as **`hod@sit.edu`** (or **`faculty@alpha.edu`**) → pick `SIT301` (which has seeded `CAT-1` marks including low-scoring students at `4.5/10` and `9/20`).
  * **Expected Result:** Heatmap highlights at-risk students with weak Bloom tags (`K2`, `K4`), and **`Generate AI Remediation Plan`** produces step-by-step teacher intervention tips + student practice drills.

### 2.10 AI CQI Root-Cause & Action Plan Generator (`/cqi`, `/regulations/[id]/cqi`)
* **How to use:** Open **`/cqi`** → select Regulation & Term (`2026-Odd`) → click **`Run AI CQI Analysis`** (available to `IQAC` and `HOD`) → inspect generated Diagnosis & Corrective Action drafts for any unmet CO/PO → click **`Approve`** or edit notes.
* **✅ Test Example:** Run CQI for Regulation `SIT-R2026-1`, Term `2026-Odd` → **Expected Result:** Identifies CO attainment below target (e.g., `58.5%` vs `70.0%`), drafts root-cause diagnosis and remedial action plan, and transitions status from `DRAFT` to `APPROVED` on click.

### 2.11 AI Qualitative NAAC SSR Narrative Writer (`/cqi/ssr`)
* **How to use:** Open **`/cqi/ssr`** → select Regulation → check Criterion (`criterion_2_6`) and Academic Years (`2025-2026`, `2026-2027`) → add optional Institutional Highlights → click **`Generate NAAC SSR Qualitative Narrative`** → click **`Copy Draft`**.
* **✅ Test Example:**
  * Regulation: `SIT-R2026-1`, Criteria: `criterion_2_6`, Years: `2026-2027`
  * Guidance: `"Highlight 100% CO-tagged CAT assessments and remedial coding bootcamps."`
  * **Expected Result:** Produces formatted markdown Criterion 2.6 narrative referencing real seeded courses, Bloom breakdown, and CQI interventions.

---

## 3. All Modules Usage & Test Cases (Complete Coverage)

### 3.1 Governance, Billing, Org, Users & Approvals

| Module / Route | Step-by-Step Usage | Test Case Example (Input → Expected Result) |
|---|---|---|
| **Dashboard & Billing** (`/dashboard`) | View KPIs, Setup Checklist (`Departments → CQI`), and **SaaS Subscription & Billing** card (IQAC only: upgrade plan, view Paid/Unpaid invoices). | Log in as `iqac@...` → open **Plans & Invoices** banner → verify student/dept usage vs plan cap and invoice status badge (`PAID` / `UNPAID`). |
| **Institution & Org** (`/org`) | Set **Logo/Color**, **Vision & Mission**, switch **`🏫 Mode:`** (`School` / `Arts` / `Engineering` / `University`), add Departments (`M1–M3`), Programs, Regulations. | Switch Mode preview or add Dept `AI & Data Science` (`AIDS`) + Program `B.Tech AI & DS` (`4 yrs`) → verify `AIDS` appears in `/outcomes` and `/courses`. |
| **Outcomes Framework** (`/outcomes`) | Select Regulation → add PEOs + Mission matrix (`1–3` + rationale) → click **`Load NBA Standard 12 POs`** → add PSOs. | Select `SIT-R2026-1` → inspect `PO1–PO6`, set `PEO1 ↔ M1 = 3`, save → verify matrix persists on page reload. |
| **Courses & Course File** (`/courses`, `/courses/[id]/matrix`, `/courses/[id]/course-file`) | Create Course → add `CO1–CO5` (`K1–K6`) → map CO-PO/PSO (`1–3`) → check Course File checklist & download **Course File `.zip`**. | Open `SIT301` → `/courses/[id]/course-file` → verify Syllabus, COs, Matrix, Assessments & Lecture Logs show green readiness → download `.zip`. |
| **Pending Approvals** (`/workflows/pending`) | Filter pending submissions → inspect `WorkflowAuditTrail` → **`Approve`** (`HOD` → `BoS`) or **`Request Changes`**. | Submit a Course edit as `faculty@sit.edu` → log in as `hod@sit.edu` → open `/workflows/pending` → click **`Approve`** → status advances to `hod_approved`. |
| **Faculty Directory** (`/faculty`) | Search/filter teaching faculty alone by Department, Qualification (`Ph.D.`, `NET/SET`), or Role. | Log in as `hod@alpha.edu` → open `/faculty` → filter by `Ph.D.` → confirms only teaching staff appear (no Student/Parent accounts). |
| **Users & RBAC** (`/users`) | Click **`Seed Recommended Roles`**, create **`+ Custom Role`**, create user accounts, bind `linked_student_id` for Student/Parent portals. | Create custom role `EXAM_OBSERVER` with `examinations.view` + `lms.view` → assign to a test user → verify sidebar only displays LMS & Examinations. |

---

### 3.2 Daily Academics (Admissions, SIS, Timetable, Attendance, LMS, Exams)

| Module / Route | Step-by-Step Usage | Test Case Example (Input → Expected Result) |
|---|---|---|
| **Admissions** (`/admissions`) | Track admission inquiries/quotas or use **Dry-Run 3-Sheet Excel Importer** to admit & enroll cohorts atomically. | Download template → add valid `26SI099` row → verify 0 errors in Dry-Run preview → commit into SIS. |
| **Students & 360° Vault** (`/students`, `/students/[id]`) | Search students → open `/students/[id]` to inspect Attendance %, Fee Balance, Hostel/Bus badge, Enrollments, and verify Document Vault uploads. | Log in as `student@sit.edu` → `/students/<id>` opens automatically → upload a `Bonafide.pdf` (`<5 MB`) → log in as `hod@sit.edu` → verify & approve document. |
| **Timetable & CBCS** (`/timetable`) | Seed Bell Schedule + Rooms → add Sections → **Auto-Generate Timetable** or toggle **My Schedule**; Students use **CBCS Elective Reg** tab. | Pick `SIT-CSE-A` → click **`Print Schedule`** / toggle **`My Schedule`** as `faculty@sit.edu` → confirms faculty names & rooms display on each slot. |
| **Daily Attendance** (`/attendance`) | Pick Course, Date, Hour Slot → toggle `P / A / L / OD` across students → **Save Attendance Session** → monitor `<75%` alerts. | Pick `SIT301`, Today's Date, `Hour 2` → mark `26SI003` as `ABSENT`, rest `PRESENT` → save → verify updated cumulative % & shortage alert list. |
| **LMS & Lesson Plans** (`/lms`) | Select Course → **Log Lecture Delivery** (Date, Unit, Topic, Duration, Pedagogy, CO) & upload **Course Materials** (Notes/Slides/Assignments). Students get read-only view scoped to enrolled courses. | As `faculty@sit.edu`: log Unit 5 Lecture (`FLIPPED_CLASSROOM`, `CO4`, `60 min`). Switch to `student@sit.edu`: confirm Unit 5 appears read-only with no Add/Delete buttons and only enrolled courses (`2`) show. |
| **Examinations & Seating** (`/examinations`) | Tabs: **1. Blueprint Papers** (saved pills + generate), **2. Anti-Cheating Seating** (saved session door charts + run algorithm), **3. Exam Halls**, **4. Timetable Sessions**. | Open as `student@sit.edu`: confirm saved Blueprints, Sessions, and Hall Door Charts render read-only, while Generate/Add Hall/Add Session buttons stay hidden. |

---

### 3.3 Assessments, Rubrics, Attainment Math, Surveys & Compliance

| Module / Route | Step-by-Step Usage | Test Case Example (Input → Expected Result) |
|---|---|---|
| **Assessments & Marks** (`/assessments`, `/assessments/[id]/paper`, `/marks`) | Create Assessment (`CAT-1` / `CAT-2` / `END_SEM`) → add CO/Bloom-tagged Questions → enter student marks on grid (or Excel Sync). | Create `CAT-2` (`2026-Odd`) for `SIT301` → add `Q1 (10M, CO3, K3)` & `Q2 (15M, CO4, K4)` → score `26SI001` (`9` and `13`) → save grid. |
| **Rubrics** (`/rubrics`, `/assessments/[id]/rubric`) | Create reusable 4-level criterion rubric (`Exemplary → Developing`) → attach to Lab/Project assessment → score students interactively. | Open seeded **`Engineering Lab & Viva Rubric`** → inspect 3 criteria (`10 + 10 + 5 = 25 Marks`) → score a sample student on `/assessments/[id]/rubric`. |
| **CO-PO Attainment** (`/attainment`, `/attainment/trends`) | Pick Course/Regulation & Term → inspect Direct CO bars (`0–3`), Bloom breakdown, PO/PSO matrix & PEO rollups; open **Configure Formulas** (`band` vs `average`, `weighted_avg` vs `nba_scaled`, `80:20` direct/indirect). | Select `SIT301` (`2026-Odd`) → open **Configure Formulas** → toggle `average` vs `band` and observe live CO level recalculation; visit `/attainment/trends` for YoY comparison. |
| **Indirect Surveys** (`/surveys`, `/surveys/[id]/fill`) | Create Course Exit / Program Exit / Alumni / Employer survey mapped to COs/POs → share `/surveys/<id>/fill` link → collect 1–5 Likert ratings. | Create `"2026 Course Exit Survey - SIT301"` → open `/surveys/<id>/fill` in an incognito tab → submit 5-star ratings → verify Indirect PO attainment updates. |
| **Compliance & Exports** (`/compliance`) | Check **NBA SAR Readiness %** and **NAAC SSR Readiness %** gauges → click **`Download NBA SAR (.xlsx)`** or **`Download NAAC SSR (.xlsx)`**. | Log in as `hod@sit.edu` → open `/compliance` → click **`Download Official NAAC SSR (.xlsx)`** → verify multi-tab workbook downloads cleanly. |

---

### 3.4 Campus ERP (Finance, Library, Catalog, Hostel, Transport, Welfare)

| Module / Route | Step-by-Step Usage | Test Case Example (Input → Expected Result) |
|---|---|---|
| **Fees & Finance** (`/finance`) | Define Program Fee Structure & Heads → search Student Ledger by Roll No → record `UPI / Card / Cash` Payment → print QR Receipt. | Log in as `iqac@` or `finance@alpha.edu` → filter `PARTIAL` / `UNPAID` ledgers → record `₹10,000` (`UPI`, ref `UPI-TEST-901`) → ledger balance reduces by `₹10,000` and receipt prints. |
| **Library Circulation** (`/library`) | Set Policy (`max books`, `loan days`, `₹/day fine`) → Issue Book by Accession Barcode → Return / Renew / Mark Fine Paid. | Look up an `AVAILABLE` barcode from `/library/catalog` → Issue to `26SI001` → verify active loan count increments and seeded `25-day` overdue loan displays accrued fine (`₹22+`). |
| **Book Catalog & E-Library** (`/library/catalog`) | Browse OPAC by Title/ISBN/Author/Barcode → Add Title + initial copies (auto-generates barcodes) → open E-Resource URLs → Reserve unavailable books. | Add `"Clean Architecture"` (`ISBN 978-0134494166`, `TEXTBOOK`, `2 copies`) → confirm 2 new `ACC-...` shelf barcodes appear; test **`Open E-Resource`** on seeded O'Reilly ML e-book. |
| **Hostel Management** (`/hostel`) | Manage Blocks & Rooms → Allocate/Vacate Beds with Mess Plan → Students request Gatepass → Warden approves/rejects & marks Returned. | As `student@sit.edu`: check allotted Room/Mess Plan on `/hostel` → request **`Weekend Gatepass`** (`Chennai`, tomorrow → +2 days) → switch to `iqac@` → click **`Approve`**, then **`Mark Returned`**. |
| **Transport & Bus Routes** (`/transport`) | Manage Vehicles (30-day Insurance/FC expiry alerts) → configure Routes & Ordered Stops → Assign Student Bus Pass (`+ Authorized Guardian`). | Open `/transport` → verify `BUS-02` displays **15-day Insurance expiry compliance alert** and `RT-01/02/03` stops show pickup/drop timings. |
| **Welfare & Grievances** (`/welfare`) | Bulk-pair `1:20` Mentors → log Mentoring/PTM sessions → Students submit (or Anonymous) Grievances → Committee posts Internal Notes & resolves within SLA. | As `student@sit.edu`: submit Anonymous Grievance `"Library AC cooling issue"` (`GENERAL`) → switch to `hod@sit.edu` → confirm reporter shows **`Anonymous Reporter`**, post an internal committee note, and mark **`RESOLVED`**. |

---

### 3.5 HR & Payroll, Administration/DMS, Placements, Research & Alumni

| Module / Route | Step-by-Step Usage | Test Case Example (Input → Expected Result) |
|---|---|---|
| **HR, Leave & Payroll** (`/hr`) | Staff Directory (`Sync Staff`) → Leave Policies & Approvals → Salary Templates (`Basic/DA/HRA/AGP/PF`) → **Execute Monthly Payroll Draft** → Finalize & Export `.xlsx` / PDF Payslip. | As `faculty@sit.edu`: open **My Leave & Payslips** → apply `1 day CL` and download November 2026 **Payslip PDF**. As `hod@sit.edu`: approve the pending leave request. |
| **Administration & DMS** (`/administration`) | Log Assets & AMC maintenance (`60-day` alerts) → Vendors & 3-step PR → PO workflow → upload Affiliation/NOC DMS PDFs & MoUs. | Open `/administration` → advance a `DRAFT/SUBMITTED` Purchase Requisition or log `Preventive Maintenance` on `IT-001` server → check MoU 60-day renewal badge. |
| **Placements** (`/placements`) | Add Companies → schedule Drives (`Min CGPA`, `CTC`) → log Job/Internship Offers & `GATE/Startup` progressions → inspect NBA Criterion 4 analytics. | Log in as `hod@sit.edu` (or `placement@alpha.edu`) → add `"NVIDIA Campus Drive"` (`16.5 LPA`) → record `PLACEMENT` offer for `26SI002` → average/highest CTC KPI updates live. |
| **Alumni & Outreach** (`/alumni`) | Click **`Migrate Graduated Cohort`** → schedule Reunions/Webinars + RSVPs → log Endowments → export **`NAAC 5.4 (.xlsx)`**. | Open `/alumni` → click **`GOING` RSVP** on `Annual Homecoming & Tech Conclave 2026` → download **`NAAC 5.4 (.xlsx)`**. |
| **Research & Ph.D. Scholars** (`/research`) | Log SCI/SCOPUS Publications + **`✓ Verify`** (auto-updates H-Index) → track Patents, Funded Grants & Ph.D. Milestones → export **`NAAC Criterion 3 (.xlsx)`**. | Log a `SCOPUS` paper with `12` citations as `faculty@sit.edu` → verify it as `hod@sit.edu` → check live H-index & download **`NAAC Criterion 3 (.xlsx)`**. |

---

## 4. 15-Minute End-to-End QA Walkthrough Sequence

If you want to verify **every core flow in one sitting** on `https://campuspulse360.com`:

1. **Min 0–3 (`hod@sit.edu`, password `pw`):** Verify **Dashboard** KPIs, switch **Academic Year** (`2026-2027` → `2025-2026` → `2026-2027`), inspect **`/faculty`**, approve a workflow item in **`/workflows/pending`**, and check **`/attainment`** + **`/cqi`**.
2. **Min 3–6 (`faculty@sit.edu`, password `pw`):** Open **`/timetable`** (`My Schedule`), log a Unit lecture in **`/lms`**, mark today's roll call in **`/attendance`**, generate a balanced paper in **`/examinations`**, and open **`⚡ Excel Sync Hub`** to download a Semester marks template.
3. **Min 6–9 (`hod@alpha.edu` or specialist logins on Alpha):** Inspect **Anti-Cheating Door Seating Charts** on **`/examinations`**, issue/return a book across **`/library/catalog` → `/library`**, inspect **`/hostel`** & **`/transport`**, and check **`/placements`**, **`/research`**, **`/hr`**.
4. **Min 9–12 (`student@sit.edu`, password `pw`):** Confirm landing on **Student 360° Profile** (`/students/<id>`), browse enrolled courses read-only on **`/lms`**, check Exam Sessions & Hall Door Charts read-only on **`/examinations`**, request a Gatepass on **`/hostel`**, inspect Bus Stop on **`/transport`**, and submit a ticket on **`/welfare`**.
5. **Min 12–15 (`hod@sit.edu`):** Open **`/compliance`** and **`/cqi/ssr`** to verify live NAAC/NBA readiness scores, download `.xlsx` exports, and generate an AI NAAC SSR narrative draft.
