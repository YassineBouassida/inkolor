import { createAuthClient } from "better-auth/react";
import { magicLinkClient } from "better-auth/client/plugins";

// No baseURL: requests go to the site the page was loaded from.
export const authClient = createAuthClient({ plugins: [magicLinkClient()] });
