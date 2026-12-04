// Known rejections cannot have committed a transaction. Unknown network outcomes
// keep the original payload frozen so retrying remains idempotent.
export function definiteFailure(error: unknown) {
  const value = error as { code?: string; message?: string };
  return (
    [
      "permission-denied",
      "invalid-argument",
      "unauthenticated",
      "failed-precondition",
      "aborted",
    ].includes(value?.code || "") ||
    /Cambio el precio|Stock insuficiente|Un producto ya no esta/.test(
      value?.message || "",
    )
  );
}
