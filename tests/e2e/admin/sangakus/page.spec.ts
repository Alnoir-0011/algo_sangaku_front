import { setSession, setAdminSession } from "@/tests/__helpers__/signin";
import { waitForHydration } from "@/tests/__helpers__/hydration";
import {
  test,
  expect,
  http,
  HttpResponse,
  passthrough,
} from "@/tests/e2e/fixtures.msw";

const apiUrl = process.env.API_URL;

const sangakusResponse = {
  data: [
    {
      id: "1",
      type: "sangaku",
      attributes: {
        title: "管理算額テスト",
        difficulty: "easy",
        created_at: "2026-01-01T00:00:00.000+09:00",
        user_name: "test_user",
        shrine_name: "test_shrine",
        description: "テスト説明文",
        source: "print('hello')",
      },
    },
    {
      id: "2",
      type: "sangaku",
      attributes: {
        title: "未奉納の算額",
        difficulty: "normal",
        created_at: "2026-01-02T00:00:00.000+09:00",
        user_name: "another_user",
        shrine_name: null,
        description: "",
        source: "",
      },
    },
  ],
};

// /admin/sangakus
test.describe("/admin/sangakus", () => {
  test.use({
    mswHandlers: [
      [
        http.get(`${apiUrl}/api/v1/admin/sangakus`, () => {
          return new HttpResponse(JSON.stringify(sangakusResponse), {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "current-page": "1",
              "page-items": "20",
              "total-pages": "1",
              "total-count": "2",
            },
          });
        }),
        http.all("*", () => {
          return passthrough();
        }),
      ],
      { scope: "test" },
    ],
  });

  // 一般ユーザー
  test.describe("general user", () => {
    // 一般ユーザーでは /admin/sangakus にアクセスできない
    test("should not allow me to access /admin/sangakus as a general user", async ({
      page,
    }) => {
      await setSession(page);
      await page.goto("/admin/sangakus");
      await expect(page).toHaveURL("/");
      await expect(page.getByRole("heading", { name: "アルゴ算額" })).toBeVisible();
    });
  });

  // 管理者でサインインした後
  test.describe("after admin signin", () => {
    test.beforeEach(async ({ page }) => {
      await setAdminSession(page);
      await page.goto("/admin/sangakus");
    });

    // 管理者として、算額一覧の見出しが見える
    test("should allow me to see the sangakus list heading as admin", async ({ page }) => {
      await expect(
        page.getByRole("heading", { name: "算額管理" }),
      ).toBeVisible();
    });

    // 一覧ページに算額のタイトルが見える
    test("should allow me to see sangaku titles on the list page", async ({ page }) => {
      await expect(page.getByText("管理算額テスト")).toBeVisible();
      await expect(page.getByText("未奉納の算額")).toBeVisible();
    });

    // 算額が奉納済みのとき、神社名が見える
    test("should allow me to see shrine name when sangaku is dedicated", async ({ page }) => {
      await expect(page.getByText("test_shrine")).toBeVisible();
    });

    // 算額が未奉納のとき、未奉納 のラベルが見える
    test("should allow me to see the undedicated label when sangaku is not dedicated", async ({ page }) => {
      await expect(page.getByText("未奉納", { exact: true })).toBeVisible();
    });

    // 各算額の編集リンクが見える
    test("should allow me to see edit link for each sangaku", async ({ page }) => {
      await expect(page.getByRole("link", { name: "編集" }).first()).toBeVisible();
    });

    // 確認したとき、算額を削除できる
    test("should allow me to delete sangaku when confirmed", async ({ page, msw }) => {
      msw.use(
        http.delete(`${apiUrl}/api/v1/admin/sangakus/1`, () => {
          return HttpResponse.json({}, { status: 200 });
        }),
      );
      page.once("dialog", async (dialog) => {
        await dialog.accept();
      });
      await page.getByRole("button", { name: "削除" }).first().click();
      const flash = page.getByTestId('flash-message');
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("算額を削除しました");
    });

    // キャンセルしたとき、算額を削除できない
    test("should not allow me to delete sangaku when cancelled", async ({
      page,
    }) => {
      // ページの表示時にも別の Server Action が走るため、通信が落ち着いてから数え始める
      const deleteButton = page.getByRole("button", { name: "削除" }).first();
      await waitForHydration(deleteButton);
      await page.waitForLoadState("networkidle");
      // Server Action は、next-action ヘッダー付きの POST で呼ばれる
      const serverActionRequests: string[] = [];
      page.on("request", (request) => {
        if (request.method() === "POST" && request.headers()["next-action"]) {
          serverActionRequests.push(request.url());
        }
      });
      let confirmShown = false;
      page.once("dialog", async (dialog) => {
        confirmShown = true;
        await dialog.dismiss();
      });
      await deleteButton.click();
      await expect.poll(() => confirmShown).toBe(true);
      // 「送られないこと」は、キャンセルを無視した場合のリクエストが出きるまで待たないと確認できない
      await page.waitForLoadState("networkidle");

      expect(serverActionRequests).toHaveLength(0);
      await expect(page.getByText("管理算額テスト")).toBeVisible();
    });
  });
});

// /admin/sangakus（API エラー時）
test.describe("/admin/sangakus (API error)", () => {
  test.use({
    mswHandlers: [
      [
        http.get(`${apiUrl}/api/v1/admin/sangakus`, () => {
          return HttpResponse.json({}, { status: 500 });
        }),
        http.all("*", () => passthrough()),
      ],
      { scope: "test" },
    ],
  });

  // API がエラーを返したとき、算額一覧が見えない
  test("should not allow me to see sangaku list when API returns error", async ({ page }) => {
    await setAdminSession(page);
    await page.goto("/admin/sangakus");
    await expect(page.getByRole("heading", { name: "算額管理" })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("データを取得できませんでした")).toBeVisible();
    await expect(page.getByText("管理算額テスト")).not.toBeVisible();
  });
});
