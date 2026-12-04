import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";

const { cookieSetMock } = vi.hoisted(() => ({
  cookieSetMock: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: cookieSetMock }),
}));

import { WELCOME_NICKNAME_COOKIE } from "@/app/lib/constants";
import { setWelcomeNicknameMarker } from "@/app/lib/welcome-nickname";

// setWelcomeNicknameMarker（ニックネーム設定の目印 cookie の設定）
describe("setWelcomeNicknameMarker", () => {
  beforeEach(() => {
    cookieSetMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // 目印 cookie を、決められた名前で 1 回だけ保存する
  test("should store the marker once in the cookie with the agreed name", async () => {
    // Act
    await setWelcomeNicknameMarker();

    // Assert
    expect(cookieSetMock).toHaveBeenCalledTimes(1);
    expect(cookieSetMock.mock.calls[0][0]).toBe(WELCOME_NICKNAME_COOKIE);
  });

  // 目印 cookie に、利用者の情報を載せない
  test("should not put any information about me in the marker", async () => {
    // Act
    await setWelcomeNicknameMarker();

    // Assert
    expect(cookieSetMock.mock.calls[0][1]).toBe("1");
  });

  // 目印 cookie を httpOnly・sameSite lax・サイト全体・有効期間 60 秒で設定する
  test("should set the marker as httpOnly, sameSite lax, site-wide and valid for 60 seconds", async () => {
    // Act
    await setWelcomeNicknameMarker();

    // Assert
    expect(cookieSetMock.mock.calls[0][2]).toMatchObject({
      path: "/",
      maxAge: 60,
      httpOnly: true,
      sameSite: "lax",
    });
  });

  // APP_ENV が test でないとき、secure 属性を付ける
  test("should set the secure attribute when APP_ENV is not test", async () => {
    // Arrange
    vi.stubEnv("APP_ENV", "production");

    // Act
    await setWelcomeNicknameMarker();

    // Assert
    expect(cookieSetMock.mock.calls[0][2].secure).toBe(true);
  });

  // APP_ENV が未設定のとき、secure 属性を付ける
  test("should set the secure attribute when APP_ENV is unset", async () => {
    // Arrange
    vi.stubEnv("APP_ENV", undefined);

    // Act
    await setWelcomeNicknameMarker();

    // Assert
    expect(cookieSetMock.mock.calls[0][2].secure).toBe(true);
  });

  // APP_ENV が test のとき、secure 属性を付けない
  test("should not set the secure attribute when APP_ENV is test", async () => {
    // Arrange
    vi.stubEnv("APP_ENV", "test");

    // Act
    await setWelcomeNicknameMarker();

    // Assert
    expect(cookieSetMock.mock.calls[0][2].secure).toBe(false);
  });
});
