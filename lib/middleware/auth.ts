import { NextRequest, NextResponse } from "next/server";

export interface AuthUser {
  username: string;
}

/**
 * Simplified authentication middleware helper for Route Handlers.
 * In a real application, this would decode a JWT or check a session cookie.
 * Here, we use custom headers to simulate a mock session.
 *
 * Headers expected for mock session:
 * - x-user-username: "admin" | "meter"
 */
export async function requireAuth(
  request: NextRequest
): Promise<{ user: AuthUser | null; errorResponse: NextResponse | null }> {
  // Read from simplified mock session headers
  const username = request.headers.get("x-user-username");

  if (!username) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { success: false, error: "Unauthorized. Missing authentication headers." },
        { status: 401 }
      ),
    };
  }

  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  // Authorization Logic
  if (username === "admin") {
    // Admin is VIEW-ONLY for EVERYTHING
    if (method !== "GET") {
      return {
        user: null,
        errorResponse: NextResponse.json(
          { success: false, error: "Forbidden. Admin user is view-only." },
          { status: 403 }
        ),
      };
    }
    return { user: { username }, errorResponse: null };
  } else if (username === "meter") {
    // Allow meter user full access to meter and dropdown routes ONLY
    const allowedRoutes = ["/api/meter", "/api/status", "/api/model", "/api/disco", "/api/batch"];
    const isAllowedRoute = allowedRoutes.some((r) => path.startsWith(r));

    if (isAllowedRoute) {
      return { user: { username }, errorResponse: null };
    }
    
    return {
      user: null,
      errorResponse: NextResponse.json(
        { success: false, error: "Forbidden. Meter user access denied for this module." },
        { status: 403 }
      ),
    };
  } else if (username === "ont") {
    // Allow ont user full access to ont routes ONLY
    const allowedRoutes = ["/api/ont"];
    const isAllowedRoute = allowedRoutes.some((r) => path.startsWith(r));

    if (isAllowedRoute) {
      return { user: { username }, errorResponse: null };
    }

    return {
      user: null,
      errorResponse: NextResponse.json(
        { success: false, error: "Forbidden. ONT user access denied for this module." },
        { status: 403 }
      ),
    };
  }

  // Any other user is blocked
  return {
    user: null,
    errorResponse: NextResponse.json(
      { success: false, error: "Forbidden. Unknown user." },
      { status: 403 }
    ),
  };
}
