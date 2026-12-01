"use client";

import { useState, useMemo } from "react";
import Link from "next/link";

interface TopicGuide {
  id: string;
  order: number;
  stageId: string;
  stageName: string;
  title: string;
  route: string;
  icon: string;
  superAdminModuleKey?: string;
  primaryRole: string;
  prerequisites: string[];
  whyWeNeedIt: string;
  purpose: string;
  howToUse: string[];
  keyHighlights: string[];
  accreditationTags: string[];
}

const STAGES = [
  { id: "superadmin-hub", order: -1, title: "👑 Super Admin: How to Give Access & License Modules", icon: "⚙️", count: 1 },
  { id: "features-matrix", order: 0, title: "📋 Ena Ena Feature There (Master Catalog)", icon: "📑", count: 1 },
  { id: "platform-tools", order: 0.5, title: "⚡ Tools & Formulas (Excel Hub, Math Engine, AI, Sub-Pages)", icon: "🧮", count: 1 },
  { id: "stage-0", order: 1, title: "Stage 0: Tenant Provisioning", icon: "🏢", count: 2 },
  { id: "stage-1", order: 2, title: "Stage 1: Governance & OBE Foundations", icon: "🏛️", count: 3 },
  { id: "stage-2", order: 3, title: "Stage 2: Cohort Onboarding & Curriculum", icon: "📥", count: 4 },
  { id: "stage-3", order: 4, title: "Stage 3: Academics & Classroom Operations", icon: "📅", count: 4 },
  { id: "stage-4", order: 5, title: "Stage 4: Assessments, Rubrics & Marks", icon: "📝", count: 2 },
  { id: "stage-5", order: 6, title: "Stage 5: OBE Attainment Engine & Remediation", icon: "📈", count: 3 },
  { id: "stage-6", order: 7, title: "Stage 6: Quality Assurance, CQI & Compliance", icon: "⚡", count: 3 },
  { id: "stage-7", order: 8, title: "Stage 7: Campus Operations & Student Welfare", icon: "💳", count: 4 },
  { id: "stage-8", order: 9, title: "Stage 8: Administration, Talent & Outreach", icon: "👔", count: 4 },
];

const MODULE_FEATURES_CATALOG = [
  {
    key: "obe",
    name: "OBE Core Engine",
    routes: "/org, /outcomes, /courses, /rubrics, /assessments, /attainment, /surveys, /remediation, /cqi",
    purpose: "Accreditation outcomes (PEO, PO, PSO), syllabus CO articulation, Bloom taxonomy, multi-stream direct & indirect attainment calculation (NBA/NAAC formulas), and CQI continuous improvement loop.",
    targetRoles: "IQAC, HOD, Faculty, BoS",
    howAdminEnables: "Enabled by default in all presets. Unchecking disables the entire OBE suite."
  },
  {
    key: "sis",
    name: "Student Information System (SIS)",
    routes: "/students, /students/[id]",
    purpose: "Central student master directory, 360° academic progression dossiers, biometric IDs, marksheets, and encrypted Document Vault for 10th/12th/transfer certificates.",
    targetRoles: "Registrar, HOD, Faculty Mentors, Students, Parents",
    howAdminEnables: "Toggle 'sis' checkbox in Mode & Modules modal."
  },
  {
    key: "admissions",
    name: "Admissions & Merit Enrolment",
    routes: "/admissions",
    purpose: "Manages intake campaigns, application processing, normalized merit list generation, statutory reservation seat allotment, and one-click cohort enrollment into SIS.",
    targetRoles: "Admission Officer, Registrar",
    howAdminEnables: "Toggle 'admissions' checkbox in Mode & Modules modal."
  },
  {
    key: "timetable",
    name: "Timetable & Course Registration",
    routes: "/timetable",
    purpose: "Conflict-free weekly schedule generator, classroom/lab allocation, bell schedule, faculty workload management (shows Teacher Name & Dept), and CBCS elective seat quotas.",
    targetRoles: "Timetable Coordinator, HOD, Faculty, Students",
    howAdminEnables: "Toggle 'timetable' checkbox in Mode & Modules modal."
  },
  {
    key: "attendance",
    name: "Attendance & Shortage Alerts",
    routes: "/attendance",
    purpose: "Period-wise roll call, biometric log synchronization, real-time percentage calculations, automated SMS/email low attendance alerts, and 75% exam condonation workflow.",
    targetRoles: "Course Faculty, Class Advisors, HOD",
    howAdminEnables: "Toggle 'attendance' checkbox in Mode & Modules modal."
  },
  {
    key: "lms",
    name: "LMS & Lesson Plans",
    routes: "/lms",
    purpose: "Weekly lesson plan execution tracking (planned vs actual dates), digital courseware uploads (PDFs, slides, references), homework assignments, and CO-tagged question banks.",
    targetRoles: "Course Faculty, Students",
    howAdminEnables: "Toggle 'lms' checkbox in Mode & Modules modal."
  },
  {
    key: "examinations",
    name: "Examinations & Seating",
    routes: "/examinations",
    purpose: "Examination session scheduling, mathematical bipartite anti-cheating seating arrangement (alternates student departments), hall ticket generation, and revaluation tracking.",
    targetRoles: "Controller of Examinations (CoE), Exam Cell",
    howAdminEnables: "Toggle 'examinations' checkbox in Mode & Modules modal."
  },
  {
    key: "finance",
    name: "Fees & Campus Finance",
    routes: "/finance",
    purpose: "Multi-component fee structure management, counter & online collections, printable PDF receipts with QR validation, scholarship waivers, and student dues defaulter ledger.",
    targetRoles: "Finance Officer, Accounts Cashier",
    howAdminEnables: "Toggle 'finance' checkbox in Mode & Modules modal."
  },
  {
    key: "library",
    name: "Library Automation (ILMS)",
    routes: "/library",
    purpose: "Automated catalog (OPAC) with ISBN lookup, barcode book circulation (issue/return), automated late fee calculation, and book reservation queues.",
    targetRoles: "Librarian, Library Staff, Students, Faculty",
    howAdminEnables: "Toggle 'library' checkbox in Mode & Modules modal."
  },
  {
    key: "campus_services",
    name: "Hostel & Transport Fleet",
    routes: "/campus-services",
    purpose: "Hostel block & bed allotment, mess management, bus fleet route planning, stop pickup timings, and digital student boarding passes.",
    targetRoles: "Hostel Warden, Transport Manager",
    howAdminEnables: "Toggle 'campus_services' checkbox in Mode & Modules modal."
  },
  {
    key: "welfare",
    name: "Student Welfare, Mentoring & Grievances",
    routes: "/welfare",
    purpose: "Mentor-mentee batch allocation (1:15/1:20 ratio), confidential counseling meeting notes, PTM feedback, and statutory UGC/AICTE grievance redressal ticketing.",
    targetRoles: "Faculty Mentors, Dean of Welfare, Anti-Ragging Cell",
    howAdminEnables: "Toggle 'welfare' checkbox in Mode & Modules modal."
  },
  {
    key: "hr",
    name: "HR, Staff Leaves & Payroll",
    routes: "/hr",
    purpose: "Faculty service records, biometric staff attendance, multi-tier leave approval workflow, monthly automated payroll run with deductions (PF, Tax, ESI), and digital payslips.",
    targetRoles: "HR Manager, Principal, Staff",
    howAdminEnables: "Toggle 'hr' checkbox in Mode & Modules modal."
  },
  {
    key: "administration",
    name: "Administration, Assets & DMS",
    routes: "/administration",
    purpose: "Fixed asset inventory with AMC warranty tracking, departmental purchase requisitions, approved vendor directory, and central Document Management System for official circulars.",
    targetRoles: "Estate Officer, Purchase Manager, Principal",
    howAdminEnables: "Toggle 'administration' checkbox in Mode & Modules modal."
  },
  {
    key: "placements",
    name: "Placements & Career Center",
    routes: "/placements",
    purpose: "Recruiter company directory, campus drive announcements with automated CGPA/backlog eligibility screening, interview round progression, and offer letter tracking.",
    targetRoles: "Training & Placement Officer (TPO)",
    howAdminEnables: "Toggle 'placements' checkbox in Mode & Modules modal."
  },
  {
    key: "alumni",
    name: "Alumni Network & Outreach",
    routes: "/alumni",
    purpose: "Verified alumni directory with employer tracking, regional chapter coordination, student mentorship pairing, and endowment/donation receipting for NAAC Criterion 5.4.",
    targetRoles: "Alumni Secretary, Dean of External Relations",
    howAdminEnables: "Toggle 'alumni' checkbox in Mode & Modules modal."
  },
  {
    key: "compliance",
    name: "Accreditation & Compliance Hub",
    routes: "/compliance, /cqi/ssr",
    purpose: "Automated compiler for NAAC Criteria 1–7 qualitative SSR narratives, NBA SAR tables, NIRF metrics, and statutory AICTE/UGC compliance reports.",
    targetRoles: "IQAC Coordinator, Accreditation Lead",
    howAdminEnables: "Toggle 'compliance' checkbox in Mode & Modules modal."
  },
  {
    key: "research",
    name: "Research, Publications & Grants",
    routes: "/research",
    purpose: "Tracks faculty journal publications (Scopus, Web of Science, UGC-CARE), extramural sponsored research grants, patent filings, and doctoral Ph.D. scholar supervision.",
    targetRoles: "Dean of Research, Faculty, Ph.D. Supervisors",
    howAdminEnables: "Toggle 'research' checkbox in Mode & Modules modal."
  }
];

