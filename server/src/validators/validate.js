import { badRequest } from "../lib/errors.js";

export function parseWithSchema(schema, payload) {
  const result = schema.safeParse(payload);
  if (!result.success) {
    const fieldErrors = result.error.issues.map((issue) => ({
      path: issue.path.join(".") || "body",
      message: issue.message,
    }));
    throw badRequest(
      fieldErrors[0]?.message || "Validation failed",
      "VALIDATION_ERROR",
      fieldErrors,
    );
  }
  return result.data;
}
