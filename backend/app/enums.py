import enum


class Role(str, enum.Enum):
    SUPER_ADMIN = "super_admin"
    IQAC = "iqac"
    HOD = "hod"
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
