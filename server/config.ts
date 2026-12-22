// Without NEAR_ORIGIN the app is the local, single-computer version.
export const origin = (process.env.NEAR_ORIGIN ?? "").replace(/\/+$/, "");
export const cloud = origin !== "";
const url = cloud ? new URL(origin) : undefined;
if (
  url &&
  (url.origin !== origin ||
    (url.protocol !== "https:" && url.hostname !== "127.0.0.1"))
)
  throw new Error("NEAR_ORIGIN must look like https://near.example.com");

export function trustedHost(host: string) {
  return url
    ? host === url.host
    : /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
}
export const originFor = (host: string) => (cloud ? origin : "http://" + host);
