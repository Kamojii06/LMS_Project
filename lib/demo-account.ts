export const DEMO_LEARNER_EMAIL = "learner.demo@lms-project.id.vn";
export const DEMO_ADMIN_EMAIL = "admin.demo@lms-project.id.vn";

export const DEMO_EMAILS = new Set<string>([
  DEMO_LEARNER_EMAIL,
  DEMO_ADMIN_EMAIL,
]);

export function isDemoEmail(email?: string | null): boolean {
  if (!email) return false;
  return DEMO_EMAILS.has(email.trim().toLowerCase());
}

export function isDemoUser(
  user?: { email?: string | null } | null
): boolean {
  return isDemoEmail(user?.email);
}

export const DEMO_READ_ONLY_MESSAGE =
  "Demo account is view-only. Please sign in with a personal account to learn or make changes.";

export const DEMO_READ_ONLY_ERROR = {
  status: "error" as const,
  message: DEMO_READ_ONLY_MESSAGE,
};
