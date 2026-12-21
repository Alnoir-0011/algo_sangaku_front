import { test, expect } from "@/tests/fixtures.ct";
import { ConfirmModalWithReorderDetail } from "./ConfirmModalStories";
import { codeSangaku, shrine } from "./ConfirmModalFixtures";
import { SUBMIT_FAILURE_MESSAGE_TEXT } from "@/tests/__helpers__/submit-failure";

// ConfirmModal の位置情報の取得と、奉納の送信。表示とレイアウトは ConfirmModal.spec.tsx で扱う。
//
// MUI Modal は React Portal で document.body 直下にレンダリングされるため、
// マウント済みコンポーネントのルート配下に限定される component.getByTestId/getByRole
// ではなく、ページ全体を対象にする page.getByTestId/getByRole を使う。

// 位置情報の許可が拒否されたとき
test.describe("when the location permission is denied", () => {
  test.use({ permissions: [] });

  // 位置情報の許可が拒否されると getLocation が reject される。捕まえないと
  // 未処理の reject になるため、ログに残して握ることを確認する。
  // 位置情報の許可が拒否されたとき、未処理の reject が発生しない
  test("should not allow me to cause an unhandled rejection when the location permission is denied", async ({
    mount,
    page,
  }) => {
    // Arrange
    const pageErrors: Error[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error));
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });

    // Act
    await mount(
      <ConfirmModalWithReorderDetail data={codeSangaku} shrine={shrine} />,
    );

    // Assert
    await expect
      .poll(() =>
        consoleErrors.some((text) =>
          text.includes("[ConfirmModal] getLocation error"),
        ),
      )
      .toBe(true);
    expect(pageErrors).toEqual([]);
  });
});

// 位置情報が利用できないとき
test.describe("when the location is not available", () => {
  test.use({ permissions: [] });

  // 位置情報の許可が拒否されたとき、奉納できない
  test("should not allow me to dedicate when the location permission is denied", async ({
    mount,
    page,
  }) => {
    // Arrange
    await mount(
      <ConfirmModalWithReorderDetail data={codeSangaku} shrine={shrine} />,
    );

    // Assert
    await expect(
      page.getByText(
        "位置情報を取得できないため奉納できません。ブラウザの位置情報の許可を確認してください",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "この算額を奉納する" }),
    ).toBeDisabled();
  });
});

// 位置情報が許可されているとき
test.describe("when the location permission is granted", () => {
  test.use({
    geolocation: { latitude: 35.6809591, longitude: 139.7673068 },
    permissions: ["geolocation"],
  });

  // 位置情報を取得した後、奉納ボタンが有効で見える
  test("should allow me to see the dedicate button enabled after the location is obtained", async ({
    mount,
    page,
  }) => {
    // Arrange
    await mount(
      <ConfirmModalWithReorderDetail data={codeSangaku} shrine={shrine} />,
    );

    // Assert
    await expect(
      page.getByRole("button", { name: "この算額を奉納する" }),
    ).toBeEnabled();
    await expect(page.getByText("位置情報を取得できないため")).toHaveCount(0);
  });
});

