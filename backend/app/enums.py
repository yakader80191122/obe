import enum


class Role(str, enum.Enum):
    SUPER_ADMIN = "super_admin"
    IQAC = "iqac"
    HOD = "hod"
    MODULE_COORDINATOR = "module_coordinator"
    BOS = "bos"
    FACULTY = "faculty"


class Bloom(str, enum.Enum):
    K1 = "k1"  # Remember
    K2 = "k2"  # Understand
    K3 = "k3"  # Apply
    K4 = "k4"  # Analyze
    K5 = "k5"  # Evaluate
    K6 = "k6"  # Create


class CoursePart(str, enum.Enum):
    PART_I = "part_i"
    PART_II = "part_ii"
    PART_III = "part_iii"
    PART_IV = "part_iv"
    PART_V = "part_v"


class AssessmentKind(str, enum.Enum):
    INTERNAL_TEST = "internal_test"
    ASSIGNMENT = "assignment"
    END_SEM = "end_sem"


class AttainmentMethod(str, enum.Enum):
    BAND = "band"
    AVERAGE = "average"


class CQITargetKind(str, enum.Enum):
    CO = "co"
    PO = "po"
    PSO = "pso"


class CQIStatus(str, enum.Enum):
    DRAFT = "draft"
    APPROVED = "approved"
    REJECTED = "rejected"
    EFFECTIVE = "effective"      # reserved for Close-the-loop (unused this slice)
    INEFFECTIVE = "ineffective"  # reserved for Close-the-loop (unused this slice)


<<<<<<< HEAD
class SurveyKind(str, enum.Enum):
    COURSE_EXIT = "course_exit"
    GRADUATE_EXIT = "graduate_exit"
    ALUMNI = "alumni"
    EMPLOYER = "employer"


class SurveyStatus(str, enum.Enum):
    DRAFT = "draft"
    PUBLISHED = "published"
    CLOSED = "closed"
=======
class ApprovalState(str, enum.Enum):
    DRAFT = "draft"
    SUBMITTED = "submitted"
    MODULE_COORDINATOR = "module_coordinator"
    HOD_APPROVED = "hod_approved"
    BOS_APPROVED = "bos_approved"


class ApprovalAction(str, enum.Enum):
    SUBMIT = "submit"
    APPROVE_MC = "approve_mc"
    APPROVE_HOD = "approve_hod"
    APPROVE_BOS = "approve_bos"
    REJECT = "reject"
    REQUEST_CHANGES = "request_changes"
>>>>>>> ccb75f7e2907877a9643e09cad2c13f5f492d187

