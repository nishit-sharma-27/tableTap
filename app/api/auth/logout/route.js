import { expiredSessionCookie } from "../../../../lib/auth";

export async function POST() {
  return Response.json({ loggedOut: true }, { headers: { "Set-Cookie": expiredSessionCookie() } });
}
