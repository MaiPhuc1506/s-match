<p align="center"><img src="showcase/assets/brand-mark.svg" width="64" alt="S-Match logo"></p>
<h1 align="center">S-Match</h1>
<p align="center"><strong>S-Match: Badminton Court Management and Smart Player Matching Mobile Application</strong></p>
<p align="center">Find your court. Find your perfect match.</p>
<p align="center"><a href="https://maiphuc1506.github.io/s-match/">Explore the website</a> · <a href="PRODUCT_SHOWCASE.md">Product Showcase</a> · <a href="#engineering">Engineering</a> · <a href="#getting-started">Getting started</a> · <a href="#documentation">Documentation</a></p>

S-Match connects badminton players and court operators through a role-aware mobile application. It combines court discovery and reservations, private and Open Matches, compatibility-ranked partner recommendations, player profiles, eligible feedback and operational analytics.

A Capstone Project 1 by **C1SE.20**, International School, Duy Tan University · CMU-SE 450 · Fall 2026.

## Product showcase

<a href="showcase/assets/01-find-your-perfect-match.png"><img src="showcase/assets/01-find-your-perfect-match-small.webp" width="31%" alt="Find your perfect match"></a>
<a href="showcase/assets/02-discover-nearby-courts.png"><img src="showcase/assets/02-discover-nearby-courts-small.webp" width="31%" alt="Discover nearby courts"></a>
<a href="showcase/assets/03-book-your-court-easily.png"><img src="showcase/assets/03-book-your-court-easily-small.webp" width="31%" alt="Book your court easily"></a>
<a href="showcase/assets/04-connect-play-improve.png"><img src="showcase/assets/04-connect-play-improve-small.webp" width="31%" alt="Connect. Play. Improve."></a>
<a href="showcase/assets/05-manage-courts-efficiently.png"><img src="showcase/assets/05-manage-courts-efficiently-small.webp" width="31%" alt="Manage courts efficiently"></a>
<a href="showcase/assets/06-insights-that-matter.png"><img src="showcase/assets/06-insights-that-matter-small.webp" width="31%" alt="Insights that matter"></a>

