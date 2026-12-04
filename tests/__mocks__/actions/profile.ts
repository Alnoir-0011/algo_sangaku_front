import { simulateAction } from "../action-behavior";

export type State = {
  errors?: {
    nickname?: string[];
  };
  values?: {
    nickname?: string;
  };
  message?: string;
};

export const updateProfile = async (
  _prevState: State,
  _formData: FormData,
): Promise<State> => ({});

export const setupNickname = async (
  _prevState: State,
  _formData: FormData,
): Promise<State> => {
  await simulateAction("setupNickname");
  return {};
};
