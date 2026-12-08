import { WELCOME_NICKNAME_COOKIE } from "@/app/lib/constants";
import { setSession } from "@/tests/__helpers__/signin";
import {
  test,
  expect,
  http,
  HttpResponse,
  passthrough,
} from "@/tests/e2e/fixtures.msw";
import type { Page } from "@playwright/test";

const apiUrl = process.env.API_URL;

// setSession が開いたページの、表示後の Server Action（flash の取得）が、足した目印に届いても、
// proxy はドキュメント遷移以外では消費しない。ページの破棄や networkidle の待機で避けない
const addWelcomeNicknameMarker = async (page: Page) => {
  await page.context().addCookies([
    {
      name: WELCOME_NICKNAME_COOKIE,
      value: "1",
      domain: "localhost",
      path: "/",
    },
  ]);
};

const profileUrlAfterRedirect =
  "/setup/nickname?callbackUrl=%2Fuser%2Fprofile%3Ftab%3D1";

// /setup/nickname
test.describe("/setup/nickname", () => {
  // サインイン前
  test.describe("before signin", () => {
    // サインインせずにニックネーム設定ページへアクセスできず、サインインページへリダイレクトされる
    test("should not allow me to visit welcome nickname page without signing in and redirect to signin", async ({
      page,
    }) => {
      // 固定: 未ログインを /signin へ送る proxy の既存動作に依存する
      await page.goto("/setup/nickname");
      await expect(page).toHaveURL("/signin");
      const flash = page.getByTestId("flash-message");
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("サインインしてください");
    });
  });

  // サインイン後
  test.describe("after signin", () => {
    test.use({
      mswHandlers: [
        [
          http.get(`${apiUrl}/api/v1/user/profile`, () => {
            return HttpResponse.json({
              data: {
                id: "1",
                type: "my_profile",
                attributes: {
                  email: "user_1@example.com",
                  nickname: "test nickname",
                  show_answer_count: false,
                  created_at: "2026-01-01T00:00:00.000+09:00",
                  sangaku_count: 0,
                  dedicated_sangaku_count: 0,
                  saved_sangaku_count: 0,
                  answer_count: 0,
                },
              },
            });
          }),
          http.patch(`${apiUrl}/api/v1/user/profile`, () => {
            return HttpResponse.json({
              data: {
                id: "1",
                type: "user",
                attributes: {
                  provider: "google",
                  uid: "dummy_token",
                  name: "test user",
                  email: "user_1@example.com",
                  nickname: "changed_name",
                },
              },
            });
          }),
          http.get(
            `${apiUrl}/api/v1/user/code_sangakus/generate_source_usage`,
            () => {
              return HttpResponse.json({
                used: 0,
                limit: 5,
                remaining: 5,
                reset_at: "2026-01-02T00:00:00.000+09:00",
              });
            },
          ),
          http.all("*", () => {
            return passthrough();
          }),
        ],
        { scope: "test" },
      ],
    });

    // 目印があるとき、ニックネーム設定ページへ誘導され、保存すると元のページへ戻り flash が見える
    test("should allow me to set nickname on welcome page and return to the original page", async ({
      page,
    }) => {
      await setSession(page);
      await addWelcomeNicknameMarker(page);
      await page.goto("/user/profile?tab=1");

      await expect(page).toHaveURL(profileUrlAfterRedirect);
      await expect(
        page.getByRole("heading", { name: "ニックネームを設定しましょう" }),
      ).toBeVisible({ timeout: 10_000 });
      const input = page.getByRole("textbox", { name: "ニックネーム" });
      await expect(input).toHaveValue("test_nickname");

      await input.fill("changed_name");
      await page.getByRole("button", { name: "保存" }).click();

      await expect(page).toHaveURL("/user/profile?tab=1");
      const flash = page.getByTestId("flash-message");
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("ニックネームを設定しました");
    });

    // 保存すると、get-session の nickname が更新される
    test("should allow me to see updated nickname in get-session after saving", async ({
      page,
    }) => {
      await setSession(page);
      await addWelcomeNicknameMarker(page);
      await page.goto("/user/profile?tab=1");

      const input = page.getByRole("textbox", { name: "ニックネーム" });
      await input.fill("changed_name");
      await page.getByRole("button", { name: "保存" }).click();
      await expect(page).toHaveURL("/user/profile?tab=1");

      const response = await page.request.get("/api/auth/get-session");
      const body = (await response.json()) as { user: { nickname: string } };
      expect(body.user.nickname).toBe("changed_name");
    });

    // 設定ページに着いたあと、保存せずに別のページへ移っても、設定ページへ戻されない
    test("should not allow me to be redirected again to welcome page when visiting another page without saving", async ({
      page,
    }) => {
      await setSession(page);
      await addWelcomeNicknameMarker(page);
      await page.goto("/user/profile?tab=1");
      await expect(
        page.getByRole("heading", { name: "ニックネームを設定しましょう" }),
      ).toBeVisible({ timeout: 10_000 });

      await page.goto("/user/profile");

      await expect(page).toHaveURL(/\/user\/profile$/);
    });

    // 保存したあとに別のページを開いても、設定ページへ戻されない
    test("should not allow me to be redirected again to welcome page after saving", async ({
      page,
    }) => {
      await setSession(page);
      await addWelcomeNicknameMarker(page);
      await page.goto("/user/profile?tab=1");
      await page
        .getByRole("textbox", { name: "ニックネーム" })
        .fill("changed_name");
      await page.getByRole("button", { name: "保存" }).click();
      await expect(page).toHaveURL("/user/profile?tab=1");

      await page.goto("/user/profile");

      await expect(page).toHaveURL(/\/user\/profile$/);
    });

    // 目印がないとき、ニックネーム設定ページへ誘導されない
    test("should not allow me to be redirected to welcome page without the marker cookie", async ({
      page,
    }) => {
      // 固定: 目印 cookie がない要求を、proxy が素通しする通常動作に依存する
      await setSession(page);
      await page.goto("/user/profile");

      await expect(page).toHaveURL(/\/user\/profile$/);
    });

    // API が 400 を返したとき、入力欄の下にエラーと flash が見え、設定ページにとどまる
    test("should allow me to see validation error and stay on welcome page when API returns 400", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.patch(`${apiUrl}/api/v1/user/profile`, () => {
          return HttpResponse.json(
            {
              message: "Bad Request",
              errors: [["nickname", ["は不正な値です"]]],
            },
            { status: 400 },
          );
        }),
      );

      await setSession(page);
      await addWelcomeNicknameMarker(page);
      await page.goto("/user/profile?tab=1");
      await page
        .getByRole("textbox", { name: "ニックネーム" })
        .fill("invalid_value");
      await page.getByRole("button", { name: "保存" }).click();

      const error = page.getByTestId("nicknameError");
      await expect(error).toBeVisible({ timeout: 10_000 });
      await expect(error).toHaveText("は不正な値です");
      const flash = page.getByTestId("flash-message");
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("入力に誤りがあります");
      await expect(page).toHaveURL(/\/setup\/nickname/);
    });

    // callbackUrl が外部 URL のとき、保存すると外部へ移らず / へ移る
    test("should not allow me to be redirected to an external callbackUrl after saving", async ({
      page,
    }) => {
      await setSession(page);
      await page.goto("/setup/nickname?callbackUrl=https%3A%2F%2Fevil.example%2F");
      await page
        .getByRole("textbox", { name: "ニックネーム" })
        .fill("changed_name");
      await page.getByRole("button", { name: "保存" }).click();

      await expect(page).toHaveURL("/");
    });
  });
});
