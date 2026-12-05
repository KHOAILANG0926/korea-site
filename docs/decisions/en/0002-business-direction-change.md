# 0002. Business direction change proposal (CLAUDE.md section 0)

- Date: 2026-12-05 (Lee, in chat)
- Status: **awaiting Lee approval** — CLAUDE.md section 0 is NOT changed yet and stays in force.
- Korean original (source of truth): `docs/decisions/ko/0002-사업-방향-변경-안건.md`

## Proposal
The business direction has expanded to four core services: jobs, living, plaza, remittance/finance. Jobs keeps its identity, but no service is limited to being a sub-feature of jobs. Approval is requested to revise section 0 accordingly.

## Affected items in section 0
| Item | Relation to four services |
|---|---|
| Color "foreign workers", no unrelated marketplace | Must change (living/plaza/finance are outside jobs) |
| "Don't put everything in" | Must be redefined for the four services |
| Target users / start (Vietnamese first, Vietnamese language) | Adding Koreans living in Vietnam: **undecided** |
| No direct dispatch/placement | Boundary with B03-07 overseas/return-job linking: **undecided** |
| "Map is not core" | Relation to B03-15 work-location/distance search: **undecided** |
| "Member of Việc gần Bạn for now, easy to split" | Keep (brand/domain/server undecided) |

## Unchanged
Jobs identity, non-fixed country/nationality structure, no dispatch/placement, solo operation and limited capital, one mobile-first codebase, reuse of existing JOBI features.

## Scope of this approval
Only the direction of the two "must change" items. "Undecided" items are discussed separately and not fixed now.
