import { createHash, randomBytes } from "node:crypto";
import { getQuery, sendRedirect } from "h3";
import { safeReturnPath } from "../../../../app/lib/product-domains";
import { authorizeUrl } from "../../../../app/lib/sso";
import { noStore, requireSsoClient, setFlow } from "../../../utils/sso";

// Starts the authorization code flow on this application: remembers state and the PKCE verifier in
// a host-only cookie, then sends the browser to the central sign-in host.
export default defineEventHandler(async (event) => {
  const { authOrigin, clientOrigin } = requireSsoClient(event);
  const query = getQuery(event);
  const flow = {
    state: randomBytes(24).toString("base64url"),
    verifier: randomBytes(48).toString("base64url"),
    nonce: randomBytes(24).toString("base64url"),
    returnPath: safeReturnPath(query.redirect, "/"),
    silent: query.silent === "1",
  };
  const challenge = createHash("sha256").update(flow.verifier).digest("base64url");
  setFlow(event, flow);
  noStore(event);
  return await sendRedirect(event, authorizeUrl(authOrigin, clientOrigin, flow, challenge), 302);
});
