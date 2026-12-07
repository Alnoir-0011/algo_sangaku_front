import { test, expect } from "@/tests/fixtures.ct";
import AdminUserSortHeader from "@/app/ui/admin/AdminUserSortHeader";

// AdminUserSortHeader
test.describe("AdminUserSortHeader", () => {
  // 描画されたとき、ラベル 登録日時 が見える
  test("should allow me to see label text 登録日時 when rendered", async ({ mount }) => {
    // Arrange
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort={undefined} />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("columnheader", { name: /登録日時/ })).toBeVisible();
  });

  // currentSort が undefined のとき、columnheader が見える
  test("should allow me to see columnheader when currentSort is undefined", async ({ mount }) => {
    // Arrange
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort={undefined} />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("columnheader")).toBeVisible();
  });

  // currentSort が undefined のとき、ソートリンクが見える
  test("should allow me to see sort link when currentSort is undefined", async ({ mount }) => {
    // Arrange
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort={undefined} />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("link", { name: /登録日時/ })).toBeVisible();
  });

  // currentSort が undefined のとき、降順のソート表示が見える
  test("should allow me to see descending sort indicator when currentSort is undefined", async ({ mount }) => {
    // Arrange
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort={undefined} />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("columnheader")).toHaveAttribute("aria-sort", "descending");
  });

  // currentSort が asc のとき、昇順のソート表示が見える
  test("should allow me to see ascending sort indicator when currentSort is asc", async ({ mount }) => {
    // Arrange
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort="asc" />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("columnheader")).toHaveAttribute("aria-sort", "ascending");
  });

  // currentSort が desc のとき、降順のソート表示が見える
  test("should allow me to see descending sort indicator when currentSort is desc", async ({ mount }) => {
    // Arrange
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort="desc" />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("columnheader")).toHaveAttribute("aria-sort", "descending");
  });

  // currentSort が undefined のとき、?sort=asc へのリンクが見える
  test("should allow me to see a link to ?sort=asc when currentSort is undefined", async ({ mount }) => {
    // Arrange: query prop を渡さない（undefined）
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort={undefined} />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("link", { name: /登録日時/ })).toHaveAttribute("href", "?sort=asc");
  });

  // currentSort が asc のとき、?sort=desc へのリンクが見える
  test("should allow me to see a link to ?sort=desc when currentSort is asc", async ({ mount }) => {
    // Arrange: query prop を渡さない（undefined）
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort="asc" />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("link", { name: /登録日時/ })).toHaveAttribute("href", "?sort=desc");
  });

  // currentSort が desc のとき、?sort=asc へのリンクが見える
  test("should allow me to see a link to ?sort=asc when currentSort is desc", async ({ mount }) => {
    // Arrange: query prop を渡さない（undefined）
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort="desc" />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("link", { name: /登録日時/ })).toHaveAttribute("href", "?sort=asc");
  });

  // currentSort が undefined のとき、query パラメータを保持したまま ?sort=asc へのリンクが見える
  test("should allow me to see a link to ?sort=asc and preserve query param when currentSort is undefined", async ({ mount }) => {
    // Arrange
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort={undefined} query="foo" />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("link", { name: /登録日時/ })).toHaveAttribute("href", "?query=foo&sort=asc");
  });

  // currentSort が asc のとき、query パラメータを保持したまま ?sort=desc へのリンクが見える
  test("should allow me to see a link to ?sort=desc and preserve query param when currentSort is asc", async ({ mount }) => {
    // Arrange
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort="asc" query="foo" />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("link", { name: /登録日時/ })).toHaveAttribute("href", "?query=foo&sort=desc");
  });

  // currentSort が desc のとき、query パラメータを保持したまま ?sort=asc へのリンクが見える
  test("should allow me to see a link to ?sort=asc and preserve query param when currentSort is desc", async ({ mount }) => {
    // Arrange
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort="desc" query="foo" />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("link", { name: /登録日時/ })).toHaveAttribute("href", "?query=foo&sort=asc");
  });

  // query が空かつ currentSort が undefined のとき、query パラメータなしで ?sort=asc へのリンクが見える
  test("should allow me to see a link to ?sort=asc without query param when query is empty and currentSort is undefined", async ({ mount }) => {
    // Arrange
    // Act
    const component = await mount(
      <table>
        <thead>
          <tr>
            <AdminUserSortHeader currentSort={undefined} query="" />
          </tr>
        </thead>
      </table>,
    );
    // Assert
    await expect(component.getByRole("link", { name: /登録日時/ })).toHaveAttribute("href", "?sort=asc");
  });
});
