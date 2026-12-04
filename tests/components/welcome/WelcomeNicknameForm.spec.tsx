import { test, expect } from "@/tests/fixtures.ct";
import WelcomeNicknameForm from "@/app/ui/welcome/WelcomeNicknameForm";

// WelcomeNicknameForm（初回ログイン時のニックネーム設定フォーム）
test.describe("WelcomeNicknameForm", () => {
  // テキストフィールドに、初期のニックネームが見える
  test("should allow me to see the initial nickname in the text field", async ({ mount }) => {
    // Arrange & Act
    const component = await mount(
      <WelcomeNicknameForm nickname="test nickname" callbackUrl="/" />,
    );

    // Assert
    const textbox = component.getByRole("textbox", { name: "ニックネーム" });
    await expect(textbox).toBeVisible();
    await expect(textbox).toHaveValue("test nickname");
  });

  // フォームに、戻り先の URL が hidden の値として含まれている
  test("should allow me to submit the callbackUrl as a hidden field value", async ({ mount }) => {
    // Arrange & Act
    const component = await mount(
      <WelcomeNicknameForm
        nickname="test nickname"
        callbackUrl="/user/profile?tab=1"
      />,
    );

    // Assert
    const hidden = component.locator('input[type="hidden"][name="callbackUrl"]');
    await expect(hidden).toHaveCount(1);
    await expect(hidden).toHaveValue("/user/profile?tab=1");
  });

  // 送信中に 保存 ボタンをダブルクリックしても、二重送信できない
  test("should not allow me to submit twice when I double-click the 保存 button while sending", async ({
    mount,
    page,
  }) => {
    // Arrange
    await mount(
      <WelcomeNicknameForm nickname="test nickname" callbackUrl="/" />,
      { hooksConfig: { actionHold: true } },
    );
    const button = page.getByRole("button", { name: "保存" });

    // Act
    await button.dblclick();

    // Assert
    await expect(button).toBeDisabled();
    await page.evaluate(() => window.__releaseActions?.());
    await expect(button).toBeEnabled();
    const calls = await page.evaluate(
      () => window.__actionCalls?.setupNickname ?? 0,
    );
    expect(calls).toBe(1);
  });
});
