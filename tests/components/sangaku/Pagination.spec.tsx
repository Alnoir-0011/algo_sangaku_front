import { test, expect } from "@/tests/fixtures.ct";
import Pagination from "@/app/ui/Pagination";

// Pagination
test.describe("Pagination", () => {
  // 総ページ数が 3 のとき、ページネーションのボタンが見える
  test("should allow me to see pagination buttons when total page is 3", async ({ mount }) => {
    const component = await mount(<Pagination totalPage={3} />);
    await expect(component.getByRole("button", { name: "1ページ目（現在のページ）" })).toBeVisible();
    await expect(component.getByRole("button", { name: "2ページ目へ移動" })).toBeVisible();
    await expect(component.getByRole("button", { name: "3ページ目へ移動" })).toBeVisible();
  });

  // ページボタンをクリックすると、そのページへ遷移できる
  test("should allow me to go to the page when I click its page button", async ({ mount, page }) => {
    const component = await mount(<Pagination totalPage={3} />);
    await component.getByRole("button", { name: "2ページ目へ移動" }).click();
    await expect
      .poll(() => page.evaluate(() => window.__routerPushes))
      .toEqual(["/?page=2"]);
  });
});
