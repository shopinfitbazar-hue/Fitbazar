import {
  createMobileGoogleAuthCode,
  exchangeGoogleAuthorizationCode,
  findOrCreateGoogleMobileUser,
  mobileGoogleCallbackUrl,
  redirectToMobileGoogle,
} from "@/lib/mobile-google-auth";
import { MobileAuthError } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") || "";
  const googleError = url.searchParams.get("error");

  try {
    if (googleError) return redirectToMobileGoogle({ error: googleError, ...(state ? { state } : {}) });
    if (!code) return redirectToMobileGoogle({ error: "Google did not return an authorization code.", ...(state ? { state } : {}) });

    const google = await exchangeGoogleAuthorizationCode({
      code,
      redirectUri: mobileGoogleCallbackUrl(request),
    });
    const user = await findOrCreateGoogleMobileUser(google);
    const mobileCode = await createMobileGoogleAuthCode(user.id);

    return redirectToMobileGoogle({ code: mobileCode, ...(state ? { state } : {}) });
  } catch (error) {
    const message = error instanceof MobileAuthError ? error.message : "Unable to complete Google sign-in.";
    if (!(error instanceof MobileAuthError)) console.error("Mobile direct Google OAuth failed:", error);
    return redirectToMobileGoogle({ error: message, ...(state ? { state } : {}) });
  }
}
