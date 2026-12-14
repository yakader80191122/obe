# CampusPulse 360 — Tenant All-Roles & All-Features Step-by-Step User Guide

**Live Website:** `https://campuspulse360.com` (`https://campuspulse360.com/login` • `https://campuspulse360.com/signup`)  
**Scope:** Complete institution (tenant) operational manual covering **every role** (Admin, Academic, Custom Staff, Student, Parent) and **every module** end-to-end.  
**AI, Excel Sync & Test Examples Playbook:** See [CampusPulse_All_Features_AI_Excel_Test_Guide.md](./CampusPulse_All_Features_AI_Excel_Test_Guide.md) for how to use and test every AI engine, Excel Sync, Academic Year switcher, and module with concrete inputs.  
**Architecture Companion:** See [CampusPulse_User_Guide.md](./CampusPulse_User_Guide.md) for the platform architecture diagram and NBA/NAAC mathematical formulas.

---

## Table of Contents
1. [How Tenant Onboarding & Login Work](#1-how-tenant-onboarding--login-work)
2. [Navigation Basics (Sidebar, Search & Academic Year)](#2-navigation-basics-sidebar-search--academic-year)
3. [Complete Role Access Matrix (Who Uses What)](#3-complete-role-access-matrix-who-uses-what)
4. [Step-by-Step Playbooks by Role](#4-step-by-step-playbooks-by-role)
   - [4.1 IQAC Admin / Principal (Full Tenant Setup & Billing)](#41-iqac-admin--principal-full-tenant-setup--billing)
   - [4.2 Head of Department (HOD)](#42-head-of-department-hod)
   - [4.3 Module Coordinator](#43-module-coordinator)
   - [4.4 Board of Studies (BoS) Member](#44-board-of-studies-bos-member)
   - [4.5 Faculty / Course Instructor & Class Teacher](#45-faculty--course-instructor--class-teacher)
   - [4.6 Chief Librarian (`/library` & `/library/catalog`)](#46-chief-librarian-library--librarycatalog)
   - [4.7 Finance & Accounts Officer (`/finance`)](#47-finance--accounts-officer-finance)
   - [4.8 Hostel Warden (`/hostel`)](#48-hostel-warden-hostel)
   - [4.9 Transport In-Charge (`/transport`)](#49-transport-in-charge-transport)
   - [4.10 HR & Payroll Officer (`/hr`)](#410-hr--payroll-officer-hr)
   - [4.11 Estate & Administration Officer (`/administration`)](#411-estate--administration-officer-administration)
   - [4.12 Training & Placement Officer (`/placements` & `/alumni`)](#412-training--placement-officer-placements--alumni)
   - [4.13 Research Coordinator (`/research`)](#413-research-coordinator-research)
   - [4.14 Student Portal & Parent / Guardian Portal](#414-student-portal--parent--guardian-portal)
5. [All Features Quick-Start Directory (Every Route)](#5-all-features-quick-start-directory-every-route)
6. [Seeded Test Logins (ALPHA & SIT Colleges)](#6-seeded-test-logins-alpha--sit-colleges)

---

## 1. How Tenant Onboarding & Login Work

### A. Creating a New Institution Tenant (`/signup`)
1. Open `https://campuspulse360.com/signup`.
2. Enter your **Institution Name**, short **Institution Code** (e.g., `SIT`), **Institution Type** (`Engineering / Technical`, `Autonomous Arts & Science`, `K-12 School`, or `Multi-Disciplinary University`), **Subscription Tier** (`Starter`, `Growth`, or `Enterprise`), and primary **IQAC Admin Email + Password**.
3. Submit the form. CampusPulse provisions an isolated tenant partition, default roles, and logs you directly into **`/dashboard`**.

### B. Logging Into an Existing Tenant (`/login`)
1. Open `https://campuspulse360.com/login`.
2. Type your assigned email and password (or click a Demo Quick-Login card during evaluation).
3. As you type a matching domain or email, the login card dynamically displays your institution's name/logo branding.
4. After login, CampusPulse automatically opens your role-specific home page:
   * **IQAC, HOD, BoS, Module Coordinator, Faculty, Custom Staff:** Opens **`/dashboard`**.
   * **Student / Parent Portal:** Opens **`/students/<your_student_id>`** (with **`Dashboard Hub`** also available in the sidebar).

---

## 2. Navigation Basics (Sidebar, Search & Academic Year)

Once logged in as any tenant user, look at the left sidebar (`Sidebar`):
* **Role Badge (Top):** Shows your college name/logo and active role (e.g., `IQAC Admin`, `HOD`, `Student Portal`). Only modules licensed for your institution and allowed for your role appear.
* **Quick Find Search (`🔍 Quick find module...`):** Type any keyword (such as `hostel`, `bus`, `syllabus`, `payslip`, `seating`, `fees`) to expand and filter matching menu links immediately.
* **6 Collapsible Menu Groups:**
  1. `Academics & Timetable` (`/admissions`, `/timetable`, `/attendance`, `/lms`, `/examinations`)
  2. `Campus & Finance` (`/finance`, `/library`, `/library/catalog`, `/hostel`, `/transport`, `/welfare`)
  3. `Structure & Users` (`/org`, `/outcomes`, `/courses`, `/workflows/pending`, `/students`, `/faculty`, `/users`)
  4. `Exams, Marks & OBE` (`/assessments`, `/rubrics`, `/attainment`, `/attainment/trends`, `/surveys`, `/remediation`)
  5. `Quality, NAAC & Research` (`/cqi`, `/cqi/bos`, `/cqi/ssr`, `/compliance`, `/research`)
  6. `HR, Admin & Alumni` (`/hr`, `/administration`, `/placements`, `/alumni`)
* **Global Academic Year Switcher (Bottom):** Change the year (e.g., `2026-2027`) to switch dashboard KPIs, timetables, and attainment views across modules.
* **Global Excel Sync Modal (Bottom for `obe.academics.manage` roles):** One-click modal to download/upload bulk Excel sheets for **Students**, **Courses**, **Question Marks**, and **CO-PO Matrices**.

---

## 3. Complete Role Access Matrix (Who Uses What)

Every built-in governance role and custom staff/portal preset in a tenant has tailored permissions:

| Role | Primary Focus | Key Accessible Routes | Write vs Read-Only Notes |
|---|---|---|---|
| **IQAC Admin / Principal** | Full institutional governance, billing, compliance & RBAC | **All tenant modules** + Billing banner on `/dashboard` | Wildcard (`*`) write control across the entire institution |
| **HOD** | Department curriculum, timetable, staff leaves, placements, CQI | `/org`, `/outcomes`, `/courses`, `/workflows/pending`, `/students`, `/faculty`, `/admissions`, `/timetable`, `/attendance`, `/lms`, `/examinations`, `/assessments`, `/rubrics`, `/attainment`, `/cqi`, `/compliance`, `/research`, `/placements`, `/alumni`, `/welfare`, `/hr`, `/administration` (DMS) | Approves `HOD` stage in `/workflows/pending`, approves leaves in `/hr`, resolves grievances in `/welfare` |
| **Module Coordinator** | Course group curriculum, LMS, exams, OBE math & compliance | `/org`, `/outcomes`, `/courses`, `/workflows/pending`, `/students`, `/faculty`, `/timetable`, `/lms`, `/examinations`, `/assessments`, `/rubrics`, `/attainment`, `/cqi`, `/compliance` | Can manage LMS (`lms.manage`), Exam blueprints/halls/sessions (`examinations.manage`), and OBE workflows |
| **BoS Member** | Board of Studies syllabus governance & final approvals | `/org`, `/outcomes`, `/courses`, `/workflows/pending`, `/faculty`, `/lms`, `/examinations`, `/assessments`, `/rubrics`, `/attainment`, `/cqi`, `/cqi/bos`, `/compliance`, `/research` | Gives final `BoS` signoff in `/workflows/pending` and logs syllabus revisions in `/cqi/bos` |
| **Faculty / Class Teacher** | Daily teaching, attendance, lesson plans, marks, mentoring & research | `/dashboard`, `/faculty`, `/timetable`, `/attendance`, `/lms`, `/examinations`, `/courses`, `/assessments`, `/rubrics`, `/attainment`, `/surveys`, `/remediation`, `/cqi`, `/library`, `/welfare`, `/research`, `/hr` | Can manage LMS & generate Exam Question Papers; cannot create Exam Halls/Seating; cannot open `/org`, `/users`, or `/students` directory unless granted custom perms; Class Teacher gets `sis.profiles.edit` |
| **Chief Librarian** | Library catalog, barcodes, circulation desk & fines | `/dashboard`, `/library`, `/library/catalog`, `/students`, `/hr` (own leave/payslips) | Full catalog & issue/return desk control |
| **Finance & Accounts Officer** | Batch fee structures, installments & receipts | `/dashboard`, `/finance`, `/students`, `/hr` (own leave/payslips) | Configures fee structures & records payments |
| **Hostel Warden** | Hostel blocks, rooms, bed allocations & gatepasses | `/dashboard`, `/hostel`, `/students`, `/welfare` (grievances), `/hr` | Allocates/vacates beds & approves/closes gatepasses |
| **Transport In-Charge** | Fleet vehicles, insurance/FC expiry, bus routes & stops | `/dashboard`, `/transport`, `/students`, `/hr` | Manages buses, stops & student seat assignments |
| **HR & Payroll Officer** | Staff directory, leave quotas/approvals, salary & payroll runs | `/dashboard`, `/hr` | Full staff, leave approval & payroll execution |
| **Estate & Admin Officer** | Fixed assets, AMC logs, vendors, purchase orders & DMS | `/dashboard`, `/administration`, `/hr` (own leave) | Manages inventory, PO transitions, DMS PDFs & MoUs |
| **Placement Officer (TPO)** | Recruiters, campus drives, job/internship offers & alumni | `/dashboard`, `/placements`, `/alumni`, `/students`, `/hr` | Manages placement drives, offers & alumni events |
| **Research Coordinator** | Journal/Scopus papers, patents, grants & Ph.D. scholars | `/dashboard`, `/research`, `/compliance`, `/hr` | Manages & exports NAAC Criterion 3 research data |
| **Student Portal** | Personal attendance, fees, timetable, LMS, exams, hostel/bus | `/dashboard`, `/students/[own_id]`, `/timetable`, `/lms`, `/examinations`, `/library`, `/library/catalog`, `/hostel`, `/transport`, `/welfare` | Strictly read-only on LMS/Exams/Catalog; can register electives (`/timetable`), request gatepasses (`/hostel`), reserve books (`/library`), upload own docs (`/students/[id]`), and submit grievances (`/welfare`) |
| **Parent / Guardian Portal** | Child progress, fee dues, attendance, bus stop & welfare | Same self-service routes as linked Student (read + grievance submit) | Read-only monitoring of linked child's academic & campus status |

---

## 4. Step-by-Step Playbooks by Role

### 4.1 IQAC Admin / Principal (Full Tenant Setup & Billing)

Follow these exact steps when setting up a college/school for the first time and managing daily operations:

1. **Review Onboarding Checklist & SaaS Billing (`/dashboard`)**
   * Log in and check the **Institutional Health Checklist** to see which setup steps remain incomplete (`Departments`, `Outcomes`, `Courses`, `Students`, `Attainment`).
   * Use the **SaaS Subscription & Billing** banner at the top of `/dashboard` to view your active plan (`Starter` / `Growth` / `Enterprise`), student & department usage counters, Paid/Unpaid invoice summary, and upgrade/checkout or view GST invoices.
2. **Configure Institution Identity, Branding & Mode (`/org`)**
   * Upload your **Logo URL** / **Primary Color** and enter your **Institutional Vision & Mission**.
   * Click the **`🏫 Mode:`** configuration bar to select **K-12 School**, **Arts & Science**, **Engineering / Tech**, or **University**, customize terms (e.g., *Subject* vs *Course*), and toggle optional modules ON/OFF.
   * Create **Departments** (with Mission codes `M1, M2, M3`), **Programs** under each department, and active **Regulations** (e.g., `R2026`).
3. **Set Institutional Outcomes (`/outcomes`)**
   * Select a Department, Program, and Regulation.
   * Add **PEOs** and rate their `1 / 2 / 3` alignment to Department Missions (`M1–M3`) with written rationales.
   * Click **`Load NBA Standard 12 POs`** (or customize POs) and create 2–3 branch **PSOs**.
4. **Provision Custom Roles & Staff Logins (`/users`)**
   * Open **`Faculty, Roles & Access`** (`/users`) → click **`Seed Recommended Roles`** so presets (`Chief Librarian`, `Finance Officer`, `Hostel Warden`, `HR Manager`, `Placement Officer`, `Student Portal`, `Parent Portal`) are generated.
   * Click **`+ Add User`** to create logins for HODs, Faculty, Coordinators, BoS, Finance, Librarian, HR, Warden, Transport, and Students. For `Student Portal` / `Parent Portal` users, bind **`linked_student_id`** to their Student record.
5. **Onboard Students & Verify Audits (`/admissions`, `/workflows/pending`, `/compliance`, `/cqi/ssr`)**
   * Import students and enrollments via dry-run Excel in `/admissions`, approve curriculum requests in `/workflows/pending`, monitor CQI closures in `/cqi`, generate AI Criterion 2.6 narratives in `/cqi/ssr`, and download **NBA SAR `.xlsx`** & **NAAC SSR `.xlsx`** in `/compliance`.

---

### 4.2 Head of Department (HOD)

1. **Review Department Staff (`/faculty`):** Open **`Faculty Directory`** to verify department faculty lists, qualifications (`Ph.D.`, `NET/SET`), and designations.
2. **Build Courses, COs & CO-PO Matrices (`/courses`):** Click **`+ Add Course`** under your Regulation, create `CO1–CO5` tagged with Bloom levels (`K1–K6`), fill the `1 / 2 / 3` **CO-PO/PSO Matrix** (`/courses/[id]/matrix`), and submit for approval.
3. **Approve Faculty Curriculum Submissions (`/workflows/pending`):** Open Pending Approvals, review submitted courses/matrices, and click **`Approve (HOD)`**.
4. **Organize Timetable & Electives (`/timetable`):** Seed default bell periods, add campus rooms/labs, create sections (e.g., `CSE-3A`), and click **`Auto-Generate Timetable`** (shows assigned Faculty names and rooms with clash detection) or open CBCS elective windows.
5. **Track Teaching Delivery & Exams (`/lms`, `/examinations`):** Review syllabus completion % across department courses on `/lms`, register halls/sessions and generate anti-cheating hall seating charts on `/examinations`.
6. **Close the OBE Quality Loop (`/attainment`, `/cqi`, `/courses/[id]/course-file`):** Inspect course & PO attainment levels, create corrective **CQI Action Plans** on `/cqi` for any unmet targets, and download complete **Course File `.zip`** bundles.
7. **Approve Staff Leaves & Mentoring (`/hr`, `/welfare`):** Approve or reject department faculty leave requests in `/hr` and check `1:20` mentor-mentee pairing ratios in `/welfare`.

---

### 4.3 Module Coordinator

1. **Audit Course Outcomes & Syllabi (`/courses`, `/outcomes`):** Check that all grouped courses under your regulation have consistent CO statements, Bloom levels (`K2–K6`), and CO-PO mappings.
2. **Clear Coordinator Approvals (`/workflows/pending`):** Review and advance submissions assigned to the `MODULE_COORDINATOR` review stage.
3. **Coordinate Lesson Plans & Materials (`/lms`):** Select any course in your module, inspect unit-wise Lecture Delivery logs, add missing unit references or materials, and verify CO coverage across units.
4. **Coordinate Examinations (`/examinations`):** Create exam halls or timetable slots, verify balanced question paper blueprints (`Part A / Part B / Part C`) across concurrent subjects, and run/print anti-cheating seating door charts.
5. **Review Assessments & Attainment (`/assessments`, `/attainment`, `/cqi`):** Inspect CAT-1/CAT-2 question-to-CO distributions, verify PO/PSO rollups, and propose CQI actions.

---

### 4.4 Board of Studies (BoS) Member

1. **Inspect Curriculum Frameworks (`/outcomes`, `/courses`):** Review Regulation PEOs, POs, PSOs, and Course CO-PO/PSO correlation weights.
2. **Perform Final Maker-Checker Signoff (`/workflows/pending`):** Open Pending Approvals and execute **`Approve (BoS)`** (or **`Request Changes`**) with audit remarks.
3. **Record BoS Minutes & Syllabus Revisions (`/cqi/bos`):** Open **`BoS Curriculum Log`** directly from the sidebar, log meeting dates, `% syllabus revised`, approved resolution notes, and revised course changes for NAAC/NBA records.
4. **Verify LMS, Exam Blueprints & Compliance Packs (`/lms`, `/examinations`, `/compliance`):** Confirm syllabus delivery evidence, exam paper Bloom balance, and export compliance summaries.

---

### 4.5 Faculty / Course Instructor & Class Teacher

1. **Check Your Timetable (`/timetable`):** Switch to **`My Schedule`** to see your assigned periods, classrooms, and sections.
2. **Log Lesson Plans & Upload Courseware (`/lms`):**
   * Pick your Course and Term (e.g., `2026-Odd`).
   * Click **`+ Log Lecture Delivery`** after each class: select `Date`, `Unit`, `Lecture No`, `Topic`, `Duration`, `Pedagogy` (`Chalk & Talk`, `PPT Presentation`, `Flipped Classroom`, `Lab Demonstration`, `Case Study`), and target **`CO`** (`CO1–CO4`).
   * Switch to **`Course Materials`** to publish Lecture Notes PDFs, Slide Decks, Video Links, or Assignments tagged to Units & COs.
3. **Mark Daily Attendance (`/attendance`):** Select Course, Date, and Hour Slot → mark `Present / Absent / Late / On-Duty` across students → click **`Save Session`**. Monitor `<75%` attendance alerts automatically flagged in the bottom/alert list.
4. **Generate Exam Question Papers (`/examinations`):**
   * Open the **Question Paper Generator** tab, select your Course and Session, enter paper title/duration, and click **`Generate Balanced Paper`**. Review saved blueprints and print/download PDFs. *(Note: Creating new physical halls and seating allocations is restricted to HOD/BoS/Coordinator/IQAC).*
5. **Create Assessments, Question Papers, Rubrics & Marks (`/assessments`, `/rubrics`):**
   * On `/assessments`, create `CAT-1`, `CAT-2`, `LAB`, or `END_SEM`.
   * Define individual questions mapped to COs and Bloom levels (`/assessments/[id]/paper`), attach lab/viva rubrics if applicable (`/rubrics` → `/assessments/[id]/rubric`), and enter student question-wise marks (`/assessments/[id]/marks`) or upload via **Excel Sync**.
6. **Review Attainment & AI Remediation (`/attainment`, `/remediation`):** Check CO/PO achievement for your subject; if students lag on a CO, open `/remediation` to generate targeted practice questions/notes.
7. **Mentor Students, Log Research & Apply for Leave (`/welfare`, `/research`, `/hr`):** Record mentoring/PTM notes in `/welfare`, submit papers/patents in `/research`, and submit leave requests or download monthly payslip PDFs under **My Leave & Payslips** in `/hr`.
   * *Class Teacher Extras:* Access `/students` and `/students/[id]` to update student profiles and verify uploaded certificates.

---

### 4.6 Chief Librarian (`/library` & `/library/catalog`)

Library management is split into two focused pages in **`Campus & Finance`**:
1. **Manage Catalog & Digital Library (`/library/catalog`):**
   * Open **`Book Catalog & E-Library`** from the sidebar.
   * Click **`+ Add Title / E-Resource`**, enter `ISBN`, `Title`, `Author`, `Category` (`TEXTBOOK`, `REFERENCE`, `EBOOK`, `JOURNAL`), `Department/Subject`, `Digital URL` (for e-books/journals), `Reference Only` toggle, and **`Initial Physical Copies`** (system auto-generates unique accession barcodes like `ACC-1001`).
   * Add extra copies to existing titles or delete unused titles cleanly.
2. **Operate Circulation Desk & Policy (`/library`):**
   * Open **`Library Circulation`** from the sidebar.
   * Configure **Lending Policy** (`Student Max Books` / `Loan Days`, `Faculty Max Books` / `Loan Days`, `Daily Overdue Fine ₹/day`).
   * Use **`Issue Book`** (enter/pick Copy Accession Barcode + Student Roll No or Staff) and **`Active Loans & Return`** (`Return Book`, `Mark Lost`, `Renew`, `Mark Fine Paid`). Overdue fines calculate automatically on late loans.

---

### 4.7 Finance & Accounts Officer (`/finance`)

1. **Create Batch Fee Structures (`/finance`):**
   * Select a **Program** (e.g., `B.E. CSE`), **Academic Year** (`2026-2027`), and **Quota** (`Merit` / `Management`).
   * Add itemized Fee Heads (`Tuition`, `Lab & Computing`, `Library`, `Exam Fee`) and save.
2. **Inspect Student Fee Ledgers & Collect Payments:**
   * Search any student by **Roll No** or filter by status (`PAID`, `PARTIAL`, `UNPAID`).
   * Click **`Record Payment`**, enter paid amount, **Payment Mode** (`UPI`, `NET_BANKING`, `CARD`, `NEFT`, `CASH`, `DD`), **Transaction Ref**, and notes.
   * Print or hand over the generated official **Receipt** (`RCPT-...`); the ledger balance updates instantly.

---

### 4.8 Hostel Warden (`/hostel`)

1. **Setup Hostel Blocks & Rooms (`/hostel`):**
   * Open **`Hostel Management`** from the sidebar.
   * Add **`+ New Hostel Building`** (`Code`, `Name`, `Boys / Girls / Co-Ed`, `Floors`, `Warden Name & Phone`).
   * Add **`Rooms`** under each block (`Room No`, `Floor`, `Room Type` e.g. `AC_2SHARING`, `Bed Capacity`, `Monthly Fee ₹`, `Amenities`).
2. **Allocate & Vacate Student Beds:**
   * Switch to **Allocations**, select an available Room + Bed Number + Student + **Mess Plan** (`VEG`, `NON_VEG`, `JAIN`, `NONE`), and confirm. Room available-bed count updates automatically and enforces capacity.
   * Click **`Vacate`** when a student checks out.
3. **Review Student Gatepasses:**
   * Open the **Gatepasses** tab inside `/hostel`, review `PENDING` student requests (`Home Weekend`, `Local Outing`, `Medical`), click **`Approve`** or **`Reject`**, and click **`Mark Returned`** when the student checks back in.

---

### 4.9 Transport In-Charge (`/transport`)

1. **Register Vehicles & Track Compliance Alerts (`/transport`):**
   * Open **`Transport & Bus Routes`** from the sidebar.
   * Add buses/vans (`Vehicle No`, `Bus Code`, `Capacity`, `Driver Name & Phone`, `Attendant`, `Insurance Expiry`, `FC Expiry`, `GPS Tracker ID`). Vehicles with Insurance/FC expiring within **30 days** show an automatic compliance alert badge.
2. **Build Routes & Ordered Stops:**
   * Create a **`Route`** (`Route Code`, `Route Name`, linked `Vehicle`, `Start/End Point`, `Term Fee`) and add ordered pickup/drop **Stops** (`Stop Order`, `Stop Name`, `Pickup Time`, `Drop Time`, `Stop Fee ₹`).
3. **Allocate Students:**
   * Assign students to a Route + Stop (plus `Authorized Pickup Guardian` for K-12 schools); vehicle seat capacity checks prevent overbooking.

---

### 4.10 HR & Payroll Officer (`/hr`)

1. **Sync Staff Profiles (`/hr`):** Open **Staff Directory** → click **`Sync Staff Users`** to import all tenant staff logins into `EmployeeProfile` records and fill qualifications, `PAN`, `UAN/PF`, and `Bank Account / IFSC`.
2. **Configure Leave Types & Review Requests:** Seed defaults (`CL`, `ML`, `EL`, `OD`, `LWP`), verify per-employee **Leave Balances**, and **`Approve`** / **`Reject`** pending leave applications.
3. **Configure Salary Structures & Execute Monthly Payroll:**
   * Define **Salary Components** (`DA`, `HRA`, `AGP`, `PF`, `PT`, `TDS`).
   * Set **Basic Pay** and components on each employee's salary structure.
   * Select Month + Year → click **`Execute Monthly Payroll Draft`** (auto-deducts approved `LWP` loss-of-pay days) → review itemized payslips → click **`Finalize Payroll`**.
   * Export **Payroll Bank Register (`.xlsx`)** or download individual **PDF Payslips**.

---

### 4.11 Estate & Administration Officer (`/administration`)

1. **Fixed Assets & AMC Maintenance (`/administration`):** Log IT, Lab, and Furniture assets with `Asset Tag`, purchase value, location room, warranty/AMC dates (`<60-day` expiry flags), and record preventive maintenance logs.
2. **Approved Vendors & Purchase Requisitions:** Register GST vendors → submit Purchase Requisitions (`PR-YYYY-NNNN` with itemized quantities/prices) → step through approval transitions up to official **`PO`** issuance.
3. **Institutional Compliance DMS & MoUs:** Upload Affiliation Orders, NAAC/NBA Certificates, Fire NOCs (`<= 10 MB` or external link) and track active Industry/Academic **MoUs** with 60-day renewal alerts.

---

### 4.12 Training & Placement Officer (`/placements` & `/alumni`)

1. **Placements & Career Progression (`/placements`):**
   * Register partner **Companies** → schedule **Recruitment Drives** (`Drive Date`, `Min CGPA`, `CTC LPA`, `Eligible Branches`).
   * Record **Placement / Internship / PPO Offers** for students and log **Higher Studies (`GATE / GRE / CAT`) & Entrepreneurship** ventures; analytics automatically calculate placement %, highest/median/average CTC for NBA Criterion 4.
2. **Alumni Network (`/alumni`):**
   * Click **`Migrate Graduated Cohort`** to convert a graduating regulation batch into Alumni profiles without duplicates.
   * Schedule **Alumni Events** (track `GOING` RSVPs), log **Financial/Equipment/Mentorship Contributions**, link Alumni Indirect Surveys, and export **`NAAC 5.4 (.xlsx)`**.

---

### 4.13 Research Coordinator (`/research`)

1. **Publications (`/research`):** Record Journal/Conference/Book entries (`SCI`, `SCOPUS`, `IEEE`, `UGC_CARE`) with DOI, Impact Factor, and citations; IQAC/HOD verifiers mark entries **`Verify`**; institutional **H-Index** computes live.
2. **Patents, Grants & Ph.D. Scholars:** Track IPR filings (`FILED` → `PUBLISHED` → `GRANTED`), DST/AICTE/Industry grants (`Sanctioned` vs `Received ₹`), advance **PG/Ph.D. Scholar Milestones** (`Coursework → DC Review → Synopsis → Thesis → Viva → Awarded`), and download **`NAAC Criterion 3 (.xlsx)`**.

---

### 4.14 Student Portal & Parent / Guardian Portal

When logged in with a Student or Parent account:
1. **Home Dashboard & 360° Profile (`/dashboard` & `/students/[own_id]`):**
   * See live **Attendance %**, **Pending Fee Dues**, **Hostel/Transport Status**, and **Document Checklist** completion.
   * Open **`My 360° Profile & Docs`** to upload required admission certificates and download verified documents.
2. **Timetable & Course Registration (`/timetable`):**
   * View weekly class/room schedule and assigned teachers.
   * When an open **CBCS Elective Window** exists, submit elective course preferences within min/max credit caps.
3. **LMS & Lesson Plans (`/lms`) *(Read-Only)*:**
   * Automatically filtered to **your enrolled courses only**. Inspect unit-wise lecture delivery logs, syllabus progress, and download Lecture Notes, Slides, Videos, and Assignment briefs.
4. **Examinations & Seating Charts (`/examinations`) *(Read-Only)*:**
   * Check scheduled **Exam Sessions (Date & FN/AN Slot)**, view published question paper structures, and open **Hall Door Seating Charts** to see your hall, bench number, and Left/Right seat position.
5. **Library (`/library` & `/library/catalog`):**
   * Browse book availability and open E-Book/Journal URLs in `/library/catalog`; reserve titles or view your issued books, due dates, and accrued fines in `/library`.
6. **Hostel & Transport (`/hostel` & `/transport`):**
   * View your allotted Hostel Room, Bed No, and Mess Plan on `/hostel` and click **`Request Gatepass`** (Home Weekend / Medical / Outing) with departure & return timestamps.
   * View your Bus Code, Driver contact, Route, and Pickup/Drop stop timings on `/transport`.
7. **Welfare & Grievances (`/welfare`):**
   * View your assigned **Faculty Mentor** and mentoring session notes, or submit a support/grievance ticket (optionally toggling **Anonymous Reporter**).

---

## 5. All Features Quick-Start Directory (Every Route)

| Route | Module | Primary Roles | Core Workflow |
|---|---|---|---|
| `/dashboard` | Hub & SaaS Billing | All Tenant Roles | View KPIs, setup checklist & subscription invoices (IQAC) |
| `/org` | Institution & Org Setup | IQAC, HOD, BoS, MC | Set Logo, Vision/Mission, Mode, Depts, Programs, Regulations |
| `/outcomes` | PEO / PO / PSO Framework | IQAC, HOD, BoS, MC | Define PEOs, Mission correlations, 12 POs & branch PSOs |
| `/courses` | Courses, COs & Matrices | IQAC, HOD, BoS, MC, Faculty | Add courses, Bloom COs, CO-PO/PSO Matrix, Course File ZIP |
| `/workflows/pending` | 4-Eye Maker-Checker Queue | HOD, BoS, MC, IQAC | Approve or return pending curriculum revisions |
| `/faculty` | Faculty Directory | Academic & Staff | Filter teaching staff by department, qualification & role |
| `/users` | Users & Dynamic RBAC | IQAC Admin | Seed roles, build custom permission roles, manage logins |
| `/admissions` | Admissions & Onboarding | IQAC, HOD, Admissions | Track intake & bulk-import students/enrollments via dry-run Excel |
| `/students` & `/students/[id]` | SIS & 360° Vault | IQAC, HOD, Staff, Student/Parent | Student roster, attendance/fee dossier & certificate verification |
| `/timetable` | Bell Schedule & CBCS | All Academic + Student/Parent | Seed bell slots, auto-generate clash-free schedules, register electives |
| `/attendance` | Daily Attendance | IQAC, HOD, Faculty, Class Teacher | Mark period roll call (`P/A/L/OD`) & monitor `<75%` alerts |
| `/lms` | LMS & Lesson Plans | Academic (RW) + Student/Parent (RO) | Log CO-linked lecture delivery & publish study materials |
| `/examinations` | Exams & Anti-Cheating Seating | HOD/BoS/MC/IQAC (Full), Faculty (Papers), Student/Parent (RO) | Register halls/sessions, generate blueprint papers & seating charts |
| `/assessments` | Tests & Question Marks | Academic Staff | Create CAT/End-Sem assessments, question blueprints & marks entry |
| `/rubrics` | Lab & Project Rubrics | Academic Staff | Define multi-criterion rubrics & score practical evaluations |
| `/attainment` & `/attainment/trends` | Attainment Math & Trends | Academic Staff | Compute Direct + Indirect CO/PO/PSO/PEO attainment (`0–3`) |
| `/surveys` | Indirect Stakeholder Surveys | Academic Staff + Survey Link | Create Course/Program Exit, Alumni & Employer Likert surveys |
| `/remediation` | AI Student Remediation | Academic Staff | Flag below-target learners & generate remedial practice drills |
| `/cqi` & `/cqi/bos` | CQI Loop & BoS Log | IQAC, HOD, BoS, MC | Record unmet outcome fixes & formal BoS syllabus revisions |
| `/compliance` & `/cqi/ssr` | NBA SAR / NAAC SSR Exports | IQAC, HOD, BoS, MC | Check readiness meters, export `.xlsx` packs & draft AI SSR prose |
| `/finance` | Fees & Finance | IQAC, Finance Officer | Configure fee heads, collect payments & print receipts |
| `/library` | Library Circulation | IQAC, Librarian, Staff, Student | Set lending rules, issue/return copies, track overdue fines |
| `/library/catalog` | Book Catalog & E-Library | IQAC, Librarian, Staff, Student | Search OPAC, manage barcodes, open digital links, place holds |
| `/hostel` | Hostel Management | IQAC, Hostel Warden, Student | Manage blocks/rooms, allocate beds/mess plans & review gatepasses |
| `/transport` | Transport & Bus Routes | IQAC, Transport Mgr, Student | Manage fleet vehicles/expiry alerts, stops & bus seat passes |
| `/welfare` | Welfare & Grievances | Staff, Mentors, Student/Parent | Pair 1:20 mentors, log PTM/counseling & resolve SLA tickets |
| `/hr` | HR, Leave & Payroll | IQAC, HR Officer, Staff (Own) | Sync staff, approve leaves, run monthly payroll & download PDF payslips |
| `/administration` | Assets, Vendors, PRs & DMS | IQAC, Estate Officer, HOD | Track AMC assets, approve vendor POs, store NOCs & MoUs |
| `/placements` | Placements & Progression | IQAC, HOD, TPO | Run corporate drives, log CTC offers & GATE/startup stats |
| `/alumni` | Alumni & NAAC 5.4 | IQAC, HOD, TPO, Alumni Coord. | Migrate graduated cohorts, manage events/endowments & export `.xlsx` |
| `/research` | Research & Ph.D. Scholars | IQAC, HOD, BoS, Faculty, Research | Track SCI/Scopus papers, H-index, patents, grants & scholars |

---

## 6. Seeded Test Logins (ALPHA & SIT Colleges)

All seeded multi-role evaluation accounts below use password **`pw`**:

### Tenant 1 — Alpha College of Engineering (`ALPHA`)
| Role | Email | Notes |
|---|---|---|
| **HOD** | `hod@alpha.edu` | Department governance, LMS, Exams, CQI, HR leave approval |
| **Module Coordinator** | `mc@alpha.edu` | Course groups, LMS, Exams, OBE & Compliance |
| **BoS Member** | `bos@alpha.edu` | Syllabus revisions (`/cqi/bos`), approvals, LMS, Exams |
| **Faculty** | `faculty@alpha.edu` | LMS, Question Papers, Attendance, Marks, Mentoring, Research |
| **Student Portal** | `student@alpha.edu` | Scoped to enrolled courses, self 360° profile, hostel/bus, library |

### Tenant 2 — Sethu Engineering College (`SIT`)
| Role | Email | Notes |
|---|---|---|
| **HOD** | `hod@sit.edu` | Pre-seeded SIT CSE/ECE departments, courses & exams |
| **Module Coordinator** | `mc@sit.edu` | Module coordination across SIT courses |
| **BoS Member** | `bos@sit.edu` | Board of Studies governance for SIT |
| **Faculty** | `faculty@sit.edu` | Teaching delivery, blueprint papers & mentoring |
| **Class Teacher** | `ct@sit.edu` | Attendance & student mentoring |
| **Student Portal** | `student@sit.edu` | Scoped to Arjun Venkat (`26SI001`), enrolled SIT courses & services |

> **Note:** Existing primary institution admin accounts (`iqac@alpha.edu`, `iqac@sit.edu`) retain their configured passwords and are never overwritten by the seeder.
