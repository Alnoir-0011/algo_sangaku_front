import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";

const {
  getSessionMock,
  setFlashMock,
  signOutAndRedirectMock,
  updateSessionNicknameMock,
  redirectMock,
  revalidatePathMock,
} = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  setFlashMock: vi.fn(),
  signOutAndRedirectMock: vi.fn(),
  updateSessionNicknameMock: vi.fn(),
  redirectMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock("@/app/lib/session", () => ({
  getSession: getSessionMock,
  signOutAndRedirect: signOutAndRedirectMock,
  updateSessionNickname: updateSessionNicknameMock,
}));
vi.mock("@/app/lib/set-flash", () => ({ setFlash: setFlashMock }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/dist/client/components/redirect-error", () => ({
  isRedirectError: (error: unknown) =>
    error instanceof Error && error.message === "NEXT_REDIRECT",
}));

import { SESSION_EXPIRED_MESSAGE } from "@/app/lib/constants";
import {
  setupNickname,
  updateProfile,
  updateShowAnswerCount,
} from "@/app/lib/actions/profile";

const formOf = (nickname: string) => {
  const form = new FormData();
  form.set("nickname", nickname);
  return form;
};

const setupFormOf = (nickname: string, callbackUrl?: string) => {
  const form = formOf(nickname);
  if (callbackUrl !== undefined) form.set("callbackUrl", callbackUrl);
  return form;
};

const profileResponse = (nickname: string) =>
  new Response(JSON.stringify({ data: { attributes: { nickname } } }), {
    status: 200,
  });

// updateProfile（プロフィールの更新）
describe("updateProfile", () => {
  beforeEach(() => {
    getSessionMock.mockReset().mockResolvedValue({ accessToken: "token" });
    setFlashMock.mockReset();
    signOutAndRedirectMock.mockReset();
    updateSessionNicknameMock.mockReset();
    revalidatePathMock.mockReset();
    redirectMock.mockReset().mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(profileResponse("new")));
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // フォームの値と、バックエンドが受理した値を変えて、どちらが session に渡るかを確かめる
  // バックエンドが受理したニックネームが、セッションに反映される
  test("should allow me to see the nickname the backend accepted in my session", async () => {
    const fetchMock = vi.fn().mockResolvedValue(profileResponse("new"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      updateProfile({}, formOf(" new ")),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(fetchMock.mock.calls[0][1].body).toBe(
      JSON.stringify({ user: { nickname: " new " } }),
    );
    expect(updateSessionNicknameMock).toHaveBeenCalledWith("new");
    expect(setFlashMock).toHaveBeenCalledWith({
      type: "success",
      message: "プロフィールを更新しました",
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/user/profile");
    expect(redirectMock).toHaveBeenCalledWith("/user/profile");
  });

  // Rails では更新済みなので、失敗として表示すると、再送信しても変わらない更新になる
  // セッションが更新に追従できなくても、プロフィールを更新したことが表示される
  test("should allow me to see that my profile was updated even when my session could not follow it", async () => {
    updateSessionNicknameMock.mockRejectedValue(new Error("cookie is broken"));

    await expect(
      updateProfile({}, formOf("new")),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(setFlashMock).toHaveBeenCalledWith({
      type: "success",
      message: "プロフィールを更新しました",
    });
    expect(setFlashMock).not.toHaveBeenCalledWith({
      type: "error",
      message: "予期せぬエラーが発生しました",
    });
  });

  // バックエンドが受理しなかったニックネームを、セッションに反映しない
  test("should not allow my session to take a nickname that the backend did not accept", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ errors: [] }), { status: 400 }),
      ),
    );

    const state = await updateProfile({}, formOf(""));

    expect(state).toMatchObject({ values: { nickname: "" } });
    expect(setFlashMock).toHaveBeenCalledWith({
      type: "error",
      message: "入力に誤りがあります",
    });
    expect(updateSessionNicknameMock).not.toHaveBeenCalled();
  });

  // API が 401 を返したとき、API キーを削除せずにサインアウトする
  test("should allow me to be signed out without deleting my API key when the API responds with 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );

    await updateProfile({}, formOf("new"));

    expect(signOutAndRedirectMock).toHaveBeenCalledWith("/signin", {
      revokeApiKey: false,
    });
  });

  // API が 500 を返したとき、リクエストに失敗したことが表示される
  // 固定: 共通化で壊さないための、setupNickname と同じ扱い
  test("should allow me to see that the request failed when the API responds with 500", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
    );

    await updateProfile({}, formOf("new"));

    expect(setFlashMock).toHaveBeenCalledWith({
      type: "error",
      message: "リクエストに失敗しました",
    });
  });

  // API が 500 を返したとき、入力したニックネームが入力欄に残る
  // 固定: 共通化で壊さないための、setupNickname と同じ扱い
  test("should allow me to keep my input nickname when the API responds with 500", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
    );

    const state = await updateProfile({}, formOf("new"));

    expect(state).toEqual({ values: { nickname: "new" } });
  });

  // fetch が reject したとき、予期せぬエラーが表示される
  // 固定: 共通化で壊さないための、setupNickname と同じ扱い
  test("should allow me to see an unexpected error when fetch rejects", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));

    await updateProfile({}, formOf("new"));

    expect(setFlashMock).toHaveBeenCalledWith({
      type: "error",
      message: "予期せぬエラーが発生しました",
    });
  });

  // fetch が reject したとき、入力したニックネームが入力欄に残る
  // 固定: 共通化で壊さないための、setupNickname と同じ扱い
  test("should allow me to keep my input nickname when fetch rejects", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));

    const state = await updateProfile({}, formOf("new"));

    expect(state).toEqual({ values: { nickname: "new" } });
  });
});

