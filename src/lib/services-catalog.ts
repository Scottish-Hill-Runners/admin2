export const services = [
  {
    id: "banking",
    name: "Banking",
    purpose: "Income and expenditure management.",
    url: undefined,
    notes: `TBD: record the bank used by SHR, and who has access.`,
  },
  {
    id: "sientries",
    name: "SiEntries",
    purpose: "Managing SHR membership.",
    url: "https://www.sientries.co.uk/event_series.php?series_id=601",
    notes: `Annual membership for SHR is managed through SiEntries.`,
  },
  {
    id: "cloudflare",
    name: "Cloudflare",
    purpose: `Public site hosting.`,
    url: "https://dash.cloudflare.com/",
    notes: `Hosts the public site. This is where the DNS for scottishhillrunners.uk points.

* The main Cloudflare worker ("site-builder") is linked to the
  https://github.com/Scottish-Hill-Runners/site-builder repository,
  so any code change automatically triggers a rebuild.
* Changing the https://github.com/Scottish-Hill-Runners/contents repository also triggers a rebuild,
  in this case via a GitHub workflow.
  To do this, contents needs a Deploy Hook from Cloudflare, stored as \`CLOUDFLARE_DEPLOY_HOOK_URL\`
  in the contents repository's Actions secrets.
* Cloudflare also has a small "shr-os-tiles" worker that secures the API keys for OS Maps and MapTiler
  (and applies a rate limiter to prevent abuse).
  The Cloudflare "site-builder" needs environment variables
  \`OS_TILE_PROXY_URL\` and \`MAPTILER_TILE_PROXY_URL\`
  set to the URL for this worker (both currently use the same URL).
* We use a D1 database for recording who has access to the various services.`,
  },
  {
    id: "github",
    name: "GitHub",
    purpose: "Site builder, contents repository and admin sign-in.",
    url: "https://github.com/Scottish-Hill-Runners",
    notes: `This is the heart of the SHR codebase and content management.
It contains three primary source repositories:
  
* https://github.com/Scottish-Hill-Runners/site-builder the code that powers the public site;
* https://github.com/Scottish-Hill-Runners/contents this is where the site contents lives;
* https://github.com/Scottish-Hill-Runners/admin2 this site. Manages updates to the contents,
  and can trigger rebuilds of the public site.

GitHub is also used for authentication for the admin2 site. 
`,
  },
  {
    id: "vercel",
    name: "Vercel",
    purpose: `Admin2 hosting.`,
    url: "https://vercel.com/dashboard",
    notes: `This is the main administrative interface for SHR, hosted on Vercel.
This is where the DNS for admin.scottishhillrunners.uk points

Provides a unified interface for all content updates:

* Processing email updates from Resend.
* Managing pictures and documents on Cloudinary
* Refreshing the Facebook feed.

Admin2 uses two Vercel storage databases:

* Global Config Store, for tracking the status of email updates;
* Blob Store, for caching Cloudinary indexes.

Administrators must have an account on GitHub and be included in the \`ADMIN_GITHUB_LOGINS\` list.
`,
  },
  {
    id: "fasthosts",
    name: "Fasthosts",
    purpose: "Domain registration and SHR email management.",
    url: "https://www.fasthosts.co.uk/",
    notes: `The scottishhillrunners.uk domain is managed here.
Also hosts SHR email accounts.`,
  },
  {
    id: "os-maps",
    name: "OS Maps",
    purpose: "Ordnance Survey map tiles on the public site.",
    url: "https://osdatahub.os.uk/",
    notes: `Provides Ordnance Survey map tiles for the public site.
  Access requires a valid OS Maps API key. The key has no expiry, but if it ever gets compromised
  regenerate and update the Cloudinary worker using e.g.

  \`npx wrangler@4 secret put OS_MAPS_API_KEY --config workers/os-tiles/wrangler.jsonc\`,
`,
  },
  {
    id: "maptiler",
    name: "MapTiler",
    purpose: "Terrain data for route maps.",
    url: "https://cloud.maptiler.com/account/keys/",
    notes: `Provides terrain data for route maps on the public site.
Access requires a valid MapTiler API key. The key has no expiry, but if it ever gets compromised
regenerate and update the Cloudinary worker using e.g.

  \`npx wrangler@4 secret put MAPTILER_API_KEY --config workers/os-tiles/wrangler.jsonc\``,
  },
  {
    id: "facebook",
    name: "Facebook",
    purpose: "Facebook posts.",
    url: "https://developers.facebook.com/apps/",
    notes: `The admin2 site can mirror posts on the public site. This requires the following
environment variables:

* \`FACEBOOK_APP_ID\`
* \`FACEBOOK_PAGE_ID\`
* \`FACEBOOK_PAGE_ACCESS_TOKEN\`
* \`FACEBOOK_APP_SECRET\`.

The \`FACEBOOK_PAGE_ACCESS_TOKEN\` may need periodic refreshing.
The \`FACEBOOK_APP_SECRET\` would only need updating if it ever got exposed.`,
  },
  {
    id: "resend",
    name: "Resend",
    purpose: "Incoming content-update email.",
    url: "https://resend.com/",
    notes: `Resend stores update emails for 30 days. The admin2 site reads these,
keeping track of which emails have been processed using a Vercel Blob store.
  
Resend provides an email domain, and the public site picks this up from the
\`NEXT_PUBLIC_CORRECTIONS_EMAIL_DOMAIN\` environment variable.
    
The admin2 site needs \`RESEND_API_KEY\` set as an environment variable,
in order to read incoming emails.`,
  },
  {
    id: "cloudinary",
    name: "Cloudinary",
    purpose: "Media storage and delivery.",
    url: "https://console.cloudinary.com/",
    notes: `Stores and delivers media for the public site.
Read access is public; the public site just needs \`CLOUDINARY_CLOUD_NAME\`.

Admin2 needs an API key with write access (\`CLOUDINARY_WEBHOOK_SECRET\`)
to be set as an environment variable, in order to upload new assets.`,
  },
] as const;

export function getService(id: string) {
  return services.find((service) => service.id === id);
}
