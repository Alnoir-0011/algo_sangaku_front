import { test, expect } from "@/tests/fixtures.ct";
import type { Page } from "@playwright/test";
import ShrineSearch from "@/app/ui/shrine/ShrineSearch";

// ShrineSearch は相対パスで data 層を import するため、CT の alias が効かず実物の
// fetchShrinesByLocation が動く。実装を変えずに「神社が返らない」状態を作るため、API 側で空を返す。
const stubEmptyShrines = (page: Page) =>
  page.route("**/api/v1/shrines*", (route) =>
    route.fulfill({ json: { data: [] } }),
  );

// ShrineSearch（位置情報が拒否されたとき）
test.describe("ShrineSearch (geolocation denied)", () => {
  test.use({
    permissions: [],
  });

  // 位置情報が拒否されたとき、位置情報のエラーメッセージが見える
  test("should allow me to see a location error message when geolocation is denied", async ({
    mount,
  }) => {
    const component = await mount(<ShrineSearch />);

    await expect(
      component.getByText("位置情報を取得できませんでした"),
    ).toBeVisible();
  });
});

// ShrineSearch（位置情報が許可され、神社が返らなかったとき）
test.describe("ShrineSearch (geolocation granted, no shrines returned)", () => {
  test.use({
    geolocation: { latitude: 35.6809591, longitude: 139.7673068 },
    permissions: ["geolocation"],
  });

  // 位置情報が許可されたとき、位置情報のエラーメッセージが見えない
  test("should not allow me to see the location error message when geolocation is granted", async ({
    mount,
    page,
  }) => {
    await stubEmptyShrines(page);
    const shrinesRequested = page.waitForRequest("**/api/v1/shrines*");
    const component = await mount(<ShrineSearch />);

    // スタブへ届いたことを確かめてから、読み込みの完了を確認する
    await shrinesRequested;
    await expect(component.getByTestId("skeleton-item")).toHaveCount(0);
    await expect(
      component.getByText("位置情報を取得できませんでした"),
    ).toHaveCount(0);
  });

  // 神社が返らなかったとき、現在いる神社 の見出しが見えない
  test("should not allow me to see a 現在いる神社 heading when no shrines are returned", async ({
    mount,
    page,
  }) => {
    await stubEmptyShrines(page);
    const shrinesRequested = page.waitForRequest("**/api/v1/shrines*");
    const component = await mount(<ShrineSearch />);

    // スタブへ届いたことを確かめてから、読み込みの完了を確認する
    await shrinesRequested;
    await expect(component.getByTestId("skeleton-item")).toHaveCount(0);
    await expect(component.getByText("現在いる神社")).toHaveCount(0);
  });
});
