// Server code only: it reads the environment.

/**
 * Amazon Location's dark map style, or null when no browser key is set (the
 * map then draws pins and routes on a plain dark ground). The key is a
 * browser key restricted to our domain, so sending it to the page is fine.
 */
export function mapStyleUrl() {
  const key = process.env.LOCATION_API_KEY;
  if (!key) return null;
  const region = process.env.APP_REGION || "ap-south-1";
  return `https://maps.geo.${region}.amazonaws.com/v2/styles/Standard/descriptor?key=${encodeURIComponent(key)}&color-scheme=Dark`;
}
