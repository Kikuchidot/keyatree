export async function submitMvgVote(
  isDemo: boolean,
  submit: () => Promise<{ ok: true } | { ok: false; message: string }>
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (isDemo) return { ok: true };
  return submit();
}
