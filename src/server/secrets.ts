/**
 * Runtime secrets, read from `process.env` in one place.
 *
 * Deliberately not `astro:env/server`: the route tests import these modules
 * under `tsx`, where that virtual module does not resolve, and the forms Lambda
 * fills `process.env` from SSM Parameter Store before the first request. The
 * public Sanity variables still go through `astro:env`, so a missing project id
 * fails the build rather than a request.
 */
export const secrets = {
  resendApiKey: () => process.env.RESEND_API_KEY,
  notificationFrom: () => process.env.NOTIFICATION_FROM,
};
