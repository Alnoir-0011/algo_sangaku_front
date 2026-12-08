import { setSession } from "@/tests/__helpers__/signin";
import { getMonacoEditorValue, setMonacoEditorValue, waitForHydration, waitForInteractive, waitForMonacoEditor } from "@/tests/__helpers__/hydration";
import {
  test,
  expect,
  http,
  HttpResponse,
  passthrough,
} from "@/tests/e2e/fixtures.msw";

const apiUrl = process.env.API_URL;

// /user/sangakus/[id]/edit
test.describe("/user/sangakus/[id]/edit", () => {
  // サインイン前
  test.describe("before signin", () => {
    // サインインせずに算額編集ページへアクセスできず、サインインページへリダイレクトされる
    test("should not allow me to visit sangaku edit page without signing in and redirect to signin", async ({ page }) => {
      await page.goto("/user/sangakus/1/edit");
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
          http.get(`${apiUrl}/up`, () => {
            return HttpResponse.json({
              message: "success",
            });
          }),
          http.get(`${apiUrl}/api/v1/user/sangakus/1`, () => {
            return HttpResponse.json(
              {
                data: {
                  id: "1",
                  type: "sangaku",
                  attributes: {
                    title: "before_edit",
                    description: "test_description",
                    source: 'input = gets.chomp\nputs "test #{input}',
                    difficulty: "normal",
                    inputs: [
                      {
                        id: 1,
                        content: "example",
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
                  },
                },
              },
              { status: 200 },
            );
          }),
          http.get(`${apiUrl}/api/v1/user/sangakus/999`, () => {
            return HttpResponse.json({}, { status: 404 });
          }),
          http.get(`${apiUrl}/api/v1/user/code_sangakus/generate_source_usage`, () => {
            return HttpResponse.json(
              { used: 0, limit: 5, remaining: 5, reset_at: "2026-04-12T18:00:00Z" },
              { status: 200 },
            );
          }),
          http.get(`${apiUrl}/api/v1/user/sangakus`, () => {
            return HttpResponse.json(
              { data: [] },
              { status: 200, headers: { "total-pages": "0", "current-page": "1", "total-count": "0" } },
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

    // 確認モーダルに、編集した内容が反映されて見える
    test("should allow me to see edited content reflected in the confirmation modal", async ({ page }) => {
      await setSession(page);

      await page.goto("/user/sangakus/1/edit");
      await page.getByLabel("タイトル").fill("test_changed");
      await page.getByLabel("問題文").fill("changed_description");
      await waitForMonacoEditor(page);
      await setMonacoEditorValue(page, 'input = gets.chomp\nputs "test changed #{input}"');
      await page.getByRole("button", { name: "確認画面へ" }).click();
      const checkModal = page.getByTestId("check-page-modal");
      await expect(checkModal).toBeVisible();
      await waitForMonacoEditor(page, 0, "check-page-editor");
      await expect
        .poll(() => getMonacoEditorValue(page, 0, "check-page-editor"))
        .toBe('input = gets.chomp\nputs "test changed #{input}"');
      const resultText = page.getByTestId("result-1");
      await expect(resultText).toBeVisible();
    });

    // 編集した算額を保存でき、フラッシュメッセージ付きでリダイレクトされる
    test("should allow me to save edited sangaku and be redirected with flash message", async ({ page, msw }) => {
      msw.use(
        http.patch(`${apiUrl}/api/v1/user/code_sangakus/1`, () => {
          return HttpResponse.json(
            {
              data: {
                id: "1",
                type: "sangaku",
                attributes: {
                  title: "changed_title",
                  description: "test_description",
                  source: 'input = gets.chomp\nputs "test #{input}',
                  difficulty: "difficult",
                  inputs: [{ id: 1, content: "example" }],
                },
                relationships: { user: { data: { id: "70", type: "user" } } },
              },
            },
            { status: 200 },
          );
        }),
      );

      await setSession(page);
      await page.goto("/user/sangakus/1/edit");
      await waitForMonacoEditor(page);
      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();
      await expect(page).toHaveURL("/user/sangakus");
      const flash = page.getByTestId('flash-message');
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("算額を更新しました");
    });

    // back issue #365: 編集画面を開いた後、保存前に別タブ等で奉納された場合、
    // 保存時に back から 403 が返る。編集画面に留まらず一覧へ戻し、理由を伝える
    // 算額が奉納済みになったため保存が 403 を返したとき、理由付きで一覧へリダイレクトされる
    test("should allow me to see the list with a reason when saving returns 403 because the sangaku became dedicated", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.patch(`${apiUrl}/api/v1/user/code_sangakus/1`, () => {
          return HttpResponse.json(
            {
              message: "Forbidden",
              errors: ["この算額は奉納済みのため更新できません"],
            },
            { status: 403 },
          );
        }),
      );

      await setSession(page);
      await page.goto("/user/sangakus/1/edit");
      await waitForMonacoEditor(page);
      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();

      await expect(page).toHaveURL("/user/sangakus");
      const flash = page.getByTestId("flash-message");
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("この算額は奉納済みのため更新できません");
    });

    // 説明が空のとき、生成ボタンをクリックできない
    test("should not allow me to click the generate button when description is empty", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.patch(`${apiUrl}/api/v1/user/code_sangakus/1`, () => {
          return HttpResponse.json({}, { status: 200 });
        }),
      );

      await setSession(page);
      await page.goto("/user/sangakus/1/edit");
      await waitForMonacoEditor(page);
      await waitForInteractive(page.getByLabel("問題文"));

      // 初期値（"test_description"）が入っているのでボタンは有効
      const generateButton = page.getByRole("button", {
        name: "問題文からコードを生成",
      });
      await expect(generateButton).toBeEnabled({ timeout: 10_000 });

      // 問題文を空にするとボタンが無効になる
      await page.getByLabel("問題文").fill("");
      await expect(generateButton).toBeDisabled();
    });

    // 説明を入力し直した後、再び生成ボタンをクリックできる
    test("should allow me to click the generate button again after refilling description", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.patch(`${apiUrl}/api/v1/user/code_sangakus/1`, () => {
          return HttpResponse.json({}, { status: 200 });
        }),
      );

      await setSession(page);
      await page.goto("/user/sangakus/1/edit");
      await waitForMonacoEditor(page);
      await waitForInteractive(page.getByLabel("問題文"));

      const generateButton = page.getByRole("button", {
        name: "問題文からコードを生成",
      });

      // 問題文を空にするとボタンが無効になる
      await page.getByLabel("問題文").fill("");
      await expect(generateButton).toBeDisabled();

      // 再度入力するとボタンが有効になる
      await page.getByLabel("問題文").fill("問題文を入力");
      await expect(generateButton).toBeEnabled({ timeout: 10_000 });
    });

    // 生成されたコードが Monaco Editor に反映されて見える
    test("should allow me to see generated code reflected in Monaco Editor", async ({ page, msw }) => {
      const generatedSource =
        "# 対応言語: Ruby\nn = gets.chomp.to_i\nputs (1..n).sum";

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
      await page.goto("/user/sangakus/1/edit");
      await waitForMonacoEditor(page);
      await waitForInteractive(page.getByLabel("問題文"));

      const generateButton = page.getByRole("button", { name: "問題文からコードを生成" });
      await expect(generateButton).toBeEnabled({ timeout: 10_000 });
      await generateButton.click();

      // ローディング完了後にボタンが再び有効になる
      await expect(generateButton).toBeEnabled({ timeout: 10_000 });

      // 生成されたコードがMonaco Editorに反映されているか確認
      await expect(page.getByTestId("monaco-editor-source")).toContainText("対応言語: Ruby", { timeout: 10_000 });
    });

    // 生成されたソースコードで算額を保存できる
    test("should allow me to save sangaku with generated source code", async ({ page, msw }) => {
      const generatedSource =
        "# 対応言語: Ruby\nn = gets.chomp.to_i\nputs (1..n).sum";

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
        http.patch(`${apiUrl}/api/v1/user/code_sangakus/1`, () => {
          return HttpResponse.json(
            {
              data: {
                id: "1",
                type: "sangaku",
                attributes: {
                  title: "before_edit",
                  description: "test_description",
                  source: generatedSource,
                  difficulty: "normal",
                  inputs: [{ id: 1, content: "example" }],
                },
                relationships: { user: { data: { id: "1", type: "user" } } },
              },
            },
            { status: 200 },
          );
        }),
      );

      await setSession(page);
      await page.goto("/user/sangakus/1/edit");
      await waitForMonacoEditor(page);
      await waitForInteractive(page.getByLabel("問題文"));

      await page.getByRole("button", { name: "問題文からコードを生成" }).click();
      await expect(page.getByRole("button", { name: "問題文からコードを生成" })).toBeEnabled({ timeout: 10_000 });

      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("check-page-editor")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();
      await expect(page).toHaveURL("/user/sangakus");
      const flash = page.getByTestId('flash-message');
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("算額を更新しました");
    });

    // 存在しない算額の編集ページを開いて、見つからないメッセージが見える
    test("should allow me to visit non-existent sangaku edit page and see not found message", async ({ page }) => {
      await setSession(page);

      await page.goto("/user/sangakus/999/edit");
      const message = page.getByRole("heading", {
        name: "404",
      });
      await expect(message).toBeVisible();
    });

    // 残り回数付きの利用状況表示が見える
    test("should allow me to see usage indicator with remaining count", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus/1/edit");

      const usageIndicator = page.getByText(/本日の残り生成回数: 5 \/ 5/);
      await expect(usageIndicator).toBeVisible();
    });

    // 生成成功後、更新された利用回数が見える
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
      await page.goto("/user/sangakus/1/edit");
      await waitForMonacoEditor(page);
      await waitForInteractive(page.getByLabel("問題文"));

      await expect(page.getByLabel("問題文")).toHaveValue("test_description");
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
      await page.goto("/user/sangakus/1/edit");
      await waitForMonacoEditor(page);
      await waitForInteractive(page.getByLabel("問題文"));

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

    // 保存前に難易度を変更できる
    test("should allow me to change difficulty before saving", async ({ page, msw }) => {
      let capturedBody: unknown;
      msw.use(
        http.patch(`${apiUrl}/api/v1/user/code_sangakus/1`, async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json({
            data: {
              id: "1",
              type: "sangaku",
              attributes: {
                title: "before_edit",
                description: "test_description",
                source: 'input = gets.chomp\nputs "test #{input}',
                difficulty: "easy",
                inputs: [{ id: 1, content: "example" }],
              },
              relationships: { user: { data: { id: "1", type: "user" } } },
            },
          }, { status: 200 });
        }),
      );

      await setSession(page);
      await page.goto("/user/sangakus/1/edit");
      await expect(page.getByRole("combobox", { name: "難易度" })).toBeEnabled({ timeout: 10_000 });

      await page.getByRole("combobox", { name: "難易度" }).click();
      await page.getByRole("option", { name: "簡単" }).click();

      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();
      await expect(page).toHaveURL("/user/sangakus");
      const flash = page.getByTestId('flash-message');
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("算額を更新しました");
      const body = capturedBody as { sangaku?: { difficulty?: string } };
      expect(body.sangaku?.difficulty).toBe("easy");
    });

    // 更新に失敗したとき、バリデーションエラーが見える
    test("should allow me to see validation errors on failed update", async ({ page, msw }) => {
      msw.use(
        http.patch(`${apiUrl}/api/v1/user/code_sangakus/1`, () => {
          return HttpResponse.json({
            message: "Bad Request",
            errors: [
              ["title", ["を入力してください"]],
              ["description", ["を入力してください"]],
              ["source", ["を入力してください"]],
              ["fixed_inputs", ["固定入力が重複しています"]],
            ],
          }, { status: 400 });
        }),
      );

      await setSession(page);
      await page.goto("/user/sangakus/1/edit");
      await waitForMonacoEditor(page);

      await page.getByRole("button", { name: "確認画面へ" }).click();
      await page.getByRole("button", { name: "保存する" }).click();
      await expect(page).toHaveURL("/user/sangakus/1/edit");

      await expect(page.getByTestId("titleError")).toHaveText("を入力してください");
      await expect(page.getByTestId("descriptionError")).toHaveText("を入力してください");
      await expect(page.getByTestId("fixedInputsError")).toHaveText("固定入力が重複しています");
      await expect(page.getByTestId("sourceError")).toHaveText("を入力してください");
    });

    // 確認モーダルから編集画面へ戻れる
    test("should allow me to go back from the confirmation modal to the edit screen", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus/1/edit");
      await waitForMonacoEditor(page);

      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "作成画面に戻る" }).click();
      await expect(page.getByTestId("check-page-modal")).not.toBeVisible({ timeout: 3_000 });
      await expect(page.getByLabel("タイトル")).toHaveValue("before_edit");
    });

    // issue #129: 奉納済み（relationships.shrine.data が null でない）算額は
    // 編集フォームを表示せず、編集不可メッセージ＋一覧への戻り導線を表示する
    // 奉納済みの算額は編集できず、フォームの代わりに一覧へ戻るリンク付きのお知らせが見える
    test("should not allow me to edit a dedicated sangaku and should see a notice with a link back to the list instead of the form", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus/6`, () => {
          return HttpResponse.json(
            {
              data: {
                id: "6",
                type: "sangaku",
                attributes: {
                  title: "dedicated_title",
                  description: "test_description",
                  source: 'puts "test"',
                  difficulty: "normal",
                  inputs: [{ id: 1, content: "example" }],
                },
                relationships: {
                  user: { data: { id: "1", type: "user" } },
                  shrine: { data: { id: "1", type: "shrine" } },
                },
              },
            },
            { status: 200 },
          );
        }),
      );

      await setSession(page);
      await page.goto("/user/sangakus/6/edit");

      await expect(
        page.getByText("この算額は奉納済みのため更新できません"),
      ).toBeVisible();
      await expect(page.getByLabel("タイトル")).not.toBeVisible();

      await page.getByRole("link", { name: "一覧へ戻る" }).click();
      await expect(page).toHaveURL("/user/sangakus");
    });

    // back のレスポンスでは未奉納でも relationships.shrine.data: null が必ず返る
    // （キー自体が省略されることはない）。型定義どおりのこの形で通常の編集フォームが
    // 表示されることを確認する（issue #129 コードレビュー指摘）
    // shrine.data が明示的に null のとき、編集フォームが見える
    test("should allow me to see the edit form when shrine.data is explicitly null", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus/8`, () => {
          return HttpResponse.json(
            {
              data: {
                id: "8",
                type: "sangaku",
                attributes: {
                  title: "not_dedicated_title",
                  description: "test_description",
                  source: 'puts "test"',
                  difficulty: "normal",
                  inputs: [{ id: 1, content: "example" }],
                },
                relationships: {
                  user: { data: { id: "1", type: "user" } },
                  shrine: { data: null },
                },
              },
            },
            { status: 200 },
          );
        }),
      );

      await setSession(page);
      await page.goto("/user/sangakus/8/edit");

      await expect(page.getByLabel("タイトル")).toHaveValue("not_dedicated_title");
      await expect(
        page.getByText("この算額は奉納済みのため更新できません"),
      ).not.toBeVisible();
    });

    // 説明が 2000 文字を超えたとき、警告メッセージが見える
    test("should allow me to see a warning message when description exceeds 2000 characters", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus/1/edit");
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

  // 1 日の上限に達したとき
  test.describe("when daily limit is reached", () => {
    test.use({
      mswHandlers: [
        [
          http.get(`${apiUrl}/up`, () => {
            return HttpResponse.json({ message: "success" });
          }),
          http.get(`${apiUrl}/api/v1/user/sangakus/1`, () => {
            return HttpResponse.json(
              {
                data: {
                  id: "1",
                  type: "sangaku",
                  attributes: {
                    title: "before_edit",
                    description: "test_description",
                    source: 'input = gets.chomp\nputs "test #{input}',
                    difficulty: "normal",
                    inputs: [{ id: 1, content: "example" }],
                  },
                  relationships: { user: { data: { id: "1", type: "user" } } },
                },
              },
              { status: 200 },
            );
          }),
          http.get(`${apiUrl}/api/v1/user/code_sangakus/generate_source_usage`, () => {
            return HttpResponse.json(
              { used: 5, limit: 5, remaining: 0, reset_at: "2026-04-12T18:00:00Z" },
              { status: 200 },
            );
          }),
          http.get(`${apiUrl}/api/v1/user/sangakus`, () => {
            return HttpResponse.json(
              { data: [] },
              { status: 200, headers: { "total-pages": "0", "current-page": "1", "total-count": "0" } },
            );
          }),
          http.all("*", () => passthrough()),
        ],
        { scope: "test" },
      ],
    });

    // remaining が 0 のとき、生成ボタンをクリックできない
    test("should not allow me to click the generate button when remaining is 0", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus/1/edit");

      // 残りの回数が読み込まれてから確認する。読み込み前の無効と区別するため
      await expect(page.getByText(/本日の残り生成回数: 0 \/ 5/)).toBeVisible();
      // 初期値（"test_description"）が入っていてもボタンはdisabledのまま
      const generateButton = page.getByRole("button", { name: "問題文からコードを生成" });
      await expect(generateButton).toBeDisabled();
    });

    // 残り 0 を示す利用状況表示が見える
    test("should allow me to see usage indicator showing 0 remaining", async ({ page }) => {
      await setSession(page);
      await page.goto("/user/sangakus/1/edit");

      const usageIndicator = page.getByText(/本日の残り生成回数: 0 \/ 5/);
      await expect(usageIndicator).toBeVisible();
    });
  });

  // kind による分岐
  test.describe("kind branching", () => {
    test.use({
      mswHandlers: [
        [
          http.get(`${apiUrl}/up`, () => {
            return HttpResponse.json({ message: "success" });
          }),
          http.get(`${apiUrl}/api/v1/user/sangakus/2`, () => {
            return HttpResponse.json(
              {
                data: {
                  id: "2",
                  type: "sangaku",
                  attributes: {
                    title: "reorder_title",
                    description: "reorder_description",
                    difficulty: "easy",
                    kind: "reorder",
                    source: null,
                    inputs: [],
                    author_name: "test",
                    shrine_name: null,
                    code_blocks: [
                      { id: 1, content: "puts 1", correct_position: 1 },
                      { id: 2, content: "puts 2", correct_position: 2 },
                    ],
                  },
                  relationships: {
                    user: { data: { id: "1", type: "user" } },
                    shrine: { data: null },
                  },
                },
              },
              { status: 200 },
            );
          }),
          http.get(`${apiUrl}/api/v1/user/code_sangakus/generate_source_usage`, () => {
            return HttpResponse.json(
              { used: 0, limit: 5, remaining: 5, reset_at: "2026-04-12T18:00:00Z" },
              { status: 200 },
            );
          }),
          http.get(`${apiUrl}/api/v1/user/sangakus`, () => {
            return HttpResponse.json(
              { data: [] },
              { status: 200, headers: { "total-pages": "0", "current-page": "1", "total-count": "0" } },
            );
          }),
          // allow all non-mocked routes to pass through
          http.all("*", () => {
            return passthrough();
          }),
        ],
        { scope: "test" },
      ],
    });

    // kind が reorder のとき、並べ替え算額の編集フォームが見える
    test("should allow me to see reorder sangaku edit form when kind is reorder", async ({ page }) => {
      // Arrange: kind: "reorder" の算額データを返すサインイン済みユーザーとしてセッションを準備する
      await setSession(page);

      // Act: 並べ替え問題の編集ページへ遷移する
      await page.goto("/user/sangakus/2/edit");

      // Assert
      await expect(page.getByLabel("タイトル")).toHaveValue("reorder_title");
      await expect(page.getByRole("textbox", { name: "block-content-0", exact: true })).toHaveValue("puts 1");
    });

    // 編集時、正しい形のペイロードで並べ替え算額を保存できる
    test("should allow me to save reorder sangaku with correctly shaped payload when editing", async ({ page, msw }) => {
      // Arrange: GET/PATCH とも msw で扱う（page.route はサーバーコンポーネントの
      // fetch を捕捉できないため、Next.js testmode 経由の msw に統一する）
      let capturedBody: unknown;
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus/3`, () => {
          return HttpResponse.json({
            data: {
              id: "3",
              type: "sangaku",
              attributes: {
                title: "reorder_title",
                description: "reorder_description",
                difficulty: "easy",
                kind: "reorder",
                source: null,
                inputs: [],
                author_name: "test",
                shrine_name: null,
                code_blocks: [
                  { id: 1, content: "puts 1", correct_position: 1 },
                  { id: 2, content: "puts 2", correct_position: 2 },
                ],
              },
              relationships: { user: { data: { id: "1", type: "user" } }, shrine: { data: null } },
            },
          });
        }),
        http.patch(`${apiUrl}/api/v1/user/reorder_sangakus/3`, async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json(
            {
              data: {
                id: "3",
                type: "sangaku",
                attributes: {
                  title: "reorder_title",
                  description: "reorder_description",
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

      // Act: サインイン済みユーザーとして編集ページへ遷移し、保存する
      await setSession(page);
      await page.goto("/user/sangakus/3/edit");
      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("reorder-check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();

      // Assert
      await expect.poll(() => capturedBody).toEqual({
        sangaku: { title: "reorder_title", description: "reorder_description", difficulty: "easy" },
        code_blocks: [
          { content: "puts 1", correct_position: 1 },
          { content: "puts 2", correct_position: 2 },
        ],
      });
    });

    // 何も変更せずに保存したとき、ダミーブロックが correct_position null のまま保持される
    test("should allow me to preserve a dummy block as correct_position null when editing without changes", async ({
      page,
      msw,
    }) => {
      // Arrange: correct_position が null のダミーブロックを含む並べ替え算額を用意する。
      // EditReorderForm の code_blocks → CodeBlockDraft 変換（correct_position===null → isDummy:true）と、
      // ReorderSangakuForm 側の CodeBlockDraft → 送信ペイロード変換（isDummy:true → correct_position:null）が
      // 一往復して元の null を保っているかを検証する
      let capturedBody: unknown;
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus/5`, () => {
          return HttpResponse.json({
            data: {
              id: "5",
              type: "sangaku",
              attributes: {
                title: "reorder_title",
                description: "reorder_description",
                difficulty: "easy",
                kind: "reorder",
                source: null,
                inputs: [],
                author_name: "test",
                shrine_name: null,
                code_blocks: [
                  { id: 1, content: "puts 1", correct_position: 1 },
                  { id: 2, content: "puts 2", correct_position: 2 },
                  { id: 3, content: "dummy", correct_position: null },
                ],
              },
              relationships: { user: { data: { id: "1", type: "user" } }, shrine: { data: null } },
            },
          });
        }),
        http.patch(`${apiUrl}/api/v1/user/reorder_sangakus/5`, async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json(
            {
              data: {
                id: "5",
                type: "sangaku",
                attributes: {
                  title: "reorder_title",
                  description: "reorder_description",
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

      // Act: 何も編集せずそのまま保存する
      await setSession(page);
      await page.goto("/user/sangakus/5/edit");
      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("reorder-check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();

      // Assert
      await expect.poll(() => capturedBody).toEqual({
        sangaku: { title: "reorder_title", description: "reorder_description", difficulty: "easy" },
        code_blocks: [
          { content: "puts 1", correct_position: 1 },
          { content: "puts 2", correct_position: 2 },
          { content: "dummy", correct_position: null },
        ],
      });
    });

    // issue #129: kind が reorder でも、奉納済みなら EditReorderForm の代わりに
    // 共通の編集不可メッセージが表示されることを確認する
    // 奉納済みの並べ替え算額は編集できず、フォームの代わりにお知らせが見える
    test("should not allow me to edit a dedicated reorder sangaku and should see a notice instead of the form", async ({
      page,
      msw,
    }) => {
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus/7`, () => {
          return HttpResponse.json(
            {
              data: {
                id: "7",
                type: "sangaku",
                attributes: {
                  title: "dedicated_reorder_title",
                  description: "reorder_description",
                  difficulty: "easy",
                  kind: "reorder",
                  source: null,
                  inputs: [],
                  author_name: "test",
                  shrine_name: "test_shrine",
                  code_blocks: [
                    { id: 1, content: "puts 1", correct_position: 1 },
                    { id: 2, content: "puts 2", correct_position: 2 },
                  ],
                },
                relationships: {
                  user: { data: { id: "1", type: "user" } },
                  shrine: { data: { id: "1", type: "shrine" } },
                },
              },
            },
            { status: 200 },
          );
        }),
      );

      await setSession(page);
      await page.goto("/user/sangakus/7/edit");

      await expect(
        page.getByText("この算額は奉納済みのため更新できません"),
      ).toBeVisible();
      await expect(page.getByLabel("タイトル")).not.toBeVisible();
    });

    // 並べ替え算額の更新に成功したとき、フラッシュメッセージ付きでリダイレクトされる
    test("should allow me to be redirected with a flash message when reorder sangaku is updated successfully", async ({ page, msw }) => {
      // Arrange: GET/PATCH とも msw で扱う（page.route はサーバーコンポーネントの
      // fetch を捕捉できないため、Next.js testmode 経由の msw に統一する）
      msw.use(
        http.get(`${apiUrl}/api/v1/user/sangakus/4`, () => {
          return HttpResponse.json({
            data: {
              id: "4",
              type: "sangaku",
              attributes: {
                title: "reorder_title",
                description: "reorder_description",
                difficulty: "easy",
                kind: "reorder",
                source: null,
                inputs: [],
                author_name: "test",
                shrine_name: null,
                code_blocks: [
                  { id: 1, content: "puts 1", correct_position: 1 },
                  { id: 2, content: "puts 2", correct_position: 2 },
                ],
              },
              relationships: { user: { data: { id: "1", type: "user" } }, shrine: { data: null } },
            },
          });
        }),
        http.patch(`${apiUrl}/api/v1/user/reorder_sangakus/4`, () => {
          return HttpResponse.json(
            {
              data: {
                id: "4",
                type: "sangaku",
                attributes: {
                  title: "reorder_title",
                  description: "reorder_description",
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

      // Act: サインイン済みユーザーとして編集ページへ遷移し、保存する
      await setSession(page);
      await page.goto("/user/sangakus/4/edit");
      await page.getByRole("button", { name: "確認画面へ" }).click();
      await expect(page.getByTestId("reorder-check-page-modal")).toBeVisible();
      await page.getByRole("button", { name: "保存する" }).click();

      // Assert
      await expect(page).toHaveURL("/user/sangakus");
      const flash = page.getByTestId("flash-message");
      await expect(flash).toBeVisible({ timeout: 10_000 });
      await expect(flash).toContainText("算額を更新しました");
    });
  });
});
