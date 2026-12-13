# 3. Store morning check-ins in the iOS Keychain

## Status
Accepted

## Context
Morning notes can contain personal details. We need a small, persistent record per local date, available independently of Apple Health and the BFF.

## Decision
Use Expo SecureStore with WHEN_UNLOCKED_THIS_DEVICE_ONLY. Key each entry by version and local calendar date. A saved entry holds four ratings, a short note and timestamps for the first save and latest edit. A skipped entry has no scores. Deleting today's entry removes its key.

## Consequences
The iOS client needs a native build. Check-ins stay on the device. Older entries remain stored beyond the seven-day view. The current UI allows editing and deletion only for today. Revisit retention, deletion and indexed storage before adding long-range searches. Future morning matching must account for entries added or edited after a workout.
