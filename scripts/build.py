"""Merge questions/b*.json into public/questions.json and validate.

Run:  python3 scripts/build.py
Checks: answer indexes in range, 'Choose TWO' wording matches answer count,
no duplicate question stems, 4-5 options per question.
"""
import collections
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SUBJECTS = {
  "clf": {"name": "Cloud Practitioner", "code": "CLF-C02", "minutes": 90, "pass": 700,
          "domains": {1: "Cloud Concepts", 2: "Security and Compliance", 3: "Cloud Technology and Services", 4: "Billing, Pricing, and Support"},
          "weights": {1: 24, 2: 30, 3: 34, 4: 12}, "split": {1: 16, 2: 19, 3: 22, 4: 8}},
  "saa": {"name": "Solutions Architect", "code": "SAA-C03", "minutes": 130, "pass": 720,
          "domains": {1: "Design Secure Architectures", 2: "Design Resilient Architectures", 3: "Design High-Performing Architectures", 4: "Design Cost-Optimized Architectures"},
          "weights": {1: 30, 2: 26, 3: 24, 4: 20}, "split": {1: 20, 2: 17, 3: 15, 4: 13}},
}
for SUBJ, META in SUBJECTS.items():
  DOMAINS = META["domains"]
  qs = []
  for f in sorted(glob.glob(os.path.join(ROOT, "questions", SUBJ, "*.json"))):
    qs += json.load(open(f, encoding="utf-8"))

  errors = []
  seen = {}
  for i, q in enumerate(qs):
      tag = f"#{i + 1} {q['q'][:60]}"
      if q["d"] not in DOMAINS:
          errors.append(f"{tag}: bad domain")
      if not 4 <= len(q["o"]) <= 5:
          errors.append(f"{tag}: needs 4-5 options")
      if not q["a"] or max(q["a"]) >= len(q["o"]) or len(set(q["a"])) != len(q["a"]):
          errors.append(f"{tag}: bad answer index")
      multi = len(q["a"]) > 1
      if multi != ("(Choose TWO.)" in q["q"]):
          errors.append(f"{tag}: 'Choose TWO' wording does not match answers")
      if len(set(o.strip().lower() for o in q["o"])) != len(q["o"]):
          errors.append(f"{tag}: duplicate options")
      key = re.sub(r"\W+", " ", q["q"].lower()).strip()
      if key in seen:
          errors.append(f"{tag}: duplicate of #{seen[key]}")
      seen[key] = i + 1
      q["id"] = i + 1

  if errors:
      print("\n".join(errors))
      sys.exit(1)

  out = dict(META, questions=qs)
  os.makedirs(os.path.join(ROOT, "public"), exist_ok=True)
  with open(os.path.join(ROOT, "public", SUBJ + ".json"), "w", encoding="utf-8") as fh:
      json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))

  c = collections.Counter(q["d"] for q in qs)
  print(SUBJ, f"OK: {len(qs)} questions", {DOMAINS[k]: v for k, v in sorted(c.items())},
        f"multi-select: {sum(len(q['a']) > 1 for q in qs)}")
