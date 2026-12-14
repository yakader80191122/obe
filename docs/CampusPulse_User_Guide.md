# CampusPulse 360 — All-in-One College Tenant User Guide, Role Playbook, AI & Test Manual

**Live Website:** `https://campuspulse360.com` (`https://campuspulse360.com/login` • `https://campuspulse360.com/signup`)  
**API Endpoint:** `https://api.campuspulse360.com`  
**Standards Supported:** NBA Tier I/II SAR • NAAC SSR • NIRF • AISHE • Washington Accord • Autonomous / University / K-12 Regulations  

---

## Table of Contents
1. [What Is CampusPulse 360 & Why Institutions Need It](#1-what-is-campuspulse-360--why-institutions-need-it)
2. [How the Platform Works (Architecture, Flow & Glossary)](#2-how-the-platform-works-architecture-flow--glossary)
3. [Getting Started as a College Tenant (`/signup`, `/login`, `/dashboard`)](#3-getting-started-as-a-college-tenant-signup-login-dashboard)
4. [Global Tools: Navigation, Academic Year Switcher & Excel Sync Hub](#4-global-tools-navigation-academic-year-switcher--excel-sync-hub)
   - [4.1 Sidebar, Quick Find & Role Badges](#41-sidebar-quick-find--role-badges)
   - [4.2 Academic Year Switcher (With Test Example)](#42-academic-year-switcher-with-test-example)
   - [4.3 Global Excel Sync Hub Modal (`⚡ Excel Sync Hub`) + Test Examples](#43-global-excel-sync-hub-modal--excel-sync-hub--test-examples)
   - [4.4 Admissions 3-Sheet Dry-Run Importer (`/admissions`) + Test Example](#44-admissions-3-sheet-dry-run-importer-admissions--test-example)
5. [All Tenant Roles: Access Matrix & Step-by-Step Playbooks](#5-all-tenant-roles-access-matrix--step-by-step-playbooks)
   - [5.1 Complete Role Access Matrix (16 Roles)](#51-complete-role-access-matrix-16-roles)
   - [5.2 IQAC Admin / Principal](#52-iqac-admin--principal)
   - [5.3 Head of Department (HOD)](#53-head-of-department-hod)
   - [5.4 Module Coordinator](#54-module-coordinator)
   - [5.5 Board of Studies (BoS) Member](#55-board-of-studies-bos-member)
   - [5.6 Faculty / Course Instructor & Class Teacher](#56-faculty--course-instructor--class-teacher)
   - [5.7 Chief Librarian (`/library` & `/library/catalog`)](#57-chief-librarian-library--librarycatalog)
   - [5.8 Finance & Accounts Officer (`/finance`)](#58-finance--accounts-officer-finance)
   - [5.9 Hostel Warden (`/hostel`)](#59-hostel-warden-hostel)
   - [5.10 Transport In-Charge (`/transport`)](#510-transport-in-charge-transport)
   - [5.11 HR & Payroll Officer (`/hr`)](#511-hr--payroll-officer-hr)
   - [5.12 Estate & Administration Officer (`/administration`)](#512-estate--administration-officer-administration)
   - [5.13 Training & Placement Officer (`/placements` & `/alumni`)](#513-training--placement-officer-placements--alumni)
   - [5.14 Research Coordinator (`/research`)](#514-research-coordinator-research)
   - [5.15 Student Portal & Parent / Guardian Portal](#515-student-portal--parent--guardian-portal)
6. [All 11 AI & Algorithmic Features (Usage + Test Examples)](#6-all-11-ai--algorithmic-features-usage--test-examples)
7. [Every Module Step-by-Step Guide & Test Cases](#7-every-module-step-by-step-guide--test-cases)
   - [7.1 Phase 1: Governance, Institution Mode, Outcomes & Users](#71-phase-1-governance-institution-mode-outcomes--users)
   - [7.2 Phase 2: Admissions, Students 360°, Courses, Matrices & Maker-Checker](#72-phase-2-admissions-students-360-courses-matrices--maker-checker)
   - [7.3 Phase 3: Timetable, LMS Lesson Plans, Attendance & Examinations](#73-phase-3-timetable-lms-lesson-plans-attendance--examinations)
   - [7.4 Phase 4: Assessments, Rubrics, Exact Attainment Math, Surveys, Remediation & CQI](#74-phase-4-assessments-rubrics-attainment-math-surveys-remediation--cqi)
   - [7.5 Phase 5: Accreditation Exports, SSR Writer & Research](#75-phase-5-accreditation-exports-ssr-writer--research)
   - [7.6 Phase 6: Finance, Library, Hostel, Transport, Welfare, HR, Admin, Placements & Alumni](#76-phase-6-finance-library-hostel-transport-welfare-hr-admin-placements--alumni)
8. [15-Minute End-to-End QA Walkthrough & Seeded Test Credentials](#8-15-minute-end-to-end-qa-walkthrough--seeded-test-credentials)
9. [Accreditation Visit Quick-Reference & Appendix (Super Admin Console)](#9-accreditation-visit-quick-reference--appendix-super-admin-console)

---

## 1. What Is CampusPulse 360 & Why Institutions Need It

### The Problem Institutions Face
Colleges and schools commonly run on disconnected tools: attendance registers in one file, fee billing in accounting software, question marks in scattered Excel sheets, library books in a legacy desktop tool, and accreditation evidence assembled manually right before NBA or NAAC visits. That causes:
* **Duplicate data entry** across admissions, rosters, exams, and finance.
* **Non-auditable OBE calculations** where attainment levels cannot be traced back to individual exam questions and student marks.
* **Broken evidence chains** between Vision/Mission → PEOs → POs → COs → Question Marks → CQI Actions → Placements.
* **Rigid software** that cannot adapt roles or terminology between Engineering, Arts & Science, Universities, and K-12 Schools.

### The CampusPulse Solution (Two Unified Engines on One Database)
> **"CampusPulse combines a deterministic Outcome-Based Education (OBE) & Accreditation Engine with a modular Campus ERP on one shared multi-tenant platform."**

1. **Deterministic OBE & Accreditation Engine:** Connects Vision/Mission → PEOs → POs/PSOs → Bloom-tagged Course Outcomes (COs) → Question Marks → Reproducible CO/PO/PEO Attainment Math → AI Remediation & Closed-Loop CQI → **NBA SAR**, **NAAC SSR**, and **Course File `.zip`** exports.
2. **Modular Campus ERP Suite:** Integrates Admissions, Clash-Free Timetabling, Attendance, LMS Lesson Plans, Examinations & Anti-Cheating Seating, Fees & Finance, Library Circulation & E-Library, Hostel & Gatepasses, Bus Fleet & Transport Routes, Mentoring & Grievances, Research & Ph.D. Supervision, HR & Monthly Payroll, Assets/Vendors/DMS, Placements, and Alumni Outreach under one college login.

---

## 2. How the Platform Works (Architecture, Flow & Glossary)

### 2.1 Multi-Tenant Isolation, Universal Institution Engine & Hybrid RBAC
* **Tenant Isolation (`college_id`):** Every institution receives a strictly isolated workspace—students, courses, ledgers, and staff never cross tenant boundaries.
* **Universal Institution Engine (`/org`):** Switch modes (`Engineering / Technical`, `Autonomous Arts & Science`, `Multi-Disciplinary University`, or `K-12 School`) to dynamically rename terms (*Departments/Wings*, *Courses/Subjects*, *Faculty/Teachers*) and toggle licensed modules.
* **Hybrid RBAC (`/users`):** Combines built-in roles (`IQAC`, `HOD`, `MODULE_COORDINATOR`, `BOS`, `FACULTY`) with unlimited custom roles (`Chief Librarian`, `Finance Officer`, `Hostel Warden`, `Transport In-Charge`, `HR Manager`, `Estate Officer`, `Placement Officer`, `Student Portal`, `Parent Portal`). The sidebar dynamically filters to each user's permitted modules.
* **Same-Origin Proxy Security:** Browser requests route through `/api-proxy/...` on `campuspulse360.com` to `api.campuspulse360.com` using `HttpOnly` signed session cookies plus Bearer tokens.

### 2.2 End-to-End Platform Flow (Chronological Roadmap)

```mermaid
flowchart TD
    subgraph P0["PHASE 0: TENANT PROVISIONING & SETUP"]
        A0["Tenant Signup (/signup) or Login (/login)"]
        A1["Configure Institution Mode, Logo, Vision/Mission & Depts (/org)"]
        A2["Seed Recommended Roles & Create Staff/Student Logins (/users)"]
        A0 --> A1 --> A2
    end

    subgraph P1["PHASE 1: OUTCOMES & CURRICULUM ARCHITECTURE"]
        B1["Define PEOs, 12 POs / 8 UGC POs, PSOs & Mission Matrix (/outcomes)"]
        B2["Create Courses, Bloom COs (K1-K6) & CO-PO/PSO Matrix (/courses)"]
        B3["4-Eye Maker-Checker Approval Queue (/workflows/pending)"]
        A1 --> B1 --> B2 --> B3
    end

    subgraph P2["PHASE 2: COHORT ONBOARDING & SCHEDULING"]
        C1["Dry-Run 3-Sheet Excel Import (/admissions) or Excel Sync Hub"]
        C2["360° Student Dossiers & Verified Docs Vault (/students, /students/id)"]
        C3["Bell Schedule, Auto-Timetable & CBCS Registration (/timetable)"]
        B1 --> C1 --> C2
        B2 & C1 --> C3
    end

    subgraph P3["PHASE 3: DAILY ACADEMICS & CAMPUS ERP"]
        D1["LMS Lecture Delivery Logs & Courseware (/lms)"]
        D2["Daily Attendance & <75% Alerts (/attendance)"]
        D3["Finance (/finance) • Library (/library, /library/catalog) • Hostel (/hostel) • Transport (/transport) • Welfare, HR, Admin"]
        C3 --> D1 & D2
        C1 --> D3
    end

    subgraph P4["PHASE 4: EXAMS, EVALUATIONS & ATTAINMENT LOOP"]
        E1["Blueprint Question Papers & Anti-Cheating Seating (/examinations)"]
        E2["Assessments, Question Marks (/assessments) & Rubrics (/rubrics)"]
        E3["Direct Attainment Engine (/attainment) + Indirect Surveys (/surveys)"]
        E4["AI Remediation (/remediation) & Closed-Loop CQI / BoS (/cqi, /cqi/bos)"]
        D1 & D2 --> E1 --> E2 --> E3 --> E4
    end

    subgraph P5["PHASE 5: OUTCOMES, RESEARCH & ACCREDITATION EXPORTS"]
        F1["Placements (/placements) • Alumni (/alumni) • Research & PhDs (/research)"]
        F2["Course File ZIP & NBA SAR / NAAC SSR .xlsx (/compliance)"]
        F3["AI Qualitative NAAC SSR Narrative Writer (/cqi/ssr)"]
        E4 & F1 --> F2 --> F3
    end
```

### 2.3 Plain-English Glossary

| Term | Meaning | Why It Matters |
|---|---|---|
| **Tenant (`college_id`)** | One independent school, college, or university workspace. | Guarantees isolated data, branding, billing, and custom roles. |
| **Pre-Flight Dry Run** | Zero-write validation before committing Excel rows. | Catches duplicate roll numbers or invalid codes before saving. |
| **Bloom's Taxonomy (K1–K6)** | **K1** Remember, **K2** Understand, **K3** Apply, **K4** Analyze, **K5** Evaluate, **K6** Create. | Prevents exams from testing only rote recall and balances cognitive rigor. |
| **Direct vs Indirect Attainment** | Direct = exam/lab marks; Indirect = 5-point Likert stakeholder surveys. | Standard NBA/NAAC formula blends both (default `80% Direct + 20% Indirect`). |
| **4-Eye Workflow** | Maker-checker approvals (`Draft → Submitted → HOD Approved → BoS Approved`). | Prevents unreviewed changes to curriculum mappings. |
| **Closed-Loop CQI** | Documented diagnosis + action plan when CO/PO falls below target. | Mandatory audit evidence for NBA Criterion 3 & NAAC Criterion 2. |

---

## 3. Getting Started as a College Tenant (`/signup`, `/login`, `/dashboard`)

### Option A: Self-Service New College Signup (`/signup`)
1. Visit `https://campuspulse360.com/signup`.
2. Enter **College Name**, short **Code** (e.g., `SIT`), **Institution Type** (`Engineering / Technical`, `Arts & Science`, `University`, or `K-12 School`), **Subscription Plan** (`Starter`, `Growth`, `Enterprise`), and primary **IQAC Admin Email & Password**.
3. Submit to auto-provision the tenant workspace, default roles, and land directly on **`/dashboard`**.

### Option B: Signing In to Your Institution (`/login`)
1. Visit `https://campuspulse360.com/login` and enter your credentials (or click a Demo Quick-Login button).
2. As you enter a recognized domain/email, the login screen previews your institution's logo/branding.
3. Landing route depends on role:
   * **IQAC, HOD, Module Coordinator, BoS, Faculty, Custom Staff:** Lands on **`/dashboard`** (KPI cards + **Institutional Health Checklist** + **SaaS Billing & Invoices** for IQAC).
   * **Student / Parent Portal:** Lands on **`/students/<your_student_id>`** (`360° Profile & Docs`) with **`Dashboard Hub`** also available.

---

## 4. Global Tools: Navigation, Academic Year Switcher & Excel Sync Hub

### 4.1 Sidebar, Quick Find & Role Badges
* **Role Badge (Top Left):** Displays institution name/logo and your effective role (`HOD`, `Student Portal`, etc.).
* **Quick Find Filter (`🔍 Quick find module...`):** Type any keyword (`hostel`, `bus`, `seating`, `payslip`, `cqi`, `library`) to immediately reveal matching links.
* **6 Collapsible Menu Groups:**
  1. `Academics & Timetable` (`/admissions`, `/timetable`, `/attendance`, `/lms`, `/examinations`)
  2. `Campus & Finance` (`/finance`, `/library`, `/library/catalog`, `/hostel`, `/transport`, `/welfare`)
  3. `Structure & Users` (`/org`, `/outcomes`, `/courses`, `/workflows/pending`, `/students`, `/faculty`, `/users`)
  4. `Exams, Marks & OBE` (`/assessments`, `/rubrics`, `/attainment`, `/attainment/trends`, `/surveys`, `/remediation`)
  5. `Quality, NAAC & Research` (`/cqi`, `/cqi/bos`, `/cqi/ssr`, `/compliance`, `/research`)
  6. `HR, Admin & Alumni` (`/hr`, `/administration`, `/placements`, `/alumni`)

### 4.2 Academic Year Switcher (With Test Example)
* **Location:** Top dark header bar (`📅 Academic Year:` dropdown).
* **Options:** `2026-2027 (Active)` *(default)*, `2025-2026 (Past)`, `2024-2025 (Archived)`, `2027-2028 (Upcoming)`.
* **How It Works:** Writes `obe_academic_year` to `localStorage` and broadcasts `"academic_year_changed"` so `/dashboard`, `/courses`, `/assessments`, `/attainment`, `/examinations`, `/finance`, `/placements`, and `/compliance` refresh for that year.
* **✅ Test Example:** Log in as **`hod@sit.edu`** (password `pw`) → confirm header shows **`2026 - 2027 (Active)`** → open `/examinations` (`Sessions` tab) to see 3 scheduled sessions → switch header dropdown to **`2025 - 2026 (Past)`** → pages reload scoped to `2025-2026` → switch back to **`2026 - 2027 (Active)`** and confirm `2026-2027` sessions reappear.

### 4.3 Global Excel Sync Hub Modal (`⚡ Excel Sync Hub`) + Test Examples
* **Location:** Cyan **`⚡ Excel Sync Hub`** button in the top header bar (available to staff; hidden on Student/Parent portals).
* **Controls:** **Semester Filter** (`All`, `Sem 1`–`Sem 6`) + **4 Modules**:
  1. **`🎓 Students Roster`** (`/sync/excel/templates/students` → bulk upload students)
  2. **`📚 Courses Catalog`** (`/sync/excel/templates/courses` → bulk upload courses)
  3. **`📝 Assessment Marks`** (filters assessments by selected Semester → downloads `marks_template_<id>.xlsx` → uploads question marks, returning `Created`, `Updated`, `Total`, and `Row Warnings`)
  4. **`🎯 CO-PO Matrix`** (filters courses by selected Semester → downloads `copo_matrix_course_<id>.xlsx` template).
* **✅ Test Example A — Students Roster Sync:**
  1. Click **`⚡ Excel Sync Hub`** → **`Students Roster`** → **`📥 Download Template`**.
  2. Add 2 rows using an active Regulation code from `/org` (`26SI091` / `Lakshmi Narayanan` and `26SI092` / `Praveen Kumar`).
  3. Upload `.xlsx` → click **`⚡ Execute Sync`**.
  4. **Expected Result:** **`Created: 2, Total: 2`**; verify both students on `/students`.
* **✅ Test Example B — Semester-Filtered Assessment Marks Sync:**
  1. Open **`⚡ Excel Sync Hub`** → select **`Sem 3`** (or **`All`**) → click **`Assessment Marks`** → choose **`SIT301: CAT-1 (2026-Odd)`**.
  2. Click **`📥 Download Template`**, fill numeric marks (`0..max_marks`, e.g., `Q1=8.5`, `Q2=16`), upload, and click **`⚡ Execute Sync`**.
  3. **Expected Result:** Summary reports upserted rows; `/assessments/<id>/marks` and `/attainment` reflect the imported scores immediately.

### 4.4 Admissions 3-Sheet Dry-Run Importer (`/admissions`) + Test Example
* **How It Works:** Generates a 3-sheet workbook (`Student Admissions`, `Course Enrollments`, `Live Reference`) and validates all rows without saving (`Pre-Flight Dry Run`) before committing.
* **✅ Test Example:** Log in as **`hod@sit.edu`** → open `/admissions` → click **`Download College Excel Template`** → add 1 valid student row (from `Live Reference` sheet) and 1 row with fake regulation `BAD-REG-999` → upload → verify the red error warning catches `BAD-REG-999` with zero DB writes → fix the code, re-upload, and click **`Commit Admissions & Enrollments`**.

---

## 5. All Tenant Roles: Access Matrix & Step-by-Step Playbooks

### 5.1 Complete Role Access Matrix (16 Roles)

| Role | Focus | Permitted Sidebar Areas & Key Capabilities |
|---|---|---|
| **IQAC Admin / Principal** | Institution setup, billing & compliance | Wildcard (`*`) access across **all modules** + SaaS Plan/Invoice panel on `/dashboard` |
| **HOD** | Department curriculum, staff & quality | `/org`, `/outcomes`, `/courses`, `/workflows/pending` (HOD approve), `/students`, `/faculty`, `/admissions`, `/timetable`, `/attendance`, `/lms`, `/examinations`, `/assessments`, `/rubrics`, `/attainment`, `/cqi`, `/compliance`, `/research`, `/placements`, `/alumni`, `/welfare`, `/hr` (leave approve), `/administration` (DMS) |
| **Module Coordinator** | Subject-group OBE, LMS & exams | `/org`, `/outcomes`, `/courses`, `/workflows/pending`, `/students`, `/faculty`, `/timetable`, `/lms` (RW), `/examinations` (RW), `/assessments`, `/rubrics`, `/attainment`, `/cqi`, `/compliance` |
| **BoS Member** | Syllabus review & BoS signoff | `/org`, `/outcomes`, `/courses`, `/workflows/pending` (BoS approve), `/faculty`, `/lms` (RW), `/examinations` (RW), `/assessments`, `/rubrics`, `/attainment`, `/cqi`, `/cqi/bos`, `/compliance`, `/research` |
| **Faculty / Class Teacher** | Classes, LMS, marks, mentoring & leave | `/dashboard`, `/faculty`, `/timetable`, `/attendance`, `/lms` (RW), `/examinations` (Paper Gen + Read Charts), `/courses`, `/assessments`, `/rubrics`, `/attainment`, `/surveys`, `/remediation`, `/cqi`, `/library` (Browse), `/welfare`, `/research`, `/hr` (own leave/payslips). *Class Teacher* adds `sis.profiles.edit` on `/students` |
| **Chief Librarian** | Catalog, barcodes, circulation & fines | `/dashboard`, `/library`, `/library/catalog`, `/students`, `/hr` (own leave/payslip) |
| **Finance & Accounts Officer** | Fee heads, payment receipts & dues | `/dashboard`, `/finance`, `/students`, `/hr` (own leave/payslip) |
| **Hostel Warden** | Blocks, rooms, bed allotments & gatepasses | `/dashboard`, `/hostel`, `/students`, `/welfare` (grievances), `/hr` |
| **Transport In-Charge** | Buses/vans, expiry alerts, stops & passes | `/dashboard`, `/transport`, `/students`, `/hr` |
| **HR & Payroll Officer** | Staff roster, leave approvals & payroll | `/dashboard`, `/hr` |
| **Estate & Admin Officer** | Assets, AMC, vendors, POs & DMS | `/dashboard`, `/administration`, `/hr` (own leave) |
| **Placement Officer (TPO)** | Companies, drives, offers & alumni | `/dashboard`, `/placements`, `/alumni`, `/students`, `/hr` |
| **Research Coordinator** | Publications, H-index, patents & Ph.D.s | `/dashboard`, `/research`, `/compliance`, `/hr` |
| **Student Portal** | Personal 360° campus & academic self-service | `/dashboard`, `/students/[own_id]`, `/timetable` (+ CBCS reg), `/lms` (RO), `/examinations` (RO), `/library`, `/library/catalog`, `/hostel` (+ gatepass req), `/transport` (RO), `/welfare` (+ grievance submit) |
| **Parent / Guardian Portal** | Child attendance, dues, bus & progress | Same self-service view as linked Student (monitoring + grievance submit) |

---

### 5.2 IQAC Admin / Principal
1. **Review Onboarding & Billing (`/dashboard`):** Check the **Institutional Health Checklist** gaps and manage your subscription plan / paid & unpaid GST invoices in the **SaaS Subscription & Billing** banner.
2. **Configure Identity & Structure (`/org`):** Upload Logo & Color, write Vision & Mission, select **`🏫 Mode:`** (`Engineering`, `Arts & Science`, `University`, `K-12 School`), add **Departments (`M1–M3`)**, **Programs**, and **Regulations**.
3. **Define Outcomes (`/outcomes`):** Add PEOs, map PEOs to Department Missions (`1–3` + rationale), click **`Load NBA Standard 12 POs`**, and add branch PSOs.
4. **Provision Roles & Logins (`/users`):** Click **`Seed Recommended Roles`**, create **`+ Custom Role`** presets, add staff/student accounts, and bind `linked_student_id` for Student/Parent logins.
5. **Run Audits & Exports (`/workflows/pending`, `/compliance`, `/cqi/ssr`):** Approve workflows, verify NBA SAR / NAAC SSR readiness gauges, draft AI narratives, and download `.xlsx` workbooks.

### 5.3 Head of Department (HOD)
1. **Verify Faculty Roster (`/faculty`):** Filter department teachers by qualification (`Ph.D.`, `NET/SET`) and role.
2. **Manage Courses & Matrices (`/courses`):** Add courses under Regulations, define Bloom COs (`K1–K6`), fill CO-PO/PSO matrices, and verify **Course File `.zip`** readiness (`/courses/[id]/course-file`).
3. **Approve Pending Curriculum (`/workflows/pending`):** Review submitted COs/matrices and click **`Approve (HOD)`**.
4. **Schedule Classes & Electives (`/timetable`):** Seed bell slots, add rooms, create sections, click **`🤖 Auto-Generate Timetable`**, and open CBCS elective windows.
5. **Oversee Delivery, Exams & CQI (`/lms`, `/examinations`, `/attainment`, `/cqi`):** Track lecture progress, manage exam halls/seating charts, inspect attainment bars, and create/approve CQI action plans.
6. **Approve Leaves, Mentoring & Placements (`/hr`, `/welfare`, `/placements`, `/research`):** Approve staff leave applications in `/hr` and verify research papers in `/research`.

### 5.4 Module Coordinator
1. Review subject-group courses and outcomes (`/courses`, `/outcomes`) and advance `MODULE_COORDINATOR` items in `/workflows/pending`.
2. Coordinate unit lesson plans & materials in `/lms`, create exam halls/sessions & seating charts in `/examinations`, review CAT question papers & marks in `/assessments`, and verify `/attainment` + `/compliance`.

### 5.5 Board of Studies (BoS) Member
1. Audit Regulations, PEO/PO/PSO mappings, and CO-PO matrices (`/outcomes`, `/courses`).
2. Grant final signoff (**`Approve (BoS)`**) or **`Request Changes`** in `/workflows/pending`.
3. Record formal BoS meetings, `% syllabus updated`, and resolution notes in **`BoS Curriculum Log`** (`/cqi/bos`).
4. Review LMS delivery (`/lms`), exam blueprints (`/examinations`), research (`/research`), and compliance exports (`/compliance`).

### 5.6 Faculty / Course Instructor & Class Teacher
1. **View Timetable (`/timetable`):** Toggle **`My Schedule`** to see your weekly periods, rooms, and sections.
2. **Log Lessons & Materials (`/lms`):** Pick Course + Term → **`+ Log Lecture Delivery`** (`Date`, `Unit`, `Topic`, `Duration`, `Pedagogy`, `CO`) and upload Notes/Slides/Assignments.
3. **Take Daily Attendance (`/attendance`):** Select Course, Date, Hour → mark `P / A / L / OD` → save session & check `<75%` alerts.
4. **Generate Exam Papers (`/examinations`):** Use **Question Paper Generator** to build & print balanced Part A/B/C blueprints (`Add Hall` and `Seating Generation` stay restricted to HOD/Coordinator/BoS/IQAC).
5. **Assessments, Rubrics & Marks (`/assessments`, `/rubrics`):** Create CAT/Lab/End-Sem assessments, tag questions to COs & Bloom (`K1–K6`), score practicals via Rubrics, and enter marks manually or via **Excel Sync Hub**.
6. **Attainment & Remediation (`/attainment`, `/remediation`):** Review CO achievement and run AI Remediation drills for struggling learners.
7. **Mentoring, Research & Self-Service (`/welfare`, `/research`, `/hr`):** Log mentoring/PTM notes, submit publications/patents, apply for leave, and download monthly **Payslip PDFs**. (*Class Teachers also get student profile/doc edit access on `/students`*).

### 5.7 Chief Librarian (`/library` & `/library/catalog`)
1. **Catalog (`/library/catalog`):** Add physical books, reference books, e-books (with `Digital URL`), and journals; auto-generate accession barcodes (`ACC-1001+`) and add extra copies.
2. **Circulation Desk (`/library`):** Set lending quotas/Loan Days/Daily Overdue Fine (`₹/day`), issue books by barcode to Students or Staff, process Returns/Renewals, and mark overdue fines paid.

### 5.8 Finance & Accounts Officer (`/finance`)
1. Define batch/program **Fee Structures** (`Tuition`, `Lab`, `Library`, `Exam`) by Academic Year & Quota.
2. Look up students by Roll No or `PAID / PARTIAL / UNPAID` filter, collect payments (`UPI`, `Net Banking`, `Card`, `NEFT`, `Cash`, `DD` + Transaction Ref), and print official **QR Receipts**.

### 5.9 Hostel Warden (`/hostel`)
1. Register **Hostel Buildings** (`Boys / Girls / Co-Ed`) and **Rooms** (`room_number`, `floor`, `room_type`, `capacity`, `monthly_fee`).
2. Allocate student beds + Mess Plans (`VEG`, `NON_VEG`, `JAIN`, `NONE`) and process **`Vacate`**.
3. Review student **Gatepasses** (`PENDING` → **`Approve`** / **`Reject`** → **`Mark Returned`**).

### 5.10 Transport In-Charge (`/transport`)
1. Register **Buses / Vans** (capacity, driver/attendant phone, GPS ID, Insurance/FC dates with **30-day expiry alerts**).
2. Create **Routes** & ordered pickup/drop **Stops** (`Stop Order`, timings, stop fee).
3. Allocate student bus seats (with capacity enforcement and K-12 Authorized Guardian Pickup details).

### 5.11 HR & Payroll Officer (`/hr`)
1. Click **`Sync Staff Users`** to generate `EmployeeProfile` records; add qualifications, PAN, UAN/PF, and Bank/IFSC.
2. Seed Leave Types (`CL`, `ML`, `EL`, `OD`, `LWP`), verify balances, and approve/reject leave applications.
3. Configure Salary Components (`DA`, `HRA`, `AGP`, `PF`, `PT`, `TDS`) & employee Basic Pay → click **`Execute Monthly Payroll Draft`** (auto-deducts LWP) → **`Finalize`** → export **Bank Register `.xlsx`** & **PDF Payslips**.

### 5.12 Estate & Administration Officer (`/administration`)
1. Track IT/Lab/Furniture **Fixed Assets** (`<60-day` Warranty/AMC alerts) and maintenance service logs.
2. Manage GST **Vendors** and advance **Purchase Requisitions** through `HOD → Finance → Official PO`.
3. Upload compliance PDFs (`<= 10 MB`) in **DMS** and track **MoUs** with 60-day renewal warnings.

### 5.13 Training & Placement Officer (`/placements` & `/alumni`)
1. Register corporate **Companies**, schedule **Campus Drives** (`Min CGPA`, `CTC`, branches), record **Placement/Internship/PPO Offers**, and track **GATE/Higher Studies & Startups** on `/placements`.
2. Migrate graduated batches cleanly via **`Migrate Graduated Cohort`**, run Alumni Events/RSVPs & Endowments, and export **`NAAC 5.4 (.xlsx)`** on `/alumni`.

### 5.14 Research Coordinator (`/research`)
1. Record `SCI / SCOPUS / IEEE / UGC_CARE` **Publications** (DOI, IF, citations → live H-Index) with **`Verify`** workflow.
2. Track **Patents** (`FILED → PUBLISHED → GRANTED`), **Funded Grants**, and **Ph.D. Scholar Milestones**; export **`NAAC Criterion 3 (.xlsx)`**.

### 5.15 Student Portal & Parent / Guardian Portal
1. **Home & 360° Dossier (`/dashboard`, `/students/<own_id>`):** Inspect Attendance %, Fee Balance, Hostel/Bus status, and upload certificates in Document Vault.
2. **Timetable & Electives (`/timetable`):** View weekly classes & rooms; submit open **CBCS Elective** choices.
3. **LMS & Exams (`/lms`, `/examinations`) *(Read-Only)*:** View enrolled courses' lesson delivery logs & download lecture notes/slides; view exam sessions, paper blueprints, and **Hall Door Seating Charts** (your hall, bench #, and Left/Right seat).
4. **Library (`/library`, `/library/catalog`):** Browse catalog, launch E-Resources, reserve books, and track due dates/fines.
5. **Hostel, Bus & Welfare (`/hostel`, `/transport`, `/welfare`):** Check room/bus stop details, **Request Hostel Gatepass**, view mentoring logs, and submit trackable or **Anonymous Grievances**.

---

## 6. All 11 AI & Algorithmic Features (Usage + Test Examples)

> **Note:** LLM-backed tools (`1–5`, `9–11`) use the server's configured `LLMClient` (`GROQ_API_KEY` / `NVIDIA_API_KEY` / `OPENROUTER_API_KEY` / Azure OpenAI). Deterministic engines (`6–8` + Attainment Math) work offline with zero external keys.

| # | AI / Automation Engine | Route | How to Use | Test Example (Input → Expected Outcome) |
|---|---|---|---|---|
| **1** | **AI Outcomes & PO-PEO Alignment** | `/outcomes` | Select Regulation → click **`AI Generate PEOs / POs / PSOs`** → review drafts → click **`AI Map PO-PEO`**. | Regulation `SIT-R2026-1`, Guidance `"Cloud Native Systems & Applied AI"` → drafts structured PEO/PO/PSO statements + weighted PO-PEO rationales. |
| **2** | **AI CO Generator & Refiner** | `/courses` | Pick Course with syllabus text → **`Generate COs`** → **`Refine COs`**. | Syllabus `"Trees, AVL, Graphs, Dijkstra, DP"` → produces measurable Bloom `K2–K5` COs (`"Analyze shortest-path algorithms..."`). |
| **3** | **AI CO-PO/PSO Mapping Suggester** | `/courses/[id]/matrix` | Open course matrix with COs → click **`AI Suggest Mappings`**. | Open `SIT301` → suggests `Weight = 3` on `CO3 ↔ PO2`, `CO4 ↔ PO3` with justifications. |
| **4** | **AI Question Paper Smart-Tagger** | `/assessments/[id]/paper` | Upload `.pdf` or paste raw exam text → **`AI Smart-Tag`**. | Paste `"Q1. Define Big-O (2M)\nQ2. Analyze Dijkstra (10M)\nQ3. Design LRU cache (13M)"` → auto-tags `K1/K4/K6` + `CO1/CO3/CO4` + marks. |
| **5** | **AI Question Bank Generator** | `/assessments/[id]/paper` | Pick CO, Bloom (`K1–K6`), Type (`mcq`/`short`/`case_study`), Topic → **`Generate Questions`**. | CO `CO3`, `K4`, `case_study`, `"Database Deadlock Recovery"` → outputs scenario, 2–3 sub-questions, marks & model answers. |
| **6** | **Blueprint Question Paper Generator** | `/examinations` | Tab 1 → select Course & Session → title/duration/marks → **`Generate Balanced Paper`**. | Course `SIT301`, `180 mins`, `100M` → saves Part A (`10×2` K1–K2), Part B (`5×13` Either/Or K3–K4), Part C (`1×15` K5–K6) ready to print. |
| **7** | **Anti-Cheating Bipartite Seating** | `/examinations` | Tab 2 → pick Session, >=2 Courses & Halls → **`Run Anti-Cheating Seating`** → open Hall chart. | Session `Day 1`, Courses `SIT301 + SIT302`, Halls `LH-101, LH-102` → interleaves Left/Right seats with 0 same-course neighbors + printable Door Chart. |
| **8** | **Auto Timetable Generator** | `/timetable` | Pick Section → click **`🤖 Auto-Generate Timetable`** → assign hrs/week, faculty & rooms. | Section `SIT-CSE-A`, `SIT301 (4h)`, `SIT302 (3h)` → builds clash-free Mon–Fri grid showing Faculty Names & Room Codes. |
| **9** | **AI Student Remediation** | `/remediation` | Select Regulation & Course → inspect at-risk heatmap → **`Generate AI Remediation Plan`**. | Course `SIT301` → highlights students scoring `<50%` on `CAT-1`, flags weak Bloom levels (`K2/K4`), and generates teacher plan + student practice drills. |
| **10** | **AI CQI Action Plan Drafter** | `/cqi` | Pick Regulation & Term (`2026-Odd`) → **`Run AI CQI Analysis`** (IQAC/HOD) → **`Approve`**. | Regulation `SIT-R2026-1`, `2026-Odd` → diagnoses `<70%` CO gap (`58.5%`), drafts remedial action plan, approves to `APPROVED`. |
| **11** | **AI NAAC SSR Narrative Writer** | `/cqi/ssr` | Pick Regulation, Criterion (`criterion_2_6`), Academic Years, Guidance → **`Generate Narrative`**. | Years `2025-2026, 2026-2027` → compiles live attainment metrics, Bloom spread & CQI closures into NAAC SSR prose. |

---

## 7. Every Module Step-by-Step Guide & Test Cases

### 7.1 Phase 1: Governance, Institution Mode, Outcomes & Users
* **Dashboard & Billing (`/dashboard`):** View KPIs, setup checklist, and (IQAC) upgrade tier or inspect paid/unpaid invoices. *Test:* Log in as IQAC → confirm checklist step counts match live DB totals.
* **Vision & Org (`/org`):** Set Branding/Vision/Mission, Institution Mode, Departments (`M1–M3`), Programs, Regulations. *Test:* Add Dept `AIDS` (`AI & Data Science`) + Program `B.Tech AI & DS` (`4 yrs`) → confirm it shows in `/outcomes`.
* **Outcomes (`/outcomes`, `/regulations/[id]/outcomes`):** Create PEOs, PEO-Mission `1–3` weights + rationales, 12 POs / 8 UGC POs, and PSOs. *Test:* Set `PEO1 ↔ M1 = 3` on `SIT-R2026-1` and reload to verify persistence.
* **Faculty Directory (`/faculty`) & Users (`/users`):** Filter teaching roster alone on `/faculty`; seed roles & bind `linked_student_id` on `/users`. *Test:* Filter `/faculty` by `Ph.D.` → verify only Ph.D. staff render.

### 7.2 Phase 2: Admissions, Students 360°, Courses, Matrices & Maker-Checker
* **Admissions (`/admissions`):** Track intake/quotas and commit dry-run 3-sheet Excel imports.
* **Students 360° & Docs Vault (`/students`, `/students/[id]`):** View Attendance %, Fee Balance, Hostel/Bus status, and verify student PDF uploads (`<= 5 MB`). *Test:* Upload `Bonafide.pdf` as `student@sit.edu`, then click **`Verify`** as `hod@sit.edu`.
* **Courses, COs, Matrices & Course File (`/courses`, `/courses/[id]/matrix`, `/courses/[id]/course-file`):** Create courses, add Bloom COs, map `1–3` CO-PO/PSO weights, and download **Course File `.zip`**. *Test:* Open `SIT301` → `/courses/[id]/course-file` → verify checklist completeness & export `.zip`.
* **Pending Approvals (`/workflows/pending`):** Review submitted curriculum items and advance `Submitted → HOD Approved → BoS Approved`.

### 7.3 Phase 3: Timetable, LMS Lesson Plans, Attendance & Examinations
* **Timetable & CBCS (`/timetable`):** Seed bell templates, manage rooms & sections, print schedules (`My Schedule`), and open CBCS elective windows.
* **LMS & Lesson Plans (`/lms`):** Select Course & Term → log lecture delivery (`Unit`, `Topic`, `Duration`, `Pedagogy`, `CO`) and publish PDFs/slides. *Test:* Log Unit 5 as `faculty@sit.edu` → sign in as `student@sit.edu` → verify read-only visibility scoped to enrolled courses only (`2` on SIT, `5` on Alpha).
* **Attendance (`/attendance`):** Mark `P / A / L / OD` per date/hour slot and track `<75%` condonation alerts. *Test:* Mark `26SI003` `ABSENT` on `SIT301` → verify percentage updates in shortage list.
* **Examinations & Seating (`/examinations`):** 4 tabs (`Blueprint Papers`, `Anti-Cheating Seating`, `Exam Halls`, `Timetable Sessions`). *Test:* Open as `student@sit.edu` → confirm saved papers, sessions & door charts display cleanly without write forms.

### 7.4 Phase 4: Assessments, Rubrics, Exact Attainment Math, Surveys, Remediation & CQI
* **Assessments & Question Marks (`/assessments`, `/assessments/[id]/paper`, `/marks`):** Create `CAT-1 / CAT-2 / END_SEM`, define CO/Bloom questions, and score via interactive grid or Excel Sync.
* **Rubrics (`/rubrics`, `/assessments/[id]/rubric`):** Build 4-level criterion rubrics and score practical/viva evaluations.
* **CO-PO Attainment Engine (`/attainment`, `/attainment/trends`):**
  * **Exact Deterministic Math (`backend/app/engine/attainment.py`):** Splits **Internal (`is_external=False`)** vs **External (`is_external=True`)**; calculates **Band** (`% students >= 60% target`) or **Average** (`mean %`); converts via **Discrete (`>=70%→3, >=60%→2, >=50%→1`)** or **Continuous (`3 × pct/100`)**; blends Internal/External (default `20:80`); rolls CO → PO/PSO using `weighted_avg`, `nba_scaled`, `simple_avg`, or `credit_weighted`; blends **Direct + Indirect (`80:20`)** and rolls PO → **PEO Attainment**.
  * *Test:* Open `/attainment` for `SIT301` → toggle **Configure Formulas** between `band` & `average` and verify live CO recalculation; check `/attainment/trends` for YoY curves.
* **Indirect Surveys (`/surveys`, `/surveys/[id]/fill`):** Launch Course Exit / Exit / Alumni / Employer Likert surveys via shareable links (`band_mean`, `linear_mean`, or `threshold_pct_band`).
* **CQI & BoS Log (`/cqi`, `/cqi/bos`):** Track unmet CO/PO actions and BoS syllabus revisions (`% revised`, resolution notes).

### 7.5 Phase 5: Accreditation Exports, SSR Writer & Research
* **Compliance Hub (`/compliance`):** Check live **NBA SAR Readiness %** and **NAAC SSR Readiness %** with fix links; download **NBA SAR `.xlsx`** and **NAAC SSR `.xlsx`**.
* **AI SSR Narrative (`/cqi/ssr`):** Draft audit-ready NAAC Criterion 2.6 narratives backed by live attainment and CQI records.
* **Research (`/research`):** Log `SCI / SCOPUS / IEEE` papers (auto **H-index** + IQAC/HOD verify), Patents, Funded Grants, Ph.D. scholar milestones, and export **`NAAC Criterion 3 (.xlsx)`**.

### 7.6 Phase 6: Finance, Library, Hostel, Transport, Welfare, HR, Admin, Placements & Alumni
* **Finance (`/finance`):** Set Program Fee Structures, filter `PAID / PARTIAL / UNPAID` ledgers, record `UPI / NetBanking / Card / Cash` installments, and print receipts. *Test:* Collect `₹10,000` (`UPI-TEST-901`) on a `PARTIAL` student ledger and confirm balance decreases instantly.
* **Library Circulation (`/library`) & Book Catalog (`/library/catalog`):** Separate Catalog (ISBN, barcode generation, Reference locks, E-Resource links, Holds) and Circulation Desk (quotas, issue/return, `₹/day` overdue fines). *Test:* View seeded `25-day` overdue circulation (`accrued_overdue_fines` live) and open E-Resource URL on the ML e-book.
* **Hostel (`/hostel`) & Transport (`/transport`) *(also combined at `/campus-services`)*:** Separate Hostel Blocks/Rooms/Beds/Mess/Gatepasses from Transport Vehicles (30-day Insurance/FC alerts), Routes, Stops, and Bus Seat Passes. *Test:* Request a Gatepass as `student@sit.edu` on `/hostel` → approve & mark returned as `hod@`/`iqac@`; inspect `BUS-02` 15-day compliance alert on `/transport`.
* **Welfare (`/welfare`):** Pair `1:20` mentors, log counseling/PTMs, and resolve SLA-tracked/anonymous grievances (`Anti-Ragging`, `POSH`, `Academic`, `Hostel`).
* **HR & Payroll (`/hr`):** Sync staff, manage leave balances/approvals, run LOP-adjusted monthly payroll, finalize & export Bank Register `.xlsx` + PDF payslips.
* **Administration & DMS (`/administration`):** Track AMC/Warranty assets (`<60d` alerts), approved GST vendors, PR → PO approvals, DMS compliance PDFs, and MoUs.
* **Placements (`/placements`) & Alumni (`/alumni`):** Manage companies, drives, CTC offers, GATE/startup progression, graduated cohort migration, events/RSVPs, contributions, and **`NAAC 5.4 (.xlsx)`**.

---

## 8. 15-Minute End-to-End QA Walkthrough & Seeded Test Credentials

All seeded multi-role test logins below use password **`pw`**:

### College 1 — Alpha College of Engineering (`ALPHA`)
| Role | Email | Role | Email |
|---|---|---|---|
| **HOD** | `hod@alpha.edu` | **Module Coordinator** | `mc@alpha.edu` |
| **BoS Member** | `bos@alpha.edu` | **Faculty** | `faculty@alpha.edu` |
| **Student Portal** | `student@alpha.edu` | *(Primary IQAC login uses its configured password)* | — |

### College 2 — Sethu Engineering College (`SIT`)
| Role | Email | Role | Email |
|---|---|---|---|
| **HOD** | `hod@sit.edu` | **Module Coordinator** | `mc@sit.edu` |
| **BoS Member** | `bos@sit.edu` | **Faculty** | `faculty@sit.edu` |
| **Class Teacher** | `ct@sit.edu` | **Student Portal (`26SI001`)** | `student@sit.edu` |

### Quick 15-Minute Verification Flow
1. **Min 0–3 (`hod@sit.edu`):** Check **Dashboard**, test **Academic Year** (`2026-2027` → `2025-2026` → `2026-2027`), inspect **`/faculty`**, approve a workflow in **`/workflows/pending`**, check **`/attainment`** & **`/cqi`**.
2. **Min 3–6 (`faculty@sit.edu`):** Check **`/timetable`** (`My Schedule`), add Unit 5 log in **`/lms`**, mark attendance in **`/attendance`**, generate a paper in **`/examinations`**, download a marks template via **`⚡ Excel Sync Hub`**.
3. **Min 6–9 (`hod@alpha.edu` / `iqac`):** Check Door Seating Charts on **`/examinations`**, browse **`/library/catalog`** & **`/library`**, check **`/hostel`** & **`/transport`**, and review **`/placements`**, **`/research`**, **`/hr`**.
4. **Min 9–12 (`student@sit.edu`):** Verify landing on **Student 360° Profile** (`/students/<id>`), read-only enrolled courses on **`/lms`**, read-only exams & door charts on **`/examinations`**, submit a Gatepass on **`/hostel`**, inspect Bus Stop on **`/transport`**, and file an Anonymous Grievance on **`/welfare`**.
5. **Min 12–15 (`hod@sit.edu`):** Open **`/compliance`** and **`/cqi/ssr`** to inspect readiness scores, download `.xlsx` workbooks, and generate an AI NAAC SSR draft.

---

## 9. Accreditation Visit Quick-Reference & Appendix (Super Admin Console)

### Accreditation Evidence Checklist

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

### Appendix: Super Admin Platform Console (`/colleges`, `/colleges/analytics`, `/colleges/audit`)
Platform operators (`SUPER_ADMIN`) manage multi-tenant licensing outside any single college workspace:
* **`/colleges`:** Provision institutions, toggle licensed ERP modules per tenant, and bootstrap initial `IQAC` logins.
* **`/colleges/analytics`:** Inspect subscription tiers (`INR` / `AED` / `USD`), active paid tenants, MRR/ARR, and feature gates.
* **`/colleges/audit`:** Audit authentication events and cross-tenant isolation logs.
