"use client";

import { Box, Button, TextField, Typography } from "@mui/material";
import { useActionState } from "react";
import { setupNickname, State } from "@/app/lib/actions/profile";

interface Props {
  nickname: string;
  callbackUrl: string;
}

export default function WelcomeNicknameForm({ nickname, callbackUrl }: Props) {
  const initialState: State = { values: { nickname } };
  const [state, formAction, isPending] = useActionState(
    setupNickname,
    initialState,
  );

  return (
    <form action={formAction}>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <Box>
          <TextField
            required
            fullWidth
            label="ニックネーム"
            name="nickname"
            defaultValue={state.values?.nickname ?? nickname}
          />
          {state.errors?.nickname &&
            state.errors.nickname.map((error: string) => (
              <Typography
                data-testid="nicknameError"
                key={error}
                variant="caption"
                sx={{ color: "error.main" }}
              >
                {error}
              </Typography>
            ))}
        </Box>
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <Button variant="contained" type="submit" disabled={isPending}>
          保存
        </Button>
      </Box>
    </form>
  );
}
