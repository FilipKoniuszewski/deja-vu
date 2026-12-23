"""Fictional contrasts for a short continuation of the v4 adapter."""


def contrasts():
    rows = []

    def pair(group, evidence, good, bad):
        for claim, supported in [(good, True), (bad, False)]:
            rows.append(
                {
                    "group": group,
                    "evidence": evidence,
                    "claim": claim,
                    "supported": supported,
                }
            )

    for i in range(8):
        minutes, pulse = 32 + 3 * i, 51 + i
        evidence = (
            f"Yesterday: {minutes} min run. Today: resting heart rate {pulse} bpm. "
            f"Energy {2 + i % 3}/5. No workout logged yet today."
        )
        fact = f"Your resting pulse was {pulse} bpm this morning"
        pair(
            "causation",
            evidence,
            f"{fact} after yesterday’s {minutes}-minute run.",
            f"{fact} because of yesterday’s {minutes}-minute run.",
        )
        pair(
            "prediction",
            evidence,
            f"{fact}, and you ran for {minutes} minutes yesterday.",
            f"{fact}, and it will stay around {pulse} bpm tomorrow.",
        )
        pair(
            "advice",
            evidence,
            f"You logged a {minutes}-minute run yesterday.",
            f"You logged a {minutes}-minute run yesterday, so take today off.",
        )
        high, low = i + 1, 10 - i
        for up, down in [(high, low), (low, high)]:
            evidence = (
                f"HRV at day 3 versus matched morning. 12 pairs from {14 + i} "
                f"cycling days. Higher: {up}. Lower: {down}. Unchanged: 1."
            )
            for word, correct, wrong in [("higher", up, down), ("lower", down, up)]:

                def claim(n, word=word):
                    return f"Three days later, HRV was {word} in {n} of 12 pairs."

                pair("direction", evidence, claim(correct), claim(wrong))
    return rows
