export function useConstructUrl(key: string): string {
  if (!key) return "";
  return `/api/s3/view?key=${encodeURIComponent(key)}`;
}
