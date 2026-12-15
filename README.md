<h1 align="center"><img src="https://maiphuc1506.github.io/s-match/assets/brand-mark.svg" width="42" alt="S-Match logo"> S-Match</h1>
<p align="center"><strong>S-Match: Badminton Court Management and Smart Player Matching Mobile Application</strong></p>
<p align="center"><a href="https://maiphuc1506.github.io/s-match/"><strong>Explore the interactive showcase ↗</strong></a> · <a href="PRODUCT_SHOWCASE.md">Product gallery</a> · <a href="#engineering">Engineering</a> · <a href="https://maiphuc1506.github.io/s-match/developer-guide.html">Developer guide</a></p>
<p align="center"><a href="https://maiphuc1506.github.io/s-match/"><img src="https://maiphuc1506.github.io/s-match/assets/product-overview-1800.webp" width="1200" alt="Original S-Match overview: real iPhone captures of matches, discovery, booking, player experience, court management and analytics"></a></p>

<p align="center"><img src="https://maiphuc1506.github.io/s-match/assets/badges/flutter.svg" height="28" alt="Flutter / Dart"> <img src="https://maiphuc1506.github.io/s-match/assets/badges/nestjs.svg" height="28" alt="NestJS / TypeScript"> <img src="https://maiphuc1506.github.io/s-match/assets/badges/fastapi.svg" height="28" alt="FastAPI / NumPy"> <img src="https://maiphuc1506.github.io/s-match/assets/badges/postgresql.svg" height="28" alt="PostgreSQL / Prisma"></p>

**Court discovery. Pending reservations. Compatible partners.** S-Match connects badminton players and court operators through one role-aware mobile experience.

**C1SE.20 · Capstone Project 1 · CMU-SE 450 · International School, Duy Tan University**

---

## At a glance

| Backend regression | Flutter regression | Booking contention |
| :---: | :---: | :---: |
| **1,102 passed** | **299 passed** | **1 persisted / 50 requests** |
| 65 skipped · 10 Dec 2026 retest | 10 Dec 2026 retest | 49 expected conflicts per local trial |

