import enum


class Role(str, enum.Enum):
    SUPER_ADMIN = "super_admin"
    IQAC = "iqac"
    HOD = "hod"
    FACULTY = "faculty"
