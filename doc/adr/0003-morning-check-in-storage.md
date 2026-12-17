# Morning check-in storage

[All decisions](README.md) · **ADR 0003** · Accepted

> **Decision** · Keep one check-in per local date in the iOS Keychain, independent of workout feedback.

## Context

Morning notes can contain personal details. We need a small, persistent record per local date, available independently of Apple Health and the BFF.

## Decision

Use Expo SecureStore with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. Key each entry by version and local calendar date.

| Action | Keychain record |
| --- | --- |
| Save | Four ratings, a short note, first save and latest edit times |
| Skip | Entry without scores |
| Delete today’s entry | Remove the key |

## Consequences

The iOS client needs a native build. Check-ins stay on the device. Older entries remain stored beyond the seven-day view. The current UI allows editing and deletion only for today.

Long-range searches read individual keys. Revisit retention, deletion and indexing as history grows.

### Rating eligibility

Require both timestamps on the entry date in chronological order through the [ratings cutoff](0005-personalized-morning-similarity.md), never later than noon. Follow-ups use noon. An early workout may precede the entry. This rule cannot guarantee a pre-workout rating. Store [session feedback](0013-workout-feedback.md) separately.
