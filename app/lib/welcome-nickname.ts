import "server-only";
import { cookies } from "next/headers";
import { WELCOME_NICKNAME_COOKIE } from "@/app/lib/constants";

// secure を APP_ENV で決める理由は set-flash.ts と同じ
export async function setWelcomeNicknameMarker() {
  const cookieStore = await cookies();
  cookieStore.set(WELCOME_NICKNAME_COOKIE, "1", {
    path: "/",
    maxAge: 60,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.APP_ENV !== "test",
  });
}
