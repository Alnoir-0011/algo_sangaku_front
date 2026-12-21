import { setSession } from "../../../__helpers__/signin";
import { getMonacoEditorValue, setMonacoEditorValue, waitForHydration, waitForInteractive, waitForMonacoEditor } from "../../../__helpers__/hydration";

import {
  test,
  expect,
  http,
  HttpResponse,
  passthrough,
} from "@/tests/e2e/fixtures.msw";

const apiUrl = process.env.API_URL;

// /sangakus/create ページ
test.describe("/sangakus/create", () => {
  // サインイン前
  test.describe("before signin", () => {
    // サインインせずに作成ページを訪問できず、サインインへリダイレクトされる
    test("should not allow me to visit create page without signing in and redirect to signin", async ({ page }) => {
      await page.goto("/sangakus/create");
      await expect(page).toHaveURL("/signin");
      const flash = page.getByTestId('flash-message');
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("サインインしてください");
      const mainNode = page.locator("main");
      const heading = mainNode.getByRole("heading", { name: "サインイン" });
      await expect(heading).toBeVisible();
    });

    // サインインへのリダイレクト後、ナビにサインインボタンが見える
    test("should allow me to see sign in button in nav after redirect to signin", async ({ page }) => {
      await page.goto("/sangakus/create");
      await expect(page).toHaveURL("/signin");
      await page.reload();
      const drawer = page.getByRole("navigation");
      const link = drawer.getByRole("button", { name: "サインイン" });
      await expect(link).toBeVisible();
    });
  });

  // サインイン後
  test.describe("after signin", () => {
    test.use({
      mswHandlers: [
        [
          http.get(`${apiUrl}/up`, () => {
            return HttpResponse.json({
              message: "success",
            });
          }),
          http.get(`${apiUrl}/api/v1/user/code_sangakus/generate_source_usage`, () => {
            return HttpResponse.json(
              { used: 0, limit: 5, remaining: 5, reset_at: "2026-04-12T18:00:00Z" },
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

    // 確認モーダルに、入力したフォームの内容が見える
    test("should allow me to see filled form content in the confirmation modal", async ({ page }) => {
      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await page.getByLabel("タイトル").fill("test_title");
      await page.getByLabel("問題文").fill("test_description");
      await page.getByRole("textbox", { name: "fixedInput-1" }).fill("example");
      await waitForMonacoEditor(page);
      await setMonacoEditorValue(page, 'input = gets.chomp\nputs "test #{input}"');
      await page.getByRole("button", { name: "確認画面へ" }).click();
      const checkModal = page.getByTestId("check-page-modal");
      await expect(checkModal).toBeVisible();
      await waitForMonacoEditor(page, 0, "check-page-editor");
      await expect
        .poll(() => getMonacoEditorValue(page, 0, "check-page-editor"))
        .toBe('input = gets.chomp\nputs "test #{input}"');
      const resultText = page.getByTestId("result-1");
      await expect(resultText).toBeVisible();
    });

    // 算額を保存でき、フラッシュメッセージ付きでリダイレクトされる
    test("should allow me to save a sangaku and be redirected with a flash message", async ({ page, msw }) => {
      const backendResponse = {
        data: {
          id: "70",
          type: "sangaku",
          attributes: {
            title: "test_title",
            description: "test_description",
            source: 'input = gets.chomp\nputs "test #{input}"',
            difficulty: "normal",
            inputs: [{ id: 15, content: "example" }],
          },
          relationships: { user: { data: { id: "70", type: "user" } } },
        },
      };
      msw.use(
        http.post(`${apiUrl}/api/v1/user/code_sangakus`, () => {
          return HttpResponse.json(backendResponse, { status: 200 });
        }),
      );

      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await page.getByLabel("タイトル").fill("test_title");
      await page.getByLabel("問題文").fill("test_description");
      await page.getByRole("textbox", { name: "fixedInput-1" }).fill("example");
      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();
      await expect(page).toHaveURL("/user/sangakus");
      const flash = page.getByTestId('flash-message');
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("算額を作成しました。神社の100m以内で奉納すると公開されます");
    });

    // 保存ボタンをダブルクリックしても、算額が 2 回作成されない
    test("should not allow me to create a sangaku twice when I double-click the save button", async ({ page, msw }) => {
      const responseDelayMs = 1500;
      let createCount = 0;
      msw.use(
        http.post(`${apiUrl}/api/v1/user/code_sangakus`, async () => {
          createCount += 1;
          await new Promise((resolve) => setTimeout(resolve, responseDelayMs));
          return HttpResponse.json(
            {
              data: {
                id: "70",
                type: "sangaku",
                attributes: {
                  title: "test_title",
                  description: "test_description",
                  source: 'input = gets.chomp\nputs "test #{input}"',
                  difficulty: "normal",
                  inputs: [{ id: 15, content: "example" }],
                },
                relationships: { user: { data: { id: "70", type: "user" } } },
              },
            },
            { status: 200 },
          );
        }),
      );

      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await waitForHydration(page.getByLabel("タイトル"));
      await page.getByLabel("タイトル").fill("test_title");
      await page.getByLabel("問題文").fill("test_description");
      await page.getByRole("textbox", { name: "fixedInput-1" }).fill("example");
      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("check-page-modal")).toBeVisible();

      await page.getByRole("button", { name: "保存する" }).dblclick();

      await expect(page).toHaveURL("/user/sangakus");
      // 2回目の送信は、1回目の応答のあとに届く。「送られないこと」は待たないと確認できない
      await page.waitForTimeout(responseDelayMs + 500);
      expect(createCount).toBe(1);
    });

    // 説明が空のとき、生成ボタンをクリックできない
    test("should not allow me to click the generate button when description is empty", async ({
      page,
    }) => {
      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await waitForMonacoEditor(page);
      await waitForInteractive(page.getByLabel("問題文"));

      const generateButton = page.getByRole("button", {
        name: "問題文からコードを生成",
      });
      await expect(generateButton).toBeDisabled();

      await page
        .getByLabel("問題文")
        .fill("1からnまでの合計を出力してください");
      await expect(generateButton).toBeEnabled({ timeout: 10_000 });

      await page.getByLabel("問題文").fill("");
      await expect(generateButton).toBeDisabled();
    });

    // 説明からソースコードを生成できる
    test("should allow me to generate source code from description", async ({ page, msw }) => {
      const generatedSource =
        "# 対応言語: Ruby\nn = gets.chomp.to_i\nputs (1..n).sum";
      const backendResponse = {
        data: {
          id: "70",
          type: "sangaku",
          attributes: {
            title: "test_title",
            description: "test_description",
            source: generatedSource,
            difficulty: "normal",
            inputs: [{ id: 15, content: "5" }],
          },
          relationships: {
            user: { data: { id: "70", type: "user" } },
          },
        },
      };

      msw.use(
        http.post(`${apiUrl}/api/v1/user/code_sangakus/generate_source`, () => {
          return HttpResponse.json(
            {
              source: generatedSource,
              usage: { used: 1, limit: 5, remaining: 4, reset_at: "2026-04-12T18:00:00Z" },
            },
            { status: 200 },
          );
        }),
        http.post(`${apiUrl}/api/v1/user/code_sangakus`, () => {
          return HttpResponse.json(backendResponse, { status: 200 });
        }),
      );

      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await waitForMonacoEditor(page);
      await waitForInteractive(page.getByLabel("問題文"));

      await page.getByLabel("タイトル").fill("test_title");
      await page
        .getByLabel("問題文")
        .fill("1からnまでの合計を出力してください");
      await page.getByRole("textbox", { name: "fixedInput-1" }).fill("5");

      const generateButton = page.getByRole("button", {
        name: "問題文からコードを生成",
      });
      await generateButton.click();

      // ローディング完了後にボタンが再び有効になる
      await expect(generateButton).toBeEnabled({ timeout: 10_000 });

      // 生成されたコードがMonaco Editorに反映されているか確認
      // window.monaco は非同期で更新されるため、値が反映されるまでリトライして確認する
      await expect
        .poll(() => getMonacoEditorValue(page), { timeout: 10_000 })
        .toContain("対応言語: Ruby");

      // 確認画面を通じて保存できる
      await page.getByRole("button", { name: "確認画面へ" }).click();
      const readOnlyEditor = page
        .getByTestId("check-page-modal")
        .getByRole("textbox", { name: "Editor content" });
      await expect(readOnlyEditor).toBeAttached();
      await page.getByRole("button", { name: "保存する" }).click();
      await expect(page).toHaveURL("/user/sangakus");
      const flash = page.getByTestId('flash-message');
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("算額を作成しました。神社の100m以内で奉納すると公開されます");
    });

    // 送信に失敗すると、バリデーションエラーメッセージが見える
    test("should allow me to see validation error messages on failed submission", async ({ page, msw }) => {
      // NOTE:モックの定義
      const backendResponse = {
        message: "Bad Request",
        errors: [
          ["title", ["を入力してください"]],
          ["description", ["を入力してください"]],
          ["source", ["を入力してください"]],
          ["fixed_inputs", ["固定入力が重複しています"]],
        ],
      };

      msw.use(
        http.post(`${apiUrl}/api/v1/user/code_sangakus`, () => {
          return HttpResponse.json(backendResponse, { status: 400 });
        }),
      );

      // NOTE: Test start
      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      // NOTE: フォーム操作
      await page.getByLabel("タイトル").fill("");
      await page.getByLabel("問題文").fill("");
      await page.getByRole("button", { name: "固定入力を追加" }).click();
      await page.getByRole("textbox", { name: "fixedInput-1" }).fill("example");
      await page.getByRole("textbox", { name: "fixedInput-2" }).fill("example");
      // NOTE: monaco-editorの操作
      await waitForMonacoEditor(page);
      await setMonacoEditorValue(page, "");
      await expect.poll(() => getMonacoEditorValue(page)).toBe("");
      await page.getByRole("button", { name: "確認画面へ" }).click();
      const readOnlyEditor = page
        .getByTestId("check-page-modal")
        .getByRole("textbox", { name: "Editor content" });
      await expect(readOnlyEditor).toBeAttached();
      await page.getByRole("button", { name: "保存する" }).click();
      await expect(page).toHaveURL("/sangakus/create?kind=code");
      const titleErrorMessage = page.getByTestId("titleError");
      await expect(titleErrorMessage).toBeVisible();
      await expect(titleErrorMessage).toHaveText("を入力してください");
      const descriptionErrorMessage = page.getByTestId("descriptionError");
      await expect(descriptionErrorMessage).toBeVisible();
      await expect(descriptionErrorMessage).toHaveText("を入力してください");
      const fixxedInputsErrorMessage = page.getByTestId("fixedInputsError");
      await expect(fixxedInputsErrorMessage).toBeVisible();
      await expect(fixxedInputsErrorMessage).toHaveText(
        "固定入力が重複しています",
      );
      const sourceErrorMessage = page.getByTestId("sourceError");
      await expect(sourceErrorMessage).toBeVisible();
      await expect(sourceErrorMessage).toHaveText("を入力してください");
    });

    // API が不正な形式の errors フィールドを返しても、クラッシュせずに汎用エラーが見える
    test("should allow me to see a generic error without a crash when the API returns a malformed errors field", async ({
      page,
      msw,
    }) => {
      // NOTE: ActionController::ParameterMissing 等で errors がフラットな文字列配列になるケースを再現
      const backendResponse = {
        message: "Bad Request",
        errors: ["param is missing or the value is empty: sangaku"],
      };

      msw.use(
        http.post(`${apiUrl}/api/v1/user/code_sangakus`, () => {
          return HttpResponse.json(backendResponse, { status: 400 });
        }),
      );

      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await page.getByLabel("タイトル").fill("test_title");
      await page.getByLabel("問題文").fill("test_description");
      await page.getByRole("textbox", { name: "fixedInput-1" }).fill("example");
      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();

      await expect(page).toHaveURL("/sangakus/create?kind=code");
      const flash = page.getByTestId("flash-message");
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("入力に誤りがあります");
      // NOTE: errors の形状が不正な場合はフィールド別エラーを出さずフォールバックする
      await expect(page.getByTestId("titleError")).not.toBeVisible();
    });

    // 残り回数付きの利用状況インジケーターが見える
    test("should allow me to see usage indicator with remaining count", async ({ page }) => {
      await setSession(page);
      await page.goto("/sangakus/create?kind=code");

      const usageIndicator = page.getByText(/本日の残り生成回数: 5 \/ 5/);
      await expect(usageIndicator).toBeVisible();
    });

    // 生成に成功すると、更新された利用回数が見える
    test("should allow me to see updated usage count after successful generation", async ({ page, msw }) => {
      const generatedSource = "# 対応言語: Ruby\nn = gets.chomp.to_i\nputs n";

      msw.use(
        http.post(`${apiUrl}/api/v1/user/code_sangakus/generate_source`, () => {
          return HttpResponse.json(
            {
              source: generatedSource,
              usage: { used: 1, limit: 5, remaining: 4, reset_at: "2026-04-12T18:00:00Z" },
            },
            { status: 200 },
          );
        }),
      );

      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await waitForMonacoEditor(page);
      await waitForInteractive(page.getByLabel("問題文"));

      await page.getByLabel("問題文").fill("nを出力してください");
      await page.getByRole("button", { name: "問題文からコードを生成" }).click();
      await expect(page.getByRole("button", { name: "問題文からコードを生成" })).toBeEnabled({ timeout: 10_000 });

      const usageIndicator = page.getByText(/本日の残り生成回数: 4 \/ 5/);
      await expect(usageIndicator).toBeVisible();
    });

    // 429 レスポンスのとき、エラーメッセージが見える
    test("should allow me to see an error message on 429 response", async ({ page, msw }) => {
      msw.use(
        http.post(`${apiUrl}/api/v1/user/code_sangakus/generate_source`, () => {
          return HttpResponse.json({}, { status: 429 });
        }),
      );

      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await waitForMonacoEditor(page);
      await waitForInteractive(page.getByLabel("問題文"));

      await page.getByLabel("問題文").fill("問題文を入力");
      await page.getByRole("button", { name: "問題文からコードを生成" }).click();

      const errorMessage = page.getByTestId("generate-error-message");
      await expect(errorMessage).toBeVisible({ timeout: 10_000 });
      await expect(errorMessage).toHaveText(
        "本日の利用上限に達しました。明日 3 時以降に再度お試しください。",
      );
      await expect(
        page.getByRole("button", { name: "問題文からコードを生成" }),
      ).toBeDisabled();
    });

    // 生成回数の取得 API が失敗したとき、「本日の残り生成回数: - / -」と見える
    test("should allow me to see dash indicator when generate source API fails", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.get(
          `${apiUrl}/api/v1/user/code_sangakus/generate_source_usage`,
          () => {
            return HttpResponse.json({}, { status: 500 });
          },
        ),
      );
      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await expect(
        page.getByText("本日の残り生成回数: - / -"),
      ).toBeVisible({ timeout: 10_000 });
    });

    // 問題文が空のままプレビューすると、プレースホルダーが見える
    test("should allow me to see the placeholder when I preview an empty description", async ({ page }) => {
      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await waitForInteractive(page.getByLabel("問題文"));

      await page.getByRole("button", { name: "プレビュー" }).click();

      await expect(page.getByText("プレビューが表示されます")).toBeVisible();
    });

    // Markdown を入力してプレビューすると、レンダリング結果が見える
    test("should allow me to see the rendered content when I preview markdown", async ({ page }) => {
      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await waitForInteractive(page.getByLabel("問題文"));

      // Firefox では TextField リマウント後に label-input 関連付けが再確立されないため
      // placeholder で特定する
      const descriptionField = page.getByPlaceholder("マークダウン記法で記述できます");
      await expect(descriptionField).toBeVisible({ timeout: 10_000 });
      const markdownContent = [
        "インライン `code` があります",
        "",
        "```ruby",
        "puts 'hello'",
        "```",
        "",
        "| 列1 | 列2 |",
        "| ---- | ---- |",
        "| A | B |",
      ].join("\n");
      await descriptionField.fill(markdownContent);

      await page.getByRole("button", { name: "プレビュー" }).click();

      await expect(page.getByText("インライン")).toBeVisible();
      await expect(
        page
          .getByRole("code")
          .filter({ hasText: "puts" })
          // Monaco のエディタ自体も role="code" を持つため、除外する
          .filter({ hasNot: page.getByRole("textbox", { name: "Editor content" }) }),
      ).toBeVisible();
      await expect(page.getByRole("table")).toBeVisible();
      await expect(page.getByRole("columnheader", { name: "列1" })).toBeVisible();
      await expect(page.getByRole("cell", { name: "A" })).toBeVisible();
    });

    // 確認モーダルから編集画面へ戻れる
    test("should allow me to go back from the confirmation modal to the edit screen", async ({ page }) => {
      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await waitForMonacoEditor(page);
      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "作成画面に戻る" }).click();
      await expect(page.getByTestId("check-page-modal")).not.toBeVisible({ timeout: 3_000 });
      await expect(page.getByLabel("タイトル")).toBeVisible();
    });

    // 説明が 2000 文字を超えると、警告メッセージが見える
    test("should allow me to see a warning message when description exceeds 2000 characters", async ({ page }) => {
      await setSession(page);
      await page.goto("/sangakus/create?kind=code");
      await waitForHydration(page.getByLabel("問題文"));

      const longDescription = "あ".repeat(2001);
      await page.getByLabel("問題文").fill(longDescription);
      // WebKit では fill() 後に React の onChange が発火しない場合があるため
      // 実際のキー入力で確実にトリガーする（2002文字になるが > 2000 の条件は変わらない）
      await page.keyboard.type("あ");
      await expect(
        page.getByText("問題文は2000文字以内で入力してください"),
      ).toBeVisible({ timeout: 5_000 });
      // 文字数超過中は生成ボタンも無効
      await expect(
        page.getByRole("button", { name: "問題文からコードを生成" }),
      ).toBeDisabled();
    });
  });

  // kind の選択
  test.describe("kind selection", () => {
    test.use({
      mswHandlers: [
        [
          http.get(`${apiUrl}/up`, () => {
            return HttpResponse.json({
              message: "success",
            });
          }),
          http.get(`${apiUrl}/api/v1/user/code_sangakus/generate_source_usage`, () => {
            return HttpResponse.json(
              { used: 0, limit: 5, remaining: 5, reset_at: "2026-04-12T18:00:00Z" },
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

    // kind が未指定のとき、kind 選択リンクが見える
    test("should allow me to see kind selection links when kind is not specified", async ({ page }) => {
      await setSession(page);
      await page.goto("/sangakus/create");
      await expect(page.getByRole("link", { name: "コード記述形式で作成" })).toBeVisible();
      await expect(page.getByRole("link", { name: "並べ替え形式で作成" })).toBeVisible();
    });

    // kind が reorder のとき、並べ替え算額のフォームが見える
    test("should allow me to see reorder sangaku form when kind is reorder", async ({ page }) => {
      await setSession(page);
      await page.goto("/sangakus/create?kind=reorder");
      await expect(page.getByLabel("タイトル")).toBeVisible();
      await expect(page.getByRole("button", { name: "行分割して生成" })).toBeVisible();
    });

    // 並べ替え算額を、正しい形のペイロードで保存できる
    test("should allow me to save a reorder sangaku with correctly shaped payload", async ({ page, msw }) => {
      let capturedBody: unknown;
      msw.use(
        http.post(`${apiUrl}/api/v1/user/reorder_sangakus`, async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json(
            {
              data: {
                id: "1",
                type: "sangaku",
                attributes: {
                  title: "test_title",
                  description: "test_description",
                  difficulty: "easy",
                  kind: "reorder",
                  source: null,
                  inputs: [],
                  author_name: "test",
                  shrine_name: null,
                  code_blocks: [],
                },
                relationships: { user: { data: { id: "1", type: "user" } }, shrine: { data: null } },
              },
            },
            { status: 200 },
          );
        }),
      );

      await setSession(page);
      await page.goto("/sangakus/create?kind=reorder");
      await page.getByLabel("タイトル").fill("test_title");
      await page.getByLabel("問題文").fill("test_description");
      // 難易度は初期値 "normal" のままでよい

      // CodeBlockEditor: テキストを入力して「行分割して生成」で2ブロック生成
      await waitForMonacoEditor(page, 0, "monaco-editor-block-input");
      await page
        .getByTestId("monaco-editor-block-input")
        .getByRole("textbox", { name: "Editor content" })
        .focus();
      await page.keyboard.type("puts 1");
      await page.keyboard.press("Enter");
      await page.keyboard.type("puts 2");
      await page.getByRole("button", { name: "行分割して生成" }).click();

      // ダミーブロックを1つ追加し、内容を入力する
      // （空ブロックのまま送信するとback側が汎用エラーで弾くため、
      // CodeBlockEditor.tsx は確認画面へ進むボタンを無効化する。
      // ダミーブロックも例外ではなく内容の入力が必須）
      await page.getByRole("button", { name: "ダミーブロックを追加" }).click();
      await page.getByRole("textbox", { name: "block-content-2", exact: true }).fill("puts 999");

      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("reorder-check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();

      await expect.poll(() => capturedBody).toEqual({
        sangaku: { title: "test_title", description: "test_description", difficulty: "normal" },
        code_blocks: [
          { content: "puts 1", correct_position: 1 },
          { content: "puts 2", correct_position: 2 },
          { content: "puts 999", correct_position: null },
        ],
      });
    });

    // 並べ替え算額を保存でき、フラッシュメッセージ付きでリダイレクトされる
    test("should allow me to save a reorder sangaku and be redirected with a flash message", async ({ page, msw }) => {
      const backendResponse = {
        data: {
          id: "1",
          type: "sangaku",
          attributes: {
            title: "test_title",
            description: "test_description",
            difficulty: "normal",
            kind: "reorder",
            source: null,
            inputs: [],
            author_name: "test",
            shrine_name: null,
            code_blocks: [],
          },
          relationships: { user: { data: { id: "1", type: "user" } }, shrine: { data: null } },
        },
      };
      msw.use(
        http.post(`${apiUrl}/api/v1/user/reorder_sangakus`, () => {
          return HttpResponse.json(backendResponse, { status: 200 });
        }),
      );

      await setSession(page);
      await page.goto("/sangakus/create?kind=reorder");
      await page.getByLabel("タイトル").fill("test_title");
      await page.getByLabel("問題文").fill("test_description");
      await waitForMonacoEditor(page, 0, "monaco-editor-block-input");
      await page
        .getByTestId("monaco-editor-block-input")
        .getByRole("textbox", { name: "Editor content" })
        .focus();
      await page.keyboard.type("puts 1");
      await page.keyboard.press("Enter");
      await page.keyboard.type("puts 2");
      await page.getByRole("button", { name: "行分割して生成" }).click();
      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("reorder-check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();

      await expect(page).toHaveURL("/user/sangakus");
      const flash = page.getByTestId("flash-message");
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("算額を作成しました。神社の100m以内で奉納すると公開されます");
    });

    // 並べ替え算額の送信に失敗すると、フィールドエラーが見える
    test("should allow me to see field errors when reorder sangaku submission fails", async ({ page, msw }) => {
      msw.use(
        http.post(`${apiUrl}/api/v1/user/reorder_sangakus`, () => {
          return HttpResponse.json(
            {
              errors: [
                ["title", ["を入力してください"]],
                ["description", ["を入力してください"]],
                ["difficulty", ["を入力してください"]],
              ],
            },
            { status: 400 },
          );
        }),
      );

      await setSession(page);
      await page.goto("/sangakus/create?kind=reorder");
      await waitForMonacoEditor(page, 0, "monaco-editor-block-input");
      await page
        .getByTestId("monaco-editor-block-input")
        .getByRole("textbox", { name: "Editor content" })
        .focus();
      await page.keyboard.type("puts 1");
      await page.keyboard.press("Enter");
      await page.keyboard.type("puts 2");
      await page.getByRole("button", { name: "行分割して生成" }).click();
      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("reorder-check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();

      await expect(page.getByTestId("titleError")).toHaveText("を入力してください");
      await expect(page.getByTestId("descriptionError")).toHaveText("を入力してください");
      await expect(page.getByTestId("difficultyError")).toHaveText("を入力してください");
    });
  });

  // 1 日の上限に達したとき
  test.describe("when daily limit is reached", () => {
    test.use({
      mswHandlers: [
        [
          http.get(`${apiUrl}/up`, () => {
            return HttpResponse.json({ message: "success" });
          }),
          http.get(`${apiUrl}/api/v1/user/code_sangakus/generate_source_usage`, () => {
            return HttpResponse.json(
              { used: 5, limit: 5, remaining: 0, reset_at: "2026-04-12T18:00:00Z" },
              { status: 200 },
            );
          }),
          http.all("*", () => passthrough()),
        ],
        { scope: "test" },
      ],
    });

    // 残りが 0 のとき、生成ボタンをクリックできない
    test("should not allow me to click the generate button when remaining is 0", async ({ page }) => {
      await setSession(page);
      await page.goto("/sangakus/create?kind=code");

      // 残りの回数が読み込まれてから確認する。読み込み前の無効と区別するため
      await expect(page.getByText(/本日の残り生成回数: 0 \/ 5/)).toBeVisible();
      await waitForHydration(page.getByLabel("問題文"));
      await page.getByLabel("問題文").fill("問題文を入力");
      const generateButton = page.getByRole("button", { name: "問題文からコードを生成" });
      await expect(generateButton).toBeDisabled();
    });
  });
});
