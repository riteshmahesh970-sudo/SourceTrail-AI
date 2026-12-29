"""Reproducible offline checks. These authored examples are regression tests, not a user study."""

from statistics import median
from time import perf_counter
from pipeline import PROGRAMS, SEED, research

CASES = [
    ("ISRO space science internship", "isro"),
    ("ISRO student project trainee", "isro-project"),
    ("Microsoft Explore India", "explore"),
    ("Summer of Code", "gsoc"),
    ("Reliance undergraduate scholarship", "reliance"),
    ("research internship Adobe", "adobe"),
    ("policy internship government", "niti"),
    ("Bengaluru Spectrum internship", "spectrum"),
    ("Central sector scholarship", "pmusp"),
    ("Reliance postgraduate", "reliance-pg"),
    ("NMMSS renewal deadline", "nmmss"),
    ("AICTE national internship", "aicte"),
    ("employment fee advisory", "ncs"),
    ("छात्रवृत्ति Reliance undergraduate", "reliance"),
    ("ವಿದ್ಯಾರ್ಥಿವೇತನ Reliance postgraduate", "reliance-pg"),
]
UNKNOWN = [
    "moon bakery internship",
    "dark matter cupcakes",
    "giraffe hospital insurance",
    "submarine violin job",
    "?",
]


def evaluate():
    table = {x["id"]: x for x in PROGRAMS + SEED}
    times = []
    missing = []
    first = 0
    citations = 0
    for question, target in CASES:
        start = perf_counter()
        brief = research(question)["brief"]
        times.append(1000 * (perf_counter() - start))
        ids = [x["id"] for x in brief]
        if target not in ids[:3]:
            missing.append(question)
        if ids and ids[0] == target:
            first += 1
        for hit in brief:
            row = table[hit["id"]]
            pairs = {
                (row["url"], row["evidence"]),
                (row.get("other"), row.get("second")),
            }
            if not hit["citations"]:
                raise AssertionError("Uncited result")
            for cite in hit["citations"]:
                if (cite["url"], cite["passage"]) not in pairs:
                    raise AssertionError("Citation changed")
                citations += 1
    unsupported = [q for q in UNKNOWN if research(q)["brief"]]
    print(
        f"Bundled entries {len(table)}. Authored queries {len(CASES)}. First {first}. Top three {len(CASES) - len(missing)}."
    )
    print(
        f"Unsupported queries returning an empty brief {len(UNKNOWN) - len(unsupported)}/{len(UNKNOWN)}. Citation pairs checked {citations}."
    )
    print(
        f"First query {times[0]:.1f} ms. Median of remaining {len(times) - 1} queries {median(times[1:]):.1f} ms."
    )
    if unsupported or missing:
        print("Review", unsupported + missing)
    return not (unsupported or missing)


if __name__ == "__main__":
    raise SystemExit(0 if evaluate() else 1)
