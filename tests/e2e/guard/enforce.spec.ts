import { test, expect } from "@/tests/e2e/fixtures";
import { RATE_LIMIT_BUCKETS } from "@/app/lib/guard";

/**
 * ガードの遮断挙動を検証する。GUARD_MODE=enforce のサーバー（ポート 4021）に対して実行する。
 *
 * インメモリのカウンタはプロセス内で共有されるため、テストごとに
 * x-forwarded-for で別 IP を名乗ってカウンタを分離する。
 */
/** しきい値を実装から取得する。ハードコードすると変更時に静かにずれる */
const PUBLIC_GET_LIMIT = RATE_LIMIT_BUCKETS["public-get"].limit;
const SERVER_ACTION_LIMIT = RATE_LIMIT_BUCKETS["server-action"].limit;
const SIGNIN_LIMIT = RATE_LIMIT_BUCKETS.signin.limit;
/** しきい値を超えて送る件数。超過分だけが 429 になる */
const OVER_LIMIT = 5;

// プロキシガード（enforce モード）
test.describe("Proxy guard (enforce)", () => {
  // 悪意のある User-Agent ではアプリに到達できない
  test("should not allow me to reach the app with a malicious user agent", async ({
    request,
  }) => {
    const response = await request.get("/", {
      headers: {
        "user-agent": "curl/8.4.0",
        "x-forwarded-for": "203.0.113.1",
      },
    });

    expect({
      status: response.status(),
      cacheControl: response.headers()["cache-control"],
      body: await response.json(),
    }).toEqual({
      status: 403,
      cacheControl: "no-store",
      body: { error: "forbidden" },
    });
  });

  // 通常の訪問者として公開ページを閲覧できる
  test("should allow me to browse public pages as an ordinary visitor", async ({
    request,
  }) => {
    const response = await request.get("/", {
      headers: { "x-forwarded-for": "203.0.113.2" },
    });

    // 許可時に残量は返さない。しきい値の逆算とペース調整に使われるため
    expect({
      status: response.status(),
      limit: response.headers()["ratelimit-limit"],
    }).toEqual({ status: 200, limit: undefined });
  });

  // 公開ページのレート制限を超えてバーストアクセスできない
  test("should not allow me to burst past the public page rate limit", async ({
    request,
  }) => {
    const headers = { "x-forwarded-for": "203.0.113.3" };

    const responses = await Promise.all(
      Array.from({ length: PUBLIC_GET_LIMIT + OVER_LIMIT }, () =>
        request.get("/", { headers }),
      ),
    );
    const throttled = responses.filter((response) => response.status() === 429);

    expect(throttled.length).toBeGreaterThanOrEqual(OVER_LIMIT);
  });

  // 制限されたとき、再試行のヒントを読める
  test("should allow me to read the retry hint when I am throttled", async ({
    request,
  }) => {
    const headers = { "x-forwarded-for": "203.0.113.4" };
    await Promise.all(
      Array.from({ length: PUBLIC_GET_LIMIT + OVER_LIMIT }, () =>
        request.get("/", { headers }),
      ),
    );

    const response = await request.get("/", { headers });

    expect({
      status: response.status(),
      cacheControl: response.headers()["cache-control"],
      hasRetryAfter: response.headers()["retry-after"] !== undefined,
      body: await response.json(),
    }).toEqual({
      status: 429,
      cacheControl: "no-store",
      hasRetryAfter: true,
      body: { error: "rate_limited" },
    });
  });

  // 他の訪問者の残り回数に影響を与えられない
  test("should not allow me to affect another visitor's budget", async ({
    request,
  }) => {
    await Promise.all(
      Array.from({ length: PUBLIC_GET_LIMIT + OVER_LIMIT }, () =>
        request.get("/", { headers: { "x-forwarded-for": "203.0.113.5" } }),
      ),
    );

    const other = await request.get("/", {
      headers: { "x-forwarded-for": "203.0.113.6" },
    });

    expect(other.status()).toBe(200);
  });

  // cf-connecting-ip を偽装して残り回数をリセットできない
  test("should not allow me to reset my budget by forging cf-connecting-ip", async ({
    request,
  }) => {
    // Cloudflare を経由しない構成では、このヘッダーは攻撃者が自由に名乗れる。
    // 採用していると 1 リクエストごとに新しいカウンタになり制限が無意味になる
    const headers = { "x-forwarded-for": "203.0.113.20" };

    const responses = await Promise.all(
      Array.from({ length: PUBLIC_GET_LIMIT + OVER_LIMIT }, (_, index) =>
        request.get("/", {
          headers: { ...headers, "cf-connecting-ip": `10.0.0.${index}` },
        }),
      ),
    );
    const throttled = responses.filter((response) => response.status() === 429);

    expect(throttled.length).toBeGreaterThanOrEqual(OVER_LIMIT);
  });

  // 通常でない HTTP メソッドでレート制限を回避できない
  test("should not allow me to escape the rate limit with an unusual method", async ({
    request,
  }) => {
    // PUT でもページはフルレンダリングされるため、数えないと無課金で回せてしまう
    const headers = { "x-forwarded-for": "203.0.113.21" };

    const responses = await Promise.all(
      Array.from({ length: SERVER_ACTION_LIMIT + OVER_LIMIT }, () =>
        request.put("/", { headers }),
      ),
    );
    const throttled = responses.filter((response) => response.status() === 429);

    expect(throttled.length).toBeGreaterThanOrEqual(OVER_LIMIT);
  });

  // next-action ヘッダーでサインインの制限を緩められない
  test("should not allow me to relax the sign-in limit with a next-action header", async ({
    request,
  }) => {
    // next-action を付けるだけで signin(10/分) が server-action(20/分) に
    // 格上げされてはならない
    const headers = {
      "x-forwarded-for": "203.0.113.22",
      "next-action": "forged",
    };

    const responses = await Promise.all(
      Array.from({ length: SIGNIN_LIMIT + OVER_LIMIT }, () =>
        request.post("/api/auth/callback/google", { headers }),
      ),
    );
    const throttled = responses.filter((response) => response.status() === 429);

    expect(throttled.length).toBeGreaterThanOrEqual(OVER_LIMIT);
  });

  // ドット付きのパスでガードを回避できない
  test("should not allow me to bypass the guard with a dotted path", async ({
    request,
  }) => {
    // 動的セグメントはドットを含む値にもマッチする。matcher が拡張子で
    // 除外していると proxy ごとスキップされ、ガードも認証も効かなくなる
    const response = await request.get("/profiles/abc.png", {
      headers: {
        "user-agent": "curl/8.4.0",
        "x-forwarded-for": "203.0.113.23",
      },
    });

    expect(response.status()).toBe(403);
  });

  // Googlebot を名乗るクローラーとして公開ページをクロールできる
  test("should allow me to crawl public pages as a claimed crawler", async ({
    request,
  }) => {
    const response = await request.get("/", {
      headers: {
        "user-agent":
          "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
        "x-forwarded-for": "203.0.113.7",
      },
    });

    expect(response.status()).toBe(200);
  });

  // Server Action のしきい値を超えた分は、制限される
  test("should not allow me to send server actions beyond the limit", async ({
    request,
  }) => {
    const headers = {
      "x-forwarded-for": "203.0.113.24",
      "next-action": "e2e-guard-probe",
    };

    const responses = await Promise.all(
      Array.from({ length: SERVER_ACTION_LIMIT + OVER_LIMIT }, () =>
        request.post("/", { headers }),
      ),
    );
    const throttled = responses.filter((response) => response.status() === 429);

    expect(throttled.length).toBeGreaterThanOrEqual(OVER_LIMIT);
  });
});
