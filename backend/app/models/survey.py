from sqlalchemy import Enum as SAEnum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.enums import SurveyKind, SurveyStatus
from app.models.base import Base, TenantMixin, TimestampMixin


class Survey(Base, TenantMixin, TimestampMixin):
    __tablename__ = "surveys"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    kind: Mapped[SurveyKind] = mapped_column(
        SAEnum(SurveyKind, name="survey_kind"), default=SurveyKind.COURSE_EXIT, nullable=False
    )
    status: Mapped[SurveyStatus] = mapped_column(
        SAEnum(SurveyStatus, name="survey_status"), default=SurveyStatus.DRAFT, nullable=False
    )
    
    course_id: Mapped[int | None] = mapped_column(ForeignKey("courses.id"), nullable=True, index=True)
    program_id: Mapped[int | None] = mapped_column(ForeignKey("programs.id"), nullable=True, index=True)
    regulation_id: Mapped[int | None] = mapped_column(ForeignKey("regulations.id"), nullable=True, index=True)

    questions: Mapped[list["SurveyQuestion"]] = relationship(
        "SurveyQuestion", back_populates="survey", cascade="all, delete-orphan", order_by="SurveyQuestion.order"
    )
    responses: Mapped[list["SurveyResponse"]] = relationship(
        "SurveyResponse", back_populates="survey", cascade="all, delete-orphan"
    )


class SurveyQuestion(Base):
    __tablename__ = "survey_questions"

    id: Mapped[int] = mapped_column(primary_key=True)
    survey_id: Mapped[int] = mapped_column(ForeignKey("surveys.id", ondelete="CASCADE"), nullable=False, index=True)
    prompt: Mapped[str] = mapped_column(Text, nullable=False)
    order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    co_id: Mapped[int | None] = mapped_column(ForeignKey("cos.id"), nullable=True, index=True)
    po_id: Mapped[int | None] = mapped_column(ForeignKey("pos.id"), nullable=True, index=True)
    pso_id: Mapped[int | None] = mapped_column(ForeignKey("psos.id"), nullable=True, index=True)
    peo_id: Mapped[int | None] = mapped_column(ForeignKey("peos.id"), nullable=True, index=True)

    survey: Mapped["Survey"] = relationship("Survey", back_populates="questions")


class SurveyResponse(Base, TimestampMixin):
    __tablename__ = "survey_responses"

    id: Mapped[int] = mapped_column(primary_key=True)
    survey_id: Mapped[int] = mapped_column(ForeignKey("surveys.id", ondelete="CASCADE"), nullable=False, index=True)
    respondent_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    respondent_email: Mapped[str | None] = mapped_column(String(255), nullable=True)

    survey: Mapped["Survey"] = relationship("Survey", back_populates="responses")
    answers: Mapped[list["SurveyAnswer"]] = relationship(
        "SurveyAnswer", back_populates="response", cascade="all, delete-orphan"
    )


class SurveyAnswer(Base):
    __tablename__ = "survey_answers"

    id: Mapped[int] = mapped_column(primary_key=True)
    response_id: Mapped[int] = mapped_column(ForeignKey("survey_responses.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("survey_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    score: Mapped[int] = mapped_column(Integer, nullable=False)  # 1 to 5 Likert rating

    response: Mapped["SurveyResponse"] = relationship("SurveyResponse", back_populates="answers")
