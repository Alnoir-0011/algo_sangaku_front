import { getSession } from "@/app/lib/session";
import { safeCallbackPath } from "@/app/lib/safe-callback-path";
import WelcomeNicknameForm from "@/app/ui/welcome/WelcomeNicknameForm";
import { Box, Paper, Typography } from "@mui/material";
import { Metadata } from "next";
import { redirect } from "next/navigation";
import { signinPath } from "@/routes";

export const metadata: Metadata = {
  title: "ニックネームの設定",
};

interface Props {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
}

export default async function Page(props: Props) {
  const { callbackUrl } = await props.searchParams;
  const session = await getSession();
  if (!session) redirect(signinPath);

  return (
    <Box sx={{ maxWidth: 640, mx: "auto" }}>
      <Typography variant="h4" component="h1" sx={{ mb: 3 }}>
        ニックネームを設定しましょう
      </Typography>

      <Paper variant="outlined" sx={{ p: 3 }}>
        <Typography variant="body1" sx={{ mb: 2 }}>
          ニックネームは、算額の作者名や公開プロフィールに表示されます。いまは
          Google アカウントの名前が入っています。
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
          あとからマイページで変更できます。
        </Typography>
        <WelcomeNicknameForm
          nickname={session.user.nickname}
          callbackUrl={safeCallbackPath(callbackUrl)}
        />
      </Paper>
    </Box>
  );
}
