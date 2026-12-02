import { auth } from "@/auth";

export default auth((req) => {
  const isAuthenticated = !!req.auth;
  const isAuthPage = req.nextUrl.pathname.startsWith("/auth/");
  const isApiAuth = req.nextUrl.pathname.startsWith("/api/auth/");
  const isPublic = req.nextUrl.pathname === "/" || req.nextUrl.pathname.startsWith("/api/ai/chat");

  if (isPublic || isApiAuth) {
    return;
  }

  if (!isAuthenticated && !isAuthPage) {
    const url = new URL("/auth/signin", req.nextUrl.origin);
    url.searchParams.set("callbackUrl", req.nextUrl.pathname);
    return Response.redirect(url);
  }

  if (isAuthenticated && isAuthPage) {
    return Response.redirect(new URL("/playground", req.nextUrl.origin));
  }

  return;
});

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)"],
};