const TOPICS_DATA: TopicGuide[] = [
  // STAGE 0
  {
    id: "colleges",
    order: 1,
    stageId: "stage-0",
    stageName: "Stage 0: Tenant Provisioning",
    title: "Super Admin & Institution Tenants",
    route: "/colleges",
    icon: "⚡",
    superAdminModuleKey: "superadmin_core",
    primaryRole: "Super Admin",
    prerequisites: ["Super Admin master login credentials"],
    whyWeNeedIt:
      "Modern universities operate multi-stream campuses (Engineering, Arts & Science, K-12, Medical) with independent regulatory rules. Super Admin tenant isolation guarantees strict data separation, tailored licensing, and stream preset activation.",
    purpose:
      "To provision new college tenants, configure multi-stream presets (NBA vs NAAC), toggle licensed ERP modules, and bootstrap the root IQAC Administrator.",
    howToUse: [
      "Log in as Super Admin and navigate to /colleges via the top dark navigation bar.",
      "Click '+ Register College' to open the registration drawer.",
      "Enter the College Legal Name, Short Code (e.g., ALPHA), and select the Institution Stream Mode Preset (e.g., Engineering & Tech, Arts & Science, or Multi-Stream Composite).",
      "Toggle the licensed modules (OBE Core, SIS, Timetable, Attendance, LMS, Examinations, Finance, Library, HR, Placements).",
      "Click 'Save & Register' to generate the tenant schema.",
      "Select the newly created college row and click 'Save IQAC Admin' to create the master administrator account."
    ],
    keyHighlights: [
      "Multi-stream presets configure whether departments share one formula or have custom regulations.",
      "Tenant-level module toggles automatically customize the sidebar for all campus users."
    ],
    accreditationTags: ["SaaS Multi-Tenant", "ISO 27001", "Security Isolation"]
  },
  {
    id: "dashboard",
    order: 2,
    stageId: "stage-0",
    stageName: "Stage 0: Tenant Provisioning",
    title: "Dashboard Hub & Executive Health",
    route: "/dashboard",
    icon: "📊",
    primaryRole: "All Roles (Role-Specific View)",
    prerequisites: ["Active user account"],
    whyWeNeedIt:
      "College leaders, IQAC directors, and HODs need an instant bird's-eye view of accreditation readiness, curriculum health, and outstanding administrative blockers without digging through reports.",
    purpose:
      "Consolidates real-time telemetry: active department/program counters, overall CO attainment percentages, missing setup checklists, and fast-track navigation.",
    howToUse: [
      "Access directly from the Breeze Sidebar pinned section 'Dashboard Hub'.",
      "Review the 4 core telemetry cards: Programs, Active Courses, CO Attainment Rate %, and Pending CQI Actions.",
      "Inspect the 'Institutional Health Checklist' to detect missing steps (e.g., unapproved courses, unmapped PEOs, uncollected fees).",
      "Click any item in the checklist to jump directly to the configuration screen.",
      "For Students: Shows their individual 360° progress, attendance status, and marksheet."
    ],
    keyHighlights: [
      "Automatically switches between Executive Dean view, Faculty course list, and Student 360° dossier based on RBAC."
    ],
    accreditationTags: ["NAAC Criterion 6", "IQAC Telemetry", "Institutional Health"]
  },

  // STAGE 1
  {
    id: "org",
    order: 3,
    stageId: "stage-1",
    stageName: "Stage 1: Governance & Foundations",
    title: "Vision, Mission & Academic Org Structure",
    route: "/org",
    icon: "🏛️",
    superAdminModuleKey: "obe",
    primaryRole: "IQAC Coordinator / Principal",
    prerequisites: ["Tenant initialized", "College Vision & Mission statements finalized"],
    whyWeNeedIt:
      "NBA Criterion 1 and NAAC Criterion 1 require explicit institutional and departmental Vision and Mission statements. All curriculum outcomes (PEOs, POs, COs) must quantitatively trace back to these statements.",
    purpose:
      "Establishes the foundational academic hierarchy: College Vision/Mission -> Departments (with M1, M2, M3 missions) -> Programs (UG/PG) -> Batch Regulations.",
    howToUse: [
      "Navigate to Structure & Users -> 'Vision & Org Structure' (/org).",
      "College Branding: Click '🖼️ Logo & Branding' to configure the official emblem and institution display title.",
      "Institutional Statements: Click 'Edit Vision/Mission' and save the institutional governing principles.",
      "Create Departments: In the Departments card, click 'Create Department'. Enter Code (e.g. CSE), Full Title, and specific Mission statements (M1, M2, M3).",
      "Add Programs: Click '+ Add Program'. Specify UG or PG level (B.E., B.Sc, B.Com, M.Tech, MBA), Duration in years (2 Years = 4 Sem for PG; 3 Years = 6 Sem for Arts/Commerce; 4 Years = 8 Sem for Engineering; 5 Years = 10 Sem for Integrated), and the parent Department.",
      "Create Regulations: Click 'Create Regulation' (e.g., R2026, 2026–2030 batch). This regulation binds syllabi and cohort cohorts."
    ],
    keyHighlights: [
      "Dynamic Program Durations: Supports 2-yr PG (4 Sem), 3-yr Arts/Science/Commerce (6 Sem), 4-yr Engineering (8 Sem), and 5-yr Integrated/Law/Arch (10 Sem) with automatic Year of Study and semester mappings.",
      "Supports Custom Terminology: Rename 'Course' to 'Subject' or 'Department' to 'Wing' for school or polytechnic setups.",
      "Direct jump buttons allow filtering courses strictly to one program with zero noise."
    ],
    accreditationTags: ["NBA Criterion 1", "NAAC Criterion 1", "Vision-Mission Alignment"]
  },
  {
    id: "outcomes",
    order: 4,
    stageId: "stage-1",
    stageName: "Stage 1: Governance & Foundations",
    title: "Program Outcomes (PEO / PO / PSO)",
    route: "/outcomes",
    icon: "🎯",
    superAdminModuleKey: "obe",
    primaryRole: "HOD / Department Academic Coordinator",
    prerequisites: ["Department and Program created in /org"],
    whyWeNeedIt:
      "The Washington Accord, AICTE, and UGC mandate outcome-based education. Engineering programs require 12 Graduate Attributes (NBA POs 1–12), Arts & Science programs require 8 UGC POs, plus 2–4 Program Specific Outcomes (PSOs).",
    purpose:
      "To formulate and configure the Program Educational Objectives (PEOs), Program Outcomes (POs), and Program Specific Outcomes (PSOs), and establish the PEO-to-Mission correlation matrix.",
    howToUse: [
      "Go to Structure & Users -> 'Outcomes (PEO / PO / PSO)' (/outcomes).",
      "Select your Program & Regulation card, then click 'Configure Outcomes ➔'.",
      "PEO Tab: Click 'Load Presets' (NBA Engineering or UGC Arts/Science) or click '🤖 Generate PEOs with AI' to draft customized objectives aligned to your Department Mission.",
      "PO Tab: Verify the standard 12 NBA POs (Engineering) or 8 POs (General). You can edit descriptions or add program-customized POs.",
      "PSO Tab: Define 2 to 4 Program Specific Outcomes (e.g., PSO1: Cloud Systems Architecture, PSO2: AI Pipeline Engineering).",
      "PEO-to-Mission Matrix Tab: Map each PEO against Mission statements M1, M2, M3 using correlation values (1=Low, 2=Medium, 3=High)."
    ],
    keyHighlights: [
      "Built-in presets eliminate manual typing for standard NBA 12 POs and UGC 8 POs.",
      "AI assistance auto-tailors PEO statements from raw departmental goals."
    ],
    accreditationTags: ["Washington Accord", "NBA Criterion 1 & 2", "NAAC Criterion 2.6"]
  },
  {
    id: "users",
    order: 5,
    stageId: "stage-1",
    stageName: "Stage 1: Governance & Foundations",
    title: "Faculty, Roles & Access Control (RBAC)",
    route: "/users",
    icon: "👥",
    superAdminModuleKey: "core_rbac",
    primaryRole: "IQAC Coordinator / HR Admin",
    prerequisites: ["Departments created in /org"],
    whyWeNeedIt:
      "Academic integrity and exam security require strict separation of powers. Faculty must only grade their assigned courses, HODs oversee departmental marks, Exam Cell controls question blueprints, and IQAC monitors compliance.",
    purpose:
      "Manages institutional personnel accounts, departmental appointments, statutory role assignments, and granular RBAC permissions.",
    howToUse: [
      "Open Structure & Users -> 'Faculty, Roles & Access' (/users).",
      "Click '+ Add User' to register a faculty or staff member.",
      "Enter Full Name, Institutional Email, Phone Number, and select their Department.",
      "Assign Primary Statutory Role: IQAC, HOD, FACULTY, MODULE_COORDINATOR, or BOS.",
      "Custom Roles Tab: Create specialized designations (e.g. 'Exam Cell Officer', 'Lab Incharge', 'Placement Officer') and toggle granular permissions.",
      "The newly registered faculty can now be assigned to Courses, Timetables, and Student Mentoring."
    ],
    keyHighlights: [
      "Granular permission prefixes (e.g., timetable.*, finance.payments.*, attendance.*).",
      "Ensures faculty names and departments appear properly throughout the Timetable and LMS."
    ],
    accreditationTags: ["Governance", "ISO 27001 Access Control", "Data Privacy"]
  },

  // STAGE 2
  {
    id: "admissions",
    order: 6,
    stageId: "stage-2",
    stageName: "Stage 2: Cohorts & Curriculum",
    title: "Admissions & Merit Enrolment",
    route: "/admissions",
    icon: "📥",
    superAdminModuleKey: "admissions",
    primaryRole: "Admission Officer / Registrar",
    prerequisites: ["Programs and Regulations created in /org"],
    whyWeNeedIt:
      "NAAC Criteria 2.1 requires audited evidence of sanctioned seats vs enrolled students, category reservations (SC/ST/OBC/General), merit rankings, and fee payment verification prior to registration.",
    purpose:
      "Manages admission campaigns, application screening, merit ranking generation, quota seat allotment, and one-click cohort enrollment into the Student Information System (SIS).",
    howToUse: [
      "Navigate to Academics & Timetable -> 'Admissions & Enrolment' (/admissions).",
      "Create or select an Admission Intake Cycle (e.g., 'UG Admissions 2026-2027').",
      "Import applicants via Excel or add manual application entries with entrance scores and quota categories.",
      "Review the automated Merit List ranked by normalized entrance/qualifying marks.",
      "Click 'Allot Seat' to allocate verified candidates into specific Program Batches.",
      "Click 'Enroll to SIS' — this automatically creates student master records in /students with generated Roll Numbers."
    ],
    keyHighlights: [
      "Eliminates duplicate data entry by feeding enrolled candidates directly into the SIS student directory."
    ],
    accreditationTags: ["NAAC Criterion 2.1", "Sanctioned Intake", "Statutory Reservation"]
  },
  {
    id: "students",
    order: 7,
    stageId: "stage-2",
    stageName: "Stage 2: Cohorts & Curriculum",
    title: "Students, 360° Profiles & Document Vault (SIS)",
    route: "/students",
    icon: "🎓",
    superAdminModuleKey: "sis",
    primaryRole: "Registrar / HOD / Mentors",
    prerequisites: ["Students enrolled via /admissions or bulk Excel sync"],
    whyWeNeedIt:
      "Institutions require a secure, centralized digital dossier for every student containing academic progression, biometric IDs, uploaded certificates, fee receipts, and parent contacts.",
    purpose:
      "Acts as the Student Information System (SIS) core: directory management, 360° student dossier inspection, document vault uploads, and parent portal linkage.",
    howToUse: [
      "Navigate to Structure & Users -> 'Students, Profiles & Docs' (/students).",
      "Filter the roster by Department, Program, Academic Year, and Section.",
      "Click on any student record to open their comprehensive 360° Dossier.",
      "Inspect the Document Vault tab: upload verified digital copies of 10th/12th marksheets, Transfer Certificates, and Aadhaar/ID proofs.",
      "Inspect Attendance, Term Marks, Fee Dues, and Mentor Notes directly within the student's profile.",
      "Use '⚡ Excel Sync Hub' from the top bar to bulk export or update student demographics in bulk."
    ],
    keyHighlights: [
      "Includes self-service student/parent portal scope for real-time progress checks.",
      "Provides unified document verification status (Verified / Pending / Missing)."
    ],
    accreditationTags: ["SIS Single Source of Truth", "NAAC Criterion 2.2", "Digital Locker"]
  },
  {
    id: "courses",
    order: 8,
    stageId: "stage-2",
    stageName: "Stage 2: Cohorts & Curriculum",
    title: "Courses, CO Articulation & CO-PO Matrix",
    route: "/courses",
    icon: "📘",
    superAdminModuleKey: "obe",
    primaryRole: "Course Incharge / HOD",
    prerequisites: ["Programs, Regulations, and Outcomes (POs/PSOs) configured"],
    whyWeNeedIt:
      "NBA Criterion 3 mandates that every course has clearly articulated Course Outcomes (COs) mapped to Bloom's Revised Taxonomy cognitive levels (L1 to L6), and mapped to POs/PSOs via a 3-point correlation matrix (1=Low, 2=Medium, 3=High).",
    purpose:
      "To build course syllabi, define credit structures (L-T-P), articulate CO1 to CO5 statements, map COs to Bloom levels, and compute the CO-PO / CO-PSO Articulation Matrix.",
    howToUse: [
      "Open Structure & Users -> 'Courses & Matrix' (/courses).",
      "Click '+ Add Course' -> Enter Course Code (e.g. CS26101), Title, Credits, Hours (Lecture-Tutorial-Practical), Semester (1 to 4 for PG, 1 to 6 for Arts/Commerce, 1 to 8 for Engineering, up to 12 for Arch/Pharm.D), and Department.",
      "Open the Course Details page -> Go to 'Course Outcomes' tab.",
      "Define CO1 to CO5 statements. Select the target Bloom Taxonomy level (e.g. L2 Understand, L3 Apply, L4 Analyze) for each CO.",
      "Switch to 'CO-PO & CO-PSO Mapping Matrix' tab.",
      "Assign correlation weights (1, 2, or 3) for each cell. You can also click '🤖 Suggest Mapping with AI' for intelligent suggestions based on course description.",
      "Click 'Save Matrix'. Once finalized, submit the syllabus for Board of Studies (BoS) approval."
    ],
    keyHighlights: [
      "Flexible Semesters: Adapts dynamically across streams — Year of Study is auto-computed (Sem 1 & 2 = 1st Yr; Sem 3 & 4 = 2nd Yr; Sem 5 & 6 = 3rd Yr / Final Yr for Arts; Sem 7 & 8 = 4th Yr / Final Yr for Engg).",
      "Supports multi-stream course categorization (Theory, Lab, Embedded, Project, Open Elective).",
      "AI mapping generator accelerates syllabus creation while maintaining Bloom's taxonomy rigor."
    ],
    accreditationTags: ["NBA Criterion 3", "Bloom's Revised Taxonomy", "CO-PO Matrix"]
  },
  {
    id: "workflows",
    order: 9,
    stageId: "stage-2",
    stageName: "Stage 2: Cohorts & Curriculum",
    title: "Pending Approvals & Governance Sign-Offs",
    route: "/workflows/pending",
    icon: "🛡️",
    superAdminModuleKey: "obe",
    primaryRole: "HOD / BoS Chairman / IQAC Coordinator",
    prerequisites: ["Courses, Syllabi, or Mark configurations submitted for approval"],
    whyWeNeedIt:
      "Curriculum tampering and unapproved syllabus edits invalidate accreditation audits. Strict electronic signature sign-offs guarantee that only BoS-ratified courses and locked marks proceed to final attainment calculation.",
    purpose:
      "A centralized electronic sign-off queue for reviewing, auditing, and approving or rejecting course syllabi, regulation updates, and grade lock requests.",
    howToUse: [
      "Navigate to Structure & Users -> 'Pending Approvals' (/workflows/pending).",
      "View pending items categorized by type: Course Syllabus, Attainment Thresholds, or Mark Locks.",
      "Click on an item to inspect the proposed changes side-by-side with previous versions.",
      "Verify compliance with credit caps, Bloom distribution, and department guidelines.",
      "Click 'Approve' to lock the record into the permanent academic database, or 'Reject' with feedback remarks."
    ],
    keyHighlights: [
      "Immutable audit log records user ID, timestamp, and review remarks for NAAC/NBA peer team inspection."
    ],
    accreditationTags: ["BoS Minutes", "IQAC Governance", "Audit Trail"]
  },

  // STAGE 3
  {
    id: "timetable",
    order: 10,
    stageId: "stage-3",
    stageName: "Stage 3: Classroom Operations",
    title: "Automated Timetable & Course Registration",
    route: "/timetable",
    icon: "🗓️",
    superAdminModuleKey: "timetable",
    primaryRole: "Timetable Coordinator / Faculty / Students",
    prerequisites: ["Courses created in /courses", "Faculty accounts active in /users", "Sections defined"],
    whyWeNeedIt:
      "UGC CBCS requires student choice elective registration and conflict-free campus scheduling. Manually drafting weekly schedules leads to instructor double-booking, room clashes, and student timetable overlaps.",
    purpose:
      "Automated clash-free weekly timetable generation, bell schedule and room assignment, CBCS elective registration with seat quotas, and individual faculty/student schedule views.",
    howToUse: [
      "Navigate to Academics & Timetable -> 'Timetable & Course Reg' (/timetable).",
      "Step 1 - Setup Bell Schedule & Rooms: Configure period hours (Hour 1 to Hour 7, morning break, lunch break) and register classrooms/laboratories.",
      "Step 2 - Course & Elective Registration: Enroll students into compulsory courses and let students choose CBCS electives within quota limits.",
      "Step 3 - Generate Schedule: Click '⚡ Auto-Generate Timetable' to run the conflict-avoidance engine, or click '+ Add Slot' to place manual entries.",
      "Step 4 - Filter Grid: Use the 2-step toolbar to view schedules '👥 By Class / Section', '👨‍🏫 By Teacher' (displays Teacher Name and Department Code), '🏛️ By Room', or '👤 My Schedule'.",
      "Click 'Print Schedule' to download clean PDF schedules for notice boards."
    ],
    keyHighlights: [
      "Multi-Stream Term Support: Odd Term covers Sem 1, 3, 5, 7 and Even Term covers Sem 2, 4, 6, 8. Seamlessly accommodates 4-sem PG, 6-sem Arts/Commerce UG, and 8-sem Engineering UG concurrently.",
      "Real-time collision detection prevents booking the same faculty member or classroom in two places at the same hour.",
      "Shows faculty name and department tag (e.g. '👨‍🏫 Dr. Rafiya Sultana (CSE)') instead of raw emails."
    ],
    accreditationTags: ["UGC CBCS Guidelines", "AICTE Norms", "Campus Facility Utilization"]
  },
  {
    id: "attendance",
    order: 11,
    stageId: "stage-3",
    stageName: "Stage 3: Classroom Operations",
    title: "Attendance Logging & Shortage Alerts",
    route: "/attendance",
    icon: "⏱️",
    superAdminModuleKey: "attendance",
    primaryRole: "Course Faculty / Class Advisor",
    prerequisites: ["Timetable slots created", "Students registered in the course"],
    whyWeNeedIt:
      "Statutory university regulations mandate a minimum of 75% attendance for examination eligibility. Real-time logging alerts students and parents before they enter the condonation or detention risk zones.",
    purpose:
      "Daily and period-wise session attendance recording, biometric log synchronization, real-time percentage calculation, condonation eligibility tracking, and automated parent alerts.",
    howToUse: [
      "Open Academics & Timetable -> 'Attendance & Alerts' (/attendance).",
      "Filter by Academic Year, Department, Course, and Section.",
      "Click '+ Log New Session': Pick date, hour, session type (Lecture/Lab), and verify the auto-populated student roll call list.",
      "Mark Present (P), Absent (A), On Duty (OD), or Late (L). Click 'Save Session'.",
      "Review the Student Roster: Status badges automatically show 'ELIGIBLE' (>=75%), 'CONDONATION RISK' (65%-74%), or 'DETAINED' (<65%).",
      "Click '🚨 Send Shortage Alerts' to dispatch SMS/Email notifications to students and parents at risk."
    ],
    keyHighlights: [
      "One-click 'Mark All Present' for fast roll-calling.",
      "Condonation workflow allows HODs to approve medical/sports on-duty exemptions with proof."
    ],
    accreditationTags: ["University Exam Regulations", "Statutory Attendance", "Parent Communication"]
  },
  {
    id: "lms",
    order: 12,
    stageId: "stage-3",
    stageName: "Stage 3: Classroom Operations",
    title: "LMS, Lesson Plans & Digital Course Files",
    route: "/lms",
    icon: "📖",
    superAdminModuleKey: "lms",
    primaryRole: "Course Faculty",
    prerequisites: ["Courses and Syllabi defined"],
    whyWeNeedIt:
      "NAAC Criterion 2.3 mandates ICT-enabled pedagogical tools, structured lesson planning, and digital course files containing learning materials, lecture slides, and question banks.",
    purpose:
      "Empowers faculty to structure weekly lesson plans (planned vs actual delivery tracking), upload digital courseware (PDFs, slides, references), publish assignments, and build CO-tagged question banks.",
    howToUse: [
      "Go to Academics & Timetable -> 'LMS & Lesson Plans' (/lms).",
      "Select your Course and Section.",
      "Lesson Plan Tab: Add Syllabus Units with target topics and planned completion dates. As classes proceed, click 'Mark Completed' with actual delivery dates.",
      "Courseware Tab: Upload lecture notes, laboratory manuals, and video links tagged with specific Course Outcomes.",
      "Assignments Tab: Create homework or case study submissions with deadlines and max marks.",
      "Question Bank Tab: Add questions classified by Bloom Cognitive Level (L1 to L6) and target COs for future exam assembly."
    ],
    keyHighlights: [
      "Generates NBA-ready Digital Course Files with syllabus coverage audit graphs.",
      "Students can access notes and submit digital assignments from their web portal."
    ],
    accreditationTags: ["NAAC Criterion 2.3", "ICT Pedagogy", "NBA Course File"]
  },
  {
    id: "examinations",
    order: 13,
    stageId: "stage-3",
    stageName: "Stage 3: Classroom Operations",
    title: "Examinations, Seating & Hall Tickets",
    route: "/examinations",
    icon: "📝",
    superAdminModuleKey: "examinations",
    primaryRole: "Controller of Examinations (CoE) / Exam Cell",
    prerequisites: ["Attendance calculated", "Exam timetables scheduled"],
    whyWeNeedIt:
      "University examinations require strict anti-malpractice measures. Bipartite randomized seating alternates students from different programs side-by-side. Hall tickets must only be issued to students who meet attendance and fee clearance.",
    purpose:
      "Automated bipartite anti-cheating seating arrangement, hall ticket generation with barcode verification, invigilation duty rosters, and revaluation/arrear tracking.",
    howToUse: [
      "Open Academics & Timetable -> 'Examinations & Seating' (/examinations).",
      "Create Exam Session (e.g. 'End-Semester Theory Examinations - Nov/Dec 2026').",
      "Add exam session slots (Date, Forenoon/Afternoon, Courses appearing).",
      "Hall Seating Engine: Select available exam halls -> Click '⚡ Generate Bipartite Seating'. The engine automatically places Student A (CSE) next to Student B (Mechanical) to prevent copying.",
      "Click 'Generate Hall Tickets' — students with <75% attendance or outstanding dues are automatically blocked until cleared.",
      "Print Door Charts and Room Desk Slips for physical exam halls."
    ],
    keyHighlights: [
      "Mathematical bipartite alternation ensures zero adjacent desk collisions for the same subject.",
      "Integrated clearance check blocks detained students from sitting for exams."
    ],
    accreditationTags: ["CoE Examination Manual", "Anti-Malpractice", "Hall Ticket Verification"]
  },

  // STAGE 4
  {
    id: "rubrics",
    order: 14,
    stageId: "stage-4",
    stageName: "Stage 4: Assessments & Marks",
    title: "Rubrics Templates & Viva Evaluation",
    route: "/rubrics",
    icon: "📋",
    superAdminModuleKey: "obe",
    primaryRole: "Course Faculty / Lab Incharge",
    prerequisites: ["Courses created"],
    whyWeNeedIt:
      "NBA Criterion 3 mandates objective, standardized assessment of complex engineering problems, laboratory experiments, capstone projects, and seminar presentations. Subjective evaluations without rubrics are rejected by accreditation evaluators.",
    purpose:
      "Builds multi-criteria evaluation rubrics with customizable performance descriptor bands (Exemplary, Proficient, Developing, Unsatisfactory) for fair and transparent grading.",
    howToUse: [
      "Open Exams, Marks & OBE -> 'Rubrics Templates' (/rubrics).",
      "Click '+ Create Rubric Template'. Enter Rubric Title (e.g. 'Capstone Project Final Defense' or 'Object Oriented Programming Lab Viva').",
      "Define Evaluation Criteria: Add dimensions (e.g., Problem Analysis, Implementation Quality, Code Optimization, Viva Answering, Documentation).",
      "Set Weights and Level Descriptors: For each criterion, specify marks for 4 levels (Level 4: Exemplary, Level 3: Proficient, Level 2: Developing, Level 1: Unsatisfactory).",
      "Save and link the rubric to your practical assessments in /assessments."
    ],
    keyHighlights: [
      "Standardizes grading across multiple evaluators and external examiners.",
      "Directly ties subjective assessment scores to Course Outcomes."
    ],
    accreditationTags: ["NBA Criterion 3", "Rubrics-Based Assessment", "Lab & Project Evaluation"]
  },
  {
    id: "assessments",
    order: 15,
    stageId: "stage-4",
    stageName: "Stage 4: Assessments & Marks",
    title: "Assessments, Question Blueprints & Marks Entry",
    route: "/assessments",
    icon: "📝",
    superAdminModuleKey: "obe",
    primaryRole: "Course Faculty",
    prerequisites: ["Courses created with COs articulated", "Students enrolled"],
    whyWeNeedIt:
      "CO attainment cannot be calculated from a single lump-sum score. Each test question must be explicitly tagged to a specific Course Outcome and Bloom Level so the system knows exactly which outcome the student mastered.",
    purpose:
      "Creates Continuous Internal Evaluation (CIE) and Semester End Examination (SEE) assessments, maps question blueprints to COs/Bloom levels, and records student marks.",
    howToUse: [
      "Go to Exams, Marks & OBE -> 'Assessments & Marks' (/assessments).",
      "Select your Course and click '+ Create Assessment' (e.g., 'Internal Assessment Test 1' or 'Final Semester Exam').",
      "Question Blueprint: Define questions (e.g., Q1a: 5 marks, CO1, Bloom L2; Q1b: 10 marks, CO2, Bloom L3).",
      "Marks Entry Grid: Enter scores for each student question-by-question. Alternatively, click 'Excel Sync Hub' to download the pre-formatted marks template, enter scores in Excel, and upload.",
      "Verify completion statistics (Class Average, High/Low, Standard Deviation).",
      "Click 'Lock Assessment' when verified to prevent accidental edits."
    ],
    keyHighlights: [
      "Supports Excel bulk sync for fast marks entry.",
      "Question-level CO tagging enables deep cognitive diagnostics."
    ],
    accreditationTags: ["Direct Assessment", "Internal Assessment (CIE)", "Semester End Exam (SEE)"]
  },

  // STAGE 5
  {
    id: "attainment",
    order: 16,
    stageId: "stage-5",
    stageName: "Stage 5: OBE Attainment Engine",
    title: "Multi-Stream CO-PO Attainment Engine",
    route: "/attainment",
    icon: "📈",
    superAdminModuleKey: "obe",
    primaryRole: "IQAC Coordinator / Department Attainment Lead",
    prerequisites: ["CO-PO Matrix saved in /courses", "Marks entered and locked in /assessments"],
    whyWeNeedIt:
      "This is the core mathematical engine required by NBA and NAAC. Campuses often have multiple streams: Engineering regulations may require 20% CIE : 80% SEE, whereas Arts & Science regulations require 40% CIE : 60% SEE. The system must support both in a single portal.",
    purpose:
      "Computes Direct CO Attainment, blends CIE/SEE ratios according to regulation formulas, calculates PO/PSO Attainment matrices, and flags unmet outcomes.",
    howToUse: [
      "Open Exams, Marks & OBE -> 'CO-PO Attainment' (/attainment).",
      "Formula Configuration: Set the Target Score Threshold (e.g., 60% marks) and Attainment Levels (e.g. Level 3 >= 70% students, Level 2 >= 60%, Level 1 >= 50%).",
      "Multi-Stream Blending: Set CIE:SEE weights (e.g. 20:80 for Engineering, 40:60 for Arts). Click 'Save as College Default' or choose a specific regulation to save a Custom Override.",
      "Select Course -> Click '⚡ Calculate Direct Attainment'.",
      "Inspect the generated CO Attainment Table and spider radar charts.",
      "Click 'Compute PO Attainment' to view aggregated attainment across all 12 POs and PSOs."
    ],
    keyHighlights: [
      "Multi-Stream Architecture: College Default vs Per-Regulation Override ensures full flexibility without duplicate setup.",
      "Automated target status indicator (Target Met in Green / Target Not Met in Red)."
    ],
    accreditationTags: ["NBA Criterion 3 & 4", "NAAC Criterion 2.6", "Direct Attainment Loop"]
  },
  {
    id: "surveys",
    order: 17,
    stageId: "stage-5",
    stageName: "Stage 5: OBE Attainment Engine",
    title: "Indirect Attainment & Stakeholder Surveys",
    route: "/surveys",
    icon: "🗳️",
    superAdminModuleKey: "obe",
    primaryRole: "IQAC / Course Incharge",
    prerequisites: ["Courses and POs defined"],
    whyWeNeedIt:
      "NBA Criterion 3 stipulates that final PO attainment must combine Direct Attainment (80%-90%) with Indirect Attainment (10%-20%) collected via Course Exit, Graduate Exit, Alumni, and Employer surveys.",
    purpose:
      "Designs and publishes Likert-scale stakeholder surveys, captures student/alumni responses via secure public links, and maps ratings directly to PO/PSO attainment percentages.",
    howToUse: [
      "Navigate to Exams, Marks & OBE -> 'Indirect Surveys' (/surveys).",
      "Click '+ Create Survey'. Select Survey Type: Course Exit Survey, Program Exit Survey, Alumni Feedback, or Employer Feedback.",
      "Add Survey Questions: For each question, link the target PO or PSO and choose a 3-point or 5-point Likert rating scale.",
      "Click 'Publish Survey'. Copy the public survey link (/surveys/[id]/fill) or email it to students and stakeholders.",
      "View live survey analytics and response distributions.",
      "The engine automatically feeds survey averages into the final blended PO Attainment calculation."
    ],
    keyHighlights: [
      "Public response URL allows alumni and employers to submit feedback without requiring a system login.",
      "Automated conversion from 5-point Likert scale into 3.00 OBE attainment values."
    ],
    accreditationTags: ["NBA Criterion 3", "Indirect Attainment", "Stakeholder Feedback"]
  },
  {
    id: "remediation",
    order: 18,
    stageId: "stage-5",
    stageName: "Stage 5: OBE Attainment Engine",
    title: "AI Student Remediation & Cognitive Diagnostics",
    route: "/remediation",
    icon: "🤖",
    superAdminModuleKey: "obe",
    primaryRole: "Course Faculty / Mentor",
    prerequisites: ["Assessment marks recorded"],
    whyWeNeedIt:
      "NAAC Criterion 2.2 requires institutions to systematically identify slow learners and advanced learners, provide remedial support, and document measurable cognitive improvement.",
    purpose:
      "Uses AI diagnostics to analyze question-level marks, detect Bloom taxonomy gaps (e.g. struggles with L4 Analysis), and generate personalized remedial study plans.",
    howToUse: [
      "Open Exams, Marks & OBE -> 'AI Student Remediation' (/remediation).",
      "Select your Course and Assessment.",
      "Review the automated Diagnostic Breakdown: The system lists students who scored below target for each individual Course Outcome.",
      "Click '🤖 Generate AI Remediation Plan' for a student or batch.",
      "The AI produces tailored study recommendations, prerequisite refreshers, and sample bridge questions.",
      "Track re-test scores and log improvement in the student's mentoring dossier."
    ],
    keyHighlights: [
      "Identifies specific cognitive failure modes rather than generic 'failing student' labels.",
      "Directly satisfies NAAC peer team queries on remedial coaching documentation."
    ],
    accreditationTags: ["NAAC Criterion 2.2", "Slow Learner Support", "Diagnostic AI"]
  },

  // STAGE 6
  {
    id: "cqi",
    order: 19,
    stageId: "stage-6",
    stageName: "Stage 6: Quality, CQI & Compliance",
    title: "Continuous Quality Improvement (CQI) Action Center",
    route: "/cqi",
    icon: "⚡",
    superAdminModuleKey: "obe",
    primaryRole: "HOD / Module Coordinator / IQAC",
    prerequisites: ["Attainment calculation completed in /attainment"],
    whyWeNeedIt:
      "The Washington Accord emphasizes the 'Closing the Loop' principle. If a course or program fails to achieve its target attainment, the institution must document root causes, define corrective actions, and track their impact in subsequent semesters.",
    purpose:
      "Documents actionable remediation for unmet outcomes, tracks Board of Studies (BoS) curriculum revisions, and provides proof of continuous quality improvement.",
    howToUse: [
      "Open Quality, NAAC & Research -> 'CQI Action Center' (/cqi).",
      "Review the Unmet Outcomes list (flagged in red from recent attainment calculations).",
      "Click '+ Log CQI Action Plan': Specify the Course Outcome (e.g. CO3), identify the Root Cause (e.g. lack of hands-on simulation tools), and detail Proposed Corrective Actions.",
      "Assign an Action Owner (Faculty) and implementation timeline.",
      "BoS Log Tab (/cqi?tab=bos): Record curriculum revision minutes, stakeholder recommendations, and new course introductions for Board of Studies audits."
    ],
    keyHighlights: [
      "Demonstrates closed-loop institutional improvement to NBA and NAAC visiting committees.",
      "Provides verifiable historical comparison between pre-action and post-action attainment."
    ],
    accreditationTags: ["Washington Accord Closing the Loop", "NBA Criterion 7", "NAAC Criterion 6.5"]
  },
  {
    id: "compliance",
    order: 20,
    stageId: "stage-6",
    stageName: "Stage 6: Quality, CQI & Compliance",
    title: "Accreditation, Compliance & NAAC SSR Hub",
    route: "/compliance",
    icon: "🏛️",
    superAdminModuleKey: "compliance",
    primaryRole: "IQAC Coordinator / Accreditation Lead",
    prerequisites: ["Institutional operational and academic data populated"],
    whyWeNeedIt:
      "Manual preparation of NAAC Self Study Reports (SSR) and NBA Self Assessment Reports (SAR) takes months and is prone to human calculation errors. A centralized compliance engine compiles data directly from the live database.",
    purpose:
      "Compiles quantitative metrics (Cadre Ratio, Student-Teacher Ratio, Ph.D. faculty ratio) and qualitative criteria narratives (NAAC Criteria 1 to 7) for one-click compliance dossier exports.",
    howToUse: [
      "Navigate to Quality, NAAC & Research -> 'Accreditation & Compliance' (/compliance).",
      "Inspect institutional compliance metrics: Cadre Ratio (1:2:6), Student-Teacher Ratio (1:15 or 1:20), and reservation quotas.",
      "NAAC SSR Narrative Tab (/cqi/ssr): Draft qualitative criteria descriptions (Criteria 1–7) with AI writing assistance and attach evidentiary document proofs.",
      "Click 'Export Compliance Dossier' to download audit-ready Excel and PDF packages for NAAC, NIRF, and AISHE."
    ],
    keyHighlights: [
      "Eliminates manual spreadsheet reconciliation during accreditation cycles.",
      "Validates live data against statutory AICTE/UGC norms."
    ],
    accreditationTags: ["NAAC Criteria 1–7", "NBA SAR", "NIRF Ranking", "AISHE Portal"]
  },
  {
    id: "research",
    order: 21,
    stageId: "stage-6",
    stageName: "Stage 6: Quality, CQI & Compliance",
    title: "Research, Publications, Grants & PG Supervision",
    route: "/research",
    icon: "🔬",
    superAdminModuleKey: "research",
    primaryRole: "Dean of Research / Faculty / Ph.D. Supervisors",
    prerequisites: ["Faculty profiles created in /users"],
    whyWeNeedIt:
      "NIRF and NAAC Criterion 3 assign heavy weightage to indexed journal publications (Scopus, Web of Science, UGC-CARE), sponsored research grants, granted patents, and doctoral supervision.",
    purpose:
      "A centralized research information management system (RIMS) to track faculty papers, citations, extramural grants, patent filings, and Ph.D. research scholar progress.",
    howToUse: [
      "Open Quality, NAAC & Research -> 'Research & PG Supervision' (/research).",
      "Publications Tab: Click '+ Add Publication'. Enter Title, Journal Name, ISSN, Scopus/WoS citation index, DOI link, and select faculty authors.",
      "Grants & Projects Tab: Log extramural funded projects, funding agency (DST, SERB, AICTE, Industry), sanctioned amount, and utilization certificates.",
      "Patents Tab: Track patent applications, publication stage, and grant status.",
      "PG & Ph.D. Supervision Tab: Manage enrolled doctoral scholars, research topics, and doctoral review meeting dates."
    ],
    keyHighlights: [
      "Computes institutional h-index and citation averages automatically.",
      "Directly generates data tables required for NIRF Metric 2 (RP - Research and Professional Practice)."
    ],
    accreditationTags: ["NIRF RP Metric", "NAAC Criterion 3", "Scopus / Web of Science"]
  },

  // STAGE 7
  {
    id: "finance",
    order: 22,
    stageId: "stage-7",
    stageName: "Stage 7: Campus & Finance",
    title: "Fees, Finance & Student Dues Ledger",
    route: "/finance",
    icon: "💰",
    superAdminModuleKey: "finance",
    primaryRole: "Finance Officer / Accounts Cashier",
    prerequisites: ["Students enrolled in /students"],
    whyWeNeedIt:
      "Institutions require zero-leakage campus cash flow, transparent fee collection, automated digital receipt generation, and clearance checks before issuing exam hall tickets or degree certificates.",
    purpose:
      "Manages multi-component fee structures (Tuition, Bus, Hostel, Special Labs), scholarship waivers, online and counter fee collections, printable receipts, and overdue balance ledgers.",
    howToUse: [
      "Navigate to Campus & Finance -> 'Fees & Finance' (/finance).",
      "Fee Structures Tab: Define annual fee components for each Program and Academic Year.",
      "Fee Collection Tab: Search student by Roll Number or Name -> View outstanding dues breakdown.",
      "Record Payment: Choose payment mode (Online, UPI, Cheque, Cash), enter transaction reference -> Click 'Collect Payment'.",
      "Print Receipt: Instant printable PDF receipt with institutional watermark and QR code.",
      "Dues Ledger Tab: Filter students with outstanding dues before semester examination hall ticket issuance."
    ],
    keyHighlights: [
      "Blocks hall ticket issuance for fee defaulters automatically.",
      "Reconciles scholarship disbursements from government and philanthropic funds."
    ],
    accreditationTags: ["Campus Financial ERP", "Zero Cash Leakage", "Audit Readiness"]
  },
  {
    id: "library",
    order: 23,
    stageId: "stage-7",
    stageName: "Stage 7: Campus & Finance",
    title: "Library Automation, Catalog & Circulation",
    route: "/library",
    icon: "📚",
    superAdminModuleKey: "library",
    primaryRole: "Librarian / Library Staff",
    prerequisites: ["Students and Faculty registered"],
    whyWeNeedIt:
      "NAAC Criterion 4.2 mandates an Integrated Library Management System (ILMS), book-to-student ratios, subscription to e-journals, and audited daily book circulation data.",
    purpose:
      "Automated library catalog (OPAC) with ISBN lookup, barcode circulation (issue/return), automated late fee calculation, and book reservation queues.",
    howToUse: [
      "Open Campus & Finance -> 'Library & Catalog' (/library).",
      "Catalog Tab: Add book titles, authors, publishers, edition, barcode ID, and rack numbers.",
      "Circulation Tab: Scan or enter Student/Faculty ID -> Scan Book Barcode -> Click 'Issue Book'.",
      "Returns & Renewals: Return checked-out books; the system calculates overdue fines automatically based on preset grace periods.",
      "Inventory & Usage Reports: Export total titles, volumes, daily circulation footfall, and lost book logs."
    ],
    keyHighlights: [
      "Barcode reader compatible for rapid counter transactions.",
      "Directly generates NAAC Criterion 4.2 circulation statistics."
    ],
    accreditationTags: ["NAAC Criterion 4.2", "ILMS Automation", "OPAC Catalog"]
  },
  {
    id: "campus-services",
    order: 24,
    stageId: "stage-7",
    stageName: "Stage 7: Campus & Finance",
    title: "Hostel Allocation & Transport Fleet",
    route: "/campus-services",
    icon: "🚌",
    superAdminModuleKey: "campus_services",
    primaryRole: "Hostel Warden / Transport Incharge",
    prerequisites: ["Students active in SIS"],
    whyWeNeedIt:
      "Residential campuses require transparent room allotment, mess management, safety tracking, bus route management, and transport fee linkage.",
    purpose:
      "Hostel building and room bed allocation, mess plan assignment, transport fleet route planning, stop schedules, and digital student boarding passes.",
    howToUse: [
      "Go to Campus & Finance -> 'Hostel & Transport' (/campus-services).",
      "Hostel Tab: Set up hostel blocks (Men's, Women's), room types (Single, Double, AC, Non-AC), and assign beds to enrolled students.",
      "Transport Tab: Create bus routes with designated stop stages, pickup times, vehicle numbers, and assigned drivers.",
      "Assign bus passes to day-scholar students with automated transport fee linkage.",
      "Generate student room occupancy charts and bus passenger rosters."
    ],
    keyHighlights: [
      "Ensures zero room or seat over-allocation with live vacancy counters.",
      "Integrates with student disciplinary and fee clearance systems."
    ],
    accreditationTags: ["Campus Infrastructure", "Student Accommodation", "Safety & Transport"]
  },
  {
    id: "welfare",
    order: 25,
    stageId: "stage-7",
    stageName: "Stage 7: Campus & Finance",
    title: "Student Welfare, Mentoring & Grievances",
    route: "/welfare",
    icon: "🤝",
    superAdminModuleKey: "welfare",
    primaryRole: "Faculty Mentors / Student Welfare Dean / Anti-Ragging Cell",
    prerequisites: ["Faculty and Students registered"],
    whyWeNeedIt:
      "UGC and AICTE mandate statutory Anti-Ragging Committees, Internal Complaints Committees (ICC), Student Grievance Redressal Mechanisms, and a structured Mentor-Mentee ratio (1:15 to 1:20).",
    purpose:
      "Enables mentor-mentee allocation, records 1-on-1 counseling notes, tracks Parent-Teacher Meetings (PTM), and provides confidential grievance ticketing with resolution timelines.",
    howToUse: [
      "Navigate to Campus & Finance -> 'Welfare & Grievances' (/welfare).",
      "Mentoring Tab: Assign 15-20 students to each faculty mentor. Mentors record confidential counseling notes, academic concerns, and career advice.",
      "Parent-Teacher Meetings: Schedule PTM sessions and document parent feedback.",
      "Grievance Cell Tab: Students submit confidential grievance tickets (Academic, Hostel, Ragging, Facilities).",
      "Review committee members investigate tickets, assign resolution steps, and close tickets within statutory time limits."
    ],
    keyHighlights: [
      "Statutory compliance for UGC/AICTE Grievance Redressal regulations.",
      "Maintains confidentiality while providing audit-ready resolution logs."
    ],
    accreditationTags: ["UGC Grievance Redressal", "AICTE Anti-Ragging", "NAAC Criterion 5.1"]
  },

  // STAGE 8
  {
    id: "hr",
    order: 26,
    stageId: "stage-8",
    stageName: "Stage 8: Admin & Talent",
    title: "HR, Staff Leaves & Automated Payroll",
    route: "/hr",
    icon: "💼",
    superAdminModuleKey: "hr",
    primaryRole: "HR Manager / Principal / Staff",
    prerequisites: ["Staff registered in /users"],
    whyWeNeedIt:
      "Accreditation bodies inspect faculty service books, qualification records, biometric attendance percentages, and statutory provident fund/payroll disbursements.",
    purpose:
      "Maintains employee master records, leave applications and multi-tier approval workflows, biometric attendance logs, monthly payroll runs, and digital payslips.",
    howToUse: [
      "Open HR, Admin & Alumni -> 'HR, Leave & Payroll' (/hr).",
      "Staff Directory: Maintain faculty qualifications, appointment dates, scale of pay, and service records.",
      "Leave Management Tab: Staff submit Casual, Medical, or On-Duty leave applications; HODs and Principals approve or reject.",
      "Payroll Generation: Run monthly payroll with automated deductions (PF, Tax, ESI, Leaves).",
      "Payslips: Staff view and download encrypted monthly payslips directly from their portal."
    ],
    keyHighlights: [
      "Provides verified faculty data required for AICTE/NIRF Teacher-Student Ratio audits.",
      "Paperless leave application and balance tracking."
    ],
    accreditationTags: ["AICTE Faculty Norms", "Staff Service Regulations", "HR Automation"]
  },
  {
    id: "administration",
    order: 27,
    stageId: "stage-8",
    stageName: "Stage 8: Admin & Talent",
    title: "Administration, Asset Registry & DMS",
    route: "/administration",
    icon: "🗄️",
    superAdminModuleKey: "administration",
    primaryRole: "Campus Estate Officer / Purchase Manager",
    prerequisites: ["Departments created"],
    whyWeNeedIt:
      "Colleges manage substantial physical assets (computers, laboratory equipment, classroom furniture) requiring annual depreciation audits, AMC maintenance, and central circular archives.",
    purpose:
      "Tracks fixed assets and laboratory equipment with AMC warranty dates, streamlines purchase requisitions, and hosts the central Document Management System (DMS) for institutional circulars.",
    howToUse: [
      "Go to HR, Admin & Alumni -> 'Administration & DMS' (/administration).",
      "Asset Registry Tab: Register equipment (Model, Serial Number, Purchase Cost, Lab Location, AMC expiry date).",
      "Purchase Requisition Tab: Departments submit purchase requests for lab equipment or consumables; management approves electronically.",
      "Vendor Management: Maintain approved vendor contacts, quotations, and purchase orders.",
      "Document Management System (DMS): Archive government affiliation orders, university notifications, and institutional circulars."
    ],
    keyHighlights: [
      "Prevents loss or ghost assets through barcoded inventory tracking.",
      "Centralizes legal and statutory compliance documents in one searchable repository."
    ],
    accreditationTags: ["Campus Estate Management", "NAAC Criterion 4.1", "Asset Audit"]
  },
  {
    id: "placements",
    order: 28,
    stageId: "stage-8",
    stageName: "Stage 8: Admin & Talent",
    title: "Placements, Campus Drives & Career Center",
    route: "/placements",
    icon: "🚀",
    superAdminModuleKey: "placements",
    primaryRole: "Training & Placement Officer (TPO)",
    prerequisites: ["Students in final and pre-final years"],
    whyWeNeedIt:
      "Placement rate and median salary packages are pivotal indicators for NIRF rankings and NAAC Criterion 5.2. Accreditors require verified company offer letters and CTC documentation.",
    purpose:
      "Coordinates campus recruitment drives, auto-screens eligible candidates based on CGPA and backlogs, logs interview rounds, and tracks job offers.",
    howToUse: [
      "Navigate to HR, Admin & Alumni -> 'Placements & Career' (/placements).",
      "Recruiter Management: Register hiring partners (Companies, Industry sectors, HR contacts).",
      "Create Placement Drive: Define job profile, CTC package, and strict eligibility filters (e.g. Min CGPA >= 7.0, Max 0 standing backlogs).",
      "Candidate Roster: System auto-identifies eligible students; students register with one click.",
      "Drive Progression: Record candidates clearing Aptitude, Technical Interview, and HR rounds.",
      "Offer Tracking: Log selected candidates, CTC packages, and upload offer letter PDFs."
    ],
    keyHighlights: [
      "Instant NIRF Metric 3 (Graduation Outcomes) placement report generation.",
      "Prevents ineligible students with uncleared backlogs from registering for restricted drives."
    ],
    accreditationTags: ["NIRF GO Metric", "NAAC Criterion 5.2", "Student Career Progression"]
  },
  {
    id: "alumni",
    order: 29,
    stageId: "stage-8",
    stageName: "Stage 8: Admin & Talent",
    title: "Alumni Outreach, Chapters & Mentorship",
    route: "/alumni",
    icon: "🎓",
    superAdminModuleKey: "alumni",
    primaryRole: "Alumni Association Secretary / Dean of External Relations",
    prerequisites: ["Graduated student records in SIS"],
    whyWeNeedIt:
      "NAAC Criterion 5.4 evaluates registered alumni associations, alumni guest lectures, mentorship engagements, and financial/endowment contributions.",
    purpose:
      "Maintains a verified global alumni network directory, coordinates regional alumni chapters, pairs alumni mentors with current students, and tracks alumni endowment donations.",
    howToUse: [
      "Open HR, Admin & Alumni -> 'Alumni & Outreach' (/alumni).",
      "Alumni Directory: Search and filter alumni by Graduation Batch, Department, Current Employer, and City/Country.",
      "Mentorship Engagements: Pair final-year students with alumni working in corresponding technology domains.",
      "Events & Reunions: Announce annual alumni meets, webinars, and chapter gatherings.",
      "Contributions & Endowments: Track alumni donations for scholarships, lab infrastructure, or book donations with formal receipting."
    ],
    keyHighlights: [
      "Maintains lifelong student connection for accreditation evidence.",
      "Directly generates data tables for NAAC Criterion 5.4.1 and 5.4.2."
    ],
    accreditationTags: ["NAAC Criterion 5.4", "Alumni Association", "Endowments & Mentorship"]
  }
];

