import { test, expect } from "@/tests/fixtures.ct";
import MarkdownPreview from "@/app/ui/shared/MarkdownPreview";

// MarkdownPreview（Markdown のプレビュー）
test.describe("MarkdownPreview", () => {
  // プレーンテキストが描画されて見える
  test("should allow me to see plain text rendered", async ({ mount }) => {
    const component = await mount(<MarkdownPreview content="Hello World" />);
    await expect(component).toContainText("Hello World");
  });

  // 見出しが描画されて見える
  test("should allow me to see heading rendered", async ({ mount }) => {
    const component = await mount(<MarkdownPreview content="# 見出し1" />);
    const heading = component.getByRole("heading", { level: 1 });
    await expect(heading).toBeVisible();
    await expect(heading).toContainText("見出し1");
  });

  // 太字が描画されて見える
  test("should allow me to see bold text rendered", async ({ mount }) => {
    const component = await mount(<MarkdownPreview content="**太字テキスト**" />);
    const strong = component.getByRole("strong");
    await expect(strong).toBeVisible();
    await expect(strong).toContainText("太字テキスト");
  });

  // リスト項目が描画されて見える
  test("should allow me to see list items rendered", async ({ mount }) => {
    const content = "- 項目1\n- 項目2\n- 項目3";
    const component = await mount(<MarkdownPreview content={content} />);
    const list = component.getByRole("list");
    await expect(list).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(3);
    await expect(component).toContainText("項目1");
    await expect(component).toContainText("項目2");
    await expect(component).toContainText("項目3");
  });

  // インラインコードが描画されて見える
  test("should allow me to see inline code rendered", async ({ mount }) => {
    const component = await mount(<MarkdownPreview content="`code`" />);
    const code = component.getByRole("code");
    await expect(code).toBeVisible();
    await expect(code).toContainText("code");
  });

  // コードブロックが描画されて見える
  test("should allow me to see code block rendered", async ({ mount }) => {
    const content = "```ruby\nputs 'hello'\n```";
    const component = await mount(<MarkdownPreview content={content} />);
    const code = component.getByRole("code");
    await expect(code).toBeVisible();
    await expect(code).toContainText("puts 'hello'");
  });

  // GFM のテーブルが描画されて見える
  test("should allow me to see table rendered with GFM", async ({ mount }) => {
    const content = "| A | B |\n|---|---|\n| 1 | 2 |";
    const component = await mount(<MarkdownPreview content={content} />);
    const table = component.getByRole("table");
    await expect(table).toBeVisible();
    await expect(table.getByRole("columnheader")).toHaveText(["A", "B"]);
    await expect(table.getByRole("cell")).toHaveText(["1", "2"]);
  });

  // script タグは、実行されずにテキストとして見える
  test("should not allow me to run a script tag in the content", async ({ mount, page }) => {
    // scriptタグと本文テキストは別の段落として分ける
    const component = await mount(
      <MarkdownPreview content={"<script>window.xssExecuted = true</script>\n\nテキスト"} />
    );
    await expect(component).toContainText("テキスト");
    await expect(component.locator("script")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => (window as unknown as { xssExecuted?: boolean }).xssExecuted,
      ),
    ).toBeUndefined();
  });

  // javascript: のリンクは、href が除去されて見える
  test("should not allow me to follow a javascript link in the content", async ({ mount }) => {
    const component = await mount(
      <MarkdownPreview content="[クリック](javascript:alert(1))" />
    );
    const link = component.getByText("クリック");
    await expect(link).toBeVisible();
    await expect(link).not.toHaveAttribute("href", /javascript:/);
  });

  // 内容が空のとき、何も見えない
  test("should allow me to see nothing when content is empty", async ({ mount }) => {
    const component = await mount(<MarkdownPreview content="" />);
    await expect(component.locator("p, h1, h2, h3, ul, ol, table")).toHaveCount(0);
  });
});
