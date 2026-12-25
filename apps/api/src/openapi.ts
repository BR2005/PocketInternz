import type { OpenAPIObject } from "@nestjs/swagger";
type Spec = Record<string, unknown>;
const text = { type: "string" },
  numeric = { type: "integer" },
  bool = { type: "boolean" },
  strings = { type: "array", items: text };
const email = { type: "string", format: "email" },
  password = {
    type: "string",
    format: "password",
    minLength: 10,
    maxLength: 128,
  };
const files = { type: "array", items: { type: "string", format: "binary" } };
const operations: Record<string, [string, Spec, string[]?]> = {
  "auth/register": [
    "Register a student and send a verification link",
    { name: text, email, password },
  ],
  "auth/login": ["Start a session after verification", { email, password }],
  "auth/google": [
    "Verify a Google Identity Services ID token",
    { credential: text },
  ],
  "auth/resend": ["Request another verification email", { email }],
  "auth/forgot": ["Request a password reset", { email }],
  "auth/reset": [
    "Reset the password with a one-time token",
    { token: text, password },
  ],
  "auth/verify-email": ["Verify an email address", { token: text }],
  contact: ["Save an inquiry", { name: text, email, message: text }],
  me: [
    "Replace editable profile fields",
    {
      name: text,
      college: text,
      department: text,
      year: { ...numeric, nullable: true },
      skills: strings,
      github: text,
      linkedin: text,
      avatar: text,
      consent: bool,
    },
  ],
  "submit/{task}": [
    "Submit private evidence. Required fields vary by domain.",
    {
      description: { ...text, minLength: 20 },
      url: text,
      authorized: { ...text, enum: ["on"] },
      repo: text,
      dataset: text,
      terminal: files,
      output: files,
      visualization: files,
      notebook: files,
      source: files,
    },
    ["description", "output"],
  ],
  "staff/reviews/{id}": [
    "Record staff decision and update progress",
    {
      score: numeric,
      status: { ...text, enum: ["PASSED", "RESUBMIT"] },
      mandatoryChecked: bool,
      reason: text,
    },
  ],
  "payments/order/{id}": [
    "Create or reuse a certificate order or a separate recommendation add-on",
    {
      product: {
        ...text,
        enum: ["CERTIFICATE", "LOR"],
        default: "CERTIFICATE",
      },
    },
    [],
  ],
  "payments/confirm": [
    "Validate Razorpay checkout and retrieve capture status",
    {
      razorpay_order_id: text,
      razorpay_signature: text,
      razorpay_payment_id: text,
    },
  ],
  "payments/local": [
    "Simulate a payment in local mode only",
    { order: text, outcome: { ...text, enum: ["captured", "failed"] } },
  ],
  "payments/webhook": [
    "Razorpay webhook requiring signature and event ID headers",
    { event: text, payload: { type: "object" } },
  ],
  "admin/programs": [
    "Create a draft or edit a program",
    {
      id: text,
      title: text,
      slug: text,
      code: text,
      description: text,
      difficulty: text,
      days: numeric,
      skills: strings,
      outcomes: strings,
      pass: numeric,
      price: numeric,
      thumbnail: text,
      type: text,
      open: bool,
      published: bool,
    },
  ],
  "admin/tasks/{program}": [
    "Save a task with a rubric totaling 100",
    {
      id: text,
      title: text,
      description: text,
      strategy: text,
      position: numeric,
      requirements: {
        type: "array",
        items: { type: "object", properties: { label: text, mandatory: bool } },
      },
      repo: bool,
      rubric: { type: "object", additionalProperties: numeric },
    },
  ],
  "admin/revoke/{id}": ["Revoke a certificate", { reason: text }],
  "admin/settings": [
    "Change a platform setting",
    { key: text, value: numeric },
  ],
  "admin/students/{id}": [
    "Suspend or restore student access",
    { active: bool },
  ],
  "admin/notifications": [
    "Queue a student notification",
    { email, subject: text, body: text },
  ],
};
export function documentBodies(doc: OpenAPIObject) {
  for (const [path, [summary, properties, required]] of Object.entries(
    operations,
  )) {
    const route = doc.paths["/api/" + path];
    const op = route?.post || route?.patch;
    if (!op) continue;
    op.summary = summary;
    op.requestBody = {
      required: true,
      content: {
        [path.startsWith("submit/")
          ? "multipart/form-data"
          : "application/json"]: {
          schema: {
            type: "object",
            properties,
            required:
              required ?? Object.keys(properties).filter((x) => x !== "id"),
          },
        },
      },
    } as typeof op.requestBody;
  }
  return doc;
}
