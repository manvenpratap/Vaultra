# Project Agent Governance & Pipeline Rules

## 1. Context & Architecture Routing
- Read `PROJECT_CONTEXT.md` and `PRODUCT.md` at session start before modifying code.
- Keep this file concise (<60 lines); store deep runbooks in `docs/` rather than duplicating prose here.

## 2. Deterministic Verification & Minimal Tokens
- Use `./pipeline.sh vibe` for rapid edits, `./pipeline.sh test --summary` for checkpoints, and `./pipeline.sh verify` before `./pipeline.sh ship`.
- Never exceed 10 numbered test files (`test_NN_*.py`); run `./pipeline.sh heal` to consolidate into functional suites.
- Assert `assert_no_critical_errors(page)`, keep screenshots local in `tests/screenshots/`, and annotate interactive UI controls with `data-tooltip="..."`.

## 3. Packaging & Git Check-in
- Update `PROJECT_CONTEXT.md` and `tests/README.md` after completed milestones.
- Keep `dist/` synchronized (`./pipeline.sh package`) and release via `./pipeline.sh ship "<conventional commit message>"`.
