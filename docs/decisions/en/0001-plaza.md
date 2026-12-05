# 0001. Plaza (B05) — big picture

- Date: 2026-12-05 (decided by Lee in chat)
- Status: awaiting Lee approval
- Korean original (source of truth): `docs/decisions/ko/0001-광장.md`

## Purpose
Like a highway rest stop: a place people want to visit even without a specific need. People living abroad drop in when lonely, talk with strangers, and meet in person if nearby.

## Principles
- We only provide the space. We do not arrange matches.
- We do not interfere with what users do inside. Only illegal activity (drugs, fraud, etc.) is blocked.
- Fix problems when they appear; do not remove features out of fear in advance.
- Follow only regulations verified from the original text.

## Components
| ID | Feature | Description |
|---|---|---|
| B05-01 | Plaza | Users online now, open chat rooms |
| B05-02 | People search | Search by name, gender, region |
| B05-03 | Direct chat | 1:1 chat with block and report |
| B05-04 | Open rooms | Anyone can create and join rooms |
| B05-05 | Shops | Long-term, not now |

## Character
- Signup information stays in the member profile.
- In the plaza, users create their own character (name, age, location) in a separate "create my character" screen. Reusing or changing signup info is the user's choice.

## Excluded / on hold
- Excluded: games, friend feature (users can move to KakaoTalk/Zalo), purposeless walking/cafe spaces.
- On hold: one-line status.

## Phase 1 scope
Character creation, people search, 1:1 chat, open rooms, block/report. No 3D movement.
