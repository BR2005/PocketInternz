export type Role = "ADMIN" | "STUDENT" | "REVIEWER" | "COMPANY";
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  verified: boolean;
  college: string;
  department: string;
  year: number | null;
  skills: string[];
  github: string;
  linkedin: string;
  avatar: string;
  consent: boolean;
}
export interface Task {
  id: string;
  title: string;
  position: number;
  description: string;
  strategy: string;
  repo: boolean;
  requirements: { label: string; mandatory: boolean }[];
  rubric: Record<string, number>;
  passed?: boolean;
}
export interface Program {
  category: string;
  flexible: boolean;
  id: string;
  title: string;
  slug: string;
  code: string;
  domain: string;
  description: string;
  difficulty: string;
  days: number;
  skills: string[];
  outcomes: string[];
  pass: number;
  price: number;
  type: string;
  issuer: string;
  thumbnail: string;
  open: boolean;
  published: boolean;
  tasks: Task[];
}
export type Status =
  "QUEUED" | "RUNNING" | "MANUAL_REVIEW" | "PASSED" | "RESUBMIT";
export interface Report {
  score: number | null;
  grade: string;
  confidence: number;
  breakdown: Record<string, number>;
  completedRequirements: string[];
  missingRequirements: string[];
  strengths: string[];
  improvements: string[];
  terminal: string;
  checks: Record<string, boolean>;
  manualReviewRequired: boolean;
  status: Status;
  source: string;
  diagnostics?: { http: number; errors: string[] };
}
export interface Submission {
  id: string;
  policy: Task & { pass: number };
  title: string;
  task_id: string;
  enrollment_id: string;
  attempt: number;
  status: Status;
  stage: string;
  created_at: string;
  report: Report | null;
  description: string;
  url: string;
  repo: string;
  dataset: string;
  files: { id: string; kind: string; name: string }[];
  reason?: string;
  review_score?: number;
}
export interface Enrollment {
  lor_available: boolean;
  lor_refunded: boolean;
  id: string;
  program: Program;
  deadline: string;
  status: string;
  completed_at: string | null;
}
export interface Credential {
  credential: string;
  name: string | null;
  title: string;
  issuer: string;
  skills: string[];
  issued_at: string;
  status: string;
  enrollment_id?: string;
}
export interface Dashboard {
  user: User;
  enrollments: Enrollment[];
  submissions: Submission[];
  certificates: Credential[];
  notifications: {
    id: string;
    subject: string;
    body: string;
    created_at: string;
    seen: boolean;
  }[];
  payments: {
    product: "LOR" | "CERTIFICATE";
    id: string;
    title: string;
    amount: number;
    status: string;
    created_at: string;
    provider_id: string;
  }[];
}
export const stages = [
  "Validating submission",
  "Opening deployed website",
  "Capturing screenshots",
  "Checking functionality",
  "Analysing terminal screenshot",
  "Comparing task requirements",
  "Generating evaluation report",
];
export const issuer = "ISQUARE TECH SOLUTIONS";
export const lorPrice = 5000;
