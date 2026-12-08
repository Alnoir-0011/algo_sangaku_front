import { setSession } from "@/tests/__helpers__/signin";
import { waitForHydration } from "@/tests/__helpers__/hydration";
import {
  test,
  expect,
  http,
  HttpResponse,
  passthrough,
} from "@/tests/e2e/fixtures.msw";

const apiUrl = process.env.API_URL;

// /saved_sangakus ページ
test.describe("/saved_sangakus", () => {
  // サインイン前
  test.describe("before signin", () => {
    // /saved_sangakus を訪問できない
    test("should not allow me to visit /saved_sangakus", async ({ page }) => {
      await page.goto("/saved_sangakus");
      await expect(page).toHaveURL("/signin");
      const flash = page.getByTestId('flash-message');
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("サインインしてください");
    });
  });

  // サインイン後
  test.describe("after signin", () => {
    test.use({
      mswHandlers: [
        [
          http.get(`${apiUrl}/api/v1/user/saved_sangakus`, ({ request }) => {
            const url = new URL(request.url);
            const type = url.searchParams.get("type");
            if (type !== "answered") {
              return HttpResponse.json(
                {
                  data: [
                    {
                      id: "1",
                      type: "sangaku",
                      attributes: {
                        title: "test_title",
                        description: "test_desc",
                        source: "puts 'hi'",
                        difficulty: "normal",
                        inputs: [
                          {
                            id: 1,
                            content: "input",
                          },
                        ],
                        author_name: "another_user",
                        kind: "code",
                      },
                      relationships: {
                        user: {
                          data: {
                            id: "1",
                            type: "user",
                          },
                        },
                        shrine: {
                          data: null,
                        },
                      },
                    },
                  ],
                },
                {
                  status: 200,
                  headers: {
                    "Content-Type": "application/json",
                    "current-page": "1",
                    "page-items": "20",
                    "total-pages": "1",
                    "total-count": "1",
                  },
                },
              );
            } else {
              return HttpResponse.json(
                {
                  data: [
                    {
                      id: "1",
                      type: "sangaku",
                      attributes: {
                        title: "answered",
                        description: "test_desc",
                        source: "puts 'hi'",
                        difficulty: "normal",
                        inputs: [
                          {
                            id: 1,
                            content: "input",
                          },
                        ],
                        author_name: "another_user",
                        kind: "code",
                      },
                      relationships: {
                        user: {
                          data: {
                            id: "1",
                            type: "user",
                          },
                        },
                        shrine: {
                          data: null,
                        },
                      },
                    },
                  ],
                },
                {
                  status: 200,
                  headers: {
                    "Content-Type": "application/json",
                    "current-page": "1",
                    "page-items": "20",
                    "total-pages": "1",
                    "total-count": "1",
                  },
                },
              );
            }
          }),
          // allow all non-mocked routes to pass through
          http.all("*", () => {
            return passthrough();
          }),
        ],
        { scope: "test" }, // or 'worker'
      ],
    });

    // 保存した算額の一覧が見える
    test("should allow me to see saved sangakus list", async ({ page }) => {
      await setSession(page);
      await page.goto("/saved_sangakus");
      await expect(page).toHaveURL("/saved_sangakus");
      const sangakuTitle = page.getByRole("heading", { name: "test_title" });
      await expect(sangakuTitle).toBeVisible({ timeout: 10_000 });
      await expect(
        page.locator("main").getByText("コード記述", { exact: true }),
      ).toBeVisible();
    });

    // 保存した算額の kind が reorder のとき、「並べ替え」の kind バッジが見える
    test("should allow me to see the reorder kind badge when a saved sangaku has kind reorder", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.get(`${apiUrl}/api/v1/user/saved_sangakus`, () => {
          return HttpResponse.json(
            {
              data: [
                {
                  id: "6",
                  type: "sangaku",
                  attributes: {
                    title: "reorder_title",
                    description: "test_desc",
                    difficulty: "normal",
                    inputs: [],
                    author_name: "another_user",
                    kind: "reorder",
                    code_blocks: [
                      { id: 1, content: "block1" },
                      { id: 2, content: "block2" },
                    ],
                  },
                  relationships: {
                    user: { data: { id: "1", type: "user" } },
                    shrine: { data: null },
                  },
                },
              ],
            },
            {
              status: 200,
              headers: {
                "current-page": "1",
                "page-items": "20",
                "total-pages": "1",
                "total-count": "1",
              },
            },
          );
        }),
      );

      await setSession(page);
      await page.goto("/saved_sangakus");
      const main = page.locator("main");
      await expect(
        main.getByRole("heading", { name: "reorder_title" }),
      ).toBeVisible({ timeout: 10_000 });
      await expect(main.getByText("並べ替え", { exact: true })).toBeVisible();
    });

    // 解答済みの算額の一覧が見える
    test("should allow me to see answered sangakus list", async ({ page }) => {
      await setSession(page);
      await page.goto("/saved_sangakus?tab=answered");
      await expect(page).toHaveURL("/saved_sangakus?tab=answered");
      const sangakuTitle = page.getByRole("heading", { name: "answered" });
      await expect(sangakuTitle).toBeVisible({ timeout: 10_000 });
    });

    // easy の難易度ラベルが見える
    test("should allow me to see easy difficulty label", async ({ page, msw }) => {
      msw.use(
        http.get(`${apiUrl}/api/v1/user/saved_sangakus`, () => {
          return new HttpResponse(
            JSON.stringify({
              data: [
                {
                  id: "4",
                  type: "sangaku",
                  attributes: {
                    title: "簡単な算額",
                    description: "test",
                    source: "",
                    difficulty: "easy",
                    inputs: [],
                    author_name: "user",
                  },
                  relationships: {
                    user: { data: { id: "1", type: "user" } },
                    shrine: { data: null },
                  },
                },
              ],
            }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "current-page": "1",
                "page-items": "20",
                "total-pages": "1",
                "total-count": "1",
              },
            },
          );
        }),
      );

      await setSession(page);
      await page.goto("/saved_sangakus");

      const main = page.locator("main");
      await expect(main.getByText("簡単", { exact: true }).first()).toBeVisible({
        timeout: 10_000,
      });
    });

    // difficult と very_difficult の難易度ラベルが見える
    test("should allow me to see difficult and very_difficult difficulty labels", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.get(`${apiUrl}/api/v1/user/saved_sangakus`, () => {
          return new HttpResponse(
            JSON.stringify({
              data: [
                {
                  id: "2",
                  type: "sangaku",
                  attributes: {
                    title: "難しい算額",
                    description: "test",
                    source: "",
                    difficulty: "difficult",
                    inputs: [],
                    author_name: "user",
                  },
                  relationships: {
                    user: { data: { id: "1", type: "user" } },
                    shrine: { data: null },
                  },
                },
                {
                  id: "3",
                  type: "sangaku",
                  attributes: {
                    title: "とても難しい算額",
                    description: "test",
                    source: "",
                    difficulty: "very_difficult",
                    inputs: [],
                    author_name: "user",
                  },
                  relationships: {
                    user: { data: { id: "1", type: "user" } },
                    shrine: { data: null },
                  },
                },
              ],
            }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "current-page": "1",
                "page-items": "20",
                "total-pages": "1",
                "total-count": "2",
              },
            },
          );
        }),
      );

      await setSession(page);
      await page.goto("/saved_sangakus");

      const main = page.locator("main");
      await expect(main.getByText("難しい", { exact: true }).first()).toBeVisible({
        timeout: 10_000,
      });
      await expect(main.getByText("とても難しい", { exact: true }).first()).toBeVisible({
        timeout: 10_000,
      });
    });

    // 検索テキストで算額を絞り込める
    test("should allow me to filter sangakus by search text", async ({ page }) => {
      await setSession(page);
      await page.goto("/saved_sangakus");

      const searchInput = page.getByPlaceholder("タイトルで探す");
      await waitForHydration(searchInput);
      await searchInput.pressSequentially("検索文字");
      await expect(page).toHaveURL(/query=%E6%A4%9C%E7%B4%A2%E6%96%87%E5%AD%97/, {
        timeout: 10_000,
      });

      await searchInput.selectText();
      await page.keyboard.press("Delete");
      await expect(page).not.toHaveURL(/query=/, { timeout: 3_000 });
    });

    // 難易度で算額を絞り込める
    test("should allow me to filter sangakus by difficulty", async ({ page }) => {
      await setSession(page);
      await page.goto("/saved_sangakus");

      // 難易度セレクトをクリックして「難しい」を選択
      await page.getByRole("combobox", { name: "難易度" }).click();
      await page.getByRole("option", { name: "難しい", exact: true }).click();
      await expect(page).toHaveURL(/difficulty=difficult/, { timeout: 3_000 });

      // 「全て」に戻す
      await page.getByRole("combobox", { name: "難易度" }).click();
      await page.getByRole("option", { name: "全て" }).click();
      await expect(page).not.toHaveURL(/difficulty=/, { timeout: 3_000 });
    });

    // 作者名のリンクをクリックすると、作者のプロフィールページへ遷移できる
    test("should allow me to navigate to author profile page when clicking author name link", async ({
      page,
      msw,
    }) => {
      // Arrange
      msw.use(
        http.get(`${apiUrl}/api/v1/profiles/1`, () => {
          return HttpResponse.json(
            {
              data: {
                id: "1",
                type: "profile",
                attributes: {
                  nickname: "another_user",
                  created_at: "2026-01-01T00:00:00.000Z",
                  sangaku_count: 0,
                  dedicated_sangaku_count: 0,
                  answer_count: null,
                  dedicated_sangakus: [],
                },
              },
            },
            { status: 200 },
          );
        }),
      );
      await setSession(page);
      await page.goto("/saved_sangakus");
      const authorLink = page.getByRole("link", { name: "another_user" });
      await expect(authorLink).toBeVisible({ timeout: 10_000 }); // 要素ロード待ち

      // Act
      await authorLink.click();

      // Assert
      await expect(page).toHaveURL("/profiles/1", { timeout: 10_000 });
    });

    // before_answer タブで kind クエリパラメータがあるとき、保存した算額の一覧を kind で絞り込める
    test("should allow me to filter saved sangaku list by kind when the kind query param is present on before_answer tab", async ({
      page,
      msw,
    }) => {
      // Arrange
      let capturedKind: string | null = "not_called";
      msw.use(
        http.get(`${apiUrl}/api/v1/user/saved_sangakus`, ({ request }) => {
          capturedKind = new URL(request.url).searchParams.get("kind");
          return new HttpResponse(
            JSON.stringify({
              data: [
                {
                  id: "1",
                  type: "sangaku",
                  attributes: {
                    title: "test_title",
                    description: "test_desc",
                    source: "puts 'hi'",
                    difficulty: "normal",
                    inputs: [{ id: 1, content: "input" }],
                    author_name: "another_user",
                  },
                  relationships: {
                    user: { data: { id: "1", type: "user" } },
                    shrine: { data: null },
                  },
                },
              ],
            }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "current-page": "1",
                "page-items": "20",
                "total-pages": "1",
                "total-count": "1",
              },
            },
          );
        }),
      );

      // Act
      await setSession(page);
      await page.goto("/saved_sangakus?kind=reorder");

      // Assert
      await expect(page.getByRole("heading", { name: "test_title" })).toBeVisible({
        timeout: 10_000,
      });
      expect(capturedKind).toBe("reorder");
    });

    // answered タブで kind クエリパラメータがあるとき、保存した算額の一覧を kind で絞り込める
    test("should allow me to filter saved sangaku list by kind when the kind query param is present on answered tab", async ({
      page,
      msw,
    }) => {
      // Arrange
      let capturedKind: string | null = "not_called";
      msw.use(
        http.get(`${apiUrl}/api/v1/user/saved_sangakus`, ({ request }) => {
          capturedKind = new URL(request.url).searchParams.get("kind");
          return new HttpResponse(
            JSON.stringify({
              data: [
                {
                  id: "1",
                  type: "sangaku",
                  attributes: {
                    title: "answered",
                    description: "test_desc",
                    source: "puts 'hi'",
                    difficulty: "normal",
                    inputs: [{ id: 1, content: "input" }],
                    author_name: "another_user",
                  },
                  relationships: {
                    user: { data: { id: "1", type: "user" } },
                    shrine: { data: null },
                  },
                },
              ],
            }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "current-page": "1",
                "page-items": "20",
                "total-pages": "1",
                "total-count": "1",
              },
            },
          );
        }),
      );

      // Act
      await setSession(page);
      await page.goto("/saved_sangakus?tab=answered&kind=reorder");

      // Assert
      await expect(page.getByRole("heading", { name: "answered" })).toBeVisible({
        timeout: 10_000,
      });
      expect(capturedKind).toBe("reorder");
    });
  });
});
