/**
 * Import a module from a CDN URL once, caching the promise. The URL is passed as
 * a variable so it stays opaque to the bundler: the heavy library is loaded at
 * runtime, never inlined into the island. `default ?? namespace` tolerates both
 * default and namespace CDN builds. A failed load is forgotten, so the next
 * diagram tries again.
 */
export function cachedCdnModule<T>(url: string): () => Promise<T> {
  let loader: Promise<T> | undefined;

  return () => {
    // Intentional runtime dynamic import of a CDN URL (not bundled into the island).
    // oxlint-disable-next-line stories/no-dynamic-import
    loader ??= import(/* @vite-ignore */ /* webpackIgnore: true */ url)
      .then((m: T & { default?: T }) => m.default ?? m)
      .catch((error: unknown) => {
        loader = undefined;
        throw error;
      });

    return loader;
  };
}
