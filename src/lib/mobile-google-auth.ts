import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createOpaqueToken, hashOpaqueToken } from "@/lib/tokens";
import { MobileAuthError } from "@/lib/mobile-auth";

const CODE_TTL_MS = 5 * 60 * 1000;

type GoogleTokenPayload = {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
};

type VerifiedGoogleProfile = Required<Pick<GoogleTokenPayload, "sub" | "email">> & GoogleTokenPayload;

function configuredGoogleAudiences() {
  return [process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_ANDROID_CLIENT_ID, process.env.GOOGLE_IOS_CLIENT_ID]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value && !value.startsWith("your-") && !value.startsWith("your_")));
}

function hasConfiguredValue(value?: string) {
  return Boolean(value && !value.startsWith("your-") && !value.startsWith("your_") && value !== "placeholder");
}

export function assertMobileGoogleOAuthConfigured() {
  if (!hasConfiguredValue(process.env.GOOGLE_CLIENT_ID) || !hasConfiguredValue(process.env.GOOGLE_CLIENT_SECRET)) {
    throw new MobileAuthError("Google sign-in is not configured yet.", 503);
  }
}

export function mobileGoogleCallbackUrl(request: Request) {
  const url = new URL(request.url);
  return `${url.origin}/api/mobile/v1/auth/google/oauth-callback`;
}

export function redirectToMobileGoogle(params: Record<string, string>) {
  const url = new URL("fitbazar://auth/google");
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  return new Response(null, { status: 302, headers: { Location: url.toString(), "Cache-Control": "no-store" } });
}

export async function verifyGoogleIdToken(idToken: string) {
  const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new MobileAuthError("Google sign-in could not be verified.", 401);

  const payload = (await response.json()) as GoogleTokenPayload;
  const audiences = configuredGoogleAudiences();
  if (!payload.aud || !audiences.includes(payload.aud)) {
    throw new MobileAuthError("Google sign-in is not configured for this app.", 401);
  }
  if (!payload.sub || !payload.email || ![true, "true"].includes(payload.email_verified as true | "true")) {
    throw new MobileAuthError("Google account email is not verified.", 401);
  }
  return payload as VerifiedGoogleProfile;
}

export async function exchangeGoogleAuthorizationCode(input: { code: string; redirectUri: string }) {
  assertMobileGoogleOAuthConfigured();

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: input.code,
      client_id: process.env.GOOGLE_CLIENT_ID as string,
      client_secret: process.env.GOOGLE_CLIENT_SECRET as string,
      redirect_uri: input.redirectUri,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  const payload = (await response.json().catch(() => ({}))) as { id_token?: string; error_description?: string; error?: string };
  if (!response.ok || !payload.id_token) {
    throw new MobileAuthError(payload.error_description || payload.error || "Google sign-in could not be completed.", 401);
  }

  return verifyGoogleIdToken(payload.id_token);
}

export async function findOrCreateGoogleMobileUser(google: VerifiedGoogleProfile, idToken?: string) {
  const email = google.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role !== Role.CUSTOMER && existing.role !== Role.VENDOR) {
    throw new MobileAuthError("This account cannot sign in to the FitBazar shopping app.", 403);
  }
  if (existing?.isBanned) throw new MobileAuthError("Your account has been suspended.", 403);

  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          emailVerified: existing.emailVerified || new Date(),
          name: existing.name || google.name || null,
          image: existing.image || google.picture || null,
        },
      })
    : await prisma.user.create({
        data: {
          email,
          name: google.name || email.split("@")[0],
          image: google.picture || null,
          emailVerified: new Date(),
          role: Role.CUSTOMER,
        },
      });

  await prisma.account.upsert({
    where: { provider_providerAccountId: { provider: "google", providerAccountId: google.sub } },
    update: { userId: user.id, ...(idToken ? { id_token: idToken } : {}) },
    create: {
      userId: user.id,
      type: "oauth",
      provider: "google",
      providerAccountId: google.sub,
      ...(idToken ? { id_token: idToken } : {}),
    },
  });

  return user;
}

export async function createMobileGoogleAuthCode(userId: string) {
  const code = createOpaqueToken();
  await prisma.$transaction([
    prisma.mobileAuthCode.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    prisma.mobileAuthCode.create({
      data: {
        userId,
        tokenHash: hashOpaqueToken(code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
    }),
  ]);
  return code;
}
