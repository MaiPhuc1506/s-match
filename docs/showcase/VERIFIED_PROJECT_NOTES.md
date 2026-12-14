# Verified project notes

Documentation audit: 14 December 2026. Read-only application reference: `develop` at `8f0ed59e03c405d3ed57b76cb84b72614e5d982f`. No application or database tests were executed for this publishing task.

## Identity and team

The final submission cover and Project Information page (PDF pages 1 and 4) identify the registered title as **S-Match: Badminton Court Management and Smart Player Matching Mobile Application**. This agrees with `S-Match_CAPSTONE_Project_Registration.docx`. An alternate older/local registration form contains a different expanded title and aspirational infrastructure/algorithm claims; those claims are not used as implementation evidence.

Final submission source: `C1SE.20-S-Match-Mai Tien Phuc .pdf`, original submission copy dated 12 December 2026. Team: Mai Tien Phuc, Su Phat Tai, Hoang Le Thanh Phat, Hoang Tien Dung. Mentor: MSc Nguyen Hai Minh, International School, Duy Tan University. Personal phone numbers, student IDs and email addresses are deliberately omitted from new public content.

## Executable source map

| Claim | Source of truth |
| --- | --- |
| Authentication and Google integration | [Auth controller](../../backend/src/auth/auth.controller.ts), [Google integration guide](../GOOGLE-SIGN-IN.md) |
| Player, owner and admin capabilities | [Backend modules](../../backend/src/), [Mobile features](../../mobile/lib/features/); route guards and role-specific repositories establish scope |
| Five-factor active scoring, weights and Top-K | [FastAPI handler](../../matchmaking/app/main.py) |
| Candidate discovery and hard filtering | [Candidates service](../../backend/src/candidates/candidates.service.ts), [Database candidate provider](../../backend/src/matchmaking/database-candidate-provider.ts) |
| Court-row locking, slot checks and server-owned pricing | [Booking service](../../backend/src/bookings/bookings.service.ts) |
| Active booking exclusion constraint | [Existing integrity migration](../../backend/prisma/migrations/20261112090000_smm_44_integrity_constraints/migration.sql) |
| Bounded skill replay | [Skill progression](../../backend/src/players/skill-progression.ts), [Persistence](../../backend/src/players/skill-progression.persistence.ts) |
| Separate community reliability | [Ratings service](../../backend/src/ratings/ratings.service.ts) |
| Admin and owner analytics | [Analytics module](../../backend/src/analytics/), [Users controller](../../backend/src/users/users.controller.ts) |
| Declared runtime dependencies | [Backend package](../../backend/package.json), [Mobile pubspec](../../mobile/pubspec.yaml), [Python requirements](../../matchmaking/requirements.txt) |

Current matchmaking weights are skill 30%, distance 25%, time 20%, reliability 15%, style 10%. Current active booking integrity uses PostgreSQL, not a newly introduced Redis lock. Root Compose provisions plain PostgreSQL, not PostGIS. References to clustering, Hungarian assignment, infrastructure objectives or recommendation acceptance targets in historical documents are not proof of active endpoint behavior or validated outcomes.

## Historical validation evidence

The following results were inspected in existing local evidence; source reports remain untouched. They are **not** a new application certification.

- Independent final retest: `S-Match-Final-Retest-20261210/REPORT_VI.md`, 10 December 2026, source revision `90ca2e0b937cb90ab61fe8d0ef8d3af7a3188598`. Reports Flutter 299 passing tests; backend 1,102 passing and 65 skipped tests; booking suite 47 passing; Flutter analyze and NestJS build passing. The source report records 58 passing backend suites and 3 skipped suites.
- Isolated performance audit: existing local `performance-audit/PERFORMANCE_SUMMARY_EN.md`, `protocol.json`, `metrics.json` and raw trial results. This directory was untracked before the publishing task and is intentionally not staged or published wholesale: raw execution data may contain internal environment details.
- Same-slot contention: three trials, 50 requests each, one persisted booking and 49 expected conflicts per trial, zero overlaps.
- FastAPI endpoint: 100 synthetic candidates and 100 measured calls, P95 9.34 ms.
- Mixed traffic: 5 virtual users, three 20-second measured trials after 5-second warm-ups, 1-second journey think-time. Worst P95 361.12 ms, throughput 13.60–15.45 requests/s, maximum unexpected error rate 0.00%.
- Environment: Apple M1 Pro, 8 logical CPUs, 16 GiB RAM; local PostgreSQL constrained to 2 CPUs / 768 MiB. Generator and servers share the same machine. Higher loads degraded in some workloads; these values do not establish maximum capacity or production throughput.

## Limits

- No maximum production capacity, production SLA, recommendation accuracy or acceptance rate is established by these measurements.
- The retest did not verify live Booking Success by creating a real reservation; code/widget checks were used to preserve data. Physical iPhone haptics, VoiceOver/Dynamic Type and profile-mode FPS/memory were not verified there.
- Marketing captures originate from the existing approved iOS Capstone build, including acceptance fixtures, empty states, concept labels and historical financial figures. These are product presentation records, not live data, user growth or commercial traction.
- The final submission diagrams are preserved historical originals. App services and external integrations were not contacted for this website verification.
- No publicly accessible interactive demo or demo video is supplied. The QR caption therefore omits “Demo”. No Apple App Store publication is claimed.

## Asset provenance

The six images were copied byte-for-byte from the approved `S-Match-Marketing/exports/marketing-1320x2868/` exports. The landscape overview composition, brand mark, local Plus Jakarta Sans font and its OFL notice were also reused. WebP files are separate optimized web derivatives. No original editor, screenshot, configuration, export or technical diagram was modified.

Original C&C: final submission PDF page 103, embedded image 1023 × 614, preserved as [`system-architecture.jpeg`](../../showcase/assets/system-architecture.jpeg). Original matchmaking flowchart: PDF page 176, embedded image 1589 × 1891, preserved as [`matchmaking-flow.png`](../../showcase/assets/matchmaking-flow.png). Raster originals retain their native resolution; they were not vectorized or presented as higher-resolution restorations.

See [visual and licensing credits](../../showcase/credits.html), [README](../../README.md) and [Product Showcase](../../PRODUCT_SHOWCASE.md).
