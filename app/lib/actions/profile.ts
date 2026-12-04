"use server";

import {
  getSession,
  signOutAndRedirect,
  updateSessionNickname,
} from "@/app/lib/session";
import { signinPath } from "@/routes";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { setFlash } from "@/app/lib/set-flash";
import { User } from "../definitions";
import { serverFetch } from "@/app/lib/server-fetch";
import { parseApiErrors } from "@/app/lib/parse-api-errors";
import { SESSION_EXPIRED_MESSAGE } from "@/app/lib/constants";
import { safeCallbackPath } from "@/app/lib/safe-callback-path";

const apiUrl = process.env.API_URL!;

export type State = {
  errors?: {
    nickname?: string[];
  };
  values?: {
    nickname?: string;
  };
  message?: string;
};

type NicknameSubmissionOutcome = {
  successMessage: string;
  moveAfterSuccess: () => never;
};

const submitNickname = async (
  formData: FormData,
  { successMessage, moveAfterSuccess }: NicknameSubmissionOutcome,
): Promise<State> => {
  const session = await getSession();

  const raw = formData.get("nickname");
  const nickname = typeof raw === "string" ? raw : undefined;

  try {
    const res = await serverFetch(`${apiUrl}/api/v1/user/profile`, {
      method: "PATCH",
      token: session?.accessToken,
      body: JSON.stringify({ user: { nickname } }),
    });

    switch (res.status) {
      case 200: {
        const userData = (await res.json()).data as User;
        // Rails では、すでに反映済み。ここで失敗しても、cookie の nickname が古いだけで、
        // 再サインインで直る。失敗として表示すると、再送信しても変わらない操作になる
        try {
          await updateSessionNickname(userData.attributes.nickname);
        } catch (error) {
          console.error("[profile] failed to update the session:", error);
        }
        await setFlash({ type: "success", message: successMessage });
        return moveAfterSuccess();
      }
      case 401:
        await setFlash({
          type: "error",
          message: SESSION_EXPIRED_MESSAGE,
        });
        await signOutAndRedirect(signinPath, { revokeApiKey: false });
        return {};
      case 400: {
        const data = await res.json();
        await setFlash({ type: "error", message: "入力に誤りがあります" });
        return {
          errors: parseApiErrors(data.errors),
          values: { nickname },
        };
      }
      default:
        await setFlash({ type: "error", message: "リクエストに失敗しました" });
        return {
          values: { nickname },
        };
    }
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    await setFlash({ type: "error", message: "予期せぬエラーが発生しました" });
    return {
      values: { nickname },
    };
  }
};

export const updateProfile = async (
  _prevState: State,
  formData: FormData,
): Promise<State> =>
  submitNickname(formData, {
    successMessage: "プロフィールを更新しました",
    moveAfterSuccess: () => {
      revalidatePath("/user/profile");
      redirect("/user/profile");
    },
  });

export const setupNickname = async (
  _prevState: State,
  formData: FormData,
): Promise<State> =>
  submitNickname(formData, {
    successMessage: "ニックネームを設定しました",
    moveAfterSuccess: () =>
      redirect(safeCallbackPath(formData.get("callbackUrl"))),
  });

export const updateShowAnswerCount = async (
  showAnswerCount: boolean,
): Promise<{ success: boolean }> => {
  const session = await getSession();

  try {
    const res = await serverFetch(`${apiUrl}/api/v1/user/profile`, {
      method: "PATCH",
      token: session?.accessToken,
      body: JSON.stringify({ user: { show_answer_count: showAnswerCount } }),
    });

    if (res.status === 200) {
      await setFlash({ type: "success", message: "プライバシー設定を更新しました" });
      return { success: true };
    }
    if (res.status === 401) {
      await setFlash({
        type: "error",
        message: SESSION_EXPIRED_MESSAGE,
      });
      await signOutAndRedirect(signinPath, { revokeApiKey: false });
    }
    await setFlash({ type: "error", message: "設定の更新に失敗しました" });
    return { success: false };
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    await setFlash({ type: "error", message: "予期せぬエラーが発生しました" });
    return { success: false };
  }
};
