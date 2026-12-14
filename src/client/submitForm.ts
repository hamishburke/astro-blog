/** Only the JSON acknowledgement confirms delivery, not a 200 HTML fallback. */
export async function submitForm(action: string, fields: Record<string, unknown>): Promise<'success' | 'limited' | 'error'> {
  try {
    const response = await fetch(action, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(fields),
    });
    if (response.status === 429) return 'limited';
    if (response.ok && (await response.json())?.ok === true) return 'success';
  } catch {
    // Network failures and unreadable responses both leave the input intact.
  }
  return 'error';
}
