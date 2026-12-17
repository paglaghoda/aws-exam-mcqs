# AWS practice exams (Cloud Practitioner + Solutions Architect)

500 original multiple-choice questions for the AWS Certified Cloud Practitioner (CLF-C02) exam, served as a static site.

## What's inside

| Domain | Exam weight | Questions |
|---|---|---|
| 1. Cloud Concepts | 24% | 120 |
| 2. Security and Compliance | 30% | 150 |
| 3. Cloud Technology and Services | 34% | 170 |
| 4. Billing, Pricing, and Support | 12% | 60 |

Scenario, direct and "Choose TWO" (multiple-response) questions, each with an explanation. Answer options are shuffled every time.

## Modes

- **Full mock exam**: 65 questions, 90 minutes, weighted 16 / 19 / 22 / 8 like the real exam, flag-for-review, question navigator, estimated scaled score (pass 700) and a per-domain breakdown. Unseen questions are served first, so about 8 mock exams cover the whole bank.
- **Quick quiz**: 10 to 30 questions; clicking an option instantly shows green or red with the explanation.
- **Review my mistakes**: only questions you got wrong last time.
- **Custom practice**: pick domains and topics, count, and timed or untimed.

Progress and history are stored in the browser (localStorage).

## Project layout

```
questions/clf/*.json      Cloud Practitioner bank (edit these)
questions/saa/*.json      Solutions Architect bank (SAA-C03, CSE3016 CAT 1 sessions)
scripts/build.py          validates the bank and writes public/clf.json and public/saa.json
public/                   the static site that Vercel serves
vercel.json               tells Vercel to serve public/ with no build step
```

Question format: `{"d": domain 1-4, "t": topic, "q": question, "o": [options], "a": [correct option indexes], "e": explanation}`. Multi-answer questions must contain `(Choose TWO.)`.

After editing questions, run `python3 scripts/build.py` and commit the generated JSON files.

## Deploy on Vercel

Import the repo in Vercel with the default settings (Framework preset: Other). `vercel.json` sets the output directory to `public`, so no build command is needed.

## Run locally

```
cd public && python3 -m http.server 8000
```

Independent study material, not affiliated with or endorsed by Amazon Web Services.
