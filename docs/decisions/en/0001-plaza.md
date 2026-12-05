# 0001. Plaza (B05) — big picture

- Date: 2026-12-05 (decided by Lee in chat)
- Status: awaiting Lee approval
- Korean original (source of truth): `docs/decisions/ko/0001-광장.md`

## Position
The plaza is an **independent core service area**, not a sub-feature of the community (Lee, 2026-12-05). It runs independently of other services, and plaza failures must not spread to jobs or others. People search, direct chat and open rooms are used inside the plaza.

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
| B05-01 | Plaza home | Users online now, open chat rooms |
| B05-02 | People search | Search by name, gender, region |
| B05-03 | Direct chat | 1:1 chat with block and report |
| B05-04 | Open rooms | Anyone can create and join rooms |
| B05-05 | Shops | Long-term, not now |

## Character
- Signup information stays in the member profile.
- In the plaza, users freely set their character (name, age, gender, location) in a separate "create my character" screen. Reusing or changing signup info is the user's choice.

## Plaza presentation
- Not a plain list-style chat: online users appear as characters on a miniature background.
- Tapping a character opens the profile and starts a chat. Open rooms show their participants.
- No real-time sync of everyone's position (light movement is local to each screen only).
- The existing design is kept as a reference draft only. No character/background art or screen implementation until Lee instructs.

## To decide later
- How real identity / age verification data is handled (to be reviewed).
- How plaza failures are kept from spreading to other services (block design, step 5).

## Excluded / on hold
- Excluded: games, friend feature (users can move to KakaoTalk/Zalo), purposeless walking/cafe spaces.
- On hold: one-line status.

## Four basic screens (flows to be finalized in detailed design)
Character creation, people search, 1:1 chat, open rooms (with block/report). No friend management. No 3D movement.
