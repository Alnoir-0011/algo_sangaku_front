import { describe, test, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { WELCOME_NICKNAME_COOKIE } from "@/app/lib/constants";
import { welcomeNicknamePath } from "@/routes";

const { getSessionApiMock, setFlashMock, runGuardMock } = vi.hoisted(() => ({
  getSessionApiMock: vi.fn(),
  setFlashMock: vi.fn(),
  runGuardMock: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: { api: { getSession: getSessionApiMock } } }));
vi.mock("@/app/lib/set-flash", () => ({ setFlash: setFlashMock }));
vi.mock("@/app/lib/guard", () => ({
  runGuard: runGuardMock,
  resolveGuardMode: vi.fn().mockReturnValue("off"),
  getDefaultLimiter: vi.fn(),
}));

import proxy from "@/proxy";

const ORIGIN = "http://localhost:4020";

// 既定は、ブラウザのドキュメント遷移（アドレスバー・リンクのクリック・リダイレクトの追従）と同じ。
// Server Action の POST、RSC の取得、next/link のプリフェッチは、sec-fetch-mode が cors になる
const run = (
  path: string,
  options: {
    cookie?: string;
    method?: string;
    fetchMode?: "navigate" | "cors";
    headers?: Record<string, string>;
  } = {},
) =>
  proxy(
    new NextRequest(`${ORIGIN}${path}`, {
      method: options.method,
      headers: {
        "sec-fetch-mode": options.fetchMode ?? "navigate",
        ...(options.cookie ? { cookie: options.cookie } : {}),
        ...options.headers,
      },
    }),
  );

const signedInAs = (email: string, role: "general" | "admin" = "general") => {
  getSessionApiMock.mockResolvedValue({
    session: { railsAccessToken: "token" },
    user: { email, nickname: "nick", role },
  });
};

const redirectedTo = (response: Response | undefined) =>
  response?.status === 307 ? new URL(response.headers.get("location")!).pathname : null;

const callbackUrlOf = (response: Response | undefined) =>
  response?.status === 307
    ? new URL(response.headers.get("location")!).searchParams.get("callbackUrl")
    : null;

// 目印 cookie の Set-Cookie だけを取り出して判定する。ほかの cookie の削除が混ざっても、
// 目印の属性と取り違えない
const deletionOf = (response: Response | undefined) => {
  const marker = (response?.headers.getSetCookie() ?? []).find((setCookie) =>
    setCookie.startsWith(`${WELCOME_NICKNAME_COOKIE}=`),
  );
  return {
    deletesMarker: marker !== undefined,
    expiresMarker:
      marker !== undefined &&
      /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(marker),
  };
};

// proxy（プロキシ）
describe("proxy", () => {
  beforeEach(() => {
    getSessionApiMock.mockReset().mockResolvedValue(null);
    setFlashMock.mockReset();
    runGuardMock.mockReset().mockResolvedValue({ action: "allow" });
  });

  // サインアウト状態のとき
  describe("when I am signed out", () => {
    // サインインが必要なページを開けない
    test("should not allow me to open a page that needs sign-in", async () => {
      expect(redirectedTo(await run("/user/profile"))).toBe("/signin");
    });

    // サインインページへ遷移したとき、サインインを促す通知が見える
    test("should allow me to see the sign-in notice when I am sent to the sign-in page", async () => {
      await run("/user/profile");

      expect(setFlashMock).toHaveBeenCalledWith({
        type: "warning",
        message: "サインインしてください",
      });
    });

    // 公開ページを開ける
    test("should allow me to open a public page", async () => {
      expect(await run("/shrines")).toBeUndefined();
    });

    // サインインページを開ける
    test("should allow me to open the sign-in page", async () => {
      expect(await run("/signin")).toBeUndefined();
    });

    // 管理画面を開けない
    test("should not allow me to open the admin page", async () => {
      expect(redirectedTo(await run("/admin"))).toBe("/signin");
    });

    // リダイレクトされずに認証 API にリクエストできる
    test("should allow me to request the auth API without being redirected", async () => {
      expect(await run("/api/auth/get-session")).toBeUndefined();
      expect(setFlashMock).not.toHaveBeenCalled();
    });

    // サインインせずに、認証 API のパスで始まるだけのルートを開けない
    test("should not allow me to open a route that only starts with the path of the auth API without signing in", async () => {
      expect(redirectedTo(await run("/api/authors"))).toBe("/signin");
    });
  });

  // レート制限に自分が誰かが伝わるとき
  describe("when the rate limit is told who I am", () => {
    const emailPassedToGuard = async (path: string) => {
      await run(path);
      return runGuardMock.mock.calls[0][1].email;
    };

    // サインイン中は、レート制限にメールアドレスが使われる
    test("should allow my email to be used for the rate limit when I am signed in", async () => {
      signedInAs("me@example.com");

      expect(await emailPassedToGuard("/shrines")).toBe("me@example.com");
    });

    // サインアウト中は、レート制限にメールアドレスが使われない
    test("should not allow an email to be used for the rate limit when I am signed out", async () => {
      expect(await emailPassedToGuard("/shrines")).toBeNull();
    });
  });

  // 認証ライブラリのセッションを読み取れないとき
  describe("when the session of the auth library cannot be read", () => {
    beforeEach(() => {
      getSessionApiMock.mockRejectedValue(new Error("boom"));
      vi.spyOn(console, "error").mockImplementation(() => {});
    });

    // 公開ページを開ける
    test("should allow me to open a public page", async () => {
      expect(await run("/shrines")).toBeUndefined();
    });

    // サインインページを開ける
    test("should allow me to open the sign-in page", async () => {
      expect(await run("/signin")).toBeUndefined();
    });

    // サインインが必要なページを開けない
    test("should not allow me to open a page that needs sign-in", async () => {
      expect(redirectedTo(await run("/user/profile"))).toBe("/signin");
    });

    // レート制限を省略できない
    test("should not allow the rate limit to be skipped", async () => {
      await run("/shrines");

      expect(runGuardMock).toHaveBeenCalledTimes(1);
      expect(runGuardMock.mock.calls[0][1].email).toBeNull();
    });
  });

  // サインイン状態のとき
  describe("when I am signed in", () => {
    // サインインが必要なページを開ける
    test("should allow me to open a page that needs sign-in", async () => {
      signedInAs("me@example.com");

      expect(await run("/user/profile")).toBeUndefined();
    });

    // サインインページを開けない
    test("should not allow me to open the sign-in page", async () => {
      signedInAs("me@example.com");

      expect(redirectedTo(await run("/signin"))).toBe("/");
    });

    // 一般ユーザーは管理画面を開けない
    test("should not allow a general user to open the admin page", async () => {
      signedInAs("me@example.com", "general");

      expect(redirectedTo(await run("/admin"))).toBe("/");
    });

    // 管理者は管理画面を開ける
    test("should allow an admin to open the admin page", async () => {
      signedInAs("me@example.com", "admin");

      expect(await run("/admin")).toBeUndefined();
    });
  });

  // サインイン状態で、ニックネーム設定の目印 cookie があるとき
  describe("when I am signed in and have the cookie that marks the nickname setup", () => {
    const cookie = `${WELCOME_NICKNAME_COOKIE}=1`;

    beforeEach(() => {
      signedInAs("me@example.com");
    });

    // 一般ページを開こうとすると、元のパスとクエリを callbackUrl に載せて、ニックネーム設定ページへ送られる
    test("should allow me to be sent to the nickname setup page with the original path and query as the callback URL when I try to open a general page", async () => {
      const response = await run("/user/profile?tab=1", { cookie });

      expect(redirectedTo(response)).toBe("/setup/nickname");
      expect(callbackUrlOf(response)).toBe("/user/profile?tab=1");
    });

    // そのとき、目印 cookie が削除される
    test("should allow me to have the cookie that marks the nickname setup deleted when I am sent to the nickname setup page", async () => {
      const response = await run("/user/profile?tab=1", { cookie });

      expect(deletionOf(response)).toEqual({ deletesMarker: true, expiresMarker: true });
    });

    // そのとき、サインインや通知のフラッシュが書かれない
    test("should not allow me to have a flash written when I am sent to the nickname setup page", async () => {
      await run("/user/profile?tab=1", { cookie });

      expect(setFlashMock).not.toHaveBeenCalled();
    });

    // 認証 API を開くとき、ニックネーム設定ページへ送られない
    test("should not allow me to be sent to the nickname setup page when I open the auth API", async () => {
      const response = await run("/api/auth/get-session", { cookie });

      expect(redirectedTo(response)).toBeNull();
    });

    // 認証 API を開くとき、目印 cookie が削除されない
    test("should not allow me to have the cookie that marks the nickname setup deleted when I open the auth API", async () => {
      const response = await run("/api/auth/get-session", { cookie });

      expect(deletionOf(response).deletesMarker).toBe(false);
    });

    // 認証 API のパスで始まるだけのルートを開くとき、ニックネーム設定ページへ送られない
    test("should not allow me to be sent to the nickname setup page when I open a route that only starts with the path of the auth API", async () => {
      const response = await run("/api/authors", { cookie });

      expect(redirectedTo(response)).toBeNull();
    });

    // 認証 API のパスで始まるだけのルートを開くとき、目印 cookie が削除されない
    test("should not allow me to have the cookie that marks the nickname setup deleted when I open a route that only starts with the path of the auth API", async () => {
      const response = await run("/api/authors", { cookie });

      expect(deletionOf(response).deletesMarker).toBe(false);
    });

    // ニックネーム設定ページを開くとき、リダイレクトされずに開ける
    test("should allow me to open the nickname setup page without being redirected", async () => {
      const response = await run(`${welcomeNicknamePath}?callbackUrl=%2Fuser%2Fprofile`, { cookie });

      expect(response).toBeDefined();
      expect(redirectedTo(response)).toBeNull();
    });

    // ニックネーム設定ページを開くとき、目印 cookie が削除される
    test("should allow me to have the cookie that marks the nickname setup deleted when I open the nickname setup page", async () => {
      const response = await run(`${welcomeNicknamePath}?callbackUrl=%2Fuser%2Fprofile`, { cookie });

      expect(response).toBeDefined();
      expect(deletionOf(response)).toEqual({ deletesMarker: true, expiresMarker: true });
    });

    // ドキュメント遷移ではない要求（Server Action の POST、RSC の取得、プリフェッチ）のとき
    describe.each([
      [
        "a Server Action POST",
        { method: "POST", fetchMode: "cors", headers: { "next-action": "action-id" } },
      ],
      ["an RSC fetch or a prefetch", { fetchMode: "cors" }],
    ] as const)("and the request is %s", (_label, options) => {
      // 一般ページへの要求が、ニックネーム設定ページへ送られない
      test("should not allow me to be sent to the nickname setup page", async () => {
        const response = await run("/user/profile?tab=1", { cookie, ...options });

        expect(redirectedTo(response)).toBeNull();
      });

      // 一般ページへの要求で、目印 cookie が削除されない
      test("should not allow me to have the cookie that marks the nickname setup deleted when I open a general page", async () => {
        const response = await run("/user/profile?tab=1", { cookie, ...options });

        expect(deletionOf(response).deletesMarker).toBe(false);
      });

      // ニックネーム設定ページへの要求で、目印 cookie が削除されない
      test("should not allow me to have the cookie that marks the nickname setup deleted when I open the nickname setup page", async () => {
        const response = await run(welcomeNicknamePath, { cookie, ...options });

        expect(deletionOf(response).deletesMarker).toBe(false);
      });
    });

    // サインアウト状態のとき
    describe("and I am signed out", () => {
      beforeEach(() => {
        getSessionApiMock.mockReset().mockResolvedValue(null);
      });

      // サインインが必要なページを開くとき、ニックネーム設定ページではなくサインインページへ送られる
      test("should allow me to be sent to the sign-in page instead of the nickname setup page when I open a page that needs sign-in", async () => {
        // 固定: 誘導の条件に isLoggedIn が含まれていること
        const response = await run("/user/profile", { cookie });

        expect(redirectedTo(response)).toBe("/signin");
      });

      // 公開ページを開くとき、リダイレクトされずに開ける
      test("should allow me to open a public page without being redirected", async () => {
        // 固定: 誘導の条件に isLoggedIn が含まれていること
        const response = await run("/shrines", { cookie });

        expect(redirectedTo(response)).toBeNull();
      });
    });

    // サインインページを開くとき、サインイン済みの扱いより先に、ニックネーム設定ページへ送られる
    test("should allow me to be sent to the nickname setup page before being sent away from the sign-in page", async () => {
      // 固定: 目印 cookie の判定が authRoutes の分岐より前にあること
      const response = await run("/signin", { cookie });

      expect(redirectedTo(response)).toBe("/setup/nickname");
    });

    // 一般ユーザーが管理画面を開くとき、管理者でない扱いより先に、ニックネーム設定ページへ送られる
    test("should allow me to be sent to the nickname setup page as a general user before being sent away from the admin page", async () => {
      // 固定: 目印 cookie の判定が isAdminRoute の分岐より前にあること
      signedInAs("me@example.com", "general");

      const response = await run("/admin", { cookie });

      expect(redirectedTo(response)).toBe("/setup/nickname");
    });
  });

  // セッションにバックエンド用のアクセストークンがないとき
  describe("when my session has no access token for the backend", () => {
    // サインインが必要なページを開けない
    test("should not allow me to open a page that needs sign-in", async () => {
      getSessionApiMock.mockResolvedValue({ user: { email: "me@example.com" } });

      expect(redirectedTo(await run("/user/profile"))).toBe("/signin");
    });

    // ロールが admin でも、管理画面を開けない
    test("should not allow me to open the admin page even if my role says admin", async () => {
      getSessionApiMock.mockResolvedValue({
        session: {},
        user: { email: "me@example.com", nickname: "nick", role: "admin" },
      });

      expect(redirectedTo(await run("/admin"))).toBe("/signin");
    });
  });
});
