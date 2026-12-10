export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  // Relative, not absolute -- under Home Assistant's Ingress panel the app
  // is served from a per-install sub-path, and a leading "/" would resolve
  // against the HA root instead of the add-on. Relative resolution against
  // the current page works the same at the ingress sub-path and at the
  // directly-exposed port's root.
  const url = path.replace(/^\//, "");
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
    credentials: "include",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}
