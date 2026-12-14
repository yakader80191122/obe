# CampusPulse — Complete Platform User Guide & Architecture Playbook

**Platform:** CampusPulse (Autonomous Campus ERP & Outcome-Based Education SaaS)  
**Live Portal:** `https://campuspulse360.com` (`https://campuspulse360.com/login` • `https://campuspulse360.com/signup`)  
**Role-by-Role Handbook:** See [CampusPulse_Tenant_All_Roles_Step_By_Step_Guide.md](./CampusPulse_Tenant_All_Roles_Step_By_Step_Guide.md) for step-by-step tenant workflows across all roles.  
**All Features, AI, Excel Sync & Test Cases:** See [CampusPulse_All_Features_AI_Excel_Test_Guide.md](./CampusPulse_All_Features_AI_Excel_Test_Guide.md) for AI usage, Excel Sync, Academic Year switching, and concrete test examples.  
**API Endpoint:** `https://api.campuspulse360.com`  
**Standards Supported:** NBA Tier I/II SAR • NAAC SSR • NIRF • AISHE • Washington Accord • CBSE / ICSE / Autonomous Regulations

---

## Table of Contents
1. [What Is CampusPulse & Why We Need It](#1-what-is-campuspulse--why-we-need-it)
2. [How CampusPulse Works (Architecture & Core Concepts)](#2-how-campuspulse-works-architecture--core-concepts)
3. [End-to-End Platform Flow (Chronological Roadmap)](#3-end-to-end-platform-flow-chronological-roadmap)
4. [Plain-English Glossary](#4-plain-english-glossary)
5. [Platform Entry, Super Admin & Global Tools](#5-platform-entry-super-admin--global-tools)
   - [5.1 Login, Self-Service Institution Signup & In-App Guide (`/login`, `/signup`, `/guide`)](#51-login-self-service-institution-signup--in-app-guide)
   - [5.2 Super Admin Tenant Console, Revenue Tiers & Security Audit (`/colleges`, `/colleges/analytics`, `/colleges/audit`)](#52-super-admin-tenant-console-revenue-tiers--security-audit)
   - [5.3 Dashboard Hub & Student 360° Overview (`/dashboard`, `/students/[id]`)](#53-dashboard-hub--student-360-overview)
   - [5.4 Global Excel Sync Center (Sidebar Modal)](#54-global-excel-sync-center)
6. [Phase 1: Governance, Institution Mode & OBE Foundations](#6-phase-1-governance-institution-mode--obe-foundations)
   - [6.1 Vision, Org Structure & Universal Institution Mode (`/org`)](#61-vision-org-structure--universal-institution-mode)
   - [6.2 Outcomes Framework — PEO, PO & PSO (`/outcomes`, `/regulations/[id]/outcomes`)](#62-outcomes-framework--peo-po--pso)
   - [6.3 Faculty Directory (`/faculty`) & Users / Dynamic RBAC (`/users`)](#63-faculty-directory-faculty--users--dynamic-rbac-users)
7. [Phase 2: Admissions, Student Master & Curriculum Setup](#7-phase-2-admissions-student-master--curriculum-setup)
   - [7.1 Admissions & Cohort Onboarding (`/admissions`)](#71-admissions--cohort-onboarding)
   - [7.2 Students Master Directory, 360° Profiles & Document Vault (`/students`, `/students/[id]`)](#72-students-master-directory-360-profiles--document-vault)
   - [7.3 Courses, Bloom COs, CO-PO Matrix & Course File ZIP (`/courses`, `/courses/[id]/matrix`, `/courses/[id]/course-file`)](#73-courses-bloom-cos-co-po-matrix--course-file-zip)
   - [7.4 Pending Approvals — 4-Eye Maker-Checker Queue (`/workflows/pending`)](#74-pending-approvals--4-eye-maker-checker-queue)
8. [Phase 3: Daily Academics & Classroom Operations](#8-phase-3-daily-academics--classroom-operations)
   - [8.1 Timetable & CBCS Course Registration (`/timetable`)](#81-timetable--cbcs-course-registration)
   - [8.2 LMS, Lesson Plans & Lecture Delivery (`/lms`)](#82-lms-lesson-plans--lecture-delivery)
   - [8.3 Daily Attendance & <75% Shortage Alerts (`/attendance`)](#83-daily-attendance--75-shortage-alerts)
   - [8.4 Examinations, Blueprint Question Papers & Anti-Cheating Seating (`/examinations`)](#84-examinations-blueprint-question-papers--anti-cheating-seating)
9. [Phase 4: Assessments, Rubrics, Attainment Math & AI CQI](#9-phase-4-assessments-rubrics-attainment-math--ai-cqi)
   - [9.1 Assessments, Question Papers & Marks Entry (`/assessments`, `/assessments/[id]/marks`, `/assessments/[id]/paper`)](#91-assessments-question-papers--marks-entry)
   - [9.2 Rubrics Templates & Qualitative Scoring (`/rubrics`, `/assessments/[id]/rubric`)](#92-rubrics-templates--qualitative-scoring)
   - [9.3 CO-PO Attainment Engine, PO/PEO Trends & Exact Formulas (`/attainment`, `/attainment/trends`, `/courses/[id]/attainment`, `/regulations/[id]/attainment`)](#93-co-po-attainment-engine-popeo-trends--exact-formulas)
   - [9.4 Indirect Stakeholder Surveys (`/surveys`, `/surveys/[id]/fill`)](#94-indirect-stakeholder-surveys)
   - [9.5 AI Student Remediation (`/remediation`)](#95-ai-student-remediation)
   - [9.6 CQI Action Center & BoS Curriculum Log (`/cqi`, `/cqi/bos`, `/regulations/[id]/cqi`)](#96-cqi-action-center--bos-curriculum-log)
10. [Phase 5: Accreditation Exports, SSR Writer & Research](#10-phase-5-accreditation-exports-ssr-writer--research)
    - [10.1 Quality, Accreditation & Compliance Hub (`/compliance`)](#101-quality-accreditation--compliance-hub)
    - [10.2 AI Qualitative NAAC SSR Narrative Writer (`/cqi/ssr`)](#102-ai-qualitative-naac-ssr-narrative-writer)
    - [10.3 Research, Publications, Grants & Ph.D. Scholars (`/research`)](#103-research-publications-grants--phd-scholars)
11. [Phase 6: Campus Finance, Library, Services, Welfare, HR, Admin & Alumni](#11-phase-6-campus-finance-library-services-welfare-hr-admin--alumni)
    - [11.1 Fees & Campus Finance (`/finance`)](#111-fees--campus-finance)
    - [11.2 Library Circulation & Catalog (`/library` & `/library/catalog`)](#112-library-circulation--catalog-library--librarycatalog)
    - [11.3 Hostel & Transport Fleet (`/hostel`, `/transport`, `/campus-services`)](#113-hostel--transport-fleet-hostel-transport-campus-services)
    - [11.4 Welfare, Mentoring & Statutory Grievances (`/welfare`)](#114-welfare-mentoring--statutory-grievances)
    - [11.5 HR, Staff Profiles, Leave & Payroll (`/hr`)](#115-hr-staff-profiles-leave--payroll)
    - [11.6 Administration, Fixed Assets, Purchase Orders & DMS (`/administration`)](#116-administration-fixed-assets-purchase-orders--dms)
    - [11.7 Placements & Career Progression (`/placements`)](#117-placements--career-progression)
    - [11.8 Alumni Network & Outreach (`/alumni`)](#118-alumni-network--outreach)
12. [Accreditation Visit Quick-Reference Checklist](#12-accreditation-visit-quick-reference-checklist)

---

## 1. What Is CampusPulse & Why We Need It

### The Problem Institutions Face
Most schools, autonomous colleges, and universities run on fragmented tools: an attendance sheet in one file, fee receipts in accounting software, question marks in scattered Excel sheets, library records in another desktop app, and accreditation proof assembled manually in panic weeks before an NBA or NAAC visit. That fragmentation causes:
* **Duplicate data entry and errors** across admissions, class rosters, exams, and finance.
* **Non-auditable OBE math** where attainment percentages cannot be traced back to individual exam questions and student marks.
* **Missing accreditation evidence** (no documented link from Vision/Mission → PEOs → POs → COs → Question Marks → CQI actions → Placements).
* **Rigid software** that forces a K-12 School, Arts & Science College, and Engineering College into the exact same labels and roles.

### The CampusPulse Solution (Two Unified Engines in One Platform)
> **"CampusPulse combines a deterministic Outcome-Based Education (OBE) & Accreditation Engine with a modular Campus ERP on one shared multi-tenant database."**

1. **Deterministic OBE & Accreditation Engine:** Maps institutional Vision/Mission to PEOs, POs/PSOs, and Bloom-tagged Course Outcomes (COs); records question-level internal and end-semester marks; computes **100% reproducible, audit-defensible CO/PO/PEO attainment** using pure math functions; triggers AI-assisted remediation and closed-loop CQI; and exports official **NBA SAR**, **NAAC SSR**, and **Course File ZIP** dossiers in one click.
2. **Modular Campus ERP Suite:** Connects Admissions, Automated Timetabling, Daily Attendance, LMS Lesson Plans, Exams & Anti-Cheating Seating, Fees/Finance, Library Circulation, Hostels & Bus Transport, Mentoring & Grievances, Research & Ph.D. Tracking, HR & Payroll, Assets/Vendors/DMS, Placements, and Alumni Outreach under one login.

---

## 2. How CampusPulse Works (Architecture & Core Concepts)

### 2.1 Multi-Tenant SaaS Isolation
Every institution created by the Super Admin (or via self-service `/signup`) receives an isolated tenant partition (`college_id`). All departments, students, marks, fee ledgers, and staff belong strictly to that institution—with zero cross-tenant data leakage.

### 2.2 Universal Institution Engine (`/org`)
CampusPulse dynamically adapts its terminology and active modules based on **Institution Type**:
* **K-12 School (`SCHOOL_K12`):** Renames *Departments* → *Wings/Streams*, *Courses* → *Subjects*, *Faculty* → *Teachers*, and prioritizes Guardian Pickup, Bus Routes, Fixed-Class Bulk Assignment, and PTM logs while hiding college-only screens like Research/Ph.D. or Placements unless toggled ON.
* **Autonomous Arts & Science College:** Supports 3-year UG (6 semesters) / 2-year PG (4 semesters), Part I–V, CBCS open electives, and NAAC SSR templates.
* **Engineering / Technical College:** Enables 4-year UG (8 semesters), NBA 12 POs, Lab Rubrics, Anti-Cheating Seating, Hostels, and Placements.
* **Multi-Disciplinary / 5-Year Integrated University:** Enables all academic streams plus PG/Ph.D. research supervision, grants, and patents.

### 2.3 Hybrid Dynamic Role-Based Access Control (RBAC)
* **Built-in Governance Roles:** `SUPER_ADMIN` (SaaS platform operator), `IQAC` (college administrator), `HOD` (department head), `FACULTY` (instructor), `BOS` (Board of Studies reviewer), `MODULE_COORDINATOR`.
* **Custom Tenant Roles (`/users`):** Each institution can create unlimited custom roles (e.g., *Librarian*, *Hostel Warden*, *Transport In-Charge*, *HR Officer*, *Student Portal*, *Parent Portal*) and assign granular permission keys (`library.*`, `hr.payroll.run`, `sis.self.view`, etc.). When a user logs in, the **Sidebar automatically filters** to show only licensed modules they are permitted to open.

### 2.4 Dual-Auth & Same-Origin Proxy Security
* Browser requests go through `/api-proxy/...` on `campuspulse360.com` to the FastAPI backend (`api.campuspulse360.com`), using `HttpOnly` signed session cookies plus Bearer token fallback so sessions work cleanly across desktop browsers and exports.

---

## 3. End-to-End Platform Flow (Chronological Roadmap)

An institution cannot generate exams, attendance alerts, attainment tables, or accreditation exports out of order. CampusPulse follows this connected flow from setup to audit:

```mermaid
flowchart TD
    subgraph P0["PHASE 0: PLATFORM ENTRY & TENANT PROVISIONING"]
        A0["Super Admin creates Tenant (/colleges) OR Self-Signup (/signup)"]
        A1["Configure Institution Type, Branding & Module Toggles (/org)"]
        A2["Configure Custom Roles & Provision Staff Logins (/users)"]
        A0 --> A1 --> A2
    end

    subgraph P1["PHASE 1: OUTCOMES & CURRICULUM ARCHITECTURE"]
        B1["Define Vision, Mission, Departments, Programs & Regulations (/org)"]
        B2["Define PEOs, 12 POs / 8 UGC POs, PSOs & PEO-Mission Matrix (/outcomes)"]
        B3["Create Courses, Bloom COs (K1-K6) & CO-PO/PSO Matrix (/courses)"]
        B4["HOD & BoS 4-Eye Approval Queue (/workflows/pending)"]
        A1 --> B1 --> B2 --> B3 --> B4
    end

    subgraph P2["PHASE 2: COHORT ONBOARDING & SCHEDULING"]
        C1["Bulk Onboard Students & Course Enrollments via Dry-Run Excel (/admissions)"]
        C2["Enrich 360° Student Profiles & Verify Docs Vault (/students, /students/id)"]
        C3["Build Bell Schedule, Auto-Generate Clash-Free Timetable & CBCS Reg (/timetable)"]
        B1 --> C1 --> C2
        B3 & C1 --> C3
    end

    subgraph P3["PHASE 3: DAILY OPERATIONS & CAMPUS ERP"]
        D1["Log Unit Lesson Plans & Lecture Delivery Linked to COs (/lms)"]
        D2["Mark Daily Attendance & Track <75% Alerts (/attendance)"]
        D3["Collect Fees, Print Receipts (/finance) • Run Library, Bus/Hostel, HR, Welfare, Admin"]
        C3 --> D1 & D2
        C1 --> D3
    end

    subgraph P4["PHASE 4: EXAMS, EVALUATIONS & ATTAINMENT LOOP"]
        E1["Generate Blueprint Papers & Anti-Cheating Seating (/examinations)"]
        E2["Create Tests, Enter Question-Level Marks (/assessments) & Score Labs (/rubrics)"]
        E3["Compute Direct CO Attainment & PO/PEO Rollups (/attainment)"]
        E4["Collect Course Exit, Program Exit, Alumni & Employer Surveys (/surveys)"]
        E5["Blend Direct + Indirect Attainment -> AI Remediation (/remediation) & CQI Loop (/cqi)"]
        D1 & D2 --> E1 --> E2 --> E3
        E3 & E4 --> E5
    end

    subgraph P5["PHASE 5: OUTCOMES, RESEARCH & ACCREDITATION EXPORTS"]
        F1["Log Placements & Higher Studies (/placements) • Alumni Migration (/alumni) • Research (/research)"]
        F2["Download Course File ZIP (/courses/id/course-file) & NBA SAR / NAAC SSR (.xlsx) (/compliance)"]
        F3["Generate AI Qualitative NAAC SSR Metric 2.6 Narrative (/cqi/ssr)"]
        E5 & F1 --> F2 --> F3
    end
```

---

## 4. Plain-English Glossary

| Term | What It Means | Why It Matters |
|---|---|---|
| **Tenant (`college_id`)** | One independent school, college, or university account inside CampusPulse. | Guarantees strict data and branding isolation between institutions. |
| **Cohort / Batch** | An entering class studying under one degree regulation (e.g., *2026–2030 B.E. CSE*). | Accreditation (NBA Criterion 4, NAAC 5.2) measures progression and graduation per cohort. |
| **Pre-Flight Dry Run** | A zero-write simulation before saving uploaded Excel rows to the database. | Catches typos (wrong department code, duplicate roll number) in red before corrupting live records. |
| **Bloom's Taxonomy (K1–K6)** | Cognitive scale: **K1** Remember, **K2** Understand, **K3** Apply, **K4** Analyze, **K5** Evaluate, **K6** Create. | Prevents exams from testing only rote memorization (K1–K2) and enforces K3–K6 analytical questions. |
| **Blueprint Question Paper** | Standard split across units, marks, and Bloom levels (Part A short, Part B either/or, Part C case study). | Ensures balanced exam difficulty and full CO coverage. |
| **Anti-Cheating Seating** | Algorithmic hall layout placing different courses/departments in adjacent seats. | Prevents neighboring students from sharing the same question paper. |
| **Direct Attainment** | Mathematical achievement from actual student marks in CATs, assignments, labs, and end-semester exams. | Proves quantitatively whether students met the target percentage on CO-tagged questions. |
| **Indirect Attainment** | Attainment derived from 5-point Likert stakeholder surveys (Course Exit, Exit, Alumni, Employer). | Captures graduate perception, ethics, teamwork, and communication alongside exam marks. |
| **CQI (Closed Loop)** | Documented root-cause diagnosis and corrective action when a CO or PO falls below target. | Mandatory proof for NBA Criterion 3 and NAAC Criterion 2 that weak outcomes drive syllabus/teaching fixes. |
| **4-Eye Workflow** | Maker-checker approval (`Draft → Submitted → HOD Approved → BoS Approved`). | Ensures no syllabus outcome or mapping goes live without independent academic review. |

---

## 5. Platform Entry, Super Admin & Global Tools

### 5.1 Login, Self-Service Institution Signup & In-App Guide
* **Routes:** `/login`, `/signup`, `/guide`
* **Why we need it:** Institutions need role-aware sign-in (redirecting Super Admins to `/colleges` and campus users to `/dashboard`), frictionless SaaS onboarding for new colleges, and an always-available interactive manual inside the software.
* **How it works:**
  * `/login` authenticates credentials against `/api-proxy/auth/login`, sets the session cookie + Bearer token, and routes users by role. Demo quick-login buttons are available for evaluation.
  * `/signup` creates a brand-new college tenant + initial `IQAC` admin account in one step (`Starter`, `Growth`, or `Enterprise` tier) and automatically logs the admin into `/org`.
  * `/guide` renders an interactive, searchable in-app feature catalog, stage-by-stage walkthroughs, and module key explanations right inside the portal.

### 5.2 Super Admin Tenant Console, Revenue Tiers & Security Audit
* **Routes:** `/colleges` (Institutions), `/colleges/analytics` (Revenue & Tiers), `/colleges/audit` (Security & Audit)
* **Who uses it:** Platform `SUPER_ADMIN` (`superadmin@obe.com`)
* **Why we need it:** SaaS operators must provision institutions, control which paid ERP modules each college sees, track MRR/tier subscriptions across currencies, and verify cross-tenant security boundaries.
* **How to use:**
  1. Open `/colleges` from the top bar → click **`+ Register College`** (Legal Name, Short Code, Stream Preset) → toggle licensed modules (`obe`, `sis`, `admissions`, `timetable`, `attendance`, `lms`, `examinations`, `finance`, `library`, `campus_services`, `welfare`, `hr`, `administration`, `placements`, `alumni`, `compliance`, `research`) → bootstrap the institution's `IQAC` admin login.
  2. Open `/colleges/analytics` to inspect tier pricing (`INR` / `AED` / `USD`), active institutions per tier, and feature gates (`aiRemediation`, `cqiEngine`, `customExport`).
  3. Open `/colleges/audit` to review security probes, cross-tenant isolation checks, and authentication audit entries.

### 5.3 Dashboard Hub & Student 360° Overview
* **Routes:** `/dashboard`, `/students/[id]`
* **Who uses it:** All authenticated roles (dynamically tailored by RBAC)
* **Why we need it:** Gives management an instant institutional pulse check, guides admins through setup gaps, and provides students/parents a self-service portal.
* **How it works & how to use:**
  * **Leadership / IQAC / Faculty view (`/dashboard`):** Displays live KPIs (active programs, courses, CO attainment rate, pending CQI actions) plus the **Institutional Health Checklist** with direct jump links to missing configuration steps.
  * **Student / Parent view:** Automatically pins **`My 360° Profile & Docs`** (`/students/[id]`), showing personal attendance %, fee balance, verified certificates, and course enrollments.

### 5.4 Global Excel Sync Center
* **Location:** Sidebar quick button (`Excel Sync`)
* **Why we need it:** Eliminates manual form entry when migrating bulk legacy records at semester start.
* **How it works:** Opens the unified modal for 4 modules: **Students**, **Courses**, **Question Marks** (per semester/assessment), and **CO-PO Matrix** (per course). Download the pre-formatted `.xlsx` template, fill it offline, upload it, and review exact row counts (`created`, `updated`, `errors`).

---

## 6. Phase 1: Governance, Institution Mode & OBE Foundations

### 6.1 Vision, Org Structure & Universal Institution Mode
* **Route:** `/org`
* **Who uses it:** `IQAC` Director, Principal, Institution Admin (`institution.config.manage`, `obe.academics.manage`)
* **Why we need it:** Establishes the root institutional identity required by NBA Criterion 1 and NAAC Criterion 1/6, defines academic structure, and adapts the entire software to your institution type.
* **How it works:** Stores College Branding/Logo, Vision & Mission, Departments (with Mission statements `M1, M2, M3`), Programs (supporting 2-yr PG / 3-yr UG / 4-yr Engineering / 5-yr Integrated durations), Regulations (`R2026`), plus `TenantInstitutionProfile` terminology & module visibility flags.
* **How to use:**
  1. Set **Logo & Branding** and update **Vision & Mission**.
  2. Click **`🏫 Mode:`** to pick `K-12 School`, `Autonomous Arts & Science`, `Engineering / Technical`, or `University`, customize terminology (e.g., *Course* vs *Subject*), and toggle ERP modules ON/OFF.
  3. Create **Departments** (with `M1–M3`), add **Programs** under each department, and create batch **Regulations**.
* **Next in Flow:** Define PEOs, POs, and PSOs under `/outcomes`.

### 6.2 Outcomes Framework — PEO, PO & PSO
* **Routes:** `/outcomes`, `/regulations/[id]/outcomes`
* **Who uses it:** `IQAC`, `HOD`, Program Coordinators (`obe.academics.manage`)
* **Why we need it:** Every degree regulation must trace its graduate capabilities (**POs** & **PSOs**) and 3–5 year career goals (**PEOs**) directly back to the department's Mission statements.
* **How it works:** Binds PEOs, standard NBA POs (PO1–PO12) or UGC POs (PO1–PO8), and branch PSOs to a Regulation, storing a numeric `1 / 2 / 3` correlation grid linking PEOs to Department Missions (`M1–M3`) with written rationales.
* **How to use:**
  1. Select your Department, Program, and Regulation.
  2. Add PEOs (or load recommended presets) and map each PEO to Department Mission statements (`1 = Low`, `2 = Medium`, `3 = High`) with justification text.
  3. Click **`Load NBA Standard 12 POs`** (or customize POs) and add 2–4 branch-specific **PSOs**.
* **Next in Flow:** Build Courses and map COs to these POs/PSOs in `/courses`.

### 6.3 Faculty Directory (`/faculty`) & Users / Dynamic RBAC (`/users`)
* **Routes:** `/faculty` (Dedicated Teaching Roster) & `/users` (All Logins & Custom Role Builder)
* **Who uses it:** Principal, `IQAC` Admin, `HOD`, Faculty (`obe.academics.manage`, `institution.roles.manage`)
* **Why we need it:** Viewing teaching faculty alone without student/parent portals or RBAC settings makes academic planning and qualification audits fast, while `/users` lets admins manage all accounts and custom roles.
* **How it works:** Combines core roles (`IQAC`, `HOD`, `FACULTY`, `BOS`, `MODULE_COORDINATOR`) with unlimited dynamic `TenantRole` records built from granular permission keys. `/faculty` filters teaching staff cleanly by department, role, qualification (`Ph.D.`, `NET/SET`, `B.Ed/CTET`), and specialization.
* **How to use:**
  1. Open **`Faculty Directory`** (`/faculty`) from **Structure & Users** to view and filter teaching staff alone.
  2. Open **`Faculty, Roles & Access`** (`/users`) to **`🌱 Seed Recommended Roles`**, create `+ Custom Role` presets, provision logins, and bind `linked_student_id` for student/parent portals.
* **Next in Flow:** Staff log in with tailored Sidebars; proceed to onboarding students (`/admissions`).

---

## 7. Phase 2: Admissions, Student Master & Curriculum Setup

### 7.1 Admissions & Cohort Onboarding
* **Route:** `/admissions`
* **Who uses it:** Admissions Officer, Registrar (`admissions.import.manage`)
* **Why we need it:** Manually typing hundreds of admitted students and enrolling every student into 6–8 semester courses takes days and introduces roll-number typos.
* **How it works:** Tracks admission intake/quotas and features a **Zero-Write Pre-Flight Dry-Run Excel Importer**: Sheet 1 (`Student Admissions`) + Sheet 2 (`Course Enrollments`) + Sheet 3 (`Live Reference` of valid college/course codes) are validated atomically before committing.
* **How to use:**
  1. Manage intake pipelines/quotas or click **`Download College Excel Template`**.
  2. Fill student rows and semester course enrollment rows using the exact codes in Sheet 3.
  3. Upload into the Dropzone → inspect green valid rows vs red flagged errors → click **`Commit Admissions & Enrollments`**.
* **Next in Flow:** Manage full dossiers in `/students` and schedule timetables in `/timetable`.

### 7.2 Students Master Directory, 360° Profiles & Document Vault
* **Routes:** `/students`, `/students/[id]`
* **Who uses it:** Registrar, Class Advisors, Mentors, Student & Parent Portals (`sis.profiles.view`, `sis.self.view`)
* **Why we need it:** Centralizes student demographics, attendance/fee KPIs, custom school/college fields (ABC/APAAR ID vs School House/Guardian Pickup), and verified certificates (Birth Cert, TC, Marksheets) in one auditable vault.
* **How to use:**
  1. On `/students`, click **`🪪 Docs Vault & Setup`** → **`🌱 Seed School / College Defaults`** to define mandatory checklist items.
  2. Open **`🪪 360° Profile`** on any student (`/students/[id]`) to view live **Attendance %**, **Fee Balance**, **Verified Docs**, and **Enrollments**.
  3. Upload scanned PDFs/images (up to 5 MB) or links in the **Document Vault** tab and mark documents **`✓ Verify`** or **`✕ Reject`** from the review queue.

### 7.3 Courses, Bloom COs, CO-PO Matrix & Course File ZIP
* **Routes:** `/courses`, `/courses/[id]/matrix`, `/courses/[id]/attainment`, `/courses/[id]/course-file`
* **Who uses it:** `HOD`, Course Coordinators, Faculty (`obe.academics.manage`)
* **Why we need it:** Every subject needs measurable Course Outcomes (`CO1–CO6`) tagged with Bloom levels (`K1–K6`), mathematically mapped (`1 / 2 / 3`) to Program Outcomes (`PO1–PO12`, `PSO1–PSO2`), plus a complete NBA **Course File** for inspection.
* **How it works:** Stores syllabus units, Bloom-tagged COs, an interactive CO × PO/PSO correlation matrix (with optional **AI Mapping Suggester**), workflow approval status, and a real-time **Course File Readiness** compiler that packages syllabi, COs, matrices, assessments, marksheets, notes, CQI, and BoS logs into a single downloadable `.zip`.
* **How to use:**
  1. On `/courses`, click **`+ Add Course`** (Code, Title, Credits, Semester, Part, Regulation).
  2. Add 5–6 **COs** with Bloom levels (`K1–K6`) and fill the **CO-PO/PSO Matrix** (`1` Slight, `2` Moderate, `3` Substantial) or invoke AI Mapping Suggestions.
  3. Submit the course into workflow review (`/workflows/pending`), and open **`Course File`** (`/courses/[id]/course-file`) anytime to check checklist completeness (`syllabus`, `cos`, `matrices`, `assessments`, `marksheets`) and export the **Course File ZIP**.

### 7.4 Pending Approvals — 4-Eye Maker-Checker Queue
* **Route:** `/workflows/pending`
* **Who uses it:** `HOD`, `BOS`, Academic Reviewers (`obe.academics.manage`)
* **Why we need it:** Prevents unauthorized or unreviewed edits to approved curriculum matrices and outcomes.
* **How it works:** Tracks entity workflow states (`draft` → `submitted` → `hod_approved` → `bos_approved`) with full audit trails (`WorkflowStepper`, `WorkflowActionBar`, `WorkflowAuditTrail`).
* **How to use:** Open `/workflows/pending`, review pending submissions from faculty, and click **`Approve`** (`approve_hod` / `approve_bos`) with optional review remarks.

---

## 8. Phase 3: Daily Academics & Classroom Operations

### 8.1 Timetable & CBCS Course Registration
* **Route:** `/timetable`
* **Who uses it:** Timetable Coordinator, `HOD`, Faculty, Students (`timetable.manage`, `timetable.view`, `timetable.register_self`)
* **Why we need it:** Manual timetable creation causes room and teacher double-bookings, while college CBCS elective selection requires strict credit caps, seat limits, and prerequisites.
* **How it works:** Maintains bell schedules, classrooms/labs, and academic sections; detects **Section, Teacher, and Room collisions** in real time; auto-generates conflict-free weekly schedules; and syncs approved CBCS registrations directly into core course enrollments.
* **How to use:**
  1. **`Bell Schedule & Rooms` tab:** Click **`🌱 Seed Defaults`** (School or College periods) and add rooms/labs.
  2. **`Sections / Batches` tab:** Create sections (e.g., `CSE-3A`, `10-A`) linked to a Regulation.
  3. **`Weekly Timetable Grid` tab:** Click **`🤖 Auto-Generate Timetable`** (or **`+ Add Slot`** manually) and print schedules via **`👤 My Schedule`** / **`🖨️ Print Schedule`**.
  4. **`Course & Elective Registration` tab:** Use **Fixed-Class Bulk Assignment** (Schools/Core) or open **CBCS Registration Windows** with `min_credits`, `max_credits`, `max_seats`, and prerequisite courses.

### 8.2 LMS, Lesson Plans & Lecture Delivery
* **Route:** `/lms`
* **Who uses it:** Course Faculty, Students (`lms.manage`)
* **Why we need it:** NBA Criterion 2 and NAAC Criterion 2 verify whether planned syllabus hours were actually delivered on schedule with active pedagogy tied to COs.
* **How it works:** Links syllabus lesson plans, actual lecture logs (date, hours, pedagogy method, target CO), course materials, and assignments, computing live **Syllabus Completion %**.
* **How to use:** Select a course → add planned units/topics → log each taught class via **`+ Log Lecture Delivery`** (selecting topic, hours, pedagogy, and linked CO) → upload notes/PPT links for students.

### 8.3 Daily Attendance & <75% Shortage Alerts
* **Route:** `/attendance`
* **Who uses it:** Course Faculty, Class Advisors, `HOD` (`attendance.sessions.manage`)
* **Why we need it:** Regulatory bodies require `>= 75%` attendance for exam eligibility; early tracking enables mentor counseling and condonation before hall tickets are blocked.
* **How it works:** Records period-wise session statuses (`P` Present, `A` Absent, `L` Late, `OD` On Duty), computes live cumulative percentages per student, flags `< 75%` risk badges on Student 360° dossiers, and feeds exam eligibility checks.
* **How to use:** Select Course, Date, and Period → toggle `P / A / L / OD` across the enrolled roster → click **`Save Attendance Session`** → monitor or export the **Low Attendance (`<75%`) Alert List**.

### 8.4 Examinations, Blueprint Question Papers & Anti-Cheating Seating
* **Route:** `/examinations`
* **Who uses it:** Controller of Examinations (`CoE`), Exam Cell (`examinations.manage`)
* **Why we need it:** Setting balanced question papers and seating hundreds of multi-branch students without adjacent paper collisions manually is slow and error-prone.
* **How it works:**
  * **AI Blueprint Paper Generator:** Generates structured 100-mark papers from your COs/syllabus (**Part A:** 10 × 2 marks K1–K2; **Part B:** 5 × 13 marks Either/Or K3–K4; **Part C:** 1 × 15 marks case study K5–K6).
  * **Anti-Cheating Seating Interleaving:** Places students from different courses/branches in adjacent hall matrix positions (`Rows × Columns`).
* **How to use:**
  1. Register exam halls (`Rows × Columns` capacity).
  2. Generate balanced blueprint papers per course/slot and print PDFs.
  3. Select exam date/slot + 2 or more concurrent courses → click **`Run Anti-Cheating Seating Algorithm`** → download hall door charts and desk slips, and track arrears/revaluation.

---

## 9. Phase 4: Assessments, Rubrics, Attainment Math & AI CQI

### 9.1 Assessments, Question Papers & Marks Entry
* **Routes:** `/assessments`, `/assessments/[id]/marks`, `/assessments/[id]/paper`
* **Who uses it:** Subject Faculty (`obe.academics.manage`)
* **Why we need it:** Total marks alone (`38/50`) cannot prove CO attainment—each question must trace to a specific CO (`CO1–CO5`) and Bloom level (`K1–K6`).
* **How it works:** Stores assessment headers (`CAT-1`, `CAT-2`, `ASSIGNMENT`, `LAB`, `END_SEM`), question blueprints (`question_number`, `max_marks`, `co_id`, `bloom`), and individual student question marks with max-mark validation.
* **How to use:**
  1. Click **`+ New Assessment`** (Course, Kind, Max Marks, Date).
  2. Add questions tagged to CO and Bloom level (`K1–K6`) via `/assessments/[id]/paper`.
  3. Enter student question-level marks via the interactive grid (`/assessments/[id]/marks`) or upload bulk **Marks Excel Templates**.

### 9.2 Rubrics Templates & Qualitative Scoring
* **Routes:** `/rubrics`, `/assessments/[id]/rubric`
* **Who uses it:** Lab Faculty, Project Guides, Seminar Evaluators (`obe.academics.manage`)
* **Why we need it:** Practical labs, viva voce, and final-year projects become subjective without standardized criterion weights.
* **How it works:** Defines multi-criterion 4-level rubrics (*4 Exemplary*, *3 Proficient*, *2 Developing*, *1 Unsatisfactory*) mapped to POs/COs and aggregates rubric scores directly into assessment marks.
* **How to use:** Create reusable templates on `/rubrics` (criteria, weight/marks, PO links, 4 descriptor levels) → attach to a lab/project assessment → score students interactively at `/assessments/[id]/rubric`.

### 9.3 CO-PO Attainment Engine, PO/PEO Trends & Exact Formulas
* **Routes:** `/attainment`, `/attainment/trends` (Sidebar: **`🏆 PO / PEO / YoY Trends`**), `/courses/[id]/attainment`, `/regulations/[id]/attainment`
* **Who uses it:** Faculty, `HOD`, `IQAC` (`obe.academics.manage`)
* **Why we need it:** NBA/NAAC auditors scrutinize how raw exam marks translate into Level `0–3` attainment. CampusPulse uses a **zero-I/O deterministic math engine** (`backend/app/engine/attainment.py`)—no AI ever guesses or alters attainment numbers.
* **How it works (Verified Exact Engine Logic):**
  1. **Internal vs. External Grouping:** Assessments are split into **Internal (`is_external = False`)** (CATs, quizzes, assignments, labs) and **External (`is_external = True`)** (`END_SEM`).
  2. **CO Metric Calculation (per group):**
     * **Band Method (`method = "band"`):** Percentage of students scoring `>= target_pct` (default `60%`) of that CO's total question marks.
     * **Average Method (`method = "average"`):** Mean student percentage across that CO's questions.
  3. **Level Conversion (`0–3` scale):**
     * **Discrete (`direct_scale = "discrete"`):** Default thresholds `>= 70% → Level 3`, `>= 60% → Level 2`, `>= 50% → Level 1`, `< 50% → Level 0` (all configurable per college/regulation in the Formula Config Panel).
     * **Continuous (`direct_scale = "continuous"`):** Linear scaling `3.0 × metric_pct / 100`.
  4. **Direct Blend:** Combines Internal and External CO levels using configurable weights (default `20% Internal + 80% External`, or falls back to whichever component has data).
  5. **PO/PSO Rollup (`po_rollup`)** supports 4 selectable formulas:
     * `weighted_avg`: $\sum(\text{CO\_Level} \times \text{Weight}) / \sum \text{Weight}$
     * `nba_scaled`: $\text{mean}(\text{CO\_Level} \times (\text{Weight} / 3.0))$
     * `simple_avg`: unweighted mean of mapped CO levels
     * `credit_weighted`: weighted by `Weight × Course Credits`
  6. **Combined Direct + Indirect Blend (`blend_direct_indirect`):** Merges Direct Attainment (default `80%`) with Indirect Survey Attainment (default `20%`), and rolls mapped POs into **PEO Direct Attainment**.
* **How to use:** Select Course / Regulation / Term on `/attainment` → adjust thresholds or formulas if needed in **Formula Configuration** → inspect CO bars, Bloom breakdown charts, PO/PSO matrices, and PEO attainment cards.

### 9.4 Indirect Stakeholder Surveys
* **Routes:** `/surveys`, `/surveys/[id]/fill`
* **Who uses it:** `IQAC`, Program Assessment Committee (`obe.academics.manage`), Students, Alumni, Recruiters (public link)
* **Why we need it:** Direct exam marks only test academic knowledge; indirect surveys capture lifelong learning, ethics, teamwork, and industry readiness (`20%` attainment weight).
* **How it works:** Supports **Course End Survey (CES)**, **Program Exit Survey (PES)**, **Alumni Survey**, and **Employer Survey** on a 1–5 Likert scale, using 3 configurable indirect formulas (`band_mean`, `linear_mean`, or `threshold_pct_band` where e.g. ratings `>= 4/5` count as satisfied).
* **How to use:** Create a survey on `/surveys` mapped to COs or POs → copy the public/internal share link (`/surveys/[id]/fill`) → responses automatically roll into Indirect and Blended PO attainment.

### 9.5 AI Student Remediation
* **Route:** `/remediation`
* **Who uses it:** Course Faculty, Mentors (`obe.academics.manage`)
* **Why we need it:** Detecting weak students only after final semester results is too late; early intervention after CAT-1 prevents backlogs.
* **How it works:** Scans assessment marks to flag students scoring below benchmark, identifies the exact weak COs and Bloom levels (`K1–K6`), and uses the AI assistant to generate targeted remedial practice sets and explanations.
* **How to use:** Pick Course + Assessment → review flagged learners and weak COs → click to generate customized remedial assignments/practice drills.

### 9.6 CQI Action Center & BoS Curriculum Log
* **Routes:** `/cqi`, `/cqi/bos` (or `/cqi?tab=bos`), `/regulations/[id]/cqi`
* **Who uses it:** `HOD`, `IQAC`, `BOS` Chair (`obe.academics.manage`)
* **Why we need it:** Accreditation requires proving that unmet outcomes trigger documented pedagogical or syllabus improvements reviewed in subsequent terms.
* **How it works:** Highlights outcomes below threshold, captures root-cause diagnosis + corrective actions + target term, and maintains a formal **Board of Studies (BoS) Curriculum Revision Log** (`%` syllabus updated, resolution notes).
* **How to use:** Open `/cqi` → inspect unmet CO/PO gaps → log **Diagnosis & Action Plan** → open **`BoS Curriculum Log`** directly from the Sidebar (`/cqi/bos`) to record and approve syllabus revisions.

---

## 10. Phase 5: Accreditation Exports, SSR Writer & Research

### 10.1 Quality, Accreditation & Compliance Hub
* **Route:** `/compliance`
* **Who uses it:** `IQAC` Director, Principal, Accreditation Leads (`compliance.export`)
* **Why we need it:** Eliminates weeks of manual formatting before NBA, NAAC, NIRF, or AISHE deadlines.
* **How it works:** Runs live database completeness sweeps to score **NBA SAR Readiness %** and **NAAC SSR Readiness %** (with direct fix links), and compiles multi-tab styled `.xlsx` accreditation workbooks directly from live records.
* **How to use:** Review red/green readiness checks on `/compliance` → select Regulation / Academic Year → download official **NBA SAR Workbook (`.xlsx`)** (Executive Summary + Criteria 1–4 sheets) and **NAAC SSR Data Template (`.xlsx`)** in one click.

### 10.2 AI Qualitative NAAC SSR Narrative Writer
* **Route:** `/cqi/ssr`
* **Who uses it:** `IQAC`, NAAC Steering Committee (`obe.academics.manage`, `compliance.export`)
* **Why we need it:** NAAC Criterion 2.6 requires well-structured qualitative prose backed by real institutional metrics rather than generic boilerplate.
* **How it works:** Synthesizes live CO/PO attainment figures, Bloom taxonomy distributions, assessment designs, and CQI logs into audit-ready Criterion 2.6 narrative drafts.
* **How to use:** Select Regulation, Criterion, and Academic Years → add optional institutional highlights → click **`Generate NAAC SSR Qualitative Narrative`** → copy/refine the generated markdown narrative.

### 10.3 Research, Publications, Grants & Ph.D. Scholars
* **Route:** `/research`
* **Who uses it:** Research Dean, Faculty, Ph.D. Guides, Verifiers (`research.manage`, `research.view`, `research.verify`, `compliance.export`) *(Auto-hidden in `SCHOOL_K12` unless enabled)*
* **Why we need it:** NAAC Criterion 3, NIRF, and NBA Criterion 8 heavily weight verified faculty publications, H-index, patents, extramural funding, and doctoral progression.
* **How it works & how to use (4 Tabs + Excel Export):**
  1. **`Publications`:** Log `SCI`, `SCOPUS`, `WEB_OF_SCIENCE`, `IEEE`, `UGC_CARE` papers, conferences, or book chapters with DOI, Impact Factor, and citations (auto-computes **Institutional H-Index**) with IQAC/HOD **`✓ Verify`** workflow.
  2. **`Patents & IPR`:** Track filings across `India IPO`, `PCT`, `USPTO`, `EPO` (`FILED` → `PUBLISHED` → `GRANTED`).
  3. **`Grants & Consultancy`:** Track DST/AICTE/SERB/Industry grants (sanctioned vs received `₹`).
  4. **`PG / Ph.D Scholars`:** Log scholar milestones (`DC Review`, `Synopsis`, `Thesis Submission`, `Viva Voce`, `Degree Awarded`) and download **`📊 Export NAAC Criterion 3 (.xlsx)`**.

---

## 11. Phase 6: Campus Finance, Library, Services, Welfare, HR, Admin & Alumni

### 11.1 Fees & Campus Finance
* **Route:** `/finance`
* **Who uses it:** Finance Officer, Bursar, Accounts Cashier (`finance.structures.manage`, `finance.payments.collect`)
* **Why we need it:** Eliminates manual receipt books and gives real-time visibility into pending student dues.
* **How to use:** Create batch-wise **Fee Structures** (Tuition, Lab, Special/Library heads, Due Dates) → look up any student's ledger by roll number → record payments (`UPI / Net Banking / DD / Cash` + Transaction Ref) → generate/print official **Receipts**.

### 11.2 Library Circulation & Catalog (`/library` & `/library/catalog`)
* **Routes:** `/library` (Circulation Desk & Lending Policy) & `/library/catalog` (Book Catalog & E-Library)
* **Who uses it:** Librarian, Staff, Students, Parents (`library.catalog.manage`, `library.circulation.issue`, `library.view`)
* **Why we need it:** Separating catalog management from the circulation desk makes daily book issue/return fast while keeping ISBN search, barcodes, and e-resources organized.
* **How to use:**
  1. **`/library/catalog` (`Catalog & Digital Library`):** Add books, journals & e-resources with auto-generated accession barcodes (`ACC-...`), shelf locations, Reference-Only locks, and **`🌐 Open E-Resource`** links.
  2. **`/library` (`Policy & Circulation Desk`):** Set Student/Faculty book quotas, loan days, and daily overdue fines (`₹/day`), then scan/enter barcode + borrower to **`Issue Book`**, **`Return`**, **`Renew`**, **`Mark Fine Paid`**, or view **My Borrowed Books & Holds**.

### 11.3 Hostel & Transport Fleet (`/hostel`, `/transport`, `/campus-services`)
* **Routes:** `/hostel` (Hostel Management), `/transport` (Transport & Bus Routes), and combined `/campus-services`
* **Who uses it:** Hostel Warden (`campus.hostel.manage`), Transport Manager (`campus.transport.manage`), Students/Parents (`campus.services.view_own`)
* **Why we need it:** Keeps hostel residential blocks/gatepasses cleanly separated from bus fleet/stops while enforcing room & vehicle capacities and `30-day` Insurance/FC expiry alerts.
* **How to use:**
  1. **`/hostel` (`Hostel Management`):** Manage Hostel Blocks, rooms, bed capacities, mess plans (`VEG`, `NON_VEG`, `JAIN`, `NONE`), bed allotments/`Vacate`, approve/reject **Warden Gatepasses**, and submit **My Gatepasses** requests.
  2. **`/transport` (`Transport & Bus Routes`):** Register buses/vans (capacity, driver, Insurance/FC expiry), configure ordered routes/stops, and assign students with seat checks + **Authorized Guardian Pickup** (for Schools).

### 11.4 Welfare, Mentoring & Statutory Grievances
* **Route:** `/welfare`
* **Who uses it:** Mentors, Class Teachers, Grievance Cells, Students/Parents (`welfare.mentoring.manage`, `welfare.grievance.resolve`, `welfare.grievance.submit`)
* **Why we need it:** NBA Criterion 5 checks mentor-mentee ratios (`1:20` target), while UGC/AICTE/CBSE mandates confidential, SLA-tracked Anti-Ragging, POSH/ICC, Anti-Bullying, and Academic Grievance cells.
* **How to use (3 Tabs):**
  1. **`Mentoring & PTM Logs`:** Bulk-pair students to mentors (live **Mentor Ratio** KPI), record counseling/PTM/attendance-risk sessions, action plans, and follow-up dates.
  2. **`Grievance Redressal Desk`:** Click **`⚙️ Sync Statutory Cells`** to seed School or College grievance categories (`24h–96h` SLAs), filter `OPEN / IN_REVIEW / RESOLVED / CLOSED` tickets, post **`🔒 Internal Committee Notes`**, and record resolutions.
  3. **`Submit Grievance & My Mentor`:** Submit tickets (including **`🕵️ Submit Anonymously`** mode) and review mentoring logs.

### 11.5 HR, Staff Profiles, Leave & Payroll
* **Route:** `/hr`
* **Who uses it:** HR Officer, Principal, Accounts (`hr.staff.manage`, `hr.leave.approve`, `hr.payroll.run`), Staff (`hr.leave.apply_own`, `hr.payslip.view_own`)
* **Why we need it:** Centralizes faculty qualifications (`Ph.D`, `NET/SET`, `B.Ed/CTET`), tracks statutory leave balances, automates Loss-of-Pay (LOP) salary calculations, and generates Bank Register `.xlsx` + PDF payslips.
* **How to use (4 Tabs):**
  1. **`Staff Directory`:** Click **`⚙️ Sync School / College Presets`** and register linked staff profiles (qualifications, PAN/UAN, bank details).
  2. **`Leave Requests & Policies`:** Configure leave quotas and **`✓ Approve`** / **`✕ Reject`** applications with automatic ledger updates.
  3. **`Salary Templates & Payroll Runner`:** Set salary components (`Basic`, `DA`, `HRA`, `AGP`/`Class Allowance`, `PF`, `PT`, `TDS`) → **`⚙️ Generate Monthly Payroll Draft`** (auto-deducts `LWP` LOP) → **`✓ Finalize & Mark Paid`** → export **Bank Register (`.xlsx`)** or **PDF Payslips**.
  4. **`My Leave & Payslips`:** Staff self-service to apply for leaves and download monthly payslips.

### 11.6 Administration, Fixed Assets, Purchase Orders & DMS
* **Route:** `/administration`
* **Who uses it:** Estate Officer, Finance Officer, HOD, Principal (`administration.*`)
* **Why we need it:** Prevents missing lab inventory, enforces multi-level purchase approvals (`HOD → Finance → Official PO`), and monitors `60-day` expiry alerts on AMC warranties, affiliation orders, fire NOCs, and MoUs.
* **How to use (4 Tabs):**
  1. **`Fixed Assets & AMC`:** Track IT/Lab/Furniture/Safety assets with Asset Tags, locations, AMC expiry alerts (`⚠️ Warranty/AMC <60d`), and service logs.
  2. **`Vendors & Purchase Orders`:** Maintain approved GST vendors and step requisitions through **`1. HOD Approve`** → **`2. Finance Clear`** → **`3. Issue Official PO ✓`** (`PO-YYYY-NNNN`).
  3. **`Institutional Compliance DMS`:** Archive Affiliation Orders, NBA/NAAC Certificates, Fire NOCs, and BoS Minutes (`10 MB` upload or URL) with renewal alerts.
  4. **`MoUs & Collaborations`:** Track active Industry/University/EdTech MoUs and expiry reminders.

### 11.7 Placements & Career Progression
* **Route:** `/placements`
* **Who uses it:** Training & Placement Officer (`TPO`) (`placements.manage`)
* **Why we need it:** NBA Criterion 4 and NAAC Metric 5.2 require verified placement rates, median/highest CTC, offer proofs, and higher-studies/competitive exam progression.
* **How to use:** Add partner companies → schedule eligibility-filtered drives (`Min CGPA`, allowed branches) → record `PLACEMENT` / `INTERNSHIP` / `PPO` offers with CTC and offer-letter uploads → log `GATE / GRE / CAT` & MS/M.Tech admissions → view placement analytics.

### 11.8 Alumni Network & Outreach
* **Route:** `/alumni`
* **Who uses it:** Alumni Coordinator, `HOD`, `IQAC` (`alumni.manage`, `alumni.view`)
* **Why we need it:** Graduated batches are required for NAAC Metric 5.4 (Alumni Engagement & Contributions) and OBE Alumni Indirect Surveys.
* **How to use (4 Tabs + NAAC 5.4 Export):**
  1. **`Alumni Directory & Cohort Sync`:** Select a graduated Cohort/Regulation and click **`Migrate Graduated Cohort`** to convert alumni records idempotently, plus manage mentor/referral volunteers.
  2. **`Events & Talks`:** Schedule reunions, heritage days, webinars, and RSVPs.
  3. **`Endowments & Contributions`:** Record financial/scholarship/equipment/guest-lecture contributions (`₹` value).
  4. **`Alumni OBE Surveys`:** Open linked Alumni Indirect Surveys and export **`📊 Export NAAC 5.4 (.xlsx)`**.

---

## 12. Accreditation Visit Quick-Reference Checklist

| Audit Requirement | Screen / Route | Artifact to Present or Download |
|---|---|---|
| **Institution Mode, Vision & Mission (NBA 1, NAAC 6)** | `/org` | Institutional Vision, Department `M1–M3`, Programs, Regulations |
| **PEO, PO & PSO Articulation (NBA 1 & 2)** | `/outcomes` | PEO-to-Mission matrix with rationales, 12 POs / 8 UGC POs, PSOs |
| **Curriculum, Bloom COs & Course File (NBA 2, NAAC 1)** | `/courses`, `/courses/[id]/course-file` | CO-PO Articulation Matrix, 4-Eye Approval Trail (`/workflows/pending`), **Course File `.zip`** |
| **Teaching-Learning Delivery (NBA 2, NAAC 2)** | `/lms` | Unit lesson plans, CO-linked lecture logs, syllabus completion `%` |
| **Attendance Compliance (UGC / NAAC)** | `/attendance` | Period-wise logs, `<75%` low-attendance shortage export |
| **Exam Integrity & Blueprints (NBA 3, NAAC 2.5)** | `/examinations`, `/assessments` | Balanced Part A/B/C Blueprint papers, Anti-Cheating Seating Door Charts, Question-wise marks |
| **Lab & Project Standardization (NBA 3)** | `/rubrics` | 4-level scoring rubrics mapped to POs/COs |
| **Attainment Proof & Blending (NBA 3, NAAC 2.6)** | `/attainment`, `/surveys` | Direct CO/PO/PEO tables + 5-point Likert Indirect Surveys (`80:20` blend) |
| **Closed-Loop CQI & BoS Revisions (NBA 3, NAAC 6.5)** | `/cqi`, `/cqi?tab=bos` | Root-cause diagnosis, corrective action register, BoS syllabus revision minutes |
| **Mentoring & Statutory Grievances (NBA 5, UGC/AICTE)** | `/welfare` | `1:20` mentor-mentee logs, Anti-Ragging / POSH / SLA grievance register |
| **Research, Grants & Scholars (NAAC 3, NIRF)** | `/research` | Verified Scopus/SCI ledger, H-index, Patents, **NAAC Criterion 3 `.xlsx`** |
| **Placements & Alumni (NBA 4, NAAC 5.2 / 5.4)** | `/placements`, `/alumni` | Offer records, median/max CTC, progression, **NAAC 5.4 `.xlsx`** |
| **Institutional DMS & Compliance Packs (NBA / NAAC)** | `/administration`, `/compliance`, `/cqi/ssr` | Statutory PDFs/MoUs, Readiness meters, **NBA SAR `.xlsx`**, **NAAC SSR `.xlsx`**, **AI Criterion 2.6 Narrative** |
