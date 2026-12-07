import { test, expect } from "@/tests/fixtures.ct";
import Ema from "@/app/ui/Ema";

// Ema（絵馬）
test.describe("Ema", () => {
  // 子要素の内容が見える
  test("should allow me to see children content", async ({ mount }) => {
    const component = await mount(<Ema width={18}>テストコンテンツ</Ema>);
    await expect(component.getByText("テストコンテンツ")).toBeVisible();
  });

  // width を渡すと、その幅（rem）で内容が見える
  test("should allow me to see the content in a box of the given width", async ({
    mount,
  }) => {
    const component = await mount(<Ema width={24}>コンテンツ</Ema>);
    const content = component.getByText("コンテンツ");
    await expect(content).toBeVisible();
    await expect(content).toHaveCSS("width", "384px");
  });
});
