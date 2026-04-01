const DEFAULT_STORAGE_BUCKET = "healthnest-812ab.firebasestorage.app";

export const normalizeImageUrl = (value?: string | null): string => {
  if (!value) return "";

  const raw = value.trim();
  if (!raw) return "";

  if (raw.startsWith("http://")) {
    return raw.replace("http://", "https://");
  }

  if (raw.startsWith("https://") || raw.startsWith("data:image")) {
    return raw;
  }

  if (raw.startsWith("gs://")) {
    const withoutScheme = raw.replace("gs://", "");
    const firstSlash = withoutScheme.indexOf("/");
    const bucket = firstSlash === -1
      ? DEFAULT_STORAGE_BUCKET
      : withoutScheme.slice(0, firstSlash);
    const objectPath = firstSlash === -1 ? "" : withoutScheme.slice(firstSlash + 1);
    if (!objectPath) return "";

    return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(objectPath)}?alt=media`;
  }

  if (raw.includes("/") && !raw.includes("://")) {
    const objectPath = raw.startsWith("/") ? raw.slice(1) : raw;
    return `https://firebasestorage.googleapis.com/v0/b/${DEFAULT_STORAGE_BUCKET}/o/${encodeURIComponent(objectPath)}?alt=media`;
  }

  return raw;
};
