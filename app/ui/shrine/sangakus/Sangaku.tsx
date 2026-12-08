import type { ReactNode } from "react";
import type { Sangaku } from "@/app/lib/definitions";
import Grid from "@mui/material/Grid";
import Ema from "@/app/ui/Ema";
import { Box, Typography } from "@mui/material";
import { difficultyTranslation } from "@/app/ui/utility";
import KindBadge from "@/app/ui/KindBadge";
import { SangakuSaveButton } from "./SangakuSaveButton";

interface Props {
  sangaku: Sangaku;
  saved: boolean;
  // カード下段のボタン。未指定なら従来どおり「算額を写す」ボタンを表示する
  action?: ReactNode;
}

export default function Sangaku({ sangaku, saved, action }: Props) {
  return (
    <Grid key={sangaku.id} data-testid="sangaku-card">
      <Ema width={18}>
        <Box
          sx={{
            display: "flex",
            height: "100%",
            flexDirection: "column",
            justifyContent: "start",
          }}
        >
          <Typography
            variant="h5"
            sx={{
              mb: 1,
              textAlign: "center",
              overflow: "hidden",
              display: "-webkit-box",
              WebkitLineClamp: 1,
              WebkitBoxOrient: "vertical",
              textOverflow: "ellipsis",
              whiteSpace: "pre-line",
            }}
          >
            {sangaku.attributes.title}
          </Typography>
          <Box
            sx={{
              display: "flex",
              justifyContent: "end",
              gap: 1,
              marginTop: "auto",
            }}
          >
            <KindBadge kind={sangaku.attributes.kind} />
            <Typography
              component="p"
              sx={{
                px: 1,
                py: 0.5,
                border: 1,
                borderRadius: 2,
                textAlign: "right",
              }}
            >
              {difficultyTranslation(sangaku.attributes.difficulty)}
            </Typography>
          </Box>
        </Box>
      </Ema>
      <Box sx={{ display: "flex", justifyContent: "end", mt: 1 }}>
        {action ?? <SangakuSaveButton id={sangaku.id} saved={saved} />}
      </Box>
    </Grid>
  );
}
