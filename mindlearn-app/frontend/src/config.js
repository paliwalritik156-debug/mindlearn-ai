// Site settings. Set these in a .env file (see .env.example) — nothing here is a secret.
const e = import.meta.env || {}
export const SITE = {
  name: "MindLearn AI",
  url: e.VITE_SITE_URL || "",
  // Put your public contact email between the quotes below (or set VITE_CONTACT_EMAIL).
  contactEmail: e.VITE_CONTACT_EMAIL || "",
  maker: "Ritik Paliwal",
  makerLink: "https://github.com/paliwalritik156-debug",
  plausibleDomain: e.VITE_PLAUSIBLE_DOMAIN || "",
  errorEndpoint: e.VITE_ERROR_ENDPOINT || "",
}