Six approved marketing compositions reuse authentic iOS application captures. Click an image for the original PNG, or visit the [responsive product website](https://maiphuc1506.github.io/s-match/) for enlargement and the complete story. Captures include controlled acceptance records, concept labels and historical operational data; they do not establish production adoption. “AI-assisted” in the original artwork describes the recommendation experience; current matchmaking is explicit weighted scoring.

## Why S-Match

Players often coordinate courts, schedules and partners across phone calls and chat groups. Court owners need a clear view of availability, reservations and payments. S-Match connects these tasks in a shared journey: **Discover → Book → Match → Play → Review**.

## Features by role

### Player

- Discover courts and inspect availability and pricing.
- Reserve courts, manage booking history and cancellations.
- Create or join Open Matches; manage invitations and participation.
- Find partners through compatibility-ranked recommendations.
- Track six-axis skills and submit eligible post-match feedback.

### Court Owner

- Manage facilities, courts, operating hours and slot prices.
- Review bookings and court schedules.
- Record booking payment status and inspect collected/outstanding amounts.
- Follow utilization and booking trends.

### Admin

- Manage users and review court-owner approval requests.
- Inspect facilities and bookings with role-protected access.
- Review system analytics and operational status.

## Engineering

### Explainable Matchmaking

NestJS filters opted-in candidates by geographic proximity and schedule before calling FastAPI. The active handler uses six-axis skill vectors and five weighted factors: **skill 30%, distance 25%, time 20%, reliability 15%, style 10%**. It returns score breakdowns, sorts by descending score then ascending distance, and selects Top-K results. This is a deterministic recommendation service; clustering or model-learning objectives in older proposals are not claims about the active endpoint.

### Concurrency-Safe Booking

Booking writes lock the court row (`SELECT ... FOR UPDATE`) inside a transaction, validate configured slots and derive prices on the server. A PostgreSQL GiST exclusion constraint rejects overlapping active bookings. Expected HTTP 409 conflicts remain distinct from unexpected failures.

### Skill and Reliability Progression

Six-axis skill progression replays eligible feedback in match order, with minimum evidence thresholds and bounded adjustments. Community reliability uses a separate Bayesian aggregate. Wins and losses in casual play do not automatically change skill. See the [source and evidence map](docs/showcase/VERIFIED_PROJECT_NOTES.md).

### Original system architecture

[![Original Component and Connector View](showcase/assets/system-architecture.jpeg)](showcase/assets/system-architecture.jpeg)

Original Figure 2, PDF page 103 of the final submission. The [original end-to-end matchmaking flowchart](showcase/assets/matchmaking-flow.png) is also preserved unchanged. These are historical original diagrams, not regenerated versions.

## Technology stack

| Layer | Current implementation |
| --- | --- |
| Mobile | Flutter, Dart, Riverpod, Dio, MapLibre |
| Core API | NestJS, TypeScript, JWT/RBAC, Prisma |
| Matchmaking | Python, FastAPI, NumPy, Pydantic |
| Persistence | PostgreSQL 16; `btree_gist` integrity constraints |
| Mapping and assistant integrations | MapLibre / OSRM / Nominatim; Google Gemini integration in source |
| Validation | Flutter Test, Jest, Pytest |
| Local packaging | Existing Docker / Docker Compose definitions |
| Public showcase | Standalone HTML, CSS, lightweight JavaScript; GitHub Pages |

Root Compose provisions plain PostgreSQL. Do not infer PostGIS or Redis requirements from historical proposals; the current booking path uses PostgreSQL locks and constraints. External integration availability depends on the application’s separately configured environment.

## Validation and limitations

The **10 December 2026 independent retest** records **299 passing Flutter tests**, **1,102 passing backend tests / 65 skipped**, and **47 passing booking tests**. These historical results were not rerun against the database for this documentation task.

The existing isolated local performance audit records:

- Three 50-request same-slot trials: **one persisted booking + 49 expected conflicts per trial**, zero overlaps.
- FastAPI P95 **9.34 ms**, with 100 synthetic candidates and 100 measured calls.
- Mixed workload: three 20-second measured trials at **5 virtual users**, 5-second warm-ups, 1-second journey think-time; worst trial P95 **361.12 ms**, 13.60–15.45 HTTP requests/s, 0.00% maximum unexpected errors.

Environment: one Apple M1 Pro laptop, 8 logical CPUs / 16 GiB RAM; PostgreSQL limited to 2 CPUs / 768 MiB. These are short local measurements, **not production capacity, a maximum user count, or recommendation accuracy**. Physical iPhone verification and live Booking Success remained unverified in the cited retest. Some product screens contain explicit demo/concept content; no App Store release or public interactive demo is claimed. [Evidence, dates and limitations](docs/showcase/VERIFIED_PROJECT_NOTES.md).

## Repository structure

```text
mobile/          Flutter application
backend/         NestJS core API and Prisma resources
matchmaking/     FastAPI recommendation service
database/        Database resources (not automatically provisioned in full)
docs/            Engineering audits, baseline and developer handoffs
showcase/        Independent static product website and public visual assets
PRODUCT_SHOWCASE.md
```

## Getting started

The [shared baseline setup and handoff](docs/baseline/SHARED-FINAL-SPRINT-BASELINE.md) retains detailed environment names, Demo/Live boundaries and component commands. It is dated 9 November 2026: its readiness counts and missing-feature list are historical. Current executable source takes precedence.

Prerequisites: Flutter/Dart compatible with `mobile/pubspec.yaml`, Node 24 (`backend/.nvmrc`), Python 3.11 and an approved, already provisioned development PostgreSQL database. Obtain credentials privately; do not use production data for local onboarding.

In separate terminals, after configuring a private developer environment:

```sh
# backend/ — use the existing .env; base a new local file on .env.example only if absent
cd backend
nvm use
npm ci
npm run db:generate
npm run build
npm run start:dev
```

```sh
# matchmaking/ — create a virtualenv only on a fresh checkout
cd matchmaking
python3.11 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

```sh
# mobile/
cd mobile
flutter pub get
flutter run -t lib/main.dart
```

Prisma client generation does not migrate or seed the database. Database provisioning requires the team’s approved procedure. Never run reset/seed/migrate against shared or production data as an onboarding shortcut. Backend Swagger defaults to `http://localhost:3000/api/docs`; FastAPI docs default to `http://localhost:8000/docs`. Device connectivity and integration credentials need the documented environment setup. Commands above were checked against declared entrypoints and scripts; application services were not started for this showcase task.

To preview the independent website, from the repository root:

```sh
python3 -m http.server 4317 --bind 127.0.0.1 --directory showcase
```

Open `http://127.0.0.1:4317/`. The website requires no application service, login, build step or Node runtime.

## Documentation

- [Product Showcase](PRODUCT_SHOWCASE.md) and [public website](https://maiphuc1506.github.io/s-match/).
- [Verified project notes and source map](docs/showcase/VERIFIED_PROJECT_NOTES.md).
- [Static site maintenance and isolated publishing](docs/showcase/STATIC_SITE.md).
- [Shared baseline setup and handoff](docs/baseline/SHARED-FINAL-SPRINT-BASELINE.md).
- [Core integration rules](docs/CORE-INTEGRATION-RULES.md).
- [Recommendation integration report](docs/RECOMMENDATION_INTEGRATION_REPORT.md).
- [Google sign-in documentation](docs/GOOGLE-SIGN-IN.md).
- [Final sprint checklist](docs/FINAL-SPRINT-ACTION-CHECKLIST.md).
- [Historical audits](docs/audits/) and [baseline preservation records](docs/baseline/).

Historical audits are retained for traceability, not presented as current release status. This documentation does not change application deployment or infrastructure.

## Team and mentor

| Team member | Responsibility |
| --- | --- |
| Mai Tien Phuc | Scrum Master · Mobile Tech Lead |
| Su Phat Tai | Backend Core Developer |
| Hoang Le Thanh Phat | Smart Matchmaking Developer |
| Hoang Tien Dung | Backend & Database Developer |

**Mentor:** MSc Nguyen Hai Minh · International School, Duy Tan University. Team code: **C1SE.20**.

## Visual credits

Original S-Match marketing assets and technical diagrams are reused with the project owner’s authorization. Plus Jakarta Sans is distributed under the [SIL Open Font License](showcase/assets/PlusJakartaSans-OFL.txt). iPhone frames remain part of the approved iOS compositions and subject to Apple’s design-resource terms. The installed [app-store-screenshots skill](https://github.com/ParthJadhav/app-store-screenshots) informed presentation only. See [asset credits](showcase/credits.html).
