from app.models import PEO, PO, PSO, POPEOMap


def test_program_outcomes_are_tenant_scoped():
    for model in (PEO, PO, PSO, POPEOMap):
        assert "tenant_id" in model.__table__.columns


def test_program_outcomes_reference_regulation():
    for model in (PEO, PO, PSO):
        assert "regulation_id" in model.__table__.columns


def test_code_is_unique_per_regulation():
    uniques = {
        tuple(sorted(c.name for c in con.columns))
        for con in PO.__table__.constraints
        if con.__class__.__name__ == "UniqueConstraint"
    }
    assert ("code", "regulation_id") in uniques


def test_po_peo_map_links_po_and_peo():
    cols = POPEOMap.__table__.columns
    assert "po_id" in cols and "peo_id" in cols
    assert "weight" not in cols  # presence-only per spec
