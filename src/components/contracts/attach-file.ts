/** Sends a contract's or quote's file. Returns null when it worked, else the server's message. */
export async function attachFile(kind: "contract" | "quote", id: string, file: File): Promise<string | null> {
  const form = new FormData();
  form.set("kind", kind);
  form.set("id", id);
  form.set("file", file);
  try {
    const res = await fetch("/api/documents", { method: "POST", body: form });
    if (res.ok) return null;
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return body?.error ?? "";
  } catch {
    return "";
  }
}

export const fileUrl = (kind: "contract" | "quote", id: string) => `/api/documents/${kind}/${id}`;
