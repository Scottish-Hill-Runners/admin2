export const services = [
  {
    id: "cloudflare",
    name: "Cloudflare",
    purpose: "Public site hosting, deployment and map tile Worker.",
    url: "https://dash.cloudflare.com/",
    steps: [
      "Confirm the account, public-site project, production branch and whether it uses Pages or Workers Builds.",
      "For a deploy hook, create a replacement for the production branch and update CLOUDFLARE_DEPLOY_HOOK_URL in the contents repository's Actions secrets.",
      "Run the contents rebuild workflow and check both the workflow and the resulting Cloudflare deployment before retiring the old hook.",
      "Build secrets and Worker runtime secrets are separate; identify all consumers and environments before changing either.",
    ],
  },
  {
    id: "github",
    name: "GitHub",
    purpose: "Source repositories, content publishing and admin2 sign-in.",
    url: "https://github.com/Scottish-Hill-Runners",
    steps: [
      "Identify the owner and every consumer of the build credential used to read the private contents repository.",
      "Create a replacement with access limited to the contents repository and Contents read-only, subject to organisation approval.",
      "Update the relevant build secrets, run a fresh build, and confirm the content and live site before revoking the old credential.",
    ],
  },
  {
    id: "vercel",
    name: "Vercel",
    purpose: "Admin2 hosting, environment variables and its Vercel data stores.",
    url: "https://vercel.com/dashboard",
    steps: [
      "Identify the correct admin2 project, environment and all consumers before changing a setting.",
      "Update the relevant secret in Vercel, redeploy with the updated environment, and verify the affected admin2 feature.",
      "Changes to AUTH_SECRET can sign everyone out; arrange a second administrator and test sign-in before proceeding.",
    ],
  },
  {
    id: "fasthosts",
    name: "Fasthosts",
    purpose: "Domain registration and SHR email management.",
    url: "https://www.fasthosts.co.uk/",
    steps: [
      "Confirm the account, mailbox, authorised users and connected devices before changing a password.",
      "Use the appropriate control-panel or mailbox procedure; update authorised users and devices through an approved secure method.",
      "Test sending and receiving email and verify a second administrator can access the control panel.",
    ],
  },
  {
    id: "os-maps",
    name: "OS Maps",
    purpose: "Ordnance Survey map tiles on the public site.",
    url: "https://osdatahub.os.uk/",
    steps: [
      "Identify the API project, all consumers and the deployed map proxy before rotating the key.",
      "OS key regeneration immediately invalidates the previous key and changes the project secret; coordinate the change and possible downtime.",
      "Update the OS_MAPS_API_KEY Worker runtime secret, then test calendar and route maps. Never put the project secret in a public build variable.",
    ],
  },
  {
    id: "maptiler",
    name: "MapTiler",
    purpose: "Terrain data for route and GPX maps.",
    url: "https://cloud.maptiler.com/account/keys/",
    steps: [
      "Confirm the map proxy is deployed and identify all environments and consumers of the existing key.",
      "Create a replacement key with restrictions compatible with the Worker, and update the MAPTILER_API_KEY Worker runtime secret.",
      "Test route and GPX terrain, remove any old public build key, and revoke the old key only after all consumers are verified.",
    ],
  },
  {
    id: "meta",
    name: "Facebook / Meta",
    purpose: "Facebook Page and the public site's Facebook feed.",
    url: "https://developers.facebook.com/apps/",
    steps: [
      "Confirm access to both the SHR Page and the correct Meta app; their permissions are separate.",
      "With a technical administrator, obtain and privately verify the correct Page access token and its permissions.",
      "Update FACEBOOK_PAGE_ACCESS_TOKEN in Vercel, redeploy admin2, refresh the feed and check the public site.",
    ],
  },
  {
    id: "resend",
    name: "Resend",
    purpose: "Incoming content-update email for admin2.",
    url: "https://resend.com/",
    steps: [
      "Create a replacement key with the permissions required to read incoming email; a sending-only key is insufficient.",
      "Update RESEND_API_KEY in the affected admin2 environments, redeploy and verify the inbox with an authorised test.",
      "Once all consumers work, revoke the old key and test again.",
    ],
  },
  {
    id: "cloudinary",
    name: "Cloudinary",
    purpose: "Media storage and delivery.",
    url: "https://console.cloudinary.com/",
    steps: [
      "Identify the existing key, secret, webhook and all consumers before making a change.",
      "Create replacement API credentials, update CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET together, and redeploy admin2.",
      "Check existing images and an authorised media operation before disabling the old credentials.",
    ],
  },
] as const;

export function getService(id: string) {
  return services.find((service) => service.id === id);
}
