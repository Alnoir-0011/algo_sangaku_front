import type { Page } from "@playwright/test";

import { setSession } from "@/tests/__helpers__/signin";

import {
  test,
  expect,
  http,
  HttpResponse,
  passthrough,
} from "@/tests/e2e/fixtures.msw";

const apiUrl = process.env.API_URL;

const publicReorderSangakuResponse = {
  data: {
    id: "1",
    type: "sangaku",
    attributes: {
      title: "guest_reorder_title",
      description: "guest_reorder_description",
      difficulty: "normal",
      kind: "reorder",
      inputs: [],
      author_name: "another_user",
      shrine_name: "test_shrine",
      code_blocks: [
        { id: 1, content: "puts 1" },
        { id: 2, content: "puts 2" },
        { id: 3, content: "puts 3" },
      ],
    },
    relationships: {
      user: { data: { id: "2", type: "user" } },
      shrine: { data: { id: "1", type: "shrine" } },
    },
  },
};

async function moveAllBlocksToAnswerArea(page: Page) {
  const moveToAnswerButton = page.getByRole("button", {
    name: "解答エリアへ移動",
  });
  await moveToAnswerButton.first().click();
  await moveToAnswerButton.first().click();
  await moveToAnswerButton.first().click();
  await expect(
    page.getByTestId("answer-blocks-area").getByTestId("drag-handle"),
  ).toHaveCount(3);
}

