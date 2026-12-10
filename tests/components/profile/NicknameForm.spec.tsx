import { test, expect } from "@/tests/fixtures.ct";
import NicknameForm from "@/app/ui/profile/NicknameForm";

// NicknameForm（ニックネームのフォーム）
test.describe("NicknameForm", () => {
  // テキストフィールドに、初期のニックネームが見える
  test("should allow me to see the initial nickname in the text field", async ({ mount }) => {
    const component = await mount(<NicknameForm nickname="test nickname" />);
    const textbox = component.getByRole("textbox", { name: "ニックネーム" });
    await expect(textbox).toBeVisible();
    await expect(textbox).toHaveValue("test nickname");
  });

  // 送信後に state.values が無いとき、ニックネームが prop の値に戻るのが見える
  // （エラー時に入力値が残ることは、E2E の tests/e2e/user/profile/page.spec.ts で確認する。
  // モックの updateProfile は {} 固定で、CT では state.values を返す場合を作れない）
  test("should allow me to see the nickname return to the prop value when the submitted state has no values", async ({ mount }) => {
    // updateProfile モックは {} を返す（state.values が undefined）ので
    // state.values?.nickname ?? nickname の ?? 右辺（nickname prop）が使われる
    const component = await mount(<NicknameForm nickname="test nickname" />);
    const textbox = component.getByRole("textbox", { name: "ニックネーム" });
    await textbox.fill("changed");
    await component.getByRole("button", { name: "保存" }).click();
    // フォーム送信後、state.values が undefined のため nickname prop にフォールバック
    await expect(textbox).toHaveValue("test nickname", { timeout: 5000 });
  });
});
