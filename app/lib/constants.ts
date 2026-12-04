// サーバー専用の値（env参照など）を含まない、クライアント/サーバー双方から
// 安全にimportできる共有定数専用のファイル。

// バックエンドAPI呼び出し・位置情報取得などが応答しない場合に、呼び出し元の
// isLoading 等の状態が固まり続けないようにするためのデフォルトタイムアウト。
// OpenAI呼び出しのように10秒を超えうる処理は、呼び出し側で個別に上書きする。
export const DEFAULT_NETWORK_TIMEOUT_MS = 10_000;

// 401 のときに画面へ出す文言。data 層（返り値の message）と詳細取得のエラー表示で
// 同じ文言になるよう、ここに一本化する。
export const SESSION_EXPIRED_MESSAGE =
  "セッションの有効期限が切れています。再度サインインしてください。";

// error.message をそのまま出さず固定文言にするのは、URL やパスなどの内部情報を画面に出さないため。
export const SUBMIT_FAILURE_MESSAGE =
  "送信に失敗しました。通信状況を確認して、もう一度お試しください";

export const WELCOME_NICKNAME_COOKIE = "welcome_nickname";
