# CampusPulse 360 — Detailed All-in-One College Tenant User Guide (Step-by-Step Click Manual & Test Playbook)

**Live Website:** `https://campuspulse360.com` (`https://campuspulse360.com/login` • `https://campuspulse360.com/signup`)  
**API Endpoint:** `https://api.campuspulse360.com`  
**Standards Supported:** NBA Tier I/II SAR • NAAC SSR • NIRF • AISHE • Washington Accord • Autonomous / University / K-12 Regulations  

---

## Table of Contents
1. [What Is CampusPulse 360 & Why Institutions Need It](#1-what-is-campuspulse-360--why-institutions-need-it)
2. [How CampusPulse Works (Architecture, Flow & Glossary)](#2-how-campuspulse-works-architecture-flow--glossary)
3. [Getting Started as a College Tenant (`/signup`, `/login`, `/dashboard`)](#3-getting-started-as-a-college-tenant-signup-login-dashboard)
4. [Global Tools: Navigation, Academic Year Switcher & Excel Sync Hub](#4-global-tools-navigation-academic-year-switcher--excel-sync-hub)
5. [All 16 Tenant Roles: Access Matrix & Daily Role Playbooks](#5-all-16-tenant-roles-access-matrix--daily-role-playbooks)
6. [All 11 AI & Algorithmic Engines (Click-by-Click + Test Examples)](#6-all-11-ai--algorithmic-engines-click-by-click--test-examples)
7. [Complete Click-by-Click Manual for Every Module & Tab](#7-complete-click-by-click-manual-for-every-module--tab)
   - [7.1 Dashboard, Health Checklist & SaaS Billing (`/dashboard`)](#71-dashboard-health-checklist--saas-billing-dashboard)
   - [7.2 Vision, Org Structure, Branding & Institution Mode (`/org`)](#72-vision-org-structure-branding--institution-mode-org)
   - [7.3 Outcomes Framework: PEO, PO, PSO & Mission Matrix (`/outcomes`, `/regulations/[id]/outcomes`)](#73-outcomes-framework-peo-po-pso--mission-matrix-outcomes-regulationsidoutcomes)
   - [7.4 Faculty Directory (`/faculty`) & Users / Custom RBAC (`/users`)](#74-faculty-directory-faculty--users--custom-rbac-users)
   - [7.5 Admissions & 3-Sheet Dry-Run Importer (`/admissions`)](#75-admissions--3-sheet-dry-run-importer-admissions)
   - [7.6 Students Roster, Logins & 360° Document Vault (`/students`, `/students/[id]`)](#76-students-roster-logins--360-document-vault-students-studentsid)
   - [7.7 Courses, Bloom COs, Matrix & Course File ZIP (`/courses`, `/courses/[id]/matrix`, `/courses/[id]/course-file`)](#77-courses-bloom-cos-matrix--course-file-zip-courses-coursesidmatrix-coursesidcourse-file)
   - [7.8 Pending Approvals — 4-Eye Maker-Checker Queue (`/workflows/pending`)](#78-pending-approvals--4-eye-maker-checker-queue-workflowspending)
   - [7.9 Timetable, Bell Schedule, Auto-Generator & CBCS Electives (`/timetable`)](#79-timetable-bell-schedule-auto-generator--cbcs-electives-timetable)
   - [7.10 Daily Attendance, Biometric Sync & `<75%` Alerts (`/attendance`)](#710-daily-attendance-biometric-sync--75-alerts-attendance)
   - [7.11 LMS, Lesson Plans, Progress & Course Materials (`/lms`)](#711-lms-lesson-plans-progress--course-materials-lms)
   - [7.12 Examinations, Blueprint Papers & Anti-Cheating Seating (`/examinations`)](#712-examinations-blueprint-papers--anti-cheating-seating-examinations)
   - [7.13 Assessments, Question Paper Tagging & Marks Grid (`/assessments`, `/assessments/[id]/paper`, `/marks`)](#713-assessments-question-paper-tagging--marks-grid-assessments-assessmentsidpaper-marks)
   - [7.14 Rubrics Templates & Practical Scoring (`/rubrics`, `/assessments/[id]/rubric`)](#714-rubrics-templates--practical-scoring-rubrics-assessmentsidrubric)
   - [7.15 CO-PO Attainment Math Engine & YoY Trends (`/attainment`, `/attainment/trends`, `/courses/[id]/attainment`)](#715-co-po-attainment-math-engine--yoy-trends-attainment-attainmenttrends-coursesidattainment)
   - [7.16 Indirect Stakeholder Surveys (`/surveys`, `/surveys/[id]/fill`)](#716-indirect-stakeholder-surveys-surveys-surveysidfill)
   - [7.17 AI Student Remediation & Cross-Semester Progress (`/remediation`)](#717-ai-student-remediation--cross-semester-progress-remediation)
   - [7.18 CQI Action Center & BoS Curriculum Revision Log (`/cqi`, `/cqi/bos`, `/regulations/[id]/cqi`)](#718-cqi-action-center--bos-curriculum-revision-log-cqi-cqibos-regulationsidcqi)
   - [7.19 Accreditation Compliance Hub (`/compliance`) & AI SSR Writer (`/cqi/ssr`)](#719-accreditation-compliance-hub-compliance--ai-ssr-writer-cqissr)
   - [7.20 Fees & Campus Finance (`/finance`)](#720-fees--campus-finance-finance)
   - [7.21 Library Circulation (`/library`) & Book Catalog / E-Library (`/library/catalog`)](#721-library-circulation-library--book-catalog--e-library-librarycatalog)
   - [7.22 Hostel Management (`/hostel`), Transport Fleet (`/transport`) & Combined View (`/campus-services`)](#722-hostel-management-hostel-transport-fleet-transport--combined-view-campus-services)
   - [7.23 Welfare, Mentoring & Statutory Grievances (`/welfare`)](#723-welfare-mentoring--statutory-grievances-welfare)
   - [7.24 HR, Staff Profiles, Leave Ledger & Monthly Payroll (`/hr`)](#724-hr-staff-profiles-leave-ledger--monthly-payroll-hr)
   - [7.25 Administration: Fixed Assets, Vendors, PR/PO, DMS & MoUs (`/administration`)](#725-administration-fixed-assets-vendors-prpo-dms--mous-administration)
   - [7.26 Placements & Career Progression (`/placements`)](#726-placements--career-progression-placements)
   - [7.27 Alumni Network, Events, Contributions & NAAC 5.4 (`/alumni`)](#727-alumni-network-events-contributions--naac-54-alumni)
   - [7.28 Research, Publications, Patents, Grants & Ph.D. Scholars (`/research`)](#728-research-publications-patents-grants--phd-scholars-research)
8. [15-Minute End-to-End QA Walkthrough & Seeded Test Credentials](#8-15-minute-end-to-end-qa-walkthrough--seeded-test-credentials)
9. [Accreditation Checklist & Super Admin Appendix (`/colleges`)](#9-accreditation-checklist--super-admin-appendix-colleges)

---

## 1. What Is CampusPulse 360 & Why Institutions Need It

### The Problem Institutions Face
Colleges and schools commonly run on disconnected spreadsheets and legacy desktop software: attendance in one sheet, fee receipts in accounting tools, exam marks on faculty laptops, library books in another tool, and NBA/NAAC accreditation proof compiled manually under panic weeks before peer team visits. That causes duplicate data entry, non-auditable Outcome-Based Education (OBE) math, and broken links between Vision/Mission → PEOs → POs → COs → Exam Questions → Marks → CQI Actions → Placements.

### The CampusPulse Solution (Two Unified Engines in One Platform)
1. **Deterministic OBE & Accreditation Engine:** Connects Vision/Mission → PEOs → POs/PSOs → Bloom-tagged Course Outcomes (`CO1–CO6`) → Question Marks → Mathematical CO/PO/PEO Attainment (`0–3`) → AI Remediation & Closed-Loop CQI → **NBA SAR `.xlsx`**, **NAAC SSR `.xlsx`**, and **Course File `.zip`**.
2. **Modular Campus ERP Suite:** Integrates Admissions, Clash-Free Timetabling, Attendance, LMS Lesson Plans, Examinations & Anti-Cheating Seating, Fees & Finance, Library Circulation & E-Library, Hostel & Gatepasses, Bus Transport, Mentoring & Grievances, Research & Ph.D. Tracking, HR & Monthly Payroll, Assets/Vendors/POs/DMS, Placements, and Alumni Outreach under one institution login.

---

## 2. How CampusPulse Works (Architecture, Flow & Glossary)

### 2.1 Core Architecture
* **Multi-Tenant Isolation (`college_id`):** Every institution gets a completely isolated partition—zero cross-college data leakage.
* **Universal Institution Engine (`/org`):** Adapts labels (*Departments/Wings*, *Courses/Subjects*, *Faculty/Teachers*) and module visibility for **Engineering / Technical**, **Arts & Science**, **University**, or **K-12 School**.
* **Hybrid RBAC (`/users`):** Combines built-in roles (`IQAC`, `HOD`, `MODULE_COORDINATOR`, `BOS`, `FACULTY`) with unlimited custom roles (`Chief Librarian`, `Finance Officer`, `Hostel Warden`, `Transport In-Charge`, `HR Manager`, `Estate Officer`, `Placement Officer`, `Student Portal`, `Parent Portal`).
* **Same-Origin Proxy Auth:** Browser requests pass through `/api-proxy/...` on `campuspulse360.com` to `api.campuspulse360.com` using signed `HttpOnly` cookies + Bearer fallback.

### 2.2 End-to-End Flow Roadmap

```mermaid
flowchart TD
    subgraph P0["PHASE 0: TENANT PROVISIONING & SETUP"]
        A0["Signup (/signup) or Login (/login)"]
        A1["Configure Logo, Mode, Vision/Mission & Depts (/org)"]
        A2["Seed Recommended Roles & Create Logins (/users)"]
        A0 --> A1 --> A2
    end
    subgraph P1["PHASE 1: OUTCOMES & CURRICULUM"]
        B1["Define PEOs, 12 POs / 8 POs, PSOs & Mission Matrix (/outcomes)"]
        B2["Create Courses, Bloom COs & CO-PO/PSO Matrix (/courses)"]
        B3["4-Eye Maker-Checker Approvals (/workflows/pending)"]
        A1 --> B1 --> B2 --> B3
    end
    subgraph P2["PHASE 2: COHORT ONBOARDING & SCHEDULING"]
        C1["Dry-Run 3-Sheet Excel Import (/admissions) or Excel Sync Hub"]
        C2["360° Student Dossiers & Docs Vault (/students, /students/id)"]
        C3["Bell Schedule, Auto-Timetable & CBCS Reg (/timetable)"]
        B1 --> C1 --> C2
        B2 & C1 --> C3
    end
    subgraph P3["PHASE 3: DAILY ACADEMICS & CAMPUS ERP"]
        D1["LMS Lecture Logs & Materials (/lms)"]
        D2["Daily Attendance & <75% Alerts (/attendance)"]
        D3["Finance (/finance) • Library (/library, /library/catalog) • Hostel (/hostel) • Transport (/transport) • Welfare, HR, Admin"]
        C3 --> D1 & D2
        C1 --> D3
    end
    subgraph P4["PHASE 4: EXAMS, EVALUATIONS & ATTAINMENT"]
        E1["Blueprint Papers & Anti-Cheating Seating (/examinations)"]
        E2["Assessments, Question Marks (/assessments) & Rubrics (/rubrics)"]
        E3["Direct Attainment (/attainment) + Indirect Surveys (/surveys)"]
        E4["AI Remediation (/remediation) & CQI / BoS Log (/cqi, /cqi/bos)"]
        D1 & D2 --> E1 --> E2 --> E3 --> E4
    end
    subgraph P5["PHASE 5: OUTCOMES, RESEARCH & ACCREDITATION EXPORTS"]
        F1["Placements (/placements) • Alumni (/alumni) • Research (/research)"]
        F2["Course File ZIP & NBA SAR / NAAC SSR .xlsx (/compliance)"]
        F3["AI NAAC SSR Qualitative Writer (/cqi/ssr)"]
        E4 & F1 --> F2 --> F3
    end
```

---

## 3. Getting Started as a College Tenant (`/signup`, `/login`, `/dashboard`)

### Step-by-Step: Creating a New Institution (`/signup`)
1. Go to `https://campuspulse360.com/signup`.
2. Fill **Institution / College Name** (e.g., `Loyola College of Arts & Science`), short **Code** (`LCAS`), **Institution Type**, **Plan** (`Starter` / `Growth` / `Enterprise`), **IQAC Email** (`iqac@lcas.edu`), and **Password**.
3. Click Submit → your tenant is created and you are automatically logged into **`/dashboard`**.

### Step-by-Step: Signing In (`/login`)
1. Go to `https://campuspulse360.com/login`.
2. Enter **Email** (`user@alpha.edu` or `hod@sit.edu`) and **Password** (`pw` for seeded test accounts), OR click one of the **Demo Quick-Login** cards on the right/bottom panel.
3. Click **`Sign In to Portal`**.
   * **Staff / Admins** land on **`/dashboard`**.
   * **Students / Parents** land directly on **`/students/<your_student_id>`** (`360° Profile`).

---

## 4. Global Tools: Navigation, Academic Year Switcher & Excel Sync Hub

### 4.1 Sidebar, Quick Find & Collapse
* **Quick Find Search (`🔍 Quick find module...`):** Type any keyword (`hostel`, `bus`, `marks`, `cqi`, `payslip`, `catalog`, `seating`) to filter and auto-expand matching sidebar categories.
* **6 Collapsible Groups:**
  1. `Academics & Timetable`: Admissions, Timetable & Course Reg, Attendance & Alerts, LMS & Lesson Plans, Examinations & Seating
  2. `Campus & Finance`: Fees & Finance, Library Circulation, Book Catalog & E-Library, Hostel Management, Transport & Bus Routes, Welfare & Grievances
  3. `Structure & Users`: Vision & Org Structure, Outcomes (PEO/PO/PSO), Courses & Matrix, Pending Approvals, Students, Faculty Directory, Faculty Roles & Access
  4. `Exams, Marks & OBE`: Assessments & Marks, Rubrics Templates, CO-PO Attainment, PO/PEO/YoY Trends, Indirect Surveys, AI Student Remediation
  5. `Quality, NAAC & Research`: CQI Action Center, BoS Curriculum Log, NAAC SSR Narrative, Accreditation & Compliance, Research & PG Supervision
  6. `HR, Admin & Alumni`: HR Leave & Payroll, Administration & DMS, Placements & Career, Alumni & Outreach
* **Collapse Arrow (`◀ / ▶`):** Collapses sidebar to icon-only mode for wide tables/matrices.

### 4.2 Academic Year Switcher (Header Bar)
* **Where:** Top dark header bar → **`📅 Academic Year:`** pill dropdown.
* **Options:** `2026-2027 (Active)`, `2025-2026 (Past)`, `2024-2025 (Archived)`, `2027-2028 (Upcoming)`.
* **How It Works:** Stores `obe_academic_year` in `localStorage` and broadcasts `"academic_year_changed"` so `/dashboard`, `/courses`, `/assessments`, `/attainment`, `/examinations`, `/finance`, `/placements`, and `/compliance` reload scoped to that academic year.
* **✅ Test Example:**
  1. Log in as `hod@sit.edu` → confirm header displays **`2026 - 2027 (Active)`**.
  2. Open **`Examinations & Seating`** (`/examinations`) → click **Sessions** tab → verify 3 sessions (`2026-2027`) appear.
  3. Switch the header dropdown to **`2025 - 2026 (Past)`** → pages refresh automatically showing `2025-2026` scope (empty for new `2026` sessions).
  4. Switch back to **`2026 - 2027 (Active)`** → all `2026-2027` sessions reappear.

### 4.3 Global Excel Sync Hub (`⚡ Excel Sync Hub` Modal)
* **Where:** Cyan **`⚡ Excel Sync Hub`** button in top dark header bar (visible to staff; hidden on Student/Parent portals).
* **Click-by-Click Inside the Modal:**
  1. **Filter by Semester (Top Bar):** Click **`All`**, **`Sem 1`**, **`Sem 2`**, **`Sem 3`**, **`Sem 4`**, **`Sem 5`**, or **`Sem 6`** to filter assessment and course dropdowns.
  2. **Select Sync Module (4 Cards):**
     * **`🎓 Students Roster`:** Download `students_template.xlsx` → fill students → upload & click **`⚡ Execute Sync`**.
     * **`📚 Courses Catalog`:** Download `courses_template.xlsx` → fill courses → upload & click **`⚡ Execute Sync`**.
     * **`📝 Assessment Marks`:** Choose Semester → select Target Assessment from dropdown (e.g., `SIT301: CAT-1 (2026-Odd)`) → click **`📥 Download Template`** (`marks_template_<id>.xlsx`) → fill student question marks → drop `.xlsx` into **`2. Upload & Sync Spreadsheet`** → click **`⚡ Execute Sync`**.
     * **`🎯 CO-PO Matrix`:** Choose Semester → select Course → click **`📥 Download Template`** to export `copo_matrix_course_<id>.xlsx`.
  3. **Inspect Sync Summary:** Green **`Sync Completed Successfully!`** panel displays exact **`Created`**, **`Updated`**, **`Total`** counters plus any **`Row Warnings`**.
* **✅ Test Example (Students + Marks):**
  * **Students:** Open Excel Sync Hub → **`Students Roster`** → **`📥 Download Template`** → add `Roll No: 26SI091`, `Name: Lakshmi Narayanan`, valid Regulation code from `/org` → upload → **`⚡ Execute Sync`** → confirms `Created: 1`.
  * **Marks:** Switch to **`Sem 3`** → **`Assessment Marks`** → choose `SIT301: CAT-1` → **`📥 Download Template`** → fill `Q1 = 8`, `Q2 = 17` for `26SI001` → upload → **`⚡ Execute Sync`** → open `/assessments/<id>/marks` to confirm values updated.

---

## 5. All 16 Tenant Roles: Access Matrix & Daily Role Playbooks

### 5.1 Complete Role Access Matrix

| Role | Primary Ownership | Accessible Areas & Special Rules |
|---|---|---|
| **IQAC Admin / Principal** | Full institution, billing & compliance | Wildcard (`*`) access across **all modules** + SaaS Plan/Invoice controls on `/dashboard` |
| **HOD** | Department curriculum, timetable, CQI & staff leaves | `/org`, `/outcomes`, `/courses`, `/workflows/pending` (HOD approve), `/students`, `/faculty`, `/admissions`, `/timetable`, `/attendance`, `/lms`, `/examinations`, `/assessments`, `/rubrics`, `/attainment`, `/cqi`, `/compliance`, `/research`, `/placements`, `/alumni`, `/welfare`, `/hr` (leave approve), `/administration` (DMS) |
| **Module Coordinator** | Subject-group curriculum, LMS, exams & OBE | `/org`, `/outcomes`, `/courses`, `/workflows/pending`, `/students`, `/faculty`, `/timetable`, `/lms` (RW), `/examinations` (RW), `/assessments`, `/rubrics`, `/attainment`, `/cqi`, `/compliance` |
| **BoS Member** | Board of Studies approvals & syllabus logs | `/org`, `/outcomes`, `/courses`, `/workflows/pending` (BoS approve), `/faculty`, `/lms` (RW), `/examinations` (RW), `/assessments`, `/rubrics`, `/attainment`, `/cqi`, `/cqi/bos`, `/compliance`, `/research` |
| **Faculty / Class Teacher** | Classroom delivery, attendance, marks, mentoring, research | `/dashboard`, `/faculty`, `/timetable`, `/attendance`, `/lms` (RW), `/examinations` (Generate Papers + View Charts), `/courses`, `/assessments`, `/rubrics`, `/attainment`, `/surveys`, `/remediation`, `/cqi`, `/library` (Browse), `/welfare`, `/research`, `/hr` (own leave/payslips). *Class Teacher* adds student profile edit on `/students` |
| **Chief Librarian** | Catalog, barcodes, issue/return desk & fines | `/dashboard`, `/library`, `/library/catalog`, `/students`, `/hr` (own leave/payslips) |
| **Finance & Accounts Officer** | Batch fee structures, payment counter & receipts | `/dashboard`, `/finance`, `/students`, `/hr` (own leave/payslips) |
| **Hostel Warden** | Blocks, rooms, bed allocations & gatepasses | `/dashboard`, `/hostel`, `/students`, `/welfare` (grievances), `/hr` |
| **Transport In-Charge** | Buses/vans, Insurance/FC alerts, routes & stops | `/dashboard`, `/transport`, `/students`, `/hr` |
| **HR & Payroll Officer** | Staff profiles, leave policies & payroll batches | `/dashboard`, `/hr` |
| **Estate & Admin Officer** | Assets, AMC logs, GST vendors, PR→PO & DMS | `/dashboard`, `/administration`, `/hr` (own leave) |
| **Placement Officer (TPO)** | Companies, campus drives, CTC offers & alumni | `/dashboard`, `/placements`, `/alumni`, `/students`, `/hr` |
| **Research Coordinator** | SCI/Scopus papers, patents, grants & Ph.D.s | `/dashboard`, `/research`, `/compliance`, `/hr` |
| **Student Portal** | Personal 360° profile, electives, LMS, exams, hostel/bus | `/dashboard`, `/students/[own_id]`, `/timetable` (+ CBCS reg), `/lms` (RO enrolled courses), `/examinations` (RO), `/library`, `/library/catalog`, `/hostel` (+ gatepass req), `/transport` (RO), `/welfare` (+ grievance submit) |
| **Parent / Guardian Portal** | Child monitoring, fees, bus & welfare | Same self-service view as linked Student (read-only + grievance submit) |

### 5.2 Quick Daily Workflow Summary by Role
* **IQAC Admin:** Start on `/dashboard` (Billing + Setup Checklist) → configure `/org`, `/outcomes`, `/users` → audit `/workflows/pending` & `/compliance` → generate `/cqi/ssr`.
* **HOD:** Check `/faculty` → manage `/courses` & `/timetable` → clear `/workflows/pending` (`HOD` stage) → review `/attainment` & `/cqi` → approve `/hr` leaves & `/research` papers.
* **Module Coordinator / BoS:** Review `/courses` & `/outcomes` → advance `/workflows/pending` → log revisions in `/cqi/bos` (BoS) → coordinate `/lms`, `/examinations`, `/attainment`.
* **Faculty / Class Teacher:** Open `/timetable` (`My Schedule`) → log taught classes in `/lms` → mark roll call in `/attendance` → build Question Papers in `/examinations` & `/assessments` → enter marks (`Excel Sync` or grid) → run `/remediation` → log `/welfare` mentoring & `/hr` leave/payslip.
* **Specialists:** Use dedicated modules (`Chief Librarian` → `/library/catalog` + `/library`; `Finance` → `/finance`; `Warden` → `/hostel`; `Transport` → `/transport`; `HR` → `/hr`; `Estate` → `/administration`; `TPO` → `/placements` + `/alumni`; `Research` → `/research`).
* **Student / Parent:** Land on `/students/[id]` → check attendance & fee balance → download notes in `/lms` → view Door Seating Chart in `/examinations` → request Gatepass in `/hostel` → reserve books in `/library/catalog` → submit grievance in `/welfare`.

---

## 6. All 11 AI & Algorithmic Features (Click-by-Click + Test Examples)

> **AI Engine Note:** LLM tools (`#1–#5`, `#9–#11`) use the server's `LLMClient` (`GROQ_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`, or Azure OpenAI). Deterministic engines (`#6–#8`) run locally with zero external API keys.

1. **AI Outcomes Generator & PO-PEO Alignment (`/regulations/[id]/outcomes`):**
   * **Go here:** `/outcomes` → open any Regulation → **`PEOs`** or **`POs`** tab → click AI Generate button → enter stream/guidance (e.g., `"Cloud Native & Applied AI"`) → click **`✓ Save PEOs to Regulation`** → switch to **`PO-PEO Mapping`** tab → click AI Alignment to auto-populate PO↔PEO links with rationales.
2. **AI Course Outcomes Generator & Refiner (`/courses` / `/courses/[id]/matrix`):**
   * **Go here:** `/courses` → ensure syllabus text is filled (`"Unit 1: Trees, AVL; Unit 2: Dijkstra, MST"`) → open course Matrix → click **`⚡ Load Bloom COs`** / Generate COs or Refine COs to convert vague verbs into Bloom `K2–K5` statements.
3. **AI CO-PO / CO-PSO Mapping Suggester (`/courses/[id]/matrix`):**
   * **Go here:** `/courses/[id]/matrix` → ensure COs exist → click **`Suggest Mappings`** (AI) or **`⚡ Auto-Align Matrix`** → *Test:* Open `SIT301` (`Data Structures`) → click **`Suggest Mappings`** → suggests `3` for `CO3 ↔ PO2` and `CO4 ↔ PO3`.
4. **AI Question Smart-Tagger (`/assessments/[id]/paper`):**
   * **Go here:** `/assessments` → click any Assessment → **`Question Paper`** tab → paste raw exam questions OR upload a PDF → click AI Smart-Tag → *Test Input:* `"1. Define Big-O notation. (2 Marks)\n2. Analyze Dijkstra's algorithm on a weighted graph. (10 Marks)"` → *Expected:* Extracts `Q1 (2M, K1, CO1)` and `Q2 (10M, K4, CO3)`.
5. **AI Question Bank Generator (`/assessments/[id]/paper`):**
   * **Go here:** Select Target **CO** (`CO3`), **Bloom** (`K4`), **Type** (`mcq`, `short`, or `case_study`), and Topic (`"Deadlock Recovery"`) → Generate → *Expected:* Returns case scenario, sub-questions, suggested marks, and model answers.
6. **Balanced Blueprint Paper Generator (`/examinations`):**
   * **Go here:** `/examinations` → Tab **1 (`paper`)** → pick Course (`SIT301`), Session, Title (`"Model Exam - Sem 3"`), Duration (`180`), Max Marks (`100`) → Generate → *Expected:* Saves `Part A (10×2)`, `Part B (5×13 Either/Or)`, `Part C (1×15)` + click **`🖨️ Print / Save PDF`**.
7. **Anti-Cheating Bipartite Seating Engine (`/examinations`):**
   * **Go here:** `/examinations` → Tab **2 (`seating`)** → pick Session (`End Semester Theory Day 1`), select 2+ Courses (`SIT301`, `SIT302`), check Halls (`LH-101`, `LH-102`) → click Run Seating → *Expected:* Alternates courses Left/Right across every bench; click **`🖨️ Print Door Chart & Attendance Sheet`**.
8. **Auto-Generate Clash-Free Timetable (`/timetable`):**
   * **Go here:** `/timetable` → Tab **1 (`grid`)** → click **`🤖 Auto-Generate Timetable`** → pick Section (`SIT-CSE-A`), working days (`MON–FRI`), courses + hours/week + faculty + room → Generate → *Expected:* Populates weekly grid displaying Faculty Names & Rooms with zero clashes.
9. **AI Student Remediation (`/remediation`):**
   * **Go here:** `/remediation` → choose Regulation + Course (`SIT301`) → inspect **At-Risk Heatmap** → click **`Generate AI Remediation Plan`** → toggle **Teacher** vs **Student** tab → *Expected:* Flags students scoring `<50%` and generates targeted practice questions & coaching steps.
10. **AI CQI Gap Analysis (`/cqi`, `/regulations/[id]/cqi`):**
    * **Go here:** `/cqi` → click **CQI** tab (or `/regulations/[id]/cqi`) → choose Regulation & Term (`2026-Odd`) → click **`⚡ Run AI CQI Engine`** (or **`✨ Run AI Gap Analysis`**) → *Expected:* Drafts Diagnosis & Action Plan for any CO/PO below target; approve/edit inline.
11. **AI NAAC SSR Narrative Drafter (`/cqi/ssr`):**
    * **Go here:** `/cqi/ssr` → pick Regulation (`SIT-R2026-1`), Criteria (`criterion_2_6`), check Academic Years (`2025-2026`, `2026-2027`), enter optional guidance → Generate → click Copy → *Expected:* Drafts Criterion 2.6 narrative backed by live metrics.

---

## 7. Complete Click-by-Click Manual for Every Module & Tab

### 7.1 Dashboard, Health Checklist & SaaS Billing (`/dashboard`)
* **Where to go:** Sidebar pinned **`📊 Dashboard Hub`** (`/dashboard`).
* **What's inside & how to use:**
  * **IQAC SaaS Billing Banner (Top, IQAC only):** Displays active plan (`Starter` / `Growth` / `Enterprise`), `Students` & `Departments` usage bars, **Paid vs Unpaid Invoices**, and plan upgrade/checkout buttons.
  * **KPI Strip:** Shows live Departments, Programs, Courses, Students, Overall CO Attainment %, and CQI Plans count.
  * **Institutional Health Checklist:** Green/amber cards (`1. Org & Vision` through `5. CQI AI Engine`)—click any amber card to jump directly to the missing setup page.
  * **Student/Parent Self-Service View:** Shows welcome badge (`Student` / `Parent Portal • 2026-2027`), Roll No, Program, quick link **`📊 View My Attendance & Campus 360°`**, and summary KPIs.
* **✅ Test Example:** Log in as `hod@sit.edu` → open `/dashboard` → verify `Courses`, `Students`, and `CQI Action Plans` match seeded counts and switch Academic Year in top bar to observe KPI refresh.

### 7.2 Vision, Org Structure, Branding & Institution Mode (`/org`)
* **Where to go:** Sidebar → **`Structure & Users`** → **`🏛️ Vision & Org Structure`**.
* **Inside Sections (Click-by-Click):**
  1. **Quick Bootstrap (`🌱 Seed Standard Setup`):** One-click sample Departments/Programs/Regulations on a fresh college.
  2. **College Branding (`Logo URL` + Color):** Paste logo image URL + pick primary brand hex color → click **`Save Branding`** (updates sidebar & login screen branding).
  3. **Institution Vision & Mission:** Enter Institutional Vision and Mission statements → click **`Save Vision & Mission`**.
  4. **Universal Institution Mode & Terminology:** Select preset (`SCHOOL_K12`, `ARTS_SCIENCE`, `ENGINEERING_TECH`, `UNIVERSITY`), customize UI labels (*Department*, *Program*, *Course*, *Faculty*), toggle ERP modules ON/OFF → click **`Save Terminology Labels`**.
  5. **Departments (`M1–M3`), Programs & Regulations:** Enter Dept Name (`Artificial Intelligence`), Code (`AIDS`), Dept Vision/Mission → click **`Create Department`**; select Dept → enter Program Name, Level (`UG/PG`), Degree (`B.Tech`), Duration (`4`) → **`Create Program`**; select Program → enter Code (`R2026-AIDS`), Year (`2026`) → **`Create`**.
* **✅ Test Example:** Create Dept `Robotics` (`RBT`), add Program `B.Tech Robotics (4 yrs)`, create Regulation `RBT2026 (2026)` → open `/outcomes` to verify `RBT2026` appears immediately.

### 7.3 Outcomes Framework: PEO, PO, PSO & Mission Matrix (`/outcomes`, `/regulations/[id]/outcomes`)
* **Where to go:** Sidebar → **`Structure & Users`** → **`🎯 Outcomes (PEO / PO / PSO)`**.
* **Inside 4 Tabs (`/regulations/[id]/outcomes`):**
  1. **`peos` Tab:** Type PEO statement (`"Graduates succeed in cloud systems..."`) → click **`+ Add PEO`**, or use AI Generate / Presets. Set `1 / 2 / 3` Mission correlation weights (`M1`, `M2`, `M3`).
  2. **`pos` Tab:** Click **`Load NBA Standard 12 POs`** (for Engineering) or UGC 8 POs, or add custom POs (`+ Add PO`) and branch PSOs (`+ Add PSO`). Click **`Save Changes`** after edits.
  3. **`po_peo` Tab:** Click matrix cells linking each `PO` to `PEO` and fill the **Rationale** text box (`"Explain why this PEO maps to this Mission..."`) → click **`Save Mapping`**.
  4. **`gap` Tab:** Inspect unmapped PEO/PO gaps flagged before accreditation audits.
* **✅ Test Example:** Open `SIT-R2026-1` → **`peos`** tab → add `PEO4` → switch to **`po_peo`** tab → map `PO1 ↔ PEO4` with rationale → click **`Save Mapping`** → refresh page and confirm saved.

### 7.4 Faculty Directory (`/faculty`) & Users / Custom RBAC (`/users`)
* **Where to go:** Sidebar → **`Structure & Users`** → **`👨‍🏫 Faculty Directory`** (`/faculty`) & **`👥 Faculty, Roles & Access`** (`/users`).
* **`/faculty` (Teaching Staff Only):**
  * **Purpose:** Dedicated view of teaching staff alone (excludes Student/Parent logins and RBAC clutter) for accreditation & timetable checks.
  * **How to use:** Filter by Department, Qualification (`Ph.D.`, `NET/SET`, `B.Ed/CTET`), or search by name/specialization.
* **`/users` — Inside 2 Tabs:**
  1. **`users` Tab:** Search name/phone/qualification/email → **`Create Account`** (enter `Full Name`, `Phone`, `Emp Code`, `Designation`, `Highest Qualification`, `Specialization`, `Experience Years`, `Department`, `Base Role`, `Email`, `Password`) → edit existing staff via **`Save Faculty Profile`** → assign custom role/linked student via **`Apply Dynamic Role`**.
  2. **`roles` Tab:** Click **`🌱 Seed Recommended Roles`** to populate all presets (`LIBRARIAN`, `FINANCE_OFFICER`, `HOSTEL_WARDEN`, `TRANSPORT_INCHARGE`, `HR_MANAGER`, `ESTATE_ADMIN`, `PLACEMENT_OFFICER`, `STUDENT_PORTAL`, `PARENT_PORTAL`), OR create custom role (`Code` e.g. `TRANSPORT_MGR`, `Display Name`, `Portal Scope`, description) → click **`Create Role`** → check permission checkboxes → click **`Save Role Permissions`**.
* **✅ Test Example:** On `/users` → **`roles`** tab → click **`Create Role`** (`EXAM_VIEWER`, `CUSTOM_STAFF`, perms: `examinations.view`, `lms.view`) → **`Save Role Permissions`** → create user `obs@sit.edu` with `EXAM_VIEWER` → log in as `obs@sit.edu` and verify sidebar shows only **LMS** and **Examinations**.

### 7.5 Admissions & 3-Sheet Dry-Run Importer (`/admissions`)
* **Where to go:** Sidebar → **`Academics & Timetable`** → **`📥 Admissions & Enrolment`**.
* **Inside 2 Tabs (`students`, `enrollments`) & Dry-Run Importer:**
  1. **Intake & Application Pipeline:** Track admitted vs pending quota seats by program.
  2. **Zero-Write Pre-Flight Dry-Run Excel Importer:** Click Download College Excel Template (3 sheets: `Student Admissions`, `Course Enrollments`, `Live Reference`) → fill students and course enrollments using valid codes from Sheet 3 → upload `.xlsx` → inspect **`students`** tab and **`enrollments`** tab validation preview (green valid vs red error rows) → click Commit or **`Cancel / Re-upload`**.
* **✅ Test Example:** Download template → add 1 valid student (`26SI095`) and 1 row with fake Regulation `WRONG-CODE` → upload → confirm red error flags `WRONG-CODE` with zero DB changes → fix code, re-upload, and commit.

### 7.6 Students Roster, Logins & 360° Document Vault (`/students`, `/students/[id]`)
* **Where to go:** Sidebar → **`Structure & Users`** → **`🎓 Students, Profiles & Docs`**.
* **On `/students` (Master Roster):**
  * **Manual Add:** Fill Roll No (`e.g. 24CS001`), Student Name (`e.g. Aarav Sharma`), Regulation, Email, Phone → click **`Save Profile`**.
  * **Enroll & Promote:** Use **`⚡ Enroll Student`**, **`⚡ Enroll Selected`**, or **`⚡ Promote & Enroll Bulk`** to assign students to semester courses.
  * **Bulk Import & One-Click Student Portal Logins:** Click **`📤 Import Roster`** for bulk list, click **`🔑 Generate Student Logins`** (auto-provisions `STUDENT_PORTAL` accounts linked to each `student_id`), and click **`⬇️ Download Login Sheet (.csv)`** to distribute credentials.
  * **Docs Setup:** Click **`🪪 Docs Vault & Setup`** to seed school/college required document types (Birth Cert, TC, 10th/12th Marksheet, ABC ID).
* **On `/students/[id]` (360° Student Dossier — 3 Tabs):**
  1. **`profile` Tab:** Edit Admission No (`ADM-2026-001`), Section/Batch, Blood Group (`O+`), Quota (`Merit / Management / RTE`), City, State → click **`Save 360° Student Profile`**.
  2. **`documents` Tab:** Enter Document Name (`Original Transfer Certificate`), Reference No (`TC-2026-441`), file (`<= 5 MB`) or URL (`https://...`) → click **`⬆️ Upload to Student Vault`**; staff click **`Verify`** or **`Reject`**.
  3. **`campus` Tab:** View combined Attendance %, Fee Balance, Hostel Room, and Bus Stop status.
* **✅ Test Example:** Log in as `student@sit.edu` → `/students/<id>` opens → switch to **`documents`** tab → upload a test file → log in as `hod@sit.edu` → open that student's **`documents`** tab and click **`Verify`**.

### 7.7 Courses, Bloom COs, Matrix & Course File ZIP (`/courses`, `/courses/[id]/matrix`, `/courses/[id]/course-file`)
* **Where to go:** Sidebar → **`Structure & Users`** → **`📘 Courses & Matrix`**.
* **On `/courses`:**
  * Click **`+ Create New Course`** → choose Regulation, enter Code (`CS101`), Title (`Programming in Python`), Credits (`4`), Semester (`3`), Part (`PART_III`), and Unit-wise Syllabus text → click **`Save Course`**.
* **On `/courses/[id]/matrix`:**
  * Add COs manually (`CO Code: CO1`, statement, Bloom `K1–K6` → **`Add`**) OR click **`⚡ Load Bloom COs`**.
  * Fill the **CO × PO/PSO Matrix** grid (`1` Slight, `2` Moderate, `3` Substantial) manually OR click **`Suggest Mappings`** / **`⚡ Auto-Align Matrix`**.
* **On `/courses/[id]/course-file`:**
  * Check real-time **Course File Readiness** badges (Syllabus, COs, Matrix, Assessments, Marks, Lecture Logs, CQI) and click **`Single-Click Export ➔`** to download the audit-ready **Course File `.zip`**.
* **✅ Test Example:** Open `SIT301` → click **Matrix** (`/courses/<id>/matrix`) → adjust `CO1 ↔ PO1` to `3` → open **Course File** (`/courses/<id>/course-file`) and click **`Single-Click Export ➔`**.

### 7.8 Pending Approvals — 4-Eye Maker-Checker Queue (`/workflows/pending`)
* **Where to go:** Sidebar → **`Structure & Users`** → **`🛡️ Pending Approvals`**.
* **How to use:** Click **`Refresh`** → review pending submissions (`course` / `mapping` / `outcomes`) showing old vs new state and audit trail (`WorkflowAuditTrail`) → click **`Approve`** (`approve_mc` / `approve_hod` / `approve_bos`) or **`Request Changes`** with review remarks.
* **✅ Test Example:** Submit a course change as `faculty@sit.edu` → log in as `hod@sit.edu` → open `/workflows/pending` → **`Approve`** → log in as `bos@sit.edu` → **`Approve`** to finalize.

### 7.9 Timetable, Bell Schedule, Auto-Generator & CBCS Electives (`/timetable`)
* **Where to go:** Sidebar → **`Academics & Timetable`** → **`🗓️ Timetable & Course Reg`**.
* **Inside 4 Tabs (Do Tab 4 → Tab 3 → Tab 1 → Tab 2 in order on new setup):**
  1. **`setup` Tab (Bell Schedule & Rooms):** Click **`🌱 Seed Defaults`** to generate standard morning-to-evening slots (or enter `Period #`, `Label`, `Start 09:00`, `End 09:50` → **`Save Bell Slot`**); add classrooms via **`+ Add Classroom / Lab`** (`Code LH-101`, `Room Name`, `Capacity`).
  2. **`sections` Tab:** Enter Section Code (`CSE-3A` or `10-A`), Name (`Grade 10 Section A`), Regulation, Term, Homeroom, Coordinator → click **`+ Add Section`**.
  3. **`grid` Tab:** Select Section → toggle **`My Schedule`** (for faculty) or **`Print Schedule`**, add individual periods (`Save Slot` checks Section/Teacher/Room clashes automatically), or click **`🤖 Auto-Generate Timetable`** to fill the entire week showing Course Code + Teacher Name + Room Code.
  4. **`registrations` Tab:** Admins create CBCS Windows (`Save Registration Window`), set max seats & prerequisites (`Save Quota & Rule`), or bulk-assign fixed core subjects (`Assign Selected Subjects to Students`); Students open **`registrations`** to pick electives within credit caps and click **`✓ Submit Registration`**.
* **✅ Test Example:** Open **`grid`** tab as `faculty@sit.edu` → click **`My Schedule`** → verify your assigned classes show Teacher Name & Room Code (`LH-101`).

### 7.10 Daily Attendance, Biometric Sync & `<75%` Alerts (`/attendance`)
* **Where to go:** Sidebar → **`Academics & Timetable`** → **`⏱️ Attendance & Alerts`**.
* **Inside 4 Tabs:**
  1. **`entry` Tab:** Choose Course (`SIT301`), Date, Hour Slot, Topic (`"Unit 2: Stack Array Implementation"`) → use quick **`Mark All PRESENT`** / **`ABSENT`**, override individual student statuses (`PRESENT / ABSENT / LATE / ON_DUTY`) + remarks (`"Sports meet / Sick leave"`) → click **`💾 Save Attendance Session`**. Optional: click **Import Attendance Session** (Biometric CSV sync modal).
  2. **`roster` Tab:** Inspect student-by-student cumulative classes attended vs total hours and percentage (toggle single term vs all terms).
  3. **`alerts` Tab:** Lists every student below the minimum threshold (`<75%` or condonation band `65%–74.99%`); click **Generate Notice** on any student and **`Print`** formal shortage notice.
  4. **`policy` Tab:** Adjust College Threshold (`75%`) and Condonation Minimum (`65%`) → click **`Save College Policy`**.
* **✅ Test Example:** On **`entry`** tab, select `SIT301`, Today, `Hour 3`, mark 1 student `ABSENT` → click **`💾 Save Attendance Session`** → switch to **`roster`** tab to verify live updated % and check **`alerts`** tab.

### 7.11 LMS, Lesson Plans, Progress & Course Materials (`/lms`)
* **Where to go:** Sidebar → **`Academics & Timetable`** → **`📖 LMS & Lesson Plans`**.
* **Inside 3 Tabs (Works across all academic roles; Read-Only & enrolled-course scoped for Students/Parents):**
  1. **`logs` Tab (Lecture Delivery Logs):** Select Course + Term (`2026-Odd`). Staff enter `Unit` (1–5), `Lecture No`, `Delivery Date`, `Duration (mins)`, `Pedagogy` (`CHALK_AND_TALK`, `PPT_PRESENTATION`, `BLENDED_LEARNING`, `CASE_STUDY`, `PROBLEM_SOLVING`, `FLIPPED_CLASSROOM`, `LAB_DEMONSTRATION`, `GROUP_DISCUSSION`), `Mapped CO`, `Topic` (`"Asymptotic Notations"`), and `Remarks` → click **`Save Lecture Log`**.
  2. **`progress` Tab (CO Delivery & Pedagogy Analytics):** Displays Total Lectures, Total Hours, CO-by-CO progress bars (`IN_PROGRESS / ON_TRACK / COMPLETED`), and Pedagogy Breakdown chart.
  3. **`materials` Tab (Study Pack & Assignments):** Staff enter `Title`, `Unit`, `Material Type` (`LECTURE_NOTES`, `PRESENTATION_SLIDES`, `VIDEO_LECTURE`, `REFERENCE_ARTICLE`, `ASSIGNMENT_BRIEF`, `LAB_MANUAL`), `CO`, `File/Link URL`, and `Description` → click **`Save Material`**. Students click links to view/download.
* **✅ Test Example:** Log in as `faculty@sit.edu` → select `SIT301` → log Unit 5 Lecture (`60` min, `FLIPPED_CLASSROOM`, `CO4`) → add a `PRESENTATION_SLIDES` link → log in as `student@sit.edu` → open `/lms` → verify Unit 5 and slide link appear read-only with no Save/Delete controls.

### 7.12 Examinations, Blueprint Papers & Anti-Cheating Seating (`/examinations`)
* **Where to go:** Sidebar → **`Academics & Timetable`** → **`📝 Examinations & Seating`**.
* **Inside 4 Tabs:**
  1. **`paper` Tab (Blueprint Generator & Saved Papers):** View quick-select pills for all saved blueprints on load. Staff (`IQAC`, `HOD`, `MC`, `BOS`, `FACULTY`) pick Course, optional Session, Title (`"End Semester Examination"`), Duration (`180` mins), Max Marks (`100`) → click Generate → review Part A (`10×2`), Part B (`5×13` Either/Or), Part C (`1×15`), CO/Bloom summary → click **`🖨️ Print / Save PDF`**.
  2. **`seating` Tab (Anti-Cheating Seating & Door Charts):** View **Saved Hall Door Seating Charts** immediately by clicking any Session & Hall pill. Admins (`IQAC`, `HOD`, `MC`, `BOS`) select a Session, >=2 concurrent Courses, and Target Halls → Run Algorithm to interleave seats (`Bench #`, `Left`/`Right` opposing courses) → click **`🖨️ Print Door Chart & Attendance Sheet`**.
  3. **`halls` Tab (Examination Halls):** Admins enter `Hall Code` (`LH-201`), `Hall Name`, `Rows`, `Cols`, `Per Bench` (auto-calculates total seats) → click **`Register Exam Hall`**. Students/Faculty view registered halls read-only.
  4. **`sessions` Tab (Exam Timetable Slots):** Admins enter `Session Name` (`End Semester Exam Day 1`), `Session Date`, `Slot` (`FN` 09:30–12:30 / `AN` 01:30–04:30) → click **`Add Session Slot`**.
* **✅ Test Example:** Open `/examinations` as `hod@sit.edu` → Tab 1 opens existing saved blueprints; Tab 2 immediately lets you click `LH-101` to inspect/print the Door Seating Chart. Switch to `student@sit.edu` → confirm all Door Charts, Sessions, and Saved Blueprints load read-only with creation forms hidden.

### 7.13 Assessments, Question Paper Tagging & Marks Grid (`/assessments`, `/assessments/[id]/paper`, `/marks`)
* **Where to go:** Sidebar → **`Exams, Marks & OBE`** → **`📝 Assessments & Marks`**.
* **Click-by-Click:**
  1. On `/assessments`: Select Course & Term (`2026-Odd`), choose Assessment Kind (`INTERNAL_TEST`, `ASSIGNMENT`, `END_SEM`), enter Name (`"CAT-1"` or `"CAT-2"`) → create Assessment.
  2. Click **`Paper`** (`/assessments/[id]/paper`): Add questions (`Number Q1a`, `Max Marks 10`, `Unit U1`, `Section`, `Choice Group cg_1`, `Mapped CO`, `Bloom K1–K6`, `Text`) OR use **AI Smart-Tag** / **AI Question Bank** → click **`💾 Save Paper`**.
  3. Click **`Marks`** (`/assessments/[id]/marks`): Add inline questions (`+ Add Question`) or type student scores per question cell (`0..max_marks`) and Save, OR upload via **`⚡ Excel Sync Hub`**.
* **✅ Test Example:** Open `SIT301` → create `CAT-2` → add `Q1 (10M, CO3, K3)` on `/paper` → open `/marks` and score `26SI001` (`9/10`) → verify `/attainment` recalculates.

### 7.14 Rubrics Templates & Practical Scoring (`/rubrics`, `/assessments/[id]/rubric`)
* **Where to go:** Sidebar → **`Exams, Marks & OBE`** → **`📋 Rubrics Templates`**.
* **Click-by-Click:**
  1. Enter Template Name (`"Design Project Review 1"`), Description, Component Type (`LAB` / `PROJECT`) → click **`+ Add Criterion`** (`Criterion Name`, `Max Marks 25`, `CO`, `Bloom`, performance level descriptors *Exemplary / Proficient / Developing / Unsatisfactory*) → click **`Save Rubric Template`**.
  2. Click **`⚡ Instantiate for Course`** to link the rubric to an assessment → open `/assessments/[id]/rubric` to click performance bands per student (automatically computes total marks).
* **✅ Test Example:** View seeded **`Engineering Lab & Viva Rubric`** → click **`⚡ Instantiate for Course`** on `SIT301` → open `/assessments/<id>/rubric` and score 2 students by clicking criterion levels.

### 7.15 CO-PO Attainment Math Engine & YoY Trends (`/attainment`, `/attainment/trends`, `/courses/[id]/attainment`)
* **Where to go:** Sidebar → **`Exams, Marks & OBE`** → **`📈 CO-PO Attainment`** & **`🏆 PO / PEO / YoY Trends`**.
* **Inside 2 Tabs (`overview`, `config`):**
  1. **`overview` Tab:** Select Regulation, Term (`2026-Odd`), and Course → inspect Direct CO Bar Chart (`Level 0–3`), Bloom Taxonomy chart, CO-PO/PSO weighted rollup table, and PEO attainment cards. On `/courses/[id]/attainment`, enter faculty **`Save Reflection`** notes.
  2. **`config` Tab (`Configure Formulas`):**
     * **Direct Method:** `Band` (% students scoring >= target %, default `60%`) vs `Average` (mean % across students).
     * **Level Scale:** `Discrete` (default `>=70% → 3`, `>=60% → 2`, `>=50% → 1`, `<50% → 0`) vs `Continuous` (`3 × metric_pct / 100`).
     * **Internal/External Blend:** Configurable weights (default `20% Internal + 80% External`).
     * **PO Rollup Method:** `weighted_avg` ($\sum(\text{CO}\cdot w)/\sum w$), `nba_scaled` ($\text{mean}(\text{CO}\cdot w/3)$), `simple_avg`, or `credit_weighted`.
     * **Direct + Indirect Blend:** Default `80% Direct + 20% Indirect Survey`.
  3. **`/attainment/trends`:** Multi-term Year-over-Year PO/PEO trajectory charts across batches.
* **✅ Test Example:** Open `/attainment` for `SIT301` → switch to **`config`** tab → change Method from `band` to `average` → switch back to **`overview`** and verify recalculated CO attainment levels.

### 7.16 Indirect Stakeholder Surveys (`/surveys`, `/surveys/[id]/fill`)
* **Where to go:** Sidebar → **`Exams, Marks & OBE`** → **`🗳️ Indirect Surveys`**.
* **Click-by-Click:**
  1. Enter Survey Title (`"Course Exit Survey - SIT301"`), Kind (`COURSE_EXIT`, `GRADUATE_EXIT`, `ALUMNI`, `EMPLOYER`), Regulation/Course → click **`+ Add Question`** (prompt + mapped `CO` or `PO`) → click **`Save & Draft Survey`** → Publish.
  2. Copy the shareable **`/surveys/[id]/fill`** link → open in browser, enter Respondent Name/Email, pick 1–5 ratings → click **`Submit Survey Response`**.
* **✅ Test Example:** Create a 2-question Course Exit Survey on `SIT301` mapped to `CO1` & `CO2` → open `/surveys/<id>/fill` → submit rating `5` for both → confirm response count increments and feeds Indirect Attainment (`20%` weight).

### 7.17 AI Student Remediation & Cross-Semester Progress (`/remediation`)
* **Where to go:** Sidebar → **`Exams, Marks & OBE`** → **`🤖 AI Student Remediation`**.
* **Inside 2 Tabs (`teacher`, `student`) + Student Tracker:**
  1. Choose Regulation & Course (`SIT301`) to load the **At-Risk Heatmap** (overall % + `bloom_scores` `K1–K6` + weak Bloom tags).
  2. Click **`Generate AI Remediation Plan`** → **`teacher`** tab lists instructor interventions; **`student`** tab lists study topics + Bloom-tagged practice drills.
  3. **Cross-Semester Student Progress:** Enter any `Student ID` → click **`Track Progress`** to view term-by-term score trajectory across all courses.
* **✅ Test Example:** Select `SIT301` → inspect flagged low-scoring students → enter Student ID `1` in **`Track Progress`** to trace historical course averages.

### 7.18 CQI Action Center & BoS Curriculum Revision Log (`/cqi`, `/cqi/bos`, `/regulations/[id]/cqi`)
* **Where to go:** Sidebar → **`Quality, NAAC & Research`** → **`⚡ CQI Action Center`** (`/cqi`) & **`📋 BoS Curriculum Log`** (`/cqi/bos`).
* **Inside 2 Tabs (`cqi`, `bos`):**
  1. **`cqi` Tab:** Select Regulation & Term → inspect drafted/approved corrective actions for unmet CO/PO targets (`observed_level` vs `target_level`, diagnosis, action plan) → click **`⚡ Run AI CQI Engine`** to generate new gap fixes → Approve/Reject inline.
  2. **`bos` Tab (`/cqi/bos`):** Enter Resolution Code (`"BoS-2026-02"`), Meeting Date, Revision Summary (`"Syllabus restructuring for dynamic programming"`), `% Revised`, Committee Resolution & Detailed Unit Modifications → click **`Log to BoS Register`** / **`Save BoS Record`**.
* **✅ Test Example:** Open `/cqi/bos` as `bos@sit.edu` → log resolution `BoS-2026-02` (`15%` revision on `SIT301`) → click **`Save BoS Record`** and confirm it joins the BoS register table.

### 7.19 Accreditation Compliance Hub (`/compliance`) & AI SSR Writer (`/cqi/ssr`)
* **Where to go:** Sidebar → **`Quality, NAAC & Research`** → **`🏛️ Accreditation & Compliance`** & **`✍️ NAAC SSR Narrative`**.
* **Inside 4 Tabs on `/compliance`:**
  1. **`overview` Tab:** Live **NBA SAR Readiness %** and **NAAC SSR Readiness %** meters + link to AI SSR Narrative Writer.
  2. **`nba` Tab:** Criteria 1–4 breakdown and **`Download NBA SAR (.xlsx)`** multi-sheet workbook.
  3. **`naac` Tab:** Select Academic Year (`2026-2027`) → click **`Download Official NAAC SSR (.xlsx)`** for Criteria 1, 2, and 5 data sheets.
  4. **`checklist` Tab:** Institutional Audit Readiness checklist (`All / Ready / Action Needed`) validating documents, outcomes, matrices, lecture logs, and CQI loops.
* **On `/cqi/ssr`:** Pick Regulation, Criteria (`criterion_2_6`), Academic Years (`2025-2026`, `2026-2027`), optional guidance → click Generate Narrative → copy markdown prose.

### 7.20 Fees & Campus Finance (`/finance`)
* **Where to go:** Sidebar → **`Campus & Finance`** → **`💰 Fees & Finance`**.
* **Inside 3 Tabs:**
  1. **`structures` Tab (Batch Fee Setup):** Select Program (`B.E. CSE`), Academic Year (`2026-2027`), Quota (`Merit`), add Fee Heads (`Tuition Fee ₹65000`, `Computing & Lab ₹8500`, etc.) → click **`Save Structure`**.
  2. **`cashier` Tab (Counter Collection & Receipts):** Search by Roll No or Student Name → click **`Find Student`** → inspect itemized Due, Paid, Balance → enter Amount, Payment Mode (`UPI`, `NET_BANKING`, `CARD`, `NEFT`, `CASH`, `DD`), Transaction Ref (`"UPI-123456789"`), Notes (`"First semester installment"`) → Record Payment & print official QR Receipt (`RCPT-...`).
  3. **`ledgers` Tab (Dues & Defaulters):** Search Roll No/Name or filter `PAID`, `PARTIAL`, `UNPAID` ledgers across campus.
* **✅ Test Example:** Open **`ledgers`** tab → find a `PARTIAL` or `UNPAID` student → switch to **`cashier`**, record `₹10,000` (`UPI`, ref `UPI-TEST-101`) → verify balance drops by `₹10,000` and receipt renders.

### 7.21 Library Circulation (`/library`) & Book Catalog / E-Library (`/library/catalog`)
* **Where to go:** Sidebar → **`Campus & Finance`** → **`📚 Library Circulation`** (`/library`) & **`🗂️ Book Catalog & E-Library`** (`/library/catalog`).
* **Inside 4 Focused Views:**
  1. **`catalog` (`/library/catalog`):** Search by Title, Author, ISBN, Department, or Barcode (`LIB-1001`). Add books via **`Save to Catalog`** (`Title`, `Author`, `ISBN`, `Publisher`, `Category TEXTBOOK/REFERENCE/EBOOK/JOURNAL`, `Department`, `Call No`, `Digital URL`, `Initial Copies`—auto-generates unique accession barcodes like `ACC-1001`) or click **`🌐 Open E-Resource`** / Reserve unavailable books.
  2. **`circulation` (`/library`):** Enter Accession Barcode (`e.g. ACC-1001`), select Borrower (`STUDENT` / `STAFF`), optional remarks → click **`📚 Issue Book Copy`**. In Active Loans table, click **`Return`**, **`Renew`**, **`Mark Lost`**, or **`Mark Fine Paid`** (overdue fines calculate automatically).
  3. **`policy` (`/library` Policy tab):** Configure `Student Max Books` / `Loan Days`, `Faculty Max Books` / `Loan Days`, `Daily Fine (₹/day)`, and `Allow Reservations` → click **`Save Library Policy`**.
  4. **`mybooks` (`/library` My Books tab):** Student/Staff self-service view of current issued books, due dates, overdue fines, and active holds.
* **✅ Test Example:** On `/library/catalog`, copy an `AVAILABLE` barcode → go to `/library` → issue it to `26SI001` (`📚 Issue Book Copy`) → check active loan appears in table (`ISSUED`), and verify seeded `25-day` overdue item shows accrued fine (`₹22+`).

### 7.22 Hostel Management (`/hostel`), Transport Fleet (`/transport`) & Combined View (`/campus-services`)
* **Where to go:** Sidebar → **`Campus & Finance`** → **`🏨 Hostel Management`** (`/hostel`) or **`🚌 Transport & Bus Routes`** (`/transport`).
* **Inside Hostel (`/hostel`):**
  * **`hostel` Tab (Blocks, Rooms & Allocations):** Add Block (`Code BLK-A`, `Hostel Name`, `Boys/Girls`, `Warden Name`, `Warden Phone` → **`Add Hostel Block`**) → add Room (`Room No A-204`, `Floor`, `Room Type`, `Beds`, `Fee/Mo ₹` → **`Add Room`**) → allocate student (`Student`, `Room`, `Bed Label Bed-1`, `Mess Plan VEG/NON_VEG/JAIN/NONE` → **`Assign Bed`**) or click **`Vacate`**.
  * **`gatepass` Tab (Warden Gatepass Queue):** Review `PENDING` student requests → click **`Approve`** / **`Reject`** → click **`Mark Returned`** on check-in.
* **Inside Transport (`/transport`):**
  * **`transport` Tab (Fleet, Routes, Stops & Passes):** Register Bus/Van (`Reg No TN-09-AB-1234`, `Bus Code BUS-04`, `Seats 45`, `Driver Name`, Phone, Insurance/FC dates with `30-day` expiry alert → **`Add Vehicle`**) → create Route (`Route Code`, `Route Name`, Vehicle, Term Fee → **`Add Route`**) → add ordered Stops (`Order`, `Stop Name`, `Pickup/Drop Times`, Fee → **`Add Stop`**) → allocate student (`Student`, `Route`, `Stop`, Guardian Pickup → **`Assign Bus`**).
* **Inside Student / Parent Self-Service (`myservices` on both `/hostel` & `/transport`):**
  * View assigned Hostel Room / Mess Plan and Bus Route / Stop / Driver phone; submit a Gatepass (`Pass Type`, `Departure`, `Expected Return`, `Destination`, `Parent Contact`, `Reason` → **`Submit Gatepass`**).
* **✅ Test Example:** Log in as `student@sit.edu` → open `/hostel` → click **`Submit Gatepass`** (`HOME_WEEKEND`, `Chennai`) → log in as `iqac@` → open `/hostel` Gatepasses tab → **`Approve`**, then **`Mark Returned`**. Open `/transport` to inspect `BUS-02`'s 15-day Insurance alert badge.

### 7.23 Welfare, Mentoring & Statutory Grievances (`/welfare`)
* **Where to go:** Sidebar → **`Campus & Finance`** → **`🤝 Welfare & Grievances`**.
* **Inside 3 Tabs:**
  1. **`mentoring` Tab:** Pick a Faculty Mentor, check students, add Group Note → click **`Assign Selected (N) Students`** (tracks live **`1:20` NBA Mentor Ratio**). Log sessions via **`Save Counseling Log`** (`Session Type`, `Topics Discussed`, `Action Plan`, `Parent Attended`, `Follow-up Date`).
  2. **`committee` Tab (Grievance Redressal Desk):** Seed or add Statutory Cells (`Code ANTI_RAGGING / POSH_ICC / GENERAL`, `Name`, `Committee/Cell`, `SLA Hours`, Confidential flag → **`Add`**), filter `OPEN / IN_REVIEW / RESOLVED / CLOSED`, post **`Post Reply`** (optionally check Internal Committee Note), and record **`RESOLVED`** summary. *(Anonymous submissions hide reporter identity as `Anonymous Reporter` even for investigators).*
  3. **`portal` Tab (Self-Service):** View your assigned Faculty Mentor & logs; enter `Category`, `Priority`, `Subject`, `Description`, optionally toggle **Submit Anonymously** → click **`Submit Ticket`**.
* **✅ Test Example:** As `student@sit.edu`, submit an anonymous `GENERAL` ticket `"Lab Wi-Fi speed slow"` → open as `hod@sit.edu` in **`committee`** tab → verify reporter reads **`Anonymous Reporter`**, post reply, and resolve ticket.

### 7.24 HR, Staff Profiles, Leave Ledger & Monthly Payroll (`/hr`)
* **Where to go:** Sidebar → **`HR, Admin & Alumni`** → **`💼 HR, Leave & Payroll`**.
* **Inside 4 Tabs:**
  1. **`employees` Tab:** Click **`🔄 Import Faculty into HR`** to sync user logins automatically, or click **`+ Add Staff Member`** (`Emp Code`, `Full Name`, `Designation`, `Cadre TEACHING/NON_TEACHING`, `PAN`, `UAN/PF`, `Bank Account / IFSC` → **`Save Staff Profile`**). Configure employee compensation (`Basic Pay` + `DA`, `HRA`, `AGP`, `PF`, `PT`, `TDS` → **`Save Compensation`**).
  2. **`leaves` Tab:** Add custom Leave Types (`Code SL`, `Name`, Annual Quota → **`Add`**), check per-staff balances, and **`Approve`** / **`Reject`** pending applications (paid leaves deduct balance automatically).
  3. **`payroll` Tab:** Add Salary Components (`+ Add Component`) → choose Month + Year → click **Execute Payroll Draft** (automatically calculates Loss-of-Pay `LWP` deductions) → inspect itemized payslips → **Finalize Payroll** → export **Bank Register `.xlsx`** or **Payslip PDF**.
  4. **`myportal` Tab (All Staff):** View your HR profile, remaining leave balances, submit **`Submit Leave Request`**, and download monthly **Payslip PDFs**.
* **✅ Test Example:** As `faculty@sit.edu` in **`myportal`**, apply for `1 day CL` and download November 2026 Payslip PDF; switch to `hod@sit.edu` → **`leaves`** tab → approve the application.

### 7.25 Administration: Fixed Assets, Vendors, PR/PO, DMS & MoUs (`/administration`)
* **Where to go:** Sidebar → **`HR, Admin & Alumni`** → **`🗄️ Administration & DMS`**.
* **Inside 4 Tabs:**
  1. **`assets` Tab:** Enter `Tag (AST-IT-01)`, `Asset Name`, `Category` (`IT`, `LAB_EQUIPMENT`, `FURNITURE`), `Location`, `Cost ₹`, Warranty/AMC dates → click **`Register Asset`**; log AMC maintenance services (`<60-day` alerts trigger automatically).
  2. **`procurement` Tab:** Register Vendor (`VND-01`, `Name`, `GSTIN`, `Contact` → **`Register Vendor`**) → create Purchase Requisition (`Requisition Title`, `Vendor`, `Item Name`, `Qty`, `₹ Unit` → **`Submit PR Draft`**) → click step buttons to advance **`SUBMITTED → HOD_APPROVED → FINANCE_CLEARED → PO_ISSUED`**.
  3. **`dms` Tab:** Enter `Code (NOC-2026)`, `Document Title`, `Category`, `Issuing Authority (AICTE/CBSE)`, Issue/Expiry Dates, upload file (`<= 10 MB`) or URL → click **`Upload / Archive Document`** (flags `<60d` expiries).
  4. **`mous` Tab:** Enter Partner Name, Type (`INDUSTRY` / `ACADEMIC`), Purpose, Coordinator, Signed/Valid-Until dates → click **`Save MoU`**.
* **✅ Test Example:** On **`procurement`** tab, submit a PR `"20 Lab Headsets"` (`20 × ₹1200 = ₹24,000`) → click transition buttons through **`PO_ISSUED`** (`PO-YYYY-NNNN`).

### 7.26 Placements & Career Progression (`/placements`)
* **Where to go:** Sidebar → **`HR, Admin & Alumni`** → **`🚀 Placements & Career`**.
* **Inside 4 Tabs:**
  1. **`companies` Tab:** Enter Name (`Cisco Systems`), Industry, Website, Contact Email → **`Register Company`**.
  2. **`drives` Tab:** Pick Company, Title (`Amazon Campus Recruitment 2026-27`), Date, Drive Type (`ON_CAMPUS`/`OFF_CAMPUS`), Job Role (`SDE-1`), `CTC LPA`, `Min CGPA`, Branches → **`Organize Drive`**.
  3. **`offers` Tab:** Select Student, Company, Drive, `Offer Type` (`PLACEMENT`, `INTERNSHIP`, `PPO`), Job Role, `CTC LPA`, Offer Date, Proof URL → **`Save Offer`**.
  4. **`progressions` Tab:** Select Student, `Type` (`HIGHER_STUDIES` / `ENTREPRENEURSHIP`), Institution/Startup, Exam (`"GATE 2026 Score 780"`), Proof URL → **`Save Progression`**.
* **✅ Test Example:** Register Company `"NVIDIA"`, organize Drive `"NVIDIA Campus 2026"` (`16.5 LPA`), add `PLACEMENT` offer for `26SI002` → inspect top analytics card updating Highest/Median/Average CTC & Placement %.

### 7.27 Alumni Network, Events, Contributions & NAAC 5.4 (`/alumni`)
* **Where to go:** Sidebar → **`HR, Admin & Alumni`** → **`🎓 Alumni & Outreach`**.
* **Inside 4 Tabs:**
  1. **`directory` Tab:** Pick a Regulation + Grad Year and click **`Migrate Graduated Cohort`** (imports graduated students without duplicates), OR enter `Full Name`, `Year`, `Roll No`, `Current Company`, `Designation`, `City`, `Chapter`, `Higher Studies` → **`Add Alumnus`**.
  2. **`events` Tab:** Enter `Event Title`, `Type` (`ANNUAL_MEET` / `WEBINAR`), Date, `Venue or Meeting URL`, Speaker Alumni → **`Publish Event`**; record **`GOING` RSVPs**.
  3. **`contributions` Tab:** Pick Alumnus, `Type` (`FINANCIAL_ENDOWMENT`, `LAB_EQUIPMENT`, `GUEST_LECTURE`), Title, `Amount ₹` → **`Record Contribution`**.
  4. **`surveys` Tab:** Open linked Alumni Indirect Surveys and download **`NAAC 5.4 (.xlsx)`**.
* **✅ Test Example:** Open **`events`** tab → publish `"Tech Talk 2026"` → click RSVP `GOING` for an alumnus → export **`NAAC 5.4 (.xlsx)`**.

### 7.28 Research, Publications, Patents, Grants & Ph.D. Scholars (`/research`)
* **Where to go:** Sidebar → **`Quality, NAAC & Research`** → **`🔬 Research & PG Supervision`**.
* **Inside 4 Tabs:**
  1. **`publications` Tab:** Enter `Title`, `Lead Faculty Author`, `Co-Authors`, `Journal`, `Indexing` (`SCI`, `SCOPUS`, `WEB_OF_SCIENCE`, `IEEE`, `UGC_CARE`), `Year`, `Impact Factor`, `Citations`, `DOI` → **`Submit Publication`**; IQAC/HOD click **`✓ Verify`** (updates live **H-Index**).
  2. **`patents` Tab:** Enter `Application No (202641009911)`, `Invention Title`, `Inventors`, Jurisdiction (`INDIA`/`PCT`/`USPTO`), Status (`FILED`/`PUBLISHED`/`GRANTED`) → **`Save Patent`**.
  3. **`projects` Tab:** Enter `Project Title`, `Principal Investigator`, `Funding Agency (DST/AICTE)`, `Sanction Ref No`, Sanctioned vs Received `₹` → **`Save Project`**.
  4. **`scholars` Tab:** Enter `Reg No`, `Scholar Name`, `Program Type (PHD/MTECH)`, `Guide`, `Research Area` → **`Register Scholar`** → log progressive milestones (`DC_REVIEW`, `SYNOPSIS`, `THESIS_SUBMISSION`, `VIVA_VOCE`, `DEGREE_AWARD`) and export **`📊 Export NAAC Criterion 3 (.xlsx)`**.

---

## 8. 15-Minute End-to-End QA Walkthrough & Seeded Test Credentials

All seeded multi-role accounts below use password **`pw`**:

### Alpha College of Engineering (`ALPHA`)
* **HOD:** `hod@alpha.edu` • **Module Coordinator:** `mc@alpha.edu` • **BoS:** `bos@alpha.edu` • **Faculty:** `faculty@alpha.edu` • **Student Portal:** `student@alpha.edu`

### Sethu Engineering College (`SIT`)
* **HOD:** `hod@sit.edu` • **Module Coordinator:** `mc@sit.edu` • **BoS:** `bos@sit.edu` • **Faculty:** `faculty@sit.edu` • **Class Teacher:** `ct@sit.edu` • **Student Portal (`26SI001`):** `student@sit.edu`

*(Primary admin logins `iqac@alpha.edu` and `iqac@sit.edu` preserve their custom configured passwords.)*

### 15-Minute Complete Verification Flow
1. **Min 0–3 (`hod@sit.edu`):** Check **`/dashboard`**, switch **Academic Year** (`2026-2027` → `2025-2026` → `2026-2027`), inspect **`/faculty`**, approve a pending item on **`/workflows/pending`**, check **`/attainment`** & **`/cqi`**.
2. **Min 3–6 (`faculty@sit.edu`):** Check **`/timetable`** (`My Schedule`), add Unit 5 log on **`/lms`**, mark roll call on **`/attendance`**, generate a blueprint paper on **`/examinations`**, download a marks template via **`⚡ Excel Sync Hub`**.
3. **Min 6–9 (`hod@alpha.edu` / specialists):** Print Door Seating Chart on **`/examinations`**, issue/return a book across **`/library/catalog` → `/library`**, inspect **`/hostel`** & **`/transport`**, verify **`/placements`**, **`/research`**, and **`/hr`**.
4. **Min 9–12 (`student@sit.edu`):** Inspect **`/students/<id>`**, verify read-only enrolled courses on **`/lms`**, verify read-only Door Charts & Papers on **`/examinations`**, request a Gatepass on **`/hostel`**, inspect Bus Stop on **`/transport`**, and submit an Anonymous Grievance on **`/welfare`**.
5. **Min 12–15 (`hod@sit.edu`):** Open **`/compliance`** and **`/cqi/ssr`** to review readiness percentages, download `.xlsx` exports, and generate an AI NAAC SSR draft.

---

## 9. Accreditation Checklist & Super Admin Appendix (`/colleges`)

| Audit Requirement | Route | Artifact to Present or Download |
|---|---|---|
| **Vision, Mission & Mode (NBA 1, NAAC 6)** | `/org` | Institutional Vision, Dept `M1–M3`, Programs, Regulations |
| **PEO, PO & PSO Articulation (NBA 1–2)** | `/outcomes` | PEO-Mission matrix + rationales, 12 POs / 8 UGC POs, PSOs |
| **Curriculum & Course File (NBA 2, NAAC 1)** | `/courses`, `/courses/[id]/course-file` | CO-PO Matrix, 4-Eye Audit Trail (`/workflows/pending`), **Course File `.zip`** |
| **Teaching Delivery & Attendance (NBA 2, NAAC 2)** | `/lms`, `/attendance` | CO-tagged lecture logs, syllabus %, `<75%` shortage records |
| **Exams & Evaluation (NBA 3, NAAC 2.5)** | `/examinations`, `/assessments`, `/rubrics` | Balanced Part A/B/C Papers, Door Seating Charts, Marks & Rubrics |
| **Attainment, Surveys & CQI (NBA 3, NAAC 2.6)** | `/attainment`, `/surveys`, `/cqi`, `/cqi/bos` | Direct + Indirect (`80:20`) Attainment, CQI & BoS minutes |
| **Mentoring & Grievances (NBA 5, UGC/AICTE)** | `/welfare` | `1:20` mentoring logs, Anti-Ragging / POSH / SLA grievance desk |
| **Research, Placements, Alumni & Exports** | `/research`, `/placements`, `/alumni`, `/compliance`, `/cqi/ssr` | **NAAC C3 `.xlsx`**, **NAAC 5.4 `.xlsx`**, **NBA SAR `.xlsx`**, **NAAC SSR `.xlsx`**, **AI SSR Prose** |

**Super Admin Platform Console (`SUPER_ADMIN` only):** Manage multi-tenant colleges (`/colleges`), subscription pricing/invoices (`/colleges/analytics`), and security/audit CSV exports (`/colleges/audit`) outside individual college workspaces.
