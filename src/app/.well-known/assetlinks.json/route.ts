/**
 * Digital Asset Links: proves the Android app and this site belong together, so the app can open
 * the site full screen without a browser bar. ANDROID_CERT_SHA256 holds the app's signing
 * certificate fingerprint(s) from Play Console (Setup > App signing), comma separated.
 */
export const dynamic = "force-dynamic";

export function GET() {
  const fingerprints = (process.env.ANDROID_CERT_SHA256 ?? "")
    .split(",")
    .map((f) => f.trim().toUpperCase())
    .filter((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f));
  const body = fingerprints.length
    ? [
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: { namespace: "android_app", package_name: process.env.ANDROID_PACKAGE ?? "app.lamma.community", sha256_cert_fingerprints: fingerprints },
        },
      ]
    : [];
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=3600" } });
}
