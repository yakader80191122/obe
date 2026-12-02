from app.models.access import CourseAssignment
from app.models.administration import (
    AssetItem, AssetMaintenanceLog, InstitutionDocument,
    MemorandumOfUnderstanding, PurchaseRequisition, Vendor,
)
from app.models.alumni import AlumniContribution, AlumniEvent, AlumniEventRegistration, AlumniProfile
from app.models.assessment import Assessment, Enrollment, Mark, Question, Student, Rubric, RubricCriterion
from app.models.attainment import AttainmentConfig
from app.models.base import Base
from app.models.campus_services import (
    HostelAllocation, HostelBuilding, HostelGatepass, HostelRoom,
    TransportAllocation, TransportRoute, TransportStop, TransportVehicle,
)
from app.models.courses import CO, COPOMap, COPSOMap, Course, CourseNote
from app.models.cqi import CQIAction
from app.models.curriculum import CurriculumRevisionLog
from app.models.org import College, Department, Program, Regulation
from app.models.outcomes import PEO, PO, PSO, POPEOMap, PEOMissionMap
from app.models.attendance import AttendanceConfig, AttendanceRecord, AttendanceSession
from app.models.examinations import ExamHall, ExamSession, GeneratedExamPaper, SeatingAllocation
from app.models.finance import FeeItem, FeePayment, FeeStructure, StudentFeeLedger
from app.models.lms import CourseMaterial, LectureDeliveryLog, MaterialType, PedagogyType
from app.models.institution import TenantInstitutionConfig, TenantRole, UserRoleAssignment
from app.models.hr import (
    EmployeeProfile, EmployeeSalaryStructure, LeaveApplication, LeaveBalance,
    LeaveType, PayrollRun, Payslip, SalaryComponent,
)
from app.models.library import (
    LibraryBookCopy, LibraryCirculation, LibraryPolicy, LibraryReservation, LibraryTitle,
)
from app.models.placements import (
    Company, DriveType, OfferStatus, OfferType, PlacementDrive, ProgressionType,
    StudentPlacementOffer, StudentProgression,
)
from app.models.research import (
    FundedProject, ResearchPatent, ResearchPublication, ResearchScholar, ScholarMilestone,
)
from app.models.saas import (
    AuditLog,
    DemoLead,
    NotificationLog,
    PasswordResetToken,
    SubscriptionInvoice,
    SubscriptionPlan,
    TenantSubscription,
)
from app.models.sis import StudentDocument, StudentDocumentRequirement, StudentProfile
from app.models.timetable import (
    AcademicSection, CampusRoom, CourseOfferingQuota, CourseRegistrationRequest,
    RegistrationWindow, TimetableEntry, TimetablePeriodTemplate,
)
from app.models.snapshot import AttainmentSnapshot
from app.models.survey import Survey, SurveyAnswer, SurveyQuestion, SurveyResponse
from app.models.user import User
from app.models.welfare import (
    GrievanceCategory, GrievanceComment, GrievanceTicket, MentorAssignment, MentoringSession,
)
from app.models.workflow import ApprovalAuditLog, ApprovalWorkflow

__all__ = [
    "Base",
    "College", "Department", "Program", "Regulation",
    "PEO", "PO", "PSO", "POPEOMap", "PEOMissionMap",
    "Course", "CO", "COPOMap", "COPSOMap", "CourseNote",
    "Student", "Enrollment", "Assessment", "Question", "Mark",
    "Rubric", "RubricCriterion",
    "AttainmentConfig",
    "AttainmentSnapshot",
    "CQIAction",
    "CurriculumRevisionLog",
    "User",
    "CourseAssignment",
    "Survey", "SurveyQuestion", "SurveyResponse", "SurveyAnswer",
    "ApprovalWorkflow",
    "ApprovalAuditLog",
    "AttendanceConfig",
    "AttendanceSession",
    "AttendanceRecord",
    "FeeStructure",
    "FeeItem",
    "StudentFeeLedger",
    "FeePayment",
    "ExamHall",
    "ExamSession",
    "GeneratedExamPaper",
    "SeatingAllocation",
    "LectureDeliveryLog",
    "CourseMaterial",
    "PedagogyType",
    "MaterialType",
    "Company",
    "PlacementDrive",
    "StudentPlacementOffer",
    "StudentProgression",
    "DriveType",
    "OfferType",
    "OfferStatus",
    "ProgressionType",
    "TenantInstitutionConfig",
    "TenantRole",
    "UserRoleAssignment",
    "StudentProfile",
    "StudentDocumentRequirement",
    "StudentDocument",
    "CampusRoom",
    "TimetablePeriodTemplate",
    "AcademicSection",
    "TimetableEntry",
    "RegistrationWindow",
    "CourseOfferingQuota",
    "CourseRegistrationRequest",
    "LibraryPolicy",
    "LibraryTitle",
    "LibraryBookCopy",
    "LibraryCirculation",
    "LibraryReservation",
    "EmployeeProfile",
    "LeaveType",
    "LeaveBalance",
    "LeaveApplication",
    "SalaryComponent",
    "EmployeeSalaryStructure",
    "PayrollRun",
    "Payslip",
    "HostelBuilding",
    "HostelRoom",
    "HostelAllocation",
    "HostelGatepass",
    "TransportVehicle",
    "TransportRoute",
    "TransportStop",
    "TransportAllocation",
    "MentorAssignment",
    "MentoringSession",
    "GrievanceCategory",
    "GrievanceTicket",
    "GrievanceComment",
    "ResearchPublication",
    "ResearchPatent",
    "FundedProject",
    "ResearchScholar",
    "ScholarMilestone",
    "AlumniProfile",
    "AlumniEvent",
    "AlumniEventRegistration",
    "AlumniContribution",
    "AssetItem",
    "AssetMaintenanceLog",
    "Vendor",
    "PurchaseRequisition",
    "InstitutionDocument",
    "MemorandumOfUnderstanding",
    "DemoLead",
    "PasswordResetToken",
    "SubscriptionPlan",
    "TenantSubscription",
    "SubscriptionInvoice",
    "AuditLog",
    "NotificationLog",
]

