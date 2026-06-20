import type { User } from "./types";

/** Globex tenant demo users — separate company on the shared platform database. */
export const globexSeedUsers: User[] = [
  {
    id: "u_globex_analyst",
    fullName: "Sam Rivera",
    email: "sam.rivera@globexcorp.com",
    role: "user",
    positionTitle: "Threat Intelligence Analyst",
    team: "CTI",
    canRead: true,
    canEdit: true,
    canSubmitIndicators: true,
    qualityScore: 0.82,
  },
  {
    id: "u_globex_admin",
    fullName: "Jordan Lee",
    email: "jordan.lee@globexcorp.com",
    role: "admin",
    positionTitle: "Head of Cyber Defense",
    team: "Security",
  },
];
