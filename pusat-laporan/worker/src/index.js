// Keep a single backend implementation. Cloudflare production and local tooling
// both import the same Worker entrypoint.
export { default } from "../../_worker.js";
