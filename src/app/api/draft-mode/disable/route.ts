import { cookies, draftMode } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { CLEARED_STAMP } from "../../../../sanity/draft";

/** Leaves the preview: clears the draft cookie and its stamp and goes back to the home page. */
export async function GET(request: NextRequest): Promise<Response> {
  (await draftMode()).disable();
  (await cookies()).set(CLEARED_STAMP);
  return NextResponse.redirect(new URL("/", request.url));
}
