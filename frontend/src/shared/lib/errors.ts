/** The first readable message from an API error (validation or plain message). */
export function apiError(err: unknown): string {
  const e = err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } }
  const errors = e?.response?.data?.errors
  if (errors) return Object.values(errors).flat()[0] ?? 'Validation failed.'
  return e?.response?.data?.message ?? 'Something went wrong.'
}