// setupNickname（初回サインイン後のニックネーム設定）
describe("setupNickname", () => {
  beforeEach(() => {
    getSessionMock.mockReset().mockResolvedValue({ accessToken: "token" });
    setFlashMock.mockReset();
    signOutAndRedirectMock.mockReset();
    updateSessionNicknameMock.mockReset();
    revalidatePathMock.mockReset();
    redirectMock.mockReset().mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(profileResponse("new")));
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // フォームの値と、バックエンドが受理した値を変えて、どちらが session に渡るかを確かめる
  // バックエンドが受理したニックネームがセッションに反映され、設定したことが表示され、callbackUrl へ移動する
  test("should allow me to see the nickname the backend accepted in my session and move to my callbackUrl", async () => {
    const fetchMock = vi.fn().mockResolvedValue(profileResponse("new"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      setupNickname({}, setupFormOf(" new ", "/user/profile?tab=1")),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(fetchMock.mock.calls[0][1].method).toBe("PATCH");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe(
      "Bearer token",
    );
    expect(fetchMock.mock.calls[0][1].body).toBe(
      JSON.stringify({ user: { nickname: " new " } }),
    );
    expect(updateSessionNicknameMock).toHaveBeenCalledWith("new");
    expect(setFlashMock).toHaveBeenCalledWith({
      type: "success",
      message: "ニックネームを設定しました",
    });
    expect(redirectMock).toHaveBeenCalledWith("/user/profile?tab=1");
  });

  // 不正な callbackUrl のとき、トップページへ移動する
  test.each([
    ["an external URL", "https://evil.example"],
    ["a protocol-relative URL", "//evil.example"],
    ["missing", undefined],
  ])(
    "should allow me to move to the top page when my callbackUrl is %s",
    async (_label, callbackUrl) => {
      await expect(
        setupNickname({}, setupFormOf("new", callbackUrl)),
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(redirectMock).toHaveBeenCalledWith("/");
    },
  );

  // Rails では更新済みなので、失敗として表示すると、再送信しても変わらない設定になる
  // セッションが更新に追従できなくても、ニックネームを設定したことが表示され、callbackUrl へ移動する
  test("should allow me to see that my nickname was set even when my session could not follow it", async () => {
    updateSessionNicknameMock.mockRejectedValue(new Error("cookie is broken"));

    await expect(
      setupNickname({}, setupFormOf("new", "/user/profile?tab=1")),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(setFlashMock).toHaveBeenCalledWith({
      type: "success",
      message: "ニックネームを設定しました",
    });
    expect(setFlashMock).not.toHaveBeenCalledWith({
      type: "error",
      message: "予期せぬエラーが発生しました",
    });
    expect(redirectMock).toHaveBeenCalledWith("/user/profile?tab=1");
  });

  // API が 400 を返したとき
  describe("when the API responds with 400", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({ errors: [["nickname", ["は不正な値です"]]] }),
            { status: 400 },
          ),
        ),
      );
    });

    // 入力欄の下にエラーが表示され、入力したニックネームが入力欄に残る
    test("should allow me to see the error under the nickname field and keep my input", async () => {
      const state = await setupNickname({}, setupFormOf("bad"));

      expect(state).toEqual({
        errors: { nickname: ["は不正な値です"] },
        values: { nickname: "bad" },
      });
    });

    // 入力に誤りがあることが表示される
    test("should allow me to see that my input is invalid", async () => {
      await setupNickname({}, setupFormOf("bad"));

      expect(setFlashMock).toHaveBeenCalledWith({
        type: "error",
        message: "入力に誤りがあります",
      });
    });

    // 受理されなかったニックネームを、セッションに反映しない
    // 固定: 共通化で壊さないための、updateProfile と同じ扱い
    test("should not allow my session to take a nickname that the backend did not accept", async () => {
      await setupNickname({}, setupFormOf("bad"));

      expect(updateSessionNicknameMock).not.toHaveBeenCalled();
    });

    // 受理されなかったとき、移動しない
    // 固定: 共通化で壊さないための、updateProfile と同じ扱い
    test("should not allow me to move to another page", async () => {
      await setupNickname({}, setupFormOf("bad", "/user/profile"));

      expect(redirectMock).not.toHaveBeenCalled();
    });
  });

  // API が 401 を返したとき
  describe("when the API responds with 401", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
      );
    });

    // セッションの有効期限が切れたことが表示される
    test("should allow me to see that my session has expired", async () => {
      await setupNickname({}, setupFormOf("new"));

      expect(setFlashMock).toHaveBeenCalledWith({
        type: "error",
        message: SESSION_EXPIRED_MESSAGE,
      });
    });

    // API キーを削除せずにサインアウトする
    test("should allow me to be signed out without deleting my API key", async () => {
      await setupNickname({}, setupFormOf("new"));

      expect(signOutAndRedirectMock).toHaveBeenCalledWith("/signin", {
        revokeApiKey: false,
      });
    });

    // 受理されなかったニックネームを、セッションに反映しない
    // 固定: 共通化で壊さないための、updateProfile と同じ扱い
    test("should not allow my session to take a nickname that the backend did not accept", async () => {
      await setupNickname({}, setupFormOf("new"));

      expect(updateSessionNicknameMock).not.toHaveBeenCalled();
    });
  });

  // API が 500 を返したとき
  describe("when the API responds with 500", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
      );
    });

    // リクエストに失敗したことが表示される
    // 固定: 共通化で壊さないための、updateProfile と同じ扱い
    test("should allow me to see that the request failed", async () => {
      await setupNickname({}, setupFormOf("new"));

      expect(setFlashMock).toHaveBeenCalledWith({
        type: "error",
        message: "リクエストに失敗しました",
      });
    });

    // 入力したニックネームが入力欄に残る
    // 固定: 共通化で壊さないための、updateProfile と同じ扱い
    test("should allow me to keep my input nickname", async () => {
      const state = await setupNickname({}, setupFormOf("new"));

      expect(state).toEqual({ values: { nickname: "new" } });
    });

    // 受理されなかったニックネームを、セッションに反映しない
    // 固定: 共通化で壊さないための、updateProfile と同じ扱い
    test("should not allow my session to take a nickname that the backend did not accept", async () => {
      await setupNickname({}, setupFormOf("new"));

      expect(updateSessionNicknameMock).not.toHaveBeenCalled();
    });

    // 失敗したとき、移動しない
    // 固定: 共通化で壊さないための、updateProfile と同じ扱い
    test("should not allow me to move to another page", async () => {
      await setupNickname({}, setupFormOf("new", "/user/profile"));

      expect(redirectMock).not.toHaveBeenCalled();
    });
  });

  // fetch が reject したとき
  describe("when fetch rejects", () => {
    beforeEach(() => {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
    });

    // 予期せぬエラーが発生したことが表示される
    // 固定: 共通化で壊さないための、updateProfile と同じ扱い
    test("should allow me to see an unexpected error", async () => {
      await setupNickname({}, setupFormOf("new"));

      expect(setFlashMock).toHaveBeenCalledWith({
        type: "error",
        message: "予期せぬエラーが発生しました",
      });
    });

    // 入力したニックネームが入力欄に残る
    // 固定: 共通化で壊さないための、updateProfile と同じ扱い
    test("should allow me to keep my input nickname", async () => {
      const state = await setupNickname({}, setupFormOf("new"));

      expect(state).toEqual({ values: { nickname: "new" } });
    });

    // 失敗したとき、移動しない
    // 固定: 共通化で壊さないための、updateProfile と同じ扱い
    test("should not allow me to move to another page", async () => {
      await setupNickname({}, setupFormOf("new", "/user/profile"));

      expect(redirectMock).not.toHaveBeenCalled();
    });
  });
});

// updateShowAnswerCount（回答数表示の更新）
describe("updateShowAnswerCount", () => {
  beforeEach(() => {
    getSessionMock.mockReset().mockResolvedValue({ accessToken: "token" });
    setFlashMock.mockReset();
    signOutAndRedirectMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // 回答数を表示するかどうかを変更できる
  test("should allow me to change whether my answer count is shown", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await updateShowAnswerCount(false)).toEqual({ success: true });

    expect(fetchMock.mock.calls[0][1].body).toBe(
      JSON.stringify({ user: { show_answer_count: false } }),
    );
  });

  // API が 401 を返したとき、API キーを削除せずにサインアウトする
  test("should allow me to be signed out without deleting my API key when the API responds with 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );

    await updateShowAnswerCount(true);

    expect(signOutAndRedirectMock).toHaveBeenCalledWith("/signin", {
      revokeApiKey: false,
    });
  });
});