// 奉納を送信するとき
test.describe("when I submit the dedication", () => {
  test.use({
    geolocation: { latitude: 35.6809591, longitude: 139.7673068 },
    permissions: ["geolocation"],
  });

  // 奉納中に奉納ボタンをダブルクリックしても、二重に奉納できない
  test("should not allow me to dedicate twice when I double-click the dedicate button while dedicating", async ({
    mount,
    page,
  }) => {
    // Arrange
    await mount(
      <ConfirmModalWithReorderDetail data={codeSangaku} shrine={shrine} />,
      { hooksConfig: { actionHold: true } },
    );
    const submitButton = page.getByRole("button", {
      name: "この算額を奉納する",
    });

    // Act
    await submitButton.dblclick();

    // Assert
    await expect(submitButton).toBeDisabled();
    await page.evaluate(() => window.__releaseActions?.());
    await expect(submitButton).toBeHidden();
    const calls = await page.evaluate(
      () => window.__actionCalls?.dedicateSangaku ?? 0,
    );
    expect(calls).toBe(1);
  });

  // 奉納中にフォームが再送信されても、二重に奉納できない
  test("should not allow me to dedicate twice when the form is submitted again while dedicating", async ({
    mount,
    page,
  }) => {
    // Arrange
    await mount(
      <ConfirmModalWithReorderDetail data={codeSangaku} shrine={shrine} />,
      { hooksConfig: { actionHold: true } },
    );
    const submitButton = page.getByRole("button", {
      name: "この算額を奉納する",
    });
    await submitButton.click();
    await expect(submitButton).toBeDisabled();

    // Act
    // disabled のボタンを経由せずに、フォームを直接送信する
    await page.evaluate(() => document.querySelector("form")?.requestSubmit());

    // Assert
    await page.evaluate(() => window.__releaseActions?.());
    await expect(submitButton).toBeHidden();
    const calls = await page.evaluate(
      () => window.__actionCalls?.dedicateSangaku ?? 0,
    );
    expect(calls).toBe(1);
  });

  // 奉納中は、戻るボタンが無効になる
  test("should not allow me to click the back button while dedicating", async ({
    mount,
    page,
  }) => {
    // Arrange
    await mount(
      <ConfirmModalWithReorderDetail data={codeSangaku} shrine={shrine} />,
      { hooksConfig: { actionHold: true } },
    );
    const submitButton = page.getByRole("button", {
      name: "この算額を奉納する",
    });

    // Act
    await submitButton.click();
    await expect(submitButton).toBeDisabled();

    // Assert
    await expect(page.getByRole("button", { name: "戻る" })).toBeDisabled();
    await page.evaluate(() => window.__releaseActions?.());
    await expect(submitButton).toBeHidden();
  });

  // 奉納中は、Escape キーでもモーダルを閉じられない
  test("should not allow me to close the modal with the Escape key while dedicating", async ({
    mount,
    page,
  }) => {
    // Arrange
    await mount(
      <ConfirmModalWithReorderDetail data={codeSangaku} shrine={shrine} />,
      { hooksConfig: { actionHold: true } },
    );
    const submitButton = page.getByRole("button", {
      name: "この算額を奉納する",
    });
    await submitButton.click();
    await expect(submitButton).toBeDisabled();

    // Act
    await page.keyboard.press("Escape");

    // Assert
    await expect(submitButton).toBeVisible();
    await page.evaluate(() => window.__releaseActions?.());
    await expect(submitButton).toBeHidden();
  });

  // リクエストが失敗したとき、奉納ボタンが再び有効で見える
  test("should allow me to see the dedicate button enabled again when the request fails", async ({
    mount,
    page,
  }) => {
    // Arrange
    const pageErrors: Error[] = [];
    page.on("pageerror", (error) => pageErrors.push(error));
    await mount(
      <ConfirmModalWithReorderDetail data={codeSangaku} shrine={shrine} />,
      { hooksConfig: { actionRejectCount: 1 } },
    );
    const submitButton = page.getByRole("button", {
      name: "この算額を奉納する",
    });

    // Act
    await submitButton.click();

    // Assert
    // 失敗の通知が出てから確認する。reject の処理が終わる前に確認すると、空振りで通る
    await expect(page.getByTestId("flash-message")).toHaveText(
      SUBMIT_FAILURE_MESSAGE_TEXT,
    );
    await expect(submitButton).toBeEnabled();
    expect(pageErrors).toEqual([]);
  });

  // リクエストが失敗したとき、モーダルの上に失敗メッセージが見える
  test("should allow me to see the failure message above the modal when the request fails", async ({
    mount,
    page,
  }) => {
    // Arrange
    await mount(
      <ConfirmModalWithReorderDetail data={codeSangaku} shrine={shrine} />,
      { hooksConfig: { actionRejectCount: 1 } },
    );

    // Act
    await page.getByRole("button", { name: "この算額を奉納する" }).click();

    // Assert
    const notice = page.getByTestId("flash-message");
    await expect(notice).toHaveText(SUBMIT_FAILURE_MESSAGE_TEXT);
    // モーダルの背後に隠れていれば、click はモーダルに遮られて失敗する。
    // getByRole を使わないのは、モーダルが開いている間、通知を含むルートコンテナに
    // aria-hidden が付き、getByRole では見つからないため。
    await notice.getByLabel("Close").click();
    await expect(notice).toHaveCount(0);
  });
});