export default function PlatformUserGuidePage() {
  const [selectedStage, setSelectedStage] = useState<string>("superadmin-hub");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedTopicId, setExpandedTopicId] = useState<string | null>("colleges");

  const filteredTopics = useMemo(() => {
    if (selectedStage === "superadmin-hub" || selectedStage === "features-matrix" || selectedStage === "platform-tools") {
      return [];
    }

    return TOPICS_DATA.filter((topic) => {
      const matchesStage = selectedStage === "all" || topic.stageId === selectedStage;
      if (!matchesStage) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        topic.title.toLowerCase().includes(q) ||
        topic.route.toLowerCase().includes(q) ||
        topic.primaryRole.toLowerCase().includes(q) ||
        topic.whyWeNeedIt.toLowerCase().includes(q) ||
        topic.purpose.toLowerCase().includes(q) ||
        topic.accreditationTags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [selectedStage, searchQuery]);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#1e2432] p-4 sm:p-6 lg:p-8">
      {/* Top Banner */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="bg-gradient-to-r from-[#423A8E] via-[#352e75] to-[#1e1b4b] rounded-2xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
          <div className="absolute right-0 top-0 bottom-0 w-96 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-[#00CCCD]/20 via-transparent to-transparent pointer-events-none" />
          
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-[#00CCCD] text-xs font-semibold uppercase tracking-wider mb-3">
                <span>👑 Super Admin & Technical Master Guide</span>
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white mb-2">
                Platform Master Guide & Access Control SOP
              </h1>
              <p className="text-slate-200 text-sm sm:text-base max-w-3xl leading-relaxed">
                Comprehensive technical guide for <strong className="text-white">Super Admins & Tech Personnel</strong> to inspect all platform features, control module licensing per tenant college, assign roles, and understand the end-to-end academic lifecycle.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/colleges"
                className="px-4 py-2.5 rounded-xl bg-[#00CCCD] hover:bg-[#00b5b6] text-slate-900 font-bold text-sm shadow-md transition-all flex items-center gap-2"
              >
                <span>⚡ Manage Colleges</span>
              </Link>
              <button
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-sm transition-all border border-white/10 flex items-center gap-2"
              >
                <span>🖨️ Print / Save SOP</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto">
        {/* Navigation Tabs Bar */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200 mb-6">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
            {STAGES.map((stg) => (
              <button
                key={stg.id}
                onClick={() => setSelectedStage(stg.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-2 ${
                  selectedStage === stg.id
                    ? "bg-[#423A8E] text-white shadow-md shadow-[#423A8E]/20"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <span>{stg.icon}</span>
                <span>{stg.title}</span>
              </button>
            ))}
            <button
              onClick={() => setSelectedStage("all")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                selectedStage === "all"
                  ? "bg-[#423A8E] text-white shadow-md"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              📖 All Stages (Complete SOP)
            </button>
          </div>
        </div>

        {/* TAB 1: SUPER ADMIN CONTROL PANEL (HOW TO GIVE ACCESS) */}
        {selectedStage === "superadmin-hub" && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center text-xl font-bold">
                  👑
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    How Super Admin / Technical Lead Controls Access for Tenant Colleges
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tenant colleges do not configure their own system licenses. Only the Super Admin / Platform Tech team grants or revokes access to features.
                  </p>
                </div>
              </div>

              {/* Step by step guide for Super Admin */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-6">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                  <div className="h-8 w-8 rounded-lg bg-[#423A8E] text-white flex items-center justify-center text-sm font-bold mb-3">
                    1
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 mb-1">
                    Select Institution Stream Preset
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    In <Link href="/colleges" className="text-[#423A8E] font-semibold underline">/colleges</Link>, click <strong>`⚙️ Mode & Modules`</strong> on the college row. Choose the academic stream:
                  </p>
                  <ul className="mt-2 space-y-1 text-xs text-slate-700">
                    <li>• <strong>Engineering & Tech:</strong> Sets 12 NBA POs & 20:80 CIE:SEE formula.</li>
                    <li>• <strong>Arts & Science:</strong> Sets 8 UGC POs & 40:60 CIE:SEE formula.</li>
                    <li>• <strong>Composite College:</strong> Enables dual streams side-by-side.</li>
                    <li>• <strong>K-12 School / Poly:</strong> Renames courses to subjects & classes.</li>
                  </ul>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                  <div className="h-8 w-8 rounded-lg bg-[#423A8E] text-white flex items-center justify-center text-sm font-bold mb-3">
                    2
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 mb-1">
                    Toggle Licensed Feature Modules
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Check or uncheck individual module checkboxes. When a module is turned off, it is completely hidden from that college:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {["obe", "sis", "admissions", "timetable", "attendance", "lms", "examinations", "finance", "library", "campus_services", "welfare", "hr", "administration", "placements", "alumni"].map((m) => (
                      <span key={m} className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px] font-mono text-slate-700">
                        {m}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-2">
                    Turning off <em>finance</em> removes all fee menus and stops unpaid fee blockages.
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                  <div className="h-8 w-8 rounded-lg bg-[#423A8E] text-white flex items-center justify-center text-sm font-bold mb-3">
                    3
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 mb-1">
                    Bootstrap or Reset IQAC Admin
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Every college gets a master <strong>IQAC Admin</strong> account:
                  </p>
                  <ol className="mt-2 space-y-1 text-xs text-slate-700 list-decimal pl-4">
                    <li>Click on the college in <strong>/colleges</strong>.</li>
                    <li>Enter admin email (e.g., <code>iqac@alpha.edu</code>) and initial password.</li>
                    <li>Click <strong>Save IQAC Admin</strong>.</li>
                    <li>Hand over login credentials to the college principal or IQAC lead.</li>
                  </ol>
                  <p className="text-[11px] text-amber-700 font-semibold mt-2">
                    🔑 Password can be reset anytime by Super Admin using the same drawer.
                  </p>
                </div>
              </div>

              {/* Fast Action Bar */}
              <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Ready to configure a college tenant right now?
                </span>
                <Link
                  href="/colleges"
                  className="px-4 py-2 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-bold text-xs shadow-md transition-all flex items-center gap-2"
                >
                  <span>Open Super Admin Colleges Portal</span>
                  <span>➔</span>
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: "ENA ENA FEATURE THERE" (MASTER CATALOG MATRIX) */}
        {selectedStage === "features-matrix" && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200 bg-slate-50/50">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <span>📋</span>
                <span>Ena Ena Feature There? (Master Platform Feature Matrix)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Complete catalog of all 17 distinct module capabilities in the platform, showing what problem each solves, who uses it, and how Super Admin grants access.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Module Name & Key</th>
                    <th className="py-3 px-4">Associated Routes</th>
                    <th className="py-3 px-4">Primary Purpose & Workflow</th>
                    <th className="py-3 px-4">Target College Roles</th>
                    <th className="py-3 px-4">How Super Admin Grants Access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {MODULE_FEATURES_CATALOG.map((item, idx) => (
                    <tr key={item.key} className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/40"}>
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        <div>{item.name}</div>
                        <code className="text-[10px] font-mono text-[#423A8E] bg-[#423A8E]/10 px-1.5 py-0.5 rounded">
                          mod: &quot;{item.key}&quot;
                        </code>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                        {item.routes}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 max-w-md leading-relaxed">
                        {item.purpose}
                      </td>
                      <td className="py-3.5 px-4 text-purple-700 font-semibold">
                        {item.targetRoles}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 text-[11px]">
                        {item.howAdminEnables}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2.5: PLATFORM TOOLS, MULTI-STREAM FORMULAS & SUB-PAGES */}
        {selectedStage === "platform-tools" && (
          <div className="space-y-6">
            {/* Tool 1: Excel Sync Hub */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center text-xl font-bold">
                  ⚡
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    1. Excel Sync Hub &amp; Bulk Ingestion
                  </h2>
                  <p className="text-xs text-slate-500">
                    Universal bulk import/export modal accessible from any page via the top navigation bar.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <span className="text-lg">🎓</span>
                  <h3 className="font-bold text-xs text-slate-900 mt-1 mb-1">Students Roster (.xlsx)</h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Bulk ingest full student cohorts with Roll Number, Full Name, Gender, Email, Phone, Quota Category (SC/ST/OBC/General), and Aadhaar.
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <span className="text-lg">📘</span>
                  <h3 className="font-bold text-xs text-slate-900 mt-1 mb-1">Courses &amp; COs (.xlsx)</h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Upload department course catalogs along with articulated CO1–CO5 statements, credit weights (L-T-P), and target Bloom Taxonomy levels.
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <span className="text-lg">🎯</span>
                  <h3 className="font-bold text-xs text-slate-900 mt-1 mb-1">CO-PO Matrix (.xlsx)</h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Batch upload 3-point correlation values (1=Low, 2=Medium, 3=High) mapping Course Outcomes to all 12 NBA POs and departmental PSOs.
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <span className="text-lg">📝</span>
                  <h3 className="font-bold text-xs text-slate-900 mt-1 mb-1">Assessment Marks (.xlsx)</h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Export pre-formatted student rosters per assessment, fill question scores offline, and upload with automated type validation.
                  </p>
                </div>
              </div>
            </div>

            {/* Tool 2: Multi-Stream Mathematical Engine */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-xl bg-purple-500/10 text-[#423A8E] flex items-center justify-center text-xl font-bold">
                  🧮
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    2. Multi-Stream Attainment Mathematical Engine &amp; Worked Example
                  </h2>
                  <p className="text-xs text-slate-500">
                    How College Default vs Per-Regulation Override calculates continuous scale (0.00–3.00) attainment across Engineering and Arts streams.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl mb-4">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 font-bold uppercase text-[10px] text-slate-700">
                    <tr>
                      <th className="p-3">Scenario</th>
                      <th className="p-3">IQAC Setup in /attainment</th>
                      <th className="p-3">Internal : External Ratio</th>
                      <th className="p-3">Continuous Scale Formula</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="p-3 font-bold text-slate-900">Single Common Formula</td>
                      <td className="p-3 text-slate-600">Click &apos;Save as College Default&apos;</td>
                      <td className="p-3 font-mono font-bold text-purple-700">20% CIE : 80% SEE</td>
                      <td className="p-3 font-mono text-slate-700">All regulations inherit 20:80 automatically</td>
                    </tr>
                    <tr className="bg-slate-50/50">
                      <td className="p-3 font-bold text-slate-900">Dual Multi-Stream Campus</td>
                      <td className="p-3 text-slate-600">Pick R2026-BCOM -&gt; Save Override</td>
                      <td className="p-3 font-mono font-bold text-blue-700">40% CIE : 60% SEE</td>
                      <td className="p-3 font-mono text-slate-700">R2026-BCOM uses 40:60; Engineering stays 20:80</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="bg-[#f0effb] border border-[#423A8E]/20 rounded-xl p-4">
                <h4 className="font-bold text-xs uppercase tracking-wider text-[#423A8E] mb-2">
                  Worked Math Example (Student scores 80% in Internal CIE and 50% in University SEE):
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-800">
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <p className="font-bold text-purple-900">Engineering Stream (20:80 College Default):</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-600">Blended CO % = (0.20 * 80%) + (0.80 * 50%) = 16% + 40% = 56.0%</p>
                    <p className="mt-1 font-mono font-bold text-[#423A8E]">Attainment Level = (56.0 / 100) * 3.00 = 1.68 / 3.00</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <p className="font-bold text-blue-900">Arts &amp; Science Stream (40:60 Regulation Override):</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-600">Blended CO % = (0.40 * 80%) + (0.60 * 50%) = 32% + 30% = 62.0%</p>
                    <p className="mt-1 font-mono font-bold text-blue-700">Attainment Level = (62.0 / 100) * 3.00 = 1.86 / 3.00</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Tool 3: Built-In AI Intelligence Suite */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-xl bg-cyan-500/10 text-cyan-600 flex items-center justify-center text-xl font-bold">
                  🤖
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    3. Built-In AI Intelligence Suite (Where AI Operates)
                  </h2>
                  <p className="text-xs text-slate-500">
                    The platform embeds generative and diagnostic AI in 5 mission-critical accreditation touchpoints:
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <h4 className="font-bold text-xs text-slate-900">🎯 AI PEO &amp; PO Generator</h4>
                  <p className="text-[11px] text-slate-600 mt-1">
                    In <strong>/outcomes</strong>: Reads college and department vision/mission statements to draft PEO1–PEO4 aligned to industry benchmarks.
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <h4 className="font-bold text-xs text-slate-900">📘 AI CO-PO Mapping Suggester</h4>
                  <p className="text-[11px] text-slate-600 mt-1">
                    In <strong>/courses/[id]/matrix</strong>: Evaluates syllabus topics and Bloom cognitive levels to recommend 1, 2, 3 correlation weights.
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <h4 className="font-bold text-xs text-slate-900">🩺 AI Student Diagnostics</h4>
                  <p className="text-[11px] text-slate-600 mt-1">
                    In <strong>/remediation</strong>: Pinpoints exact Bloom taxonomy failure points and generates personalized remedial study plans.
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <h4 className="font-bold text-xs text-slate-900">✍️ AI NAAC SSR Writer</h4>
                  <p className="text-[11px] text-slate-600 mt-1">
                    In <strong>/cqi/ssr</strong>: Automatically drafts qualitative criteria narratives (Criteria 1–7) directly from live database metrics.
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <h4 className="font-bold text-xs text-slate-900">🔗 AI PO-PEO Auto Align</h4>
                  <p className="text-[11px] text-slate-600 mt-1">
                    In <strong>/regulations/[id]/outcomes</strong>: Semantically connects Program Outcomes to Educational Objectives with written rationale.
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <h4 className="font-bold text-xs text-slate-900">⚡ Conflict-Avoidance Solver</h4>
                  <p className="text-[11px] text-slate-600 mt-1">
                    In <strong>/timetable</strong>: Automated timetable solver preventing faculty overbooking and room collisions in milliseconds.
                  </p>
                </div>
              </div>
            </div>

            {/* Tool 4: Comprehensive Sub-Page Directory */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center text-xl font-bold">
                  🗂️
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    4. Master Sub-Page &amp; Dynamic Route Directory
                  </h2>
                  <p className="text-xs text-slate-500">
                    Exhaustive reference for every dynamic, nested, and sub-route across the system:
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <code className="font-bold text-[#423A8E]">/courses/[id]/course-file</code>
                  <p className="text-slate-600 text-[11px] mt-0.5">
                    NBA Digital Course File: Complete dossier compiler with syllabus coverage, question papers, rubrics, and attainment spider charts.
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <code className="font-bold text-[#423A8E]">/courses/[id]/matrix</code>
                  <p className="text-slate-600 text-[11px] mt-0.5">
                    Interactive correlation matrix: Edit individual CO-PO and CO-PSO correlation cells (1, 2, 3) or launch AI suggestions.
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <code className="font-bold text-[#423A8E]">/assessments/[id]/paper</code>
                  <p className="text-slate-600 text-[11px] mt-0.5">
                    Question Paper Blueprint: Add questions, assign max marks, target COs, and Bloom cognitive taxonomy levels (L1–L6).
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <code className="font-bold text-[#423A8E]">/assessments/[id]/marks</code>
                  <p className="text-slate-600 text-[11px] mt-0.5">
                    Marks Grid: Student-by-student question score entry, lock assessment button, and Excel bulk download/upload.
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <code className="font-bold text-[#423A8E]">/surveys/[id]/fill</code>
                  <p className="text-slate-600 text-[11px] mt-0.5">
                    Public Survey Form: Secure public URL for alumni, employers, and graduating students to submit Likert feedback with no login required.
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <code className="font-bold text-[#423A8E]">/cqi/ssr</code>
                  <p className="text-slate-600 text-[11px] mt-0.5">
                    NAAC SSR Narrative Studio: Draft, revise, and export qualitative criteria narratives (Criteria 1 to 7) with attached proof documents.
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <code className="font-bold text-[#423A8E]">/colleges/analytics</code>
                  <p className="text-slate-600 text-[11px] mt-0.5">
                    Super Admin SaaS Analytics: Monthly recurring revenue (MRR), annual run rate (ARR), currency switcher (INR, AED, USD), and subscription tiers.
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <code className="font-bold text-[#423A8E]">/colleges/audit</code>
                  <p className="text-slate-600 text-[11px] mt-0.5">
                    Security &amp; Tenant Audit Log: Real-time verification of multi-tenant isolation, role modifications, and system events.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3+: LIFECYCLE ORDERED TOPICS */}
        {selectedStage !== "superadmin-hub" && selectedStage !== "features-matrix" && selectedStage !== "platform-tools" && (
          <div className="space-y-4">
            {/* Search Input for topics */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center justify-between">
              <div className="relative w-full md:w-96">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-slate-400">
                  🔍
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by keyword, role, or route..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#423A8E] focus:bg-white transition-all"
                />
              </div>
              <div className="text-xs text-slate-500 font-medium">
                Showing <span className="font-bold text-[#423A8E]">{filteredTopics.length}</span> modules
              </div>
            </div>

            {filteredTopics.map((topic) => {
              const isExpanded = expandedTopicId === topic.id;
              return (
                <div
                  key={topic.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-[#423A8E]/30 transition-all overflow-hidden"
                >
                  {/* Header Row */}
                  <div
                    onClick={() => setExpandedTopicId(isExpanded ? null : topic.id)}
                    className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer select-none hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-start md:items-center gap-4">
                      <div className="h-12 w-12 rounded-xl bg-[#423A8E]/10 text-[#423A8E] flex items-center justify-center text-2xl font-bold shrink-0">
                        {topic.icon}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="px-2 py-0.5 rounded-md bg-[#423A8E] text-white font-mono text-[11px] font-bold">
                            Step #{topic.order}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-xs">
                            {topic.stageName}
                          </span>
                          {topic.superAdminModuleKey && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-mono text-[10px] font-bold border border-amber-200">
                              License: {topic.superAdminModuleKey}
                            </span>
                          )}
                          <span className="px-2.5 py-0.5 rounded-md bg-purple-50 text-purple-700 font-semibold text-xs border border-purple-100">
                            👤 {topic.primaryRole}
                          </span>
                        </div>

                        <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                          <span>{topic.title}</span>
                          <code className="text-xs text-slate-400 font-mono font-normal">
                            {topic.route}
                          </code>
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end md:self-center">
                      <Link
                        href={topic.route}
                        onClick={(e) => e.stopPropagation()}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-[#423A8E] hover:text-white text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs"
                      >
                        <span>Open Module</span>
                        <span>➔</span>
                      </Link>

                      <button
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 bg-slate-50 border border-slate-200"
                        aria-label="Toggle details"
                      >
                        {isExpanded ? "▲" : "▼"}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="p-5 pt-0 border-t border-slate-100 bg-slate-50/50">
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-5">
                        {/* Left Column: Why We Need It + What is the Purpose */}
                        <div className="space-y-4 lg:col-span-1">
                          <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-4">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 mb-1.5 flex items-center gap-1.5">
                              <span>💡 Why We Need It</span>
                            </h4>
                            <p className="text-sm text-amber-950 leading-relaxed font-normal">
                              {topic.whyWeNeedIt}
                            </p>
                          </div>

                          <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-4">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900 mb-1.5 flex items-center gap-1.5">
                              <span>🎯 What is the Purpose</span>
                            </h4>
                            <p className="text-sm text-emerald-950 leading-relaxed font-normal">
                              {topic.purpose}
                            </p>
                          </div>

                          <div className="bg-white border border-slate-200 rounded-xl p-4">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                              📋 Prerequisites Before Using
                            </h4>
                            <ul className="space-y-1.5 text-xs text-slate-600">
                              {topic.prerequisites.map((req, i) => (
                                <li key={i} className="flex items-start gap-1.5">
                                  <span className="text-[#00CCCD] font-bold">✓</span>
                                  <span>{req}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {topic.accreditationTags.map((tag, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded-md bg-[#423A8E]/10 text-[#423A8E] text-[11px] font-semibold"
                              >
                                🏷️ {tag}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Right Column: Step-by-Step How to Use It */}
                        <div className="lg:col-span-2 space-y-4">
                          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs">
                            <h4 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                              <span>🛠️ How to Use It (Step-by-Step Execution Guide)</span>
                            </h4>

                            <ol className="space-y-3">
                              {topic.howToUse.map((step, idx) => (
                                <li key={idx} className="flex items-start gap-3 text-sm text-slate-700">
                                  <span className="h-6 w-6 rounded-full bg-[#423A8E] text-white flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                                    {idx + 1}
                                  </span>
                                  <span className="leading-relaxed">{step}</span>
                                </li>
                              ))}
                            </ol>
                          </div>

                          <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-4">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-[#423A8E] mb-2 flex items-center gap-1.5">
                              <span>⭐ Pro-Tips & Architectural Highlights</span>
                            </h4>
                            <ul className="space-y-1.5 text-xs text-slate-700">
                              {topic.keyHighlights.map((tip, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="text-[#423A8E] font-bold">★</span>
                                  <span>{tip}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="flex items-center justify-between pt-2">
                            <span className="text-xs text-slate-500 font-mono">
                              Direct Link: {topic.route}
                            </span>
                            <Link
                              href={topic.route}
                              className="px-4 py-2 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-bold text-xs shadow-md transition-all flex items-center gap-2"
                            >
                              <span>Open {topic.title}</span>
                              <span>➔</span>
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Footer Support Notice */}
        <div className="mt-12 text-center text-xs text-slate-500 pb-12">
          <p>
            OBE & Accreditation Platform • Super Admin & Technical Master Playbook.
          </p>
          <p className="mt-1">
            To toggle features for any college, navigate to <Link href="/colleges" className="text-[#423A8E] font-bold underline">/colleges</Link> and click ⚙️ Mode & Modules.
          </p>
        </div>
      </div>
    </div>
  );
}
