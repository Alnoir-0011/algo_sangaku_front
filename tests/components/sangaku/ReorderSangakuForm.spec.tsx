import { test, expect } from "@/tests/fixtures.ct";
import ReorderSangakuForm from "@/app/ui/sangaku/reorder/ReorderSangakuForm";
import { ReorderSangakuFormWithHeldAction } from "./ReorderSangakuFormStories";

const initialState = {
  values: { title: "test_title", description: "test_description" },
};

// ReorderSangakuForm
test.describe("ReorderSangakuForm", () => {
  // 初期 state にタイトルがあるとき、タイトルが入力済みで見える
  test("should allow me to see pre-filled title when initial state has a title", async ({
    mount,
  }) => {
    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[]}
      />,
    );

    await expect(component.getByLabel("タイトル")).toHaveValue("test_title");
  });

  // 初期の説明が渡されたとき、説明が入力済みで見える
  test("should allow me to see pre-filled description when initial description is given", async ({
    mount,
  }) => {
    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[]}
      />,
    );

    await expect(component.getByLabel("問題文")).toHaveValue(
      "test_description",
    );
  });

  // 初期の難易度が渡されたとき、選択中の難易度ラベルが見える
  test("should allow me to see selected difficulty label when initial difficulty is given", async ({
    mount,
  }) => {
    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[]}
      />,
    );

    // SangakuForm.tsx と同じ非native MUI Select（隠しinput方式）のため、
    // toHaveValue ではなく選択中の表示テキストで検証する
    await expect(component.getByRole("combobox")).toHaveText("普通");
  });

  // 別の選択肢を選んだとき、難易度のセレクトの値を変更できる
  test("should allow me to change difficulty select value when a different option is selected", async ({
    mount,
    page,
  }) => {
    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[]}
      />,
    );

    await component.getByRole("combobox").click();
    // "難しい" は "とても難しい" にも部分一致するため exact: true で区別する
    await page.getByRole("option", { name: "難しい", exact: true }).click();

    await expect(component.getByRole("combobox")).toHaveText("難しい");
  });

  // initialBlocks が渡されたとき、初期のコードブロックが見える
  test("should allow me to see initial code blocks when initialBlocks is given", async ({
    mount,
  }) => {
    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[
          { content: "puts 1", isDummy: false },
          { content: "puts 2", isDummy: false },
        ]}
      />,
    );

    await expect(component.getByRole("textbox", { name: "block-content-0", exact: true })).toHaveValue(
      "puts 1",
    );
    await expect(component.getByRole("textbox", { name: "block-content-1", exact: true })).toHaveValue(
      "puts 2",
    );
  });

  // state にタイトル・説明・難易度のエラーがあるとき、各フィールドのエラーが見える
  test("should allow me to see field errors when state has errors for title, description, and difficulty", async ({
    mount,
  }) => {
    const errorState = {
      errors: {
        title: ["を入力してください"],
        description: ["を入力してください"],
        difficulty: ["を入力してください"],
      },
    };

    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={errorState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[]}
      />,
    );

    await expect(component.getByTestId("titleError")).toHaveText(
      "を入力してください",
    );
    await expect(component.getByTestId("descriptionError")).toHaveText(
      "を入力してください",
    );
    await expect(component.getByTestId("difficultyError")).toHaveText(
      "を入力してください",
    );
  });

  // 説明を複数回入力したとき、最新の説明が送信される
  test("should allow me to submit the latest description when the field is filled more than once", async ({
    mount,
    page,
  }) => {
    // Arrange
    let submittedDescription: string | undefined;
    const component = await mount(
      <ReorderSangakuForm
        action={async (_prevState, _formData, _difficulty, description) => {
          submittedDescription = description;
          return {};
        }}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[
          { content: "puts 1", isDummy: false },
          { content: "puts 2", isDummy: false },
        ]}
      />,
    );
    const descriptionField = component.getByLabel("問題文");

    // Act
    await descriptionField.fill("new description");
    await descriptionField.fill("another description");
    await component.getByRole("button", { name: "確認画面へ" }).click();
    // MUI Modal は Portal で document.body 直下に描画されるため
    // component.getByRole ではなく page.getByRole を使う
    await page.getByRole("button", { name: "保存する" }).click();

    // Assert
    await expect.poll(() => submittedDescription).toBe("another description");
  });

  // フォームが描画されたとき、確認ボタンが見える
  test("should allow me to see a confirm button when the form is rendered", async ({
    mount,
  }) => {
    // Arrange
    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[]}
      />,
    );

    // Assert
    await expect(
      component.getByRole("button", { name: "確認画面へ" }),
    ).toBeVisible();
  });

  // ブロックがまだ生成されていないとき、コードブロック最小数の警告が見えない
  test("should not allow me to see the min code blocks warning when no blocks have been generated yet", async ({
    mount,
  }) => {
    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[]}
      />,
    );

    await expect(
      component.getByTestId("minCodeBlocksWarning"),
    ).not.toBeVisible();
  });

  // 正解ブロックが 2 つ未満のとき、確認に進めない
  test("should not allow me to proceed to confirmation when there are fewer than two correct blocks", async ({
    mount,
  }) => {
    // Arrange
    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[{ content: "puts 1", isDummy: false }]}
      />,
    );

    // Assert
    await expect(
      component.getByRole("button", { name: "確認画面へ" }),
    ).toBeDisabled();
    await expect(component.getByTestId("minCodeBlocksWarning")).toBeVisible();
  });

  // 正解ブロックが 2 つ以上あるとき、確認に進める
  test("should allow me to proceed to confirmation when there are two or more correct blocks", async ({
    mount,
  }) => {
    // Arrange
    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[
          { content: "puts 1", isDummy: false },
          { content: "puts 2", isDummy: false },
        ]}
      />,
    );

    // Assert
    await expect(
      component.getByRole("button", { name: "確認画面へ" }),
    ).toBeEnabled();
    await expect(
      component.getByTestId("minCodeBlocksWarning"),
    ).not.toBeVisible();
  });

  // 確認ボタンをクリックしたとき、確認モーダルを開ける
  test("should allow me to open the confirmation modal when I click the confirm button", async ({
    mount,
    page,
  }) => {
    // Arrange
    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[
          { content: "puts 1", isDummy: false },
          { content: "puts 2", isDummy: false },
        ]}
      />,
    );

    // Act
    await component.getByRole("button", { name: "確認画面へ" }).click();

    // Assert
    // MUI Modal は Portal で document.body 直下に描画されるため
    // component.getByTestId ではなく page.getByTestId を使う
    await expect(
      page.getByTestId("reorder-check-page-modal"),
    ).toBeVisible();
  });

  // state に code_blocks のエラーがあるとき、code_blocks のエラーが見える
  test("should allow me to see a code_blocks error when state has a code_blocks error", async ({
    mount,
  }) => {
    const component = await mount(
      <ReorderSangakuForm
        action={async () => ({})}
        initialState={{
          errors: { code_blocks: ["は正解ブロックを2個以上指定してください"] },
        }}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[
          { content: "puts 1", isDummy: false },
          { content: "puts 2", isDummy: false },
        ]}
      />,
    );

    await expect(component.getByTestId("codeBlocksError")).toHaveText(
      "は正解ブロックを2個以上指定してください",
    );
  });

  // 確認モーダル内の保存ボタンをクリックしたとき、フォームを送信できる
  test("should allow me to submit the form when I click the save button inside the confirmation modal", async ({
    mount,
    page,
  }) => {
    // Arrange
    let actionCalled = false;
    const component = await mount(
      <ReorderSangakuForm
        action={async () => {
          actionCalled = true;
          return {};
        }}
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[
          { content: "puts 1", isDummy: false },
          { content: "puts 2", isDummy: false },
        ]}
      />,
    );

    // Act
    await component.getByRole("button", { name: "確認画面へ" }).click();
    // MUI Modal は Portal で document.body 直下に描画されるため
    // component.getByRole ではなく page.getByRole を使う
    await page.getByRole("button", { name: "保存する" }).click();

    // Assert
    await expect.poll(() => actionCalled).toBe(true);
  });

  // アクション実行中に保存ボタンをダブルクリックしても、フォームを二重送信できない
  test("should not allow me to submit the form twice when I double-click the save button while the action is running", async ({
    mount,
    page,
  }) => {
    // Arrange
    const component = await mount(
      <ReorderSangakuFormWithHeldAction
        initialState={initialState}
        initialDescription="test_description"
        initialDifficulty="normal"
        initialBlocks={[
          { content: "puts 1", isDummy: false },
          { content: "puts 2", isDummy: false },
        ]}
      />,
      { hooksConfig: { actionHold: true } },
    );
    await component.getByRole("button", { name: "確認画面へ" }).click();
    const saveButton = page.getByRole("button", { name: "保存する" });

    // Act
    await saveButton.dblclick();

    // Assert
    await expect(saveButton).toBeDisabled();
    await page.evaluate(() => window.__releaseActions?.());
    await expect(saveButton).toBeHidden();
    const actionCallCount = await page.evaluate(
      () => window.__actionCalls?.formAction ?? 0,
    );
    expect(actionCallCount).toBe(1);
  });
});