Historical results, not a fresh release certification. Contention was repeated three times in an isolated local audit. [Evidence, dates and limitations](https://maiphuc1506.github.io/s-match/developer-guide.html#validation).

## One connected badminton journey

**Discover → Reserve → Match → Play → Review**

Find a nearby court, choose a priced slot and submit a **pending reservation**. Court-owner approval confirms the booking. Organize an Open Match, discover compatible partners and share eligible post-match feedback.

Payment is handled **on site**; the application records payment status. Online payment gateways and SMS OTP login are outside the implemented scope.

[Browse all six approved product compositions](PRODUCT_SHOWCASE.md) · [Experience the scroll story](https://maiphuc1506.github.io/s-match/#courts)

## Built for three roles

| Role | What the application supports |
| --- | --- |
| **Player** | Discover courts on the map; reserve slots; track approvals and history; create/join Open Matches; manage invitations; request ranked partners; maintain six-axis skills and eligible feedback. |
| **Court Owner** | Manage facilities, courts, operating hours and slot prices; review pending reservations; approve/reject bookings; record on-site payment status; inspect operational analytics. |
| **Admin** | Manage users and approval workflows, inspect facilities/bookings and review system analytics through role-protected access. |

## Engineering

### 01 · Explainable Matchmaking

Eligibility filtering comes first. NestJS builds an opted-in nearby candidate set; FastAPI applies mutual distance constraints and weighted scoring, then sorts by score descending and distance ascending to return Top-K results.

**Skill 30% · Distance 25% · Time 20% · Reliability 15% · Style 10%**

The API returns factor breakdowns. Mobile per-factor presentation remains incomplete. This deterministic weighted algorithm is separate from the Gemini-capable Smash Scot assistant.

### 02 · Concurrency-Safe Booking

A court-row lock serializes writes inside a transaction. Server-owned slot pricing, overlap checks and a PostgreSQL GiST exclusion constraint protect active **PENDING** and **CONFIRMED** reservations. Expected booking conflicts remain explicit.

### 03 · Skill & Reliability Progression

Eligible feedback from completed Open Matches updates six skill axes through evidence thresholds and bounded replay. Community reliability uses a separate Bayesian aggregate; casual wins and losses do not automatically change skill.

[Explore the interactive engineering explanation](https://maiphuc1506.github.io/s-match/#engineering) · [Read the implementation notes](https://maiphuc1506.github.io/s-match/developer-guide.html#implementation)

## Original system design

[![Original S-Match Component and Connector View](https://maiphuc1506.github.io/s-match/assets/system-architecture.jpeg)](https://maiphuc1506.github.io/s-match/assets/system-architecture.jpeg)

Original C&C View: final submission, Figure 2, PDF page 103. The original diagrams are preserved without redrawing or changing their labels.

<details>
<summary><strong>Open the original end-to-end matchmaking flowchart</strong></summary>

[![Original End-to-End Matchmaking and Explanation Flow Chart](https://maiphuc1506.github.io/s-match/assets/matchmaking-flow.png)](https://maiphuc1506.github.io/s-match/assets/matchmaking-flow.png)

Original Figure 4, PDF page 176. Historical performance labels inside original diagrams are not current performance guarantees. The local FastAPI-only benchmark is not the full NestJS-to-FastAPI pipeline.

</details>

## Stack and repository

| Layer | Implementation |
| --- | --- |
| Mobile | Flutter · Dart · Riverpod · Dio · MapLibre |
| Core API | NestJS · TypeScript · JWT/RBAC · Prisma |
| Matching | Python · FastAPI · NumPy · Pydantic |
| Data | PostgreSQL 16 · `btree_gist` · **24 Prisma models / 13 enums** |
| Assistant | Smash Scot with a configurable Gemini provider and role-aware read-only tools |
| Validation / packaging | Flutter Test · Jest · Pytest · existing Docker / Compose definitions |

```text
mobile/       Flutter application
backend/      NestJS core API and Prisma resources
matchmaking/  FastAPI recommendation service
database/     Database resources
docs/         Integration guides, audits and developer handoffs
```

The static website and its assets are published independently on `gh-pages`. They do not require the application server, database or a Node/Next.js runtime. Root Compose provisions plain PostgreSQL; PostGIS/Redis objectives in older proposals do not describe the current active booking implementation.

## Validation with context

- **Manual records:** the final workbooks record 471 PASS and 2 NOT IMPLEMENTED out of 473 planned cases. These are historical status records, not independent execution proof; registration expectations remain flagged for alignment.
- **FastAPI endpoint:** local P95 **9.34 ms** over 100 calls with 100 synthetic candidates. This excludes the complete NestJS candidate-selection pipeline.
- **Mixed traffic:** three 20-second trials at **5 virtual users**, with 5-second warm-ups and 1-second journey think-time; worst P95 **361.12 ms**. A tested workload is not maximum production capacity.

<details>
<summary><strong>Read important limitations and measurement boundaries</strong></summary>

The performance audit used one Apple M1 Pro laptop (8 logical CPUs, 16 GiB RAM); PostgreSQL was limited to 2 CPUs / 768 MiB. Generator and services shared that machine. Higher loads degraded in some workloads; the wider audit includes an unexpected failure and full-pipeline pool-timeout/aborted batches. Do not generalize the passing mixed trials to all tests.

Physical iPhone behavior and live Booking Success remained unverified in the cited retest. Automated counts are historical and are not added together with manual cases. No production capacity, recommendation acceptance accuracy, commercial adoption or App Store release is claimed. The [45-second S-Match Product Launch Film](https://maiphuc1506.github.io/s-match/#film) is publicly available as a product presentation. A publicly accessible interactive application demo is not claimed. Google/Gemini integration exists in source; live provider availability was not tested for this showcase.

Marketing images preserve genuine iOS captures, including controlled acceptance fixtures, empty states, CONCEPT labels and historical figures. “AI-assisted” in the approved artwork refers to recommendations based on explicit weighted scoring.

[Detailed evidence and source references](https://maiphuc1506.github.io/s-match/developer-guide.html#validation)

</details>

## Developer documentation

**[Open the developer guide →](https://maiphuc1506.github.io/s-match/developer-guide.html)** for component setup, declared toolchains, Demo/Live boundaries, implementation notes and historical evidence.

Useful repository references are preserved:

- [Shared baseline setup and handoff](docs/baseline/SHARED-FINAL-SPRINT-BASELINE.md) — dated 9 November 2026; its readiness counts and missing-feature list are historical.
- [Core integration rules](docs/CORE-INTEGRATION-RULES.md) · [Recommendation integration report](docs/RECOMMENDATION_INTEGRATION_REPORT.md).
- [Google sign-in setup](docs/GOOGLE-SIGN-IN.md) · [Final sprint checklist](docs/FINAL-SPRINT-ACTION-CHECKLIST.md).
- [Historical audits](docs/audits/) · [Baseline preservation records](docs/baseline/).

Current executable source takes precedence over historical audit status. No migration, seed, app service or database test is run as part of publishing this documentation.

## Team

| Member | Responsibility | Scope |
| --- | --- | --- |
| **Mai Tien Phuc** | Team Lead / Technical Lead | Flutter, UX, integration and technical coordination |
| **Su Phat Tai** | Backend Core & Documentation Lead | NestJS APIs, booking lifecycle and project documentation |
| **Hoang Le Thanh Phat** | Matchmaking & Algorithm Developer | FastAPI scoring, filtering and architecture documentation |
| **Hoang Tien Dung** | Backend, Database & QA Lead | Prisma/PostgreSQL integrity, test design and verification |

**Mentor:** MSc Nguyen Hai Minh · **International School, Duy Tan University** · Team **C1SE.20**.

---

<p align="center"><a href="https://maiphuc1506.github.io/s-match/"><strong>Explore S-Match — Scroll Storytelling Edition ↗</strong></a><br><a href="PRODUCT_SHOWCASE.md">Product gallery</a> · <a href="https://maiphuc1506.github.io/s-match/developer-guide.html">Developer guide</a> · <a href="https://maiphuc1506.github.io/s-match/credits.html">Visual credits &amp; licenses</a></p>
