import type { Sangaku, Shrine } from "@/app/lib/definitions";

export const shrine: Shrine = {
  id: "1",
  type: "shrine",
  attributes: {
    name: "テスト神社",
    address: "東京都千代田区1-1",
    latitude: 35.6809591,
    longitude: 139.7673068,
    place_id: "place123",
  },
};

// kind: "reorder" のとき、一覧APIから渡される data には code_blocks が含まれない
// （back の設計: 一覧レスポンスは code_blocks を返さない）。
// 呼び出し側（SangakuList）が reorder のクリック時に fetchUserSangaku(data.id)
// で詳細データ（code_blocks込み）の Promise を作り、ConfirmModal は reorderDetail として
// 受け取って表示する。Playwright CT は Promise を props に渡せないため、
// ConfirmModalStories の ConfirmModalWithReorderDetail がブラウザ側で同じ流れを再現する。
//
// fetchUserSangaku は @/app/lib/data/sangaku ごと playwright-ct.config.ts の Vite alias で
// tests/__mocks__/data/sangaku.ts に差し替えられる。同モックは他の *_id を無視する
// 既存モック（fetchUserAnswer, fetchShrine 等）と同様に id によらず固定のフィクスチャ
// （kind: "reorder"、code_blocks に正解ブロック2件+ダミー1件）を返す。
// このフィクスチャの content は reorderSangaku（一覧データ）には含まれない値のため、
// 画面にその content が表示されること自体が fetchUserSangaku の返り値が
// 使われたことの検証になる。
export const reorderSangaku: Sangaku = {
  id: "2",
  type: "sangaku",
  attributes: {
    title: "reorder_list_title",
    description: "reorder_list_desc",
    difficulty: "normal",
    kind: "reorder",
    inputs: [],
    author_name: "test_author",
    // 一覧APIのレスポンスを模しているため code_blocks は含めない
  },
  relationships: {
    user: { data: { id: "1", type: "user" } },
    shrine: { data: null },
  },
};

export const codeSangaku: Sangaku = {
  id: "1",
  type: "sangaku",
  attributes: {
    title: "test_title",
    description: "test_desc",
    source: "puts 'hello'",
    difficulty: "normal",
    kind: "code",
    inputs: [
      { id: 1, content: "input_1" },
      { id: 2, content: "input_2" },
    ],
    author_name: "test_author",
  },
  relationships: {
    user: { data: { id: "1", type: "user" } },
    shrine: { data: null },
  },
};
