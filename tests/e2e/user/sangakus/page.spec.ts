import { setSession } from "@/tests/__helpers__/signin";
import {
  pagedSangakusHandler,
  sangakuOf,
} from "@/tests/__helpers__/sangaku-list";
import {
  waitForHydration,
  waitForInteractive,
} from "@/tests/__helpers__/hydration";
import {
  test,
  expect,
  http,
  HttpResponse,
  passthrough,
} from "@/tests/e2e/fixtures.msw";

const apiUrl = process.env.API_URL;

const beforeDedicateSangakus = {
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
};

const alreadyDedicateSangakus = {
  data: [
    {
      id: "1",
      type: "sangaku",
      attributes: {
        title: "dedicated",
        description: "test_desc",
        source: "puts 'hi'",
        difficulty: "normal",
        inputs: [
          {
            id: 1,
            content: "input",
          },
        ],
      },
      relationships: {
        user: {
          data: {
            id: "1",
            type: "user",
          },
        },
        shrine: {
          data: {
            id: "1",
            type: "shrine",
          },
        },
      },
    },
  ],
};

const deleteResponse = {
  data: {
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
};

// /user/sangakus
test.describe("/user/sangakus", () => {
  test.use({
    mswHandlers: [
      [
        http.get(`${apiUrl}/api/v1/user/sangakus`, ({ request }) => {
          const url = new URL(request.url);
          const shrineId = url.searchParams.get("shrine_id");
          if (shrineId === "") {
            return new HttpResponse(JSON.stringify(beforeDedicateSangakus), {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "current-page": "1",
                "page-items": "20",
                "total-pages": "2",
                "total-count": "22",
              },
            });
          } else {
            return new HttpResponse(JSON.stringify(alreadyDedicateSangakus), {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "current-page": "1",
                "page-items": "20",
                "total-pages": "2",
                "total-count": "22",
              },
            });
          }
        }),
        http.delete(`${apiUrl}/api/v1/user/sangakus/1`, () => {
          return new HttpResponse(JSON.stringify(deleteResponse), {
            status: 200,
          });
        }),
        http.get(`${apiUrl}/api/v1/user/sangakus/1/result`, () => {
          return HttpResponse.json(
            {
              data: {
                attributes: {
                  user_sangaku_save_count: 10,
                  correct_count: 7,
                  incorrect_count: 3,
                },
              },
            },
            { status: 200 },
          );
        }),
        http.get(`${apiUrl}/api/v1/shrines/1`, () => {
          return HttpResponse.json(
            {
              data: {
                id: "1",
                type: "shrine",
                attributes: {
                  name: "test_shrine",
                  address: "test_address",
                  latitude: 35.70204829610801,
                  longitude: 139.76789333814216,
                  place_id: "test_place_id_1",
                },
              },
            },
            { status: 200 },
          );
        }),
        // allow all non-mocked routes to pass through
        http.all("*", () => {
          return passthrough();
        }),
      ],
      { scope: "test" }, // or 'worker'
    ],
  });

  // サインイン前
  test.describe("before signin", () => {
    // サインインせずに自分の算額ページへアクセスできず、サインインページへリダイレクトされる
    test("should not allow me to visit my sangakus page without signing in and redirect to signin", async ({ page }) => {
      await page.goto("/user/sangakus");
      await expect(page).toHaveURL("/signin");
      const flash = page.getByTestId('flash-message');
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("サインインしてください");
      const mainNode = page.locator("main");
      const heading = mainNode.getByRole("heading", { name: "サインイン" });
      await expect(heading).toBeVisible();
    });

    // サインインページへのリダイレクト後、ナビゲーションにサインインボタンが見える
    test("should allow me to see sign in button in nav after redirect to signin", async ({ page }) => {
      await page.goto("/user/sangakus");
      await expect(page).toHaveURL("/signin");
      await page.reload();
      const drawer = page.getByRole("navigation");
      const link = drawer.getByRole("button", { name: "サインイン" });
      await expect(link).toBeVisible();
    });
  });

  // サインイン後
  test.describe("after signin", () => {
    // 自分の算額のタイトルが見える
    test("should allow me to see my sangaku title", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus");
      await expect(page.getByRole("heading", { name: "test_title" })).toBeVisible();
    });

    // 算額を 1 つ以上持っているとき、算額を神社に奉納するよう促すお知らせが見える
    test("should allow me to see a notice to dedicate my sangaku at a shrine when I have at least one sangaku", async ({ page }) => {
      // Arrange
      await setSession(page);

      // Act
      await page.goto("/user/sangakus");

      // Assert
      await expect(page.getByRole("heading", { name: "test_title" })).toBeVisible();
      // サインイン直後のクライアント遷移で前ページの DOM が一時的に重複するため first() で対象を絞る
      await expect(
        page
          .getByText(
            "手持ちの算額は、まだ誰にも公開されていません。神社の100m以内で奉納すると、その神社で公開されます。",
          )
          .first(),
      ).toBeVisible();
      // ナビゲーションドロワーにも同名の「神社を探す」リンクがあるため main 内に絞り込み、
      // 上記と同じ理由で first() も付与する
      const findShrineLink = page
        .getByRole("main")
        .getByRole("link", { name: "神社を探す" })
        .first();
      await expect(findShrineLink).toBeVisible();
      await expect(findShrineLink).toHaveAttribute("href", "/shrines");
    });

    // 算額を 1 つも持っていないとき、奉納を促すお知らせが見えない
    test("should not allow me to see the dedicate notice when I have no sangaku", async ({
      page,
      msw,
    }) => {
      // 回帰ガード: 0件時に DedicateSangakuNotice（案内文言・「神社を探す」リンク）が
      // 表示されないことを明示的に検証する。UserSangakuList.tsx の表示分岐自体は
      // 前サイクルで実装済みのため、この検証を欠落させないための回帰テスト。
      // Arrange
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus`, () => {
          return new HttpResponse(JSON.stringify({ data: [] }), {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "current-page": "1",
              "page-items": "20",
              "total-pages": "0",
              "total-count": "0",
            },
          });
        }),
      );

      // Act
      await setSession(page);
      await page.goto("/user/sangakus");

      // Assert
      // サインイン直後のクライアント遷移で前ページの DOM が一時的に重複するため first() で対象を絞る
      await expect(page.getByText("算額がありません").first()).toBeVisible();
      await expect(
        page.getByText(
          "手持ちの算額は、まだ誰にも公開されていません。神社の100m以内で奉納すると、その神社で公開されます。",
        ),
      ).not.toBeVisible();
      await expect(
        page.getByRole("main").getByRole("link", { name: "神社を探す" }),
      ).toHaveCount(0);
    });

    // kind クエリパラメータがあるとき、自分の算額一覧を kind で絞り込める
    test("should allow me to filter my sangaku list by kind when the kind query param is present", async ({
      page,
      msw,
    }) => {
      // Arrange
      let capturedKind: string | null = "not_called";
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus`, ({ request }) => {
          capturedKind = new URL(request.url).searchParams.get("kind");
          return new HttpResponse(JSON.stringify(beforeDedicateSangakus), {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "current-page": "1",
              "page-items": "20",
              "total-pages": "1",
              "total-count": "1",
            },
          });
        }),
      );

      // Act
      await setSession(page);
      await page.goto("/user/sangakus?kind=reorder");

      // Assert
      await expect(page.getByRole("heading", { name: "test_title" })).toBeVisible();
      expect(capturedKind).toBe("reorder");
    });

    // kind クエリパラメータがあるとき、奉納済み算額一覧を kind で絞り込める
    test("should allow me to filter dedicated sangaku list by kind when the kind query param is present", async ({
      page,
      msw,
    }) => {
      // Arrange
      let capturedKind: string | null = "not_called";
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus`, ({ request }) => {
          capturedKind = new URL(request.url).searchParams.get("kind");
          return new HttpResponse(JSON.stringify(alreadyDedicateSangakus), {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "current-page": "1",
              "page-items": "20",
              "total-pages": "1",
              "total-count": "1",
            },
          });
        }),
      );

      // Act
      await setSession(page);
      await page.goto("/user/sangakus?tab=already_dedicate&kind=reorder");

      // Assert
      await expect(page.getByRole("heading", { name: "dedicated" })).toBeVisible();
      expect(capturedKind).toBe("reorder");
    });

    // ページネーションをクリックしたとき、奉納済み算額の次ページが見える
    test("should allow me to see the dedicated sangakus of the next page when clicking the pagination", async ({ page, msw }) => {
      msw.use(
        pagedSangakusHandler(apiUrl, { shrineId: "1" }),
      );
      await setSession(page);
      await page.goto("/user/sangakus?tab=already_dedicate");
      await expect(page.getByRole("heading", { name: "first_page" })).toBeVisible();

      const nextPageButton = page.getByRole("button", { name: "2ページ目へ移動" });
      await waitForHydration(nextPageButton);
      await nextPageButton.click();

      await expect(page.getByRole("heading", { name: "second_page" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "first_page" })).toHaveCount(0);
      await expect(page).toHaveURL(/[?&]page=2/);
      await expect(page).toHaveURL(/[?&]tab=already_dedicate/);
    });

    // 検索ボックスに入力したとき、タイトルで絞り込まれた奉納済み算額が見える
    test("should allow me to see the dedicated sangakus filtered by title when typing in the search box", async ({ page, msw }) => {
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus`, ({ request }) => {
          const title = new URL(request.url).searchParams.get("title");
          const sangaku = title === "foo" ? "matched_foo" : "all_sangaku";
          return HttpResponse.json(
            { data: [sangakuOf(sangaku, { shrineId: "1" })] },
            { status: 200, headers: { "total-pages": "1" } },
          );
        }),
      );
      await setSession(page);
      await page.goto("/user/sangakus?tab=already_dedicate");
      await expect(page.getByRole("heading", { name: "all_sangaku" })).toBeVisible();
      const searchBox = page.getByPlaceholder("タイトルで検索");
      await waitForHydration(searchBox);

      await searchBox.fill("foo");

      await expect(page.getByRole("heading", { name: "matched_foo" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "all_sangaku" })).toHaveCount(0);
      await expect(page).toHaveURL(/[?&]query=foo/);
    });

    // kind を選択したとき、kind で絞り込まれた奉納済み算額が見える
    test("should allow me to see the dedicated sangakus filtered by kind when selecting a kind", async ({ page, msw }) => {
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus`, ({ request }) => {
          const kind = new URL(request.url).searchParams.get("kind");
          const sangaku = kind === "reorder" ? "reorder_sangaku" : "all_sangaku";
          return HttpResponse.json(
            { data: [sangakuOf(sangaku, { shrineId: "1" })] },
            { status: 200, headers: { "total-pages": "1" } },
          );
        }),
      );
      await setSession(page);
      await page.goto("/user/sangakus?tab=already_dedicate");
      await expect(page.getByRole("heading", { name: "all_sangaku" })).toBeVisible();
      const kindSelect = page.getByRole("combobox", { name: "形式" });
      await waitForHydration(kindSelect);

      await kindSelect.click();
      await page.getByRole("option", { name: "並べ替え" }).click();

      await expect(page.getByRole("heading", { name: "reorder_sangaku" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "all_sangaku" })).toHaveCount(0);
      await expect(page).toHaveURL(/[?&]kind=reorder/);
    });

    // 奉納済み算額の詳細取得中にセッションが切れたとき、再試行ボタンなしでサインインを促すメッセージが見える
    test("should allow me to see a sign-in message without a retry button when the session has expired while fetching the dedicated sangaku details", async ({ page, msw }) => {
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus/1/result`, () => {
          return HttpResponse.json({}, { status: 401 });
        }),
      );
      await setSession(page);
      await page.goto("/user/sangakus");
      const dedicatedTab = page.getByRole("tab", { name: "奉納した算額" });
      await waitForHydration(dedicatedTab);
      await dedicatedTab.click();
      const dedicatedCard = page.getByRole("heading", { name: "dedicated" });
      await waitForHydration(dedicatedCard);
      await dedicatedCard.click();

      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("alert")).toContainText("セッションの有効期限が切れています");
      await expect(dialog.getByRole("button", { name: "再試行" })).toHaveCount(0);
    });

    // 自分の奉納済み算額ページが共有キャッシュに保存されない
    test("should not allow me to have my dedicated sangakus page stored in shared caches", async ({ page }) => {
      await setSession(page);

      const response = await page.goto("/user/sangakus?tab=already_dedicate");

      expect(response).not.toBeNull();
      expect(response!.headers()["cache-control"]).toContain("no-store");
    });

    // 算額メニューに、正しい href の編集リンクが見える
    test("should allow me to see the edit link with correct href in sangaku menu", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus");
      // サインイン直後のクライアント遷移で前ページの DOM が一時的に重複するため first() で対象を絞る
      const menuButton = page.getByRole("button", { name: "算額のメニューを開く" }).first();
      await waitForInteractive(menuButton);
      await menuButton.click();
      const editLink = page.getByRole("menuitem", { name: "編集" });
      await expect(editLink).toBeVisible();
      await expect(editLink).toHaveAttribute("href", "/user/sangakus/1/edit");
    });

    // 算額メニューに削除の選択肢が見える
    test("should allow me to see the delete option in sangaku menu", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus");
      const menuButton = page.getByRole("button", { name: "算額のメニューを開く" }).first();
      await waitForInteractive(menuButton);
      await menuButton.click();
      await expect(page.getByRole("menuitem", { name: "削除" })).toBeVisible();
    });

    // 奉納済み算額のタイトルが見える
    test("should allow me to see dedicated sangaku title", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus");
      const dedicatedTab = page.getByRole("tab", { name: "奉納した算額" });
      await waitForHydration(dedicatedTab);
      await dedicatedTab.click();
      await expect(page.getByRole("heading", { name: "dedicated" })).toBeVisible();
    });

    // 奉納済みの算額にはメニューが見えない
    test("should not allow me to see menu for dedicated sangakus", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus");
      const dedicatedTab = page.getByRole("tab", { name: "奉納した算額" });
      await waitForHydration(dedicatedTab);
      await dedicatedTab.click();
      await expect(page.getByRole("heading", { name: "dedicated" })).toBeVisible();
      await expect(page.getByRole("button", { name: "算額のメニューを開く" })).toHaveCount(0);
    });

    // 奉納済み算額をクリックしたとき、神社の情報が見える
    test("should allow me to see shrine info when clicking a dedicated sangaku", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus");
      const dedicatedTab = page.getByRole("tab", { name: "奉納した算額" });
      await waitForHydration(dedicatedTab);
      await dedicatedTab.click();
      const sangakuTitle = page.getByRole("heading", { name: "dedicated" });
      await expect(sangakuTitle).toBeVisible();
      await sangakuTitle.click();
      await expect(page.getByRole("heading", { name: "test_shrine" })).toBeVisible();
      await expect(page.getByText("算額が写された数:")).toBeVisible();
      await expect(page.getByRole("dialog").getByText("test_desc")).toBeVisible();
    });

    // 奉納済み算額のモーダルを閉じられる
    test("should allow me to close the dedicated sangaku modal", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus");
      const dedicatedTab = page.getByRole("tab", { name: "奉納した算額" });
      await waitForHydration(dedicatedTab);
      await dedicatedTab.click();
      const sangakuTitle = page.getByRole("heading", { name: "dedicated" });
      await expect(sangakuTitle).toBeVisible();
      await sangakuTitle.click();
      await expect(page.getByRole("heading", { name: "test_shrine" })).toBeVisible();
      // Escapeキーでモーダルを閉じる
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).not.toBeVisible({ timeout: 5000 });
      await expect(page.getByRole("heading", { name: "dedicated" })).toBeVisible();
    });

    // 最初のリクエストが失敗した後、奉納済み算額の詳細取得を再試行できる
    test("should allow me to retry fetching the dedicated sangaku details after the first request fails", async ({
      page,
      msw,
    }) => {
      let resultRequests = 0;
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus/1/result`, () => {
          resultRequests += 1;
          if (resultRequests === 1) {
            return HttpResponse.json({}, { status: 500 });
          }
          return HttpResponse.json(
            {
              data: {
                attributes: {
                  user_sangaku_save_count: 10,
                  correct_count: 7,
                  incorrect_count: 3,
                },
              },
            },
            { status: 200 },
          );
        }),
      );
      await setSession(page);
      await page.goto("/user/sangakus");
      const dedicatedTab = page.getByRole("tab", { name: "奉納した算額" });
      await waitForHydration(dedicatedTab);
      await dedicatedTab.click();
      const dedicatedCard = page.getByRole("heading", { name: "dedicated" });
      await waitForHydration(dedicatedCard);
      await dedicatedCard.click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog.getByText("算額の情報の取得に失敗しました"),
      ).toBeVisible();

      await dialog.getByRole("button", { name: "再試行" }).click();

      await expect(dialog.getByRole("heading", { name: "test_shrine" })).toBeVisible();
      await expect(
        dialog.getByText("算額の情報の取得に失敗しました"),
      ).not.toBeVisible();
    });

    // 自分の算額を削除できる
    test("should allow me to delete my sangaku", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus");
      // サインイン直後のクライアント遷移で前ページの DOM が一時的に重複するため first() で対象を絞る
      const menuButton = page.getByRole("button", { name: "算額のメニューを開く" }).first();
      await waitForInteractive(menuButton);
      await menuButton.click();
      const deleteButton = page.getByRole("menuitem", { name: "削除" });
      page.once("dialog", async (dialog) => {
        await dialog.accept();
      });
      await deleteButton.click();
      const flash = page.getByTestId('flash-message');
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("算額を削除しました");
    });

    // API リクエストが失敗したとき、算額を削除できない
    test("should not allow me to delete sangaku when the API request fails", async ({
      page,
      msw,
    }) => {
      await setSession(page);
      await page.goto("/user/sangakus");
      msw.use(
        http.delete(`${apiUrl}/api/v1/user/sangakus/1`, () => {
          return HttpResponse.json({}, { status: 500 });
        }),
      );
      const menuButton = page.getByRole("button", { name: "算額のメニューを開く" }).first();
      await waitForInteractive(menuButton);
      await menuButton.click();
      const deleteButton = page.getByRole("menuitem", { name: "削除" });
      page.once("dialog", async (dialog) => {
        await dialog.accept();
      });
      await deleteButton.click();
      const flash = page.getByTestId('flash-message');
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("リクエストに失敗しました");
    });

    // 奉納済みタブで、difficult と very_difficult の難易度ラベルが見える
    test("should allow me to see difficult and very_difficult difficulty labels on dedicated tab", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus`, ({ request }) => {
          const url = new URL(request.url);
          const shrineId = url.searchParams.get("shrine_id");
          if (shrineId !== "") {
            return new HttpResponse(
              JSON.stringify({
                data: [
                  {
                    id: "2",
                    type: "sangaku",
                    attributes: {
                      title: "難しい算額",
                      description: "",
                      source: "",
                      difficulty: "difficult",
                      inputs: [],
                    },
                    relationships: {
                      user: { data: { id: "1", type: "user" } },
                      shrine: { data: { id: "1", type: "shrine" } },
                    },
                  },
                  {
                    id: "3",
                    type: "sangaku",
                    attributes: {
                      title: "とても難しい算額",
                      description: "",
                      source: "",
                      difficulty: "very_difficult",
                      inputs: [],
                    },
                    relationships: {
                      user: { data: { id: "1", type: "user" } },
                      shrine: { data: { id: "1", type: "shrine" } },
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
          }
          return new HttpResponse(JSON.stringify(beforeDedicateSangakus), {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "current-page": "1",
              "page-items": "20",
              "total-pages": "2",
              "total-count": "22",
            },
          });
        }),
      );
      await setSession(page);
      await page.goto("/user/sangakus");
      const tab = page.getByRole("tab", { name: "奉納した算額" });
      await tab.click();
      const main = page.locator("main");
      await expect(main.getByText("難しい", { exact: true }).first()).toBeVisible({
        timeout: 10_000,
      });
      await expect(main.getByText("とても難しい", { exact: true }).first()).toBeVisible({
        timeout: 10_000,
      });
    });

    // 取得に失敗したとき、奉納済み算額が見えない
    test("should not allow me to see dedicated sangakus when fetch fails", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus`, ({ request }) => {
          const url = new URL(request.url);
          const shrineId = url.searchParams.get("shrine_id");
          if (shrineId !== "") {
            return HttpResponse.json({}, { status: 500 });
          }
          return new HttpResponse(JSON.stringify(beforeDedicateSangakus), {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "current-page": "1",
              "page-items": "20",
              "total-pages": "2",
              "total-count": "22",
            },
          });
        }),
      );
      await setSession(page);
      await page.goto("/user/sangakus");
      const tab = page.getByRole("tab", { name: "奉納した算額" });
      await tab.click();
      await expect(
        page.getByText("リクエストに失敗しました"),
      ).toBeVisible({ timeout: 10_000 });
    });
  });
});