// /play/reorder/[id] ページ
test.describe("/play/reorder/[id]", () => {
  // サインイン前
  test.describe("before signin", () => {
    test.use({
      mswHandlers: [
        [
          http.get(`${apiUrl}/up`, () => {
            return HttpResponse.json({ message: "success" });
          }),
          http.get(`${apiUrl}/api/v1/public/reorder_sangakus/1`, () => {
            return HttpResponse.json(publicReorderSangakuResponse, {
              status: 200,
            });
          }),
          http.post(`${apiUrl}/api/v1/public/reorder_sangakus/1/answer`, () => {
            return HttpResponse.json({ status: "correct" }, { status: 200 });
          }),
          // allow all non-mocked routes to pass through
          http.all("*", () => {
            return passthrough();
          }),
        ],
        { scope: "test" },
      ],
    });

    // サインインせずに訪問すると、タイトルと説明が見え、すべてのブロックが「利用しないエリア」に見える
    test("should allow me to see the title, description and all blocks in the unused area when visiting without signing in", async ({
      page,
    }) => {
      // Arrange
      // (ログインなし。セッション設定は行わない)

      // Act
      await page.goto("/play/reorder/1");

      // Assert
      await expect(page).toHaveURL("/play/reorder/1");
      await expect(
        page.getByRole("heading", { level: 1, name: "guest_reorder_title" }),
      ).toBeVisible();
      await expect(page.getByText("guest_reorder_description")).toBeVisible();
      const unusedBlocksArea = page.getByTestId("unused-blocks-area");
      // 利用しないエリアの初期並びはシャッフルされる（仕様）ため、順序は問わない
      await expect(unusedBlocksArea.getByTestId("block-item")).toHaveCount(3);
      await expect(unusedBlocksArea.getByText("puts 1")).toBeVisible();
      await expect(unusedBlocksArea.getByText("puts 2")).toBeVisible();
      await expect(unusedBlocksArea.getByText("puts 3")).toBeVisible();
      await expect(
        page.getByTestId("answer-blocks-area").getByTestId("drag-handle"),
      ).toHaveCount(0);
    });

    // toPuzzleBlocks は、入力が昇順のとき昇順のまま返さない。ページが呼び忘れると、
    // API が返した昇順のまま表示されるため、確率に頼らずに検知できる。
    // ブロックが API の返却順で見えない
    test("should not allow me to see the blocks in the order returned by the API", async ({
      page,
    }) => {
      await page.goto("/play/reorder/1");
      const unusedBlocksArea = page.getByTestId("unused-blocks-area");
      await expect(unusedBlocksArea.getByTestId("block-item")).toHaveCount(3);

      const displayed = unusedBlocksArea.getByText(/^puts \d$/);

      await expect(displayed).toHaveCount(3);
      await expect(displayed).not.toHaveText(["puts 1", "puts 2", "puts 3"]);
    });

    // サインインせずに解答を送信すると、正解の結果とサインインリンクが同じページに見える
    test("should allow me to see the correct result and the signin link on the same page when submitting an answer without signing in", async ({
      page,
    }) => {
      // Arrange
      let dialogCount = 0;
      page.on("dialog", async (dialog) => {
        dialogCount += 1;
        await dialog.dismiss();
      });
      await page.goto("/play/reorder/1");
      await expect(
        page.getByRole("heading", { level: 1, name: "guest_reorder_title" }),
      ).toBeVisible();
      await moveAllBlocksToAnswerArea(page);

      // Act
      await page.getByRole("button", { name: "解答を終了する" }).click();

      // Assert
      await expect(page.getByText("正解です！")).toBeVisible();
      await expect(
        page.getByRole("link", { name: "サインインして他の算額も解く" }),
      ).toBeVisible();
      await expect(page).toHaveURL("/play/reorder/1");
      expect(dialogCount).toBe(0);
    });

    // ゲストとして正解した後にサインインリンクをクリックすると、サインインページへ遷移できる
    test("should allow me to go to the signin page when clicking the signin link after answering correctly as a guest", async ({
      page,
    }) => {
      // Arrange
      await page.goto("/play/reorder/1");
      await expect(
        page.getByRole("heading", { level: 1, name: "guest_reorder_title" }),
      ).toBeVisible();
      await moveAllBlocksToAnswerArea(page);
      await page.getByRole("button", { name: "解答を終了する" }).click();
      const signinLink = page.getByRole("link", {
        name: "サインインして他の算額も解く",
      });
      await expect(signinLink).toBeVisible();

      // Act
      await signinLink.click();

      // Assert
      await expect(page).toHaveURL(/\/signin/);
    });

    // ゲストとして正解した後、神社の算額一覧ページへの callbackUrl 付きサインインリンクが見える
    test("should allow me to see the signin link with a callbackUrl to the shrine's sangakus page after answering correctly as a guest", async ({
      page,
    }) => {
      // Arrange
      await page.goto("/play/reorder/1");
      await expect(
        page.getByRole("heading", { level: 1, name: "guest_reorder_title" }),
      ).toBeVisible();
      await moveAllBlocksToAnswerArea(page);
      await page.getByRole("button", { name: "解答を終了する" }).click();
      const signinLink = page.getByRole("link", {
        name: "サインインして他の算額も解く",
      });
      await expect(signinLink).toBeVisible();

      // Assert
      await expect(signinLink).toHaveAttribute(
        "href",
        "/signin?callbackUrl=%2Fshrines%2F1%2Fsangakus",
      );
    });

    // 算額が神社に紐付いていないとき
    test.describe("when the sangaku is not linked to any shrine", () => {
      const unlinkedShrineReorderSangakuResponse = {
        data: {
          ...publicReorderSangakuResponse.data,
          id: "3",
          relationships: {
            ...publicReorderSangakuResponse.data.relationships,
            shrine: { data: null },
          },
        },
      };

      test.use({
        mswHandlers: [
          [
            http.get(`${apiUrl}/up`, () => {
              return HttpResponse.json({ message: "success" });
            }),
            http.get(`${apiUrl}/api/v1/public/reorder_sangakus/3`, () => {
              return HttpResponse.json(unlinkedShrineReorderSangakuResponse, {
                status: 200,
              });
            }),
            http.post(
              `${apiUrl}/api/v1/public/reorder_sangakus/3/answer`,
              () => {
                return HttpResponse.json(
                  { status: "correct" },
                  { status: 200 },
                );
              },
            ),
            // allow all non-mocked routes to pass through
            http.all("*", () => {
              return passthrough();
            }),
          ],
          { scope: "test" },
        ],
      });

      // 算額が神社に紐付いていないとき、ゲストとして正解した後に callbackUrl なしのサインインリンクが見える
      test("should allow me to see the signin link without a callbackUrl after answering correctly as a guest when the sangaku is not linked to any shrine", async ({
        page,
      }) => {
        // Arrange
        // 回帰ガード: shrine.data が null の算額では page.tsx の
        // `sangaku.relationships.shrine.data?.id ?? null` が null を渡し、
        // callbackUrl 無しの "/signin" になることを検証する
        await page.goto("/play/reorder/3");
        await expect(
          page.getByRole("heading", { level: 1, name: "guest_reorder_title" }),
        ).toBeVisible();
        await moveAllBlocksToAnswerArea(page);
        await page.getByRole("button", { name: "解答を終了する" }).click();
        const signinLink = page.getByRole("link", {
          name: "サインインして他の算額も解く",
        });
        await expect(signinLink).toBeVisible();

        // Assert
        await expect(signinLink).toHaveAttribute("href", "/signin");
      });
    });

    // メタデータ
    test.describe("metadata", () => {
      // サインインせずに訪問すると、算額のタイトルを含む title が見える
      test("should allow me to see the title containing the sangaku title when visiting without signing in", async ({
        page,
      }) => {
        // Arrange
        // (ログインなし。既存の MSW ハンドラを利用)

        // Act
        await page.goto("/play/reorder/1");

        // Assert
        await expect(page).toHaveTitle(/guest_reorder_titleを解く/);
      });

      // サインインせずに訪問すると、算額の説明を含む meta description が見える
      test("should allow me to see the meta description containing the sangaku description when visiting without signing in", async ({
        page,
      }) => {
        // Arrange
        // (ログインなし。既存の MSW ハンドラを利用)

        // Act
        await page.goto("/play/reorder/1");

        // Assert
        await expect(page.locator('meta[name="description"]')).toHaveAttribute(
          "content",
          /guest_reorder_description/,
        );
      });

      // サインインせずに訪問すると、算額のタイトルを含む og:title が見える
      test("should allow me to see the og:title containing the sangaku title when visiting without signing in", async ({
        page,
      }) => {
        // Arrange
        // (ログインなし。既存の MSW ハンドラを利用)

        // Act
        await page.goto("/play/reorder/1");

        // Assert
        await expect(
          page.locator('meta[property="og:title"]'),
        ).toHaveAttribute("content", /guest_reorder_title/);
      });

      // サインインせずに訪問すると、算額の説明を含む og:description が見える
      test("should allow me to see the og:description containing the sangaku description when visiting without signing in", async ({
        page,
      }) => {
        // Arrange
        // (ログインなし。既存の MSW ハンドラを利用)

        // Act
        await page.goto("/play/reorder/1");

        // Assert
        await expect(
          page.locator('meta[property="og:description"]'),
        ).toHaveAttribute("content", /guest_reorder_description/);
      });

      // サインインせずに訪問すると、空でない og:image が見える
      test("should allow me to see a non-empty og:image when visiting without signing in", async ({
        page,
      }) => {
        // Arrange
        // (ログインなし。既存の MSW ハンドラを利用)

        // Act
        await page.goto("/play/reorder/1");

        // Assert
        // 回帰ガード: 子ページの openGraph 定義で親の og:image が失われる誤実装を防ぐ
        await expect(
          page.locator('meta[property="og:image"]'),
        ).toHaveAttribute("content", /.+/);
      });
    });

    // back が 404 を返すとき
    test.describe("when back returns 404", () => {
      test.use({
        mswHandlers: [
          [
            http.get(`${apiUrl}/up`, () => {
              return HttpResponse.json({ message: "success" });
            }),
            http.get(`${apiUrl}/api/v1/public/reorder_sangakus/2`, () => {
              return HttpResponse.json({ error: "Not Found" }, { status: 404 });
            }),
            // allow all non-mocked routes to pass through
            http.all("*", () => {
              return passthrough();
            }),
          ],
          { scope: "test" },
        ],
      });

      // サインインせずに代表ではない並べ替え算額を訪問すると、サインインページへリダイレクトされる
      test("should allow me to be redirected to the signin page when visiting a non-representative reorder sangaku without signing in", async ({
        page,
      }) => {
        // Arrange
        // (ログインなし。back が 404 を返す)

        // Act
        await page.goto("/play/reorder/2");

        // Assert
        await expect(page).toHaveURL("/signin");
        await expect(
          page.getByRole("heading", { name: "サインイン" }),
        ).toBeVisible();
      });
    });
  });

  // サインイン後
  test.describe("after signin", () => {
    test.use({
      mswHandlers: [
        [
          http.get(`${apiUrl}/up`, () => {
            return HttpResponse.json({ message: "success" });
          }),
          http.get(`${apiUrl}/api/v1/public/reorder_sangakus/2`, () => {
            return HttpResponse.json({ error: "Not Found" }, { status: 404 });
          }),
          // allow all non-mocked routes to pass through
          http.all("*", () => {
            return passthrough();
          }),
        ],
        { scope: "test" },
      ],
    });

    // サインイン後に代表ではない並べ替え算額を訪問すると、リダイレクトされずに not found ページが見える
    test("should allow me to see the not found page without being redirected when visiting a non-representative reorder sangaku after signing in", async ({
      page,
    }) => {
      // Arrange
      await setSession(page);

      // Act
      await page.goto("/play/reorder/2");

      // Assert
      // 回帰ガード: ログイン済みユーザーが 404 時にサインインへリダイレクトされる誤実装を防ぐ
      await expect(page).toHaveURL("/play/reorder/2");
      await expect(
        page.getByRole("heading", { name: "404" }),
      ).toBeVisible();
    });
  });

  // パズルのブロックが 10 個でビューポートが 1368x907 のとき
  test.describe("when the puzzle has 10 blocks and the viewport is 1368x907", () => {
    const tenBlocksResponse = {
      data: {
        ...publicReorderSangakuResponse.data,
        attributes: {
          ...publicReorderSangakuResponse.data.attributes,
          code_blocks: [
            "i = gets.to_i",
            "if i % 15 == 0",
            'puts "fizzbazz"',
            "elsif i % 5 == 0",
            'puts "bazz"',
            "elsif i % 3 == 0",
            'puts "fizz"',
            "else",
            "puts i",
            "end",
          ].map((content, index) => ({ id: index + 1, content })),
        },
      },
    };

    test.use({
      viewport: { width: 1368, height: 907 },
      mswHandlers: [
        [
          http.get(`${apiUrl}/up`, () => {
            return HttpResponse.json({ message: "success" });
          }),
          http.get(`${apiUrl}/api/v1/public/reorder_sangakus/1`, () => {
            return HttpResponse.json(tenBlocksResponse, { status: 200 });
          }),
          http.post(`${apiUrl}/api/v1/public/reorder_sangakus/1/answer`, () => {
            return HttpResponse.json({ status: "correct" }, { status: 200 });
          }),
          // allow all non-mocked routes to pass through
          http.all("*", () => {
            return passthrough();
          }),
        ],
        { scope: "test" },
      ],
    });

    // すべてのブロックを解答エリアに置いて解答したとき、メインコンテンツの下に余分な空白が見えない
    test("should not allow me to see extra blank space below the main content when I have answered with all blocks in the answer area", async ({
      page,
    }) => {
      // Arrange
      await page.goto("/play/reorder/1");
      await expect(
        page.getByRole("heading", { level: 1, name: "guest_reorder_title" }),
      ).toBeVisible();
      const moveToAnswerButton = page.getByRole("button", {
        name: "解答エリアへ移動",
      });
      for (let i = 0; i < 10; i++) {
        await moveToAnswerButton.first().click();
      }
      await expect(
        page.getByTestId("answer-blocks-area").getByTestId("drag-handle"),
      ).toHaveCount(10);

      // Act
      await page.getByRole("button", { name: "解答を終了する" }).click();
      await expect(page.getByText("正解です！")).toBeVisible();

      // Assert
      // main の内容領域の底（padding-bottom を除く）と、子要素の bottom の最大値の差
      const measureGap = () =>
        page.evaluate(() => {
          const main = document.querySelector("main");
          if (!main) throw new Error("main element not found");
          const mainBottom =
            main.getBoundingClientRect().bottom -
            parseFloat(getComputedStyle(main).paddingBottom);
          const childrenBottom = Math.max(
            ...Array.from(main.children).map(
              (child) => child.getBoundingClientRect().bottom,
            ),
          );
          return mainBottom - childrenBottom;
        });
      // 正解の表示直後はレイアウトが落ち着く前に測ることがあるため、収まるまで待つ
      await expect.poll(measureGap).toBeLessThanOrEqual(1);
    });
  });
});
