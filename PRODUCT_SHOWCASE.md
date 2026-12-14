# S-Match — Product Showcase

**S-Match: Badminton Court Management and Smart Player Matching Mobile Application**

Find your court. Find your perfect match.

S-Match brings court discovery, reservations, compatible partners and post-match feedback into one badminton experience for Players, Court Owners and Admins.

[Explore the public website](https://maiphuc1506.github.io/s-match/) · [README](README.md) · [Engineering notes](docs/showcase/VERIFIED_PROJECT_NOTES.md)

## From discovery to the next game

**Discover → Book → Match → Play → Review**

1. **Discover** nearby courts and inspect venue information on the map.
2. **Book** a court and time slot with server-owned availability and pricing.
3. **Match** through Open Matches, invitations or compatibility-ranked recommendations.
4. **Play** in an organized session with an explicit participation lifecycle.
5. **Review** through eligible feedback and skill/reliability progression.

The following six approved compositions preserve original iOS app captures. Some screens show controlled acceptance fixtures, concept content and historical operational records. “AI-assisted” in the approved artwork refers to the recommendation experience; active matchmaking uses explicit weighted scoring. Image content is not evidence of production adoption, recommendation accuracy or an App Store release.

### 1. Find your perfect match

![Find your perfect match](showcase/assets/01-find-your-perfect-match.png)

Discover Open Matches and see the session details before joining.

### 2. Discover nearby courts

![Discover nearby courts](showcase/assets/02-discover-nearby-courts.png)

Explore venues on the map and inspect their court information.

### 3. Book your court easily

![Book your court easily](showcase/assets/03-book-your-court-easily.png)

Choose a court and time slot with the price visible before confirmation.

### 4. Connect. Play. Improve.

![Connect. Play. Improve.](showcase/assets/04-connect-play-improve.png)

Keep your player profile, six-axis skills and badminton activity together.

### 5. Manage courts efficiently

![Manage courts efficiently](showcase/assets/05-manage-courts-efficiently.png)

Manage facilities and view the day’s bookings from the owner workspace.

### 6. Insights that matter

![Insights that matter](showcase/assets/06-insights-that-matter.png)

Review operational analytics, collected payments and outstanding amounts.

## Player experience

Find a venue, inspect slots, reserve a court and keep booking history together. Create an Open Match, manage invitations or discover compatible partners. Profiles separate six-axis athletic skills from community reliability, with eligible feedback supporting future recommendations.

## Court Owner experience

Manage facilities, courts, operating hours and prices. Review bookings and schedules, record payment status and inspect operational analytics. Collected payments, outstanding amounts and booked value describe different financial measures.

## What distinguishes S-Match

- **Explainable recommendations:** five weighted factors with score breakdowns, rather than an unexplained match label.
- **Concurrency-safe reservations:** court-row transaction locks plus a PostgreSQL exclusion constraint protect active booking intervals.
- **Evidence-based progression:** bounded skill updates and a separate Bayesian community reliability score.
- **Connected roles:** player booking and match organization alongside court-owner operations and role-protected administration.

## Engineering, validation and people

[Original Component & Connector View](showcase/assets/system-architecture.jpeg) · [Original matchmaking flowchart](showcase/assets/matchmaking-flow.png) · [Evidence and limitations](docs/showcase/VERIFIED_PROJECT_NOTES.md)

Created by Mai Tien Phuc, Su Phat Tai, Hoang Le Thanh Phat and Hoang Tien Dung. Mentor: MSc Nguyen Hai Minh. C1SE.20 · International School, Duy Tan University · Fall 2026.

[README](README.md) · [Developer documentation](docs/baseline/SHARED-FINAL-SPRINT-BASELINE.md) · [Public Product Showcase](https://maiphuc1506.github.io/s-match/)
