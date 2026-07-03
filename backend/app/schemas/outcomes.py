from pydantic import BaseModel, ConfigDict


class _StatementIn(BaseModel):
    code: str
    statement: str


class _StatementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    regulation_id: int
    code: str
    statement: str


class PEOIn(_StatementIn): ...
class PEOOut(_StatementOut): ...
class POIn(_StatementIn): ...
class POOut(_StatementOut): ...
class PSOIn(_StatementIn): ...
class PSOOut(_StatementOut): ...
