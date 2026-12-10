import { test, expect } from "@/tests/fixtures.ct";
import { ConfirmModalWithReorderDetail } from "./ConfirmModalStories";
import type { Sangaku } from "@/app/lib/definitions";
import { codeSangaku, reorderSangaku, shrine } from "./ConfirmModalFixtures";

// kind: "code" のとき、既存どおりソースコード（Monaco）と解答チェック用入力を
// 表示することを固定化する回帰防止テスト（reorder kind の表示は次サイクルの対象）。
//
// Monaco Editor（@monaco-editor/react）は playwright-ct.config.ts の Vite alias で
// tests/__mocks__/monaco-editor.tsx に差し替えられ、data-testid="monaco-editor" の
// <div> として value をそのままテキスト描画する。
//
// MUI Modal は React Portal で document.body 直下にレンダリングされるため、
// マウント済みコンポーネントのルート配下に限定される component.getByTestId/getByRole
// ではなく、ページ全体を対象にする page.getByTestId/getByRole を使う。

test.describe("ConfirmModal", () => {
  // kind が code のとき、Monaco エディタ（モック）でソースコードが見える
  test("should allow me to see the source code in the Monaco editor when kind is code", async ({
    mount,
    page,
  }) => {
    // Arrange & Act
    await mount(
      <ConfirmModalWithReorderDetail data={codeSangaku} shrine={shrine} />,
    );

    // Assert
    await expect(page.getByTestId("monaco-editor")).toBeVisible();
    await expect(page.getByTestId("monaco-editor")).toHaveText(
      "puts 'hello'",
    );
  });

  // kind が code のとき、各入力の内容つきの 解答チェック用入力 の一覧が見える
  test("should allow me to see 解答チェック用入力 list with each input's content when kind is code", async ({
    mount,
    page,
  }) => {
    // Arrange & Act
    await mount(
      <ConfirmModalWithReorderDetail data={codeSangaku} shrine={shrine} />,
    );

    // Assert
    await expect(page.getByText("解答チェック用入力")).toBeVisible();
    await expect(page.getByTestId("result-1")).toHaveText("input_1");
    await expect(page.getByTestId("result-2")).toHaveText("input_2");
  });

  // kind が reorder のとき、正解のコードブロックが correct_position で番号付きで見える
  test("should allow me to see correct code blocks numbered by correct_position when kind is reorder", async ({
    mount,
    page,
  }) => {
    // Arrange & Act
    await mount(
      <ConfirmModalWithReorderDetail data={reorderSangaku} shrine={shrine} />,
    );

    // Assert
    // 期待する実装: reorderSangaku（一覧データ、code_blocks なし）を渡すと
    // fetchUserSangaku(data.id) の結果（モックの固定フィクスチャ）を使い、
    // 正解ブロック（correct_position 昇順で並んでいる想定）を
    // data-testid="confirm-modal-code-block-{1-based index}" のコンテナに
    // correct_position の数値ラベルと content を表示する。
    const block1 = page.getByTestId("confirm-modal-code-block-1");
    await expect(block1).toBeVisible();
    await expect(block1.getByText("1", { exact: true })).toBeVisible();
    await expect(block1).toContainText("block_content_1");

    const block2 = page.getByTestId("confirm-modal-code-block-2");
    await expect(block2).toBeVisible();
    await expect(block2.getByText("2", { exact: true })).toBeVisible();
    await expect(block2).toContainText("block_content_2");
  });

  // kind が reorder のとき、ダミーのコードブロックが ダミー ラベル付きで見える
  test("should allow me to see dummy code blocks labeled as ダミー when kind is reorder", async ({
    mount,
    page,
  }) => {
    // Arrange & Act
    await mount(
      <ConfirmModalWithReorderDetail data={reorderSangaku} shrine={shrine} />,
    );

    // Assert
    // 期待する実装: correct_position が null のブロック（ダミー）は
    // 番号の代わりに「ダミー」ラベルを表示する。
    const dummyBlock = page.getByTestId("confirm-modal-code-block-3");
    await expect(dummyBlock).toBeVisible();
    await expect(dummyBlock.getByText("ダミー", { exact: true })).toBeVisible();
    await expect(dummyBlock).toContainText("dummy_block_content");
  });

  // kind が reorder で viewport が sm 以上のとき、説明がコードブロックの左に配置されて見える
  test("should allow me to see the description positioned to the left of the code blocks when kind is reorder and viewport is sm or wider", async ({
    mount,
    page,
  }) => {
    // Arrange
    await page.setViewportSize({ width: 1000, height: 800 });

    // Act
    await mount(
      <ConfirmModalWithReorderDetail data={reorderSangaku} shrine={shrine} />,
    );

    // Assert
    const codeBlock = page.getByTestId("confirm-modal-code-block-1");
    await expect(codeBlock).toBeVisible();
    const description = page.getByTestId("confirm-modal-description");
    await expect(description).toBeVisible();

    // 実装が縦積み（description の x座標が code block 以上）に変わった場合に
    // このテストのみで検知できるよう分割した回帰防止テスト（説明文が左、コードブロックが右）。
    // boundingBox() は自動リトライが効かない1回読みのため、expect.poll でレイアウト
    // 確定を待ってから比較する。
    await expect
      .poll(async () => {
        const descriptionBox = await description.boundingBox();
        const codeBlockBox = await codeBlock.boundingBox();
        if (!descriptionBox || !codeBlockBox) return null;
        return descriptionBox.x < codeBlockBox.x;
      })
      .toBe(true);
  });

  // kind が reorder で viewport が sm 以上のとき、説明とコードブロックが同じ縦位置から始まって見える
  test("should allow me to see the description and code blocks start at the same vertical position when kind is reorder and viewport is sm or wider", async ({
    mount,
    page,
  }) => {
    // Arrange
    await page.setViewportSize({ width: 1000, height: 800 });

    // Act
    await mount(
      <ConfirmModalWithReorderDetail data={reorderSangaku} shrine={shrine} />,
    );

    // Assert
    const codeBlock = page.getByTestId("confirm-modal-code-block-1");
    await expect(codeBlock).toBeVisible();
    const description = page.getByTestId("confirm-modal-description");
    await expect(description).toBeVisible();

    // 実装が縦積みレイアウトに変わり y座標が大きくずれた場合に
    // このテストのみで検知できるよう分割した回帰防止テスト（縦にほぼ同じ位置から始まる＝縦積みでないこと）。
    // boundingBox() は自動リトライが効かない1回読みのため、expect.poll でレイアウト
    // 確定を待ってから比較する。
    await expect
      .poll(async () => {
        const descriptionBox = await description.boundingBox();
        const codeBlockBox = await codeBlock.boundingBox();
        if (!descriptionBox || !codeBlockBox) return null;
        return Math.abs(descriptionBox.y - codeBlockBox.y);
      })
      .toBeLessThan(10);
  });

  // kind が reorder のとき、sm ブレークポイント（600px）で説明とコードブロックが横並びで見える
  test("should allow me to see the description and code blocks side by side at the sm breakpoint (600px) when kind is reorder", async ({
    mount,
    page,
  }) => {
    // Arrange
    await page.setViewportSize({ width: 600, height: 800 });

    // Act
    await mount(
      <ConfirmModalWithReorderDetail data={reorderSangaku} shrine={shrine} />,
    );

    // Assert
    const codeBlock = page.getByTestId("confirm-modal-code-block-1");
    await expect(codeBlock).toBeVisible();
    const description = page.getByTestId("confirm-modal-description");
    await expect(description).toBeVisible();

    // sm ブレークポイント境界値（600px）で MUI の sm 以上判定が
    // 想定通り働いていない場合（例: 実装が md 基準の場合）に検知する境界値テスト。
    // boundingBox() は自動リトライが効かない1回読みのため、expect.poll でレイアウト
    // 確定を待ってから比較する。
    await expect
      .poll(async () => {
        const descriptionBox = await description.boundingBox();
        const codeBlockBox = await codeBlock.boundingBox();
        if (!descriptionBox || !codeBlockBox) return null;
        return descriptionBox.x < codeBlockBox.x;
      })
      .toBe(true);
  });

  // kind が code のとき、説明が primary.main のコンテナ内で Markdown として描画されて見える
  test("should allow me to see the description rendered as Markdown inside a primary.main container when kind is code", async ({
    mount,
    page,
  }) => {
    // Arrange
    const markdownCodeSangaku: Sangaku = {
      ...codeSangaku,
      attributes: {
        ...codeSangaku.attributes,
        description: "**bold_desc**",
      },
    };

    // Act
    await mount(
      <ConfirmModalWithReorderDetail data={markdownCodeSangaku} shrine={shrine} />,
    );

    // Assert
    const description = page.getByTestId("confirm-modal-description");
    await expect(description.getByRole("strong")).toHaveText("bold_desc");
    await expect(description).toHaveCSS(
      "background-color",
      "rgb(244, 206, 147)",
    );
  });

  // kind が reorder のとき、説明が primary.main のコンテナ内で Markdown として描画されて見える
  test("should allow me to see the description rendered as Markdown inside a primary.main container when kind is reorder", async ({
    mount,
    page,
  }) => {
    // Arrange
    const markdownReorderSangaku: Sangaku = {
      ...reorderSangaku,
      attributes: {
        ...reorderSangaku.attributes,
        description: "**bold_desc**",
      },
    };

    // Act
    await mount(
      <ConfirmModalWithReorderDetail data={markdownReorderSangaku} shrine={shrine} />,
    );

    // Assert
    const description = page.getByTestId("confirm-modal-description");
    await expect(description.getByRole("strong")).toHaveText("bold_desc");
    await expect(description).toHaveCSS(
      "background-color",
      "rgb(244, 206, 147)",
    );
  });

  // --- ダイアログの高さ固定・ボタン固定・カラム個別スクロール ---
  // 問題文カラムが確実に溢れるよう、十分に長い問題文を持つ算額
  const longDescription = Array.from({ length: 40 }, (_, i) => `line_${i}`).join(
    "\n\n",
  );
  const longCodeSangaku: Sangaku = {
    ...codeSangaku,
    attributes: { ...codeSangaku.attributes, description: longDescription },
  };
  const longReorderSangaku: Sangaku = {
    ...reorderSangaku,
    attributes: { ...reorderSangaku.attributes, description: longDescription },
  };

  for (const kind of ["code", "reorder"] as const) {
    const sangaku = kind === "code" ? codeSangaku : reorderSangaku;

    // kind が code と reorder のどちらでも、ダイアログの高さが viewport の高さの 85% に固定されて見える
    test(`should allow me to see the dialog height fixed to 85% of the viewport height when kind is ${kind}`, async ({
      mount,
      page,
    }) => {
      // Arrange
      await page.setViewportSize({ width: 1000, height: 800 });

      // Act
      await mount(
        <ConfirmModalWithReorderDetail data={sangaku} shrine={shrine} />,
      );

      // Assert
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      // boundingBox() は自動リトライが効かない1回読みのため、expect.poll で
      // レイアウト確定を待ってから比較する。
      await expect
        .poll(async () => {
          const box = await dialog.boundingBox();
          if (!box) return null;
          return Math.abs(box.height - 800 * 0.85);
        })
        .toBeLessThanOrEqual(1);
    });

    // viewport が低く内容があふれるとき、kind が code と reorder のどちらでも、ボタンがダイアログの下端内に収まって見える
    test(`should allow me to see the buttons stay within the dialog bottom when content overflows in a low viewport and kind is ${kind}`, async ({
      mount,
      page,
    }) => {
      // Arrange
      await page.setViewportSize({ width: 1000, height: 250 });

      // Act
      await mount(
        <ConfirmModalWithReorderDetail data={sangaku} shrine={shrine} />,
      );

      // Assert
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      const backButton = page.getByRole("button", { name: "戻る" });
      const submitButton = page.getByRole("button", {
        name: "この算額を奉納する",
      });
      await expect(backButton).toBeVisible();
      await expect(submitButton).toBeVisible();

      // boundingBox() は自動リトライが効かない1回読みのため、expect.poll で
      // レイアウト確定を待ってから、ボタンが dialog 下端・viewport 内に
      // 収まっているかをまとめて判定する。
      await expect
        .poll(async () => {
          const dialogBox = await dialog.boundingBox();
          const backBox = await backButton.boundingBox();
          const submitBox = await submitButton.boundingBox();
          if (!dialogBox || !backBox || !submitBox) return null;
          const dialogBottom = dialogBox.y + dialogBox.height;
          const backBottom = backBox.y + backBox.height;
          const submitBottom = submitBox.y + submitBox.height;
          return (
            backBottom <= dialogBottom &&
            submitBottom <= dialogBottom &&
            // ボタンが画面（viewport 高 250px）の外へはみ出さない
            backBottom <= 250 &&
            submitBottom <= 250
          );
        })
        .toBe(true);
    });
  }

  // viewport が低く内容があふれ、kind が code のとき、説明の列が、個別にスクロールできる状態で見える
  test("should allow me to see the description column scrollable when content overflows in a low viewport and kind is code", async ({
    mount,
    page,
  }) => {
    // Arrange
    await page.setViewportSize({ width: 1000, height: 250 });

    // Act
    await mount(
      <ConfirmModalWithReorderDetail data={longCodeSangaku} shrine={shrine} />,
    );

    // Assert
    const column = page.getByTestId("confirm-modal-description-column");
    await expect(column).toBeAttached();
    await expect(column).toHaveCSS("overflow-y", "auto");
    // evaluate() は自動リトライが効かない1回読みのため、expect.poll で
    // レイアウト確定を待ってから判定する。
    await expect
      .poll(() =>
        column.evaluate((el) => el.scrollHeight > el.clientHeight),
      )
      .toBe(true);
  });

  // viewport が低く内容があふれ、kind が reorder のとき、説明の列が、個別にスクロールできる状態で見える
  test("should allow me to see the description column scrollable when content overflows in a low viewport and kind is reorder", async ({
    mount,
    page,
  }) => {
    // Arrange
    await page.setViewportSize({ width: 1000, height: 250 });

    // Act
    await mount(
      <ConfirmModalWithReorderDetail data={longReorderSangaku} shrine={shrine} />,
    );

    // Assert
    const column = page.getByTestId("confirm-modal-description-column");
    await expect(column).toBeAttached();
    await expect(column).toHaveCSS("overflow-y", "auto");
    // evaluate() は自動リトライが効かない1回読みのため、expect.poll で
    // レイアウト確定を待ってから判定する。
    await expect
      .poll(() =>
        column.evaluate((el) => el.scrollHeight > el.clientHeight),
      )
      .toBe(true);
  });

  // viewport が低く内容があふれ、kind が reorder のとき、コードブロックの列が、個別にスクロールできる状態で見える
  test("should allow me to see the code blocks column scrollable when content overflows in a low viewport and kind is reorder", async ({
    mount,
    page,
  }) => {
    // Arrange
    await page.setViewportSize({ width: 1000, height: 250 });

    // Act
    await mount(
      <ConfirmModalWithReorderDetail data={reorderSangaku} shrine={shrine} />,
    );

    // Assert
    await expect(page.getByTestId("confirm-modal-code-block-1")).toBeAttached();
    const column = page.getByTestId("confirm-modal-code-blocks");
    await expect(column).toBeAttached();
    await expect(column).toHaveCSS("overflow-y", "auto");
    // evaluate() は自動リトライが効かない1回読みのため、expect.poll で
    // レイアウト確定を待ってから判定する。
    await expect
      .poll(() =>
        column.evaluate((el) => el.scrollHeight > el.clientHeight),
      )
      .toBe(true);
  });

  // kind が reorder のとき、説明のコンテナが列の高さいっぱいに広がって見える
  test("should allow me to see the description container fill the column height when kind is reorder", async ({
    mount,
    page,
  }) => {
    // Arrange
    await page.setViewportSize({ width: 1000, height: 800 });

    // Act
    await mount(
      <ConfirmModalWithReorderDetail data={reorderSangaku} shrine={shrine} />,
    );

    // Assert
    const description = page.getByTestId("confirm-modal-description");
    await expect(description).toBeVisible();
    const column = page.getByTestId("confirm-modal-description-column");
    await expect(column).toBeVisible();

    // reorder の description コンテナも code kind と同様 flexGrow を持ち、
    // 短い description でもカラムいっぱいまで背景色ボックスが伸びることを確認する。
    // boundingBox() は自動リトライが効かない1回読みのため、expect.poll で
    // レイアウト確定を待ってから比較する。
    await expect
      .poll(async () => {
        const descriptionBox = await description.boundingBox();
        const columnBox = await column.boundingBox();
        if (!descriptionBox || !columnBox) return null;
        return descriptionBox.height >= columnBox.height * 0.9;
      })
      .toBe(true);
  });

  // kind が reorder でコードブロックの読み込み中は、ローディングテキストの代わりにスケルトン 3 行が見える
  test("should allow me to see three skeleton rows instead of loading text while code blocks are loading when kind is reorder", async ({
    mount,
    page,
  }) => {
    // Act
    // fetchUserSangaku はテストファイルとは別モジュールインスタンスとして
    // ブラウザ側でバンドルされるため、hooksConfig 経由で
    // playwright/index.tsx の beforeMount から遅延を設定する
    // （fetchUserSangakuDelay を直接 import して書き換えても反映されない）。
    await mount(
      <ConfirmModalWithReorderDetail data={reorderSangaku} shrine={shrine} />,
      { hooksConfig: { fetchUserSangakuDelayMs: 2000 } },
    );

    // Assert
    const loadingContainer = page.getByTestId(
      "confirm-modal-code-blocks-loading",
    );
    await expect(loadingContainer).toBeVisible();
    await expect(
      loadingContainer.getByTestId("confirm-modal-code-block-skeleton"),
    ).toHaveCount(3);
    await expect(page.getByText("読み込み中")).toHaveCount(0);
  });

  // kind が reorder でコードブロックの取得が失敗したとき、エラーメッセージと再試行ボタンが見える
  test("should allow me to see an error message and a retry button when fetching code blocks fails and kind is reorder", async ({
    mount,
    page,
  }) => {
    // Act
    await mount(
      <ConfirmModalWithReorderDetail data={reorderSangaku} shrine={shrine} />,
      { hooksConfig: { fetchUserSangakuRejectCount: 1 } },
    );

    // Assert
    await expect(
      page.getByText("コードブロックの取得に失敗しました"),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "再試行" })).toBeVisible();
    await expect(page.getByTestId("confirm-modal-code-block-1")).toHaveCount(0);
  });

  // kind が reorder でコードブロックの取得が失敗した後、再試行ボタンをクリックすると、コードブロックが見える
  test("should allow me to see the code blocks after I click the retry button when fetching code blocks failed and kind is reorder", async ({
    mount,
    page,
  }) => {
    // Arrange
    await mount(
      <ConfirmModalWithReorderDetail data={reorderSangaku} shrine={shrine} />,
      { hooksConfig: { fetchUserSangakuRejectCount: 1 } },
    );
    await expect(page.getByRole("button", { name: "再試行" })).toBeVisible();

    // Act
    await page.getByRole("button", { name: "再試行" }).click();

    // Assert
    await expect(page.getByTestId("confirm-modal-code-block-1")).toContainText(
      "block_content_1",
    );
    await expect(
      page.getByText("コードブロックの取得に失敗しました"),
    ).toHaveCount(0);
  });
});
