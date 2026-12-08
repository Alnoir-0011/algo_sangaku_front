import {
  Suspense,
  use,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { ErrorBoundary } from "react-error-boundary";
import { useParams } from "next/navigation";
import type { Shrine } from "@/app/lib/definitions";
import { useKeepScreenOnFailure } from "@/app/ui/flash/SubmitFailureNotice";
import type { ReorderDetail } from "@/app/lib/sangaku/sangaku-detail";
import type { SelectedSangaku } from "@/app/ui/sangaku/useSelectedSangaku";
import DetailFetchError from "@/app/ui/sangaku/DetailFetchError";
import {
  Modal,
  Box,
  SxProps,
  Typography,
  Button,
  Stack,
  Paper,
  Skeleton,
} from "@mui/material";
import Grid from "@mui/material/Grid";
import { Editor } from "@monaco-editor/react";
import { dedicateSangaku } from "@/app/lib/actions/shrine";
import { difficultyTranslation } from "@/app/ui/utility";
import { ShareButton } from "./ShareButton";
import Ema from "@/app/ui/Ema";
import MarkdownPreview from "@/app/ui/shared/MarkdownPreview";

interface Props {
  selected: SelectedSangaku<Promise<ReorderDetail> | null> | null;
  shrine: Shrine;
  handleClose: () => void;
  onRetryReorder: () => void;
}

const style: SxProps = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  width: 400,
  bgcolor: "background.paper",
  boxShadow: 24,
  pt: 2,
  px: 2,
  pb: 3,
  borderRadius: 1,
};

const readOnlyMessage = {
  value: "このエディタでは編集できません\n作成画面に戻り編集してください",
};

// 並べ替え形式のブロックラベル。correct_position が number のときはその番号、
// null/undefined（ダミーブロック）のときは DUMMY_LABEL を表示する。
// CodeBlock.correct_position の型（number | null | undefined）を素直に反映するため
// 分岐に ?? を使い、0 番（あり得るなら）を誤ってダミー扱いしないようにする。
const DUMMY_LABEL = "ダミー";

function ReorderCodeBlocksLoading() {
  return (
    <Stack spacing={1} data-testid="confirm-modal-code-blocks-loading">
      {[1, 2, 3].map((key) => (
        <Skeleton
          key={key}
          data-testid="confirm-modal-code-block-skeleton"
          variant="rectangular"
          height={48}
        />
      ))}
    </Stack>
  );
}

function ReorderCodeBlocks({ detail }: { detail: Promise<ReorderDetail> }) {
  const reorderData = use(detail);

  return (
    <Stack spacing={1}>
      {reorderData.attributes.code_blocks?.map((block, index) => (
        <Paper
          key={block.id}
          variant="outlined"
          data-testid={`confirm-modal-code-block-${index + 1}`}
          sx={{
            display: "flex",
            alignItems: "center",
            p: 1,
          }}
        >
          <Box
            sx={{
              width: 40,
              textAlign: "center",
              fontWeight: "bold",
              mr: 1,
            }}
          >
            {block.correct_position ?? DUMMY_LABEL}
          </Box>
          <Typography>{block.content}</Typography>
        </Paper>
      ))}
    </Stack>
  );
}

export default function ConfirmModal({
  selected,
  shrine,
  handleClose,
  onRetryReorder,
}: Props) {
  const data = selected?.sangaku ?? null;
  const reorderDetail = selected?.detail ?? null;
  const [currentPosition, setCurrentPosition] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [locationFailed, setLocationFailed] = useState(false);
  // 奉納済みかどうかは、奉納した算額の id から導出する。真偽値で持つと、
  // 閉じて別の算額を開いても「奉納しました」の表示が残ってしまう。
  const [dedicatedId, setDedicatedId] = useState<string | null>(null);
  const isDedicated = data !== null && dedicatedId === data.id;
  const [isPending, startTransition] = useTransition();
  const keepScreenOnFailure = useKeepScreenOnFailure();
  // 送信中に閉じると、キャンセルしたように見えたまま奉納が完了してしまう。
  const closeUnlessPending = () => {
    if (!isPending) {
      handleClose();
    }
  };
  const { id: shrine_id } = useParams<{ id: string }>();
  const dialogRef = useRef<HTMLDivElement>(null);
  // 再試行ボタンは取得をやり直すと消え、フォーカスが body に落ちて Escape が
  // Modal に届かなくなる。ボタンが消える前にダイアログ自体へフォーカスを移す。
  const retryReorder = () => {
    dialogRef.current?.focus({ preventScroll: true });
    onRetryReorder();
  };

  useEffect(() => {
    (async () => {
      try {
        const newLatLng = await getLocation();
        setCurrentPosition(newLatLng);
      } catch (error) {
        // 位置情報の許可が拒否されると reject される。捕まえないと未処理の reject になる
        console.error("[ConfirmModal] getLocation error:", error);
        setLocationFailed(true);
      }
    })();
  }, []);

  return (
    <Modal open={!!data} onClose={closeUnlessPending}>
      <Box
        sx={{
          ...style,
          width: { xs: 380, sm: 600, md: 800 },
          ...(isDedicated
            ? {}
            : { height: "85vh", display: "flex", flexDirection: "column" }),
        }}
        role="dialog"
        ref={dialogRef}
      >
        {isDedicated || (
          <form
            style={{
              display: "flex",
              flexDirection: "column",
              height: "100%",
              minHeight: 0,
            }}
            onSubmit={(e) => {
              e.preventDefault();
              if (isPending || !data || !currentPosition) {
                return;
              }
              startTransition(() =>
                keepScreenOnFailure(async () => {
                  if (
                    await dedicateSangaku(shrine_id, data.id, currentPosition)
                  ) {
                    setDedicatedId(data.id);
                  }
                }),
              );
            }}
          >
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                mb: 1,
                flexShrink: 0,
              }}
            >
              <Typography variant="h4">{data?.attributes.title}</Typography>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "end",
                  marginTop: "auto",
                }}
              >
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
                  {data && difficultyTranslation(data.attributes.difficulty)}
                </Typography>
              </Box>
            </Box>
            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                mb: 2,
                overflowY: { xs: "auto", sm: "visible" },
              }}
            >
              {data?.attributes.kind === "reorder" ? (
                <Grid
                  container
                  spacing={1}
                  sx={{
                    mb: 2,
                    width: "100%",
                    height: { xs: "auto", sm: "100%" },
                    minHeight: 0,
                  }}
                >
                  <Grid
                    size={{ xs: 12, sm: 6 }}
                    data-testid="confirm-modal-description-column"
                    sx={{
                      display: "flex",
                      flexDirection: "column",
                      height: { xs: "auto", sm: "100%" },
                      minHeight: 0,
                      overflowY: { xs: "visible", sm: "auto" },
                    }}
                  >
                    <Box
                      data-testid="confirm-modal-description"
                      sx={{
                        p: 1,
                        backgroundColor: "primary.main",
                        flexGrow: 1,
                      }}
                    >
                      <MarkdownPreview
                        content={data?.attributes.description ?? ""}
                      />
                    </Box>
                  </Grid>
                  <Grid
                    size={{ xs: 12, sm: 6 }}
                    data-testid="confirm-modal-code-blocks"
                    sx={{
                      height: { xs: "auto", sm: "100%" },
                      minHeight: 0,
                      overflowY: { xs: "visible", sm: "auto" },
                    }}
                  >
                    {reorderDetail && (
                      <ErrorBoundary
                        resetKeys={[reorderDetail]}
                        onError={(error) =>
                          console.error(
                            "[ConfirmModal] fetch reorder detail error:",
                            error,
                          )
                        }
                        fallbackRender={({ error }) => (
                          <DetailFetchError
                            error={error}
                            failedMessage="コードブロックの取得に失敗しました"
                            onRetry={retryReorder}
                            variant="body2"
                          />
                        )}
                      >
                        <Suspense fallback={<ReorderCodeBlocksLoading />}>
                          <ReorderCodeBlocks detail={reorderDetail} />
                        </Suspense>
                      </ErrorBoundary>
                    )}
                  </Grid>
                </Grid>
              ) : (
                <Grid
                  container
                  spacing={1}
                  sx={{
                    mb: 2,
                    width: "100%",
                    height: { xs: "auto", sm: "100%" },
                    minHeight: 0,
                  }}
                >
                  <Grid
                    size={{ xs: 12, sm: 6 }}
                    data-testid="confirm-modal-description-column"
                    sx={{
                      display: "flex",
                      flexDirection: "column",
                      height: { xs: "auto", sm: "100%" },
                      minHeight: 0,
                      overflowY: { xs: "visible", sm: "auto" },
                    }}
                  >
                    <Box
                      data-testid="confirm-modal-description"
                      sx={{
                        p: 1,
                        mb: 1,
                        backgroundColor: "primary.main",
                        flexGrow: 1,
                      }}
                    >
                      <MarkdownPreview
                        content={data?.attributes.description ?? ""}
                      />
                    </Box>
                    <Box>
                      解答チェック用入力
                      <Box
                        sx={{
                          border: "1px solid black",
                          borderRadius: 2,
                          overflow: "hidden",
                          width: "100%",
                        }}
                      >
                        {data?.attributes.inputs.map((value, index) => (
                          <Box
                            key={index}
                            sx={{
                              display: "flex",
                              borderBottom: "1px solid gray",
                            }}
                          >
                            <Box
                              sx={{
                                borderRight: "1px solid gray",
                                width: 30,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontWeight: "bold",
                              }}
                            >
                              {index + 1}
                            </Box>
                            <Box sx={{ flexGrow: 1, p: 1 }}>
                              <Typography data-testid={`result-${index + 1}`}>
                                {value.content}
                              </Typography>
                            </Box>
                          </Box>
                        ))}
                      </Box>
                    </Box>
                  </Grid>
                  <Grid
                    size={{ xs: 12, sm: 6 }}
                    sx={{ height: { xs: 500, sm: "100%" }, minHeight: 0 }}
                  >
                    <Editor
                      defaultLanguage="ruby"
                      height="100%"
                      theme="vs-dark"
                      options={{ readOnly: true, readOnlyMessage }}
                      value={data?.attributes.source}
                    />
                  </Grid>
                </Grid>
              )}
            </Box>
            {!currentPosition && (
              <Typography
                role={locationFailed ? "alert" : "status"}
                color={locationFailed ? "error" : "text.secondary"}
                sx={{ mb: 1, flexShrink: 0, textAlign: "center" }}
              >
                {locationFailed
                  ? "位置情報を取得できないため奉納できません。ブラウザの位置情報の許可を確認してください"
                  : "位置情報を取得しています"}
              </Typography>
            )}
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-around",
                flexShrink: 0,
              }}
            >
              <Button
                variant="contained"
                onClick={closeUnlessPending}
                disabled={isPending}
              >
                戻る
              </Button>
              <Button
                variant="contained"
                type="submit"
                disabled={isPending || !currentPosition}
              >
                この算額を奉納する
              </Button>
            </Box>
          </form>
        )}
        {isDedicated && data && (
          // 押した奉納ボタンが form ごと消えてフォーカスが body に落ち、Escape が
          // Modal に届かなくなるため、完了画面へフォーカスを移す。
          <Box
            tabIndex={-1}
            ref={(element: HTMLElement | null) =>
              element?.focus({ preventScroll: true })
            }
            sx={{ outline: "none" }}
          >
            <Typography variant="h4" sx={{ mb: 2 }}>
              算額を奉納しました
            </Typography>
            <Box sx={{ display: "flex", justifyContent: "center", mb: 2 }}>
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
                    {data!.attributes.title}
                  </Typography>
                  <Typography
                    variant="inherit"
                    sx={{
                      mb: 1,
                      textAlign: "center",
                      overflow: "hidden",
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      textOverflow: "ellipsis",
                      whiteSpace: "pre-line",
                    }}
                  >
                    {data!.attributes.description}
                  </Typography>
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "start",
                      alignItems: "center",
                      marginTop: "auto",
                    }}
                  >
                    <Typography sx={{ mr: "auto" }}>
                      {data!.attributes.author_name}
                    </Typography>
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
                      {difficultyTranslation(data!.attributes.difficulty)}
                    </Typography>
                  </Box>
                </Box>
              </Ema>
            </Box>
            <ShareButton shrine={shrine} title={data!.attributes.title!} />
          </Box>
        )}
      </Box>
    </Modal>
  );
}

async function getLocation() {
  return new Promise<{ lat: number; lng: number }>((resolve, rejects) => {
    if (!("geolocation" in navigator)) {
      // 解決も reject もしないと、奉納ボタンが無効のまま理由が表示されない
      rejects(new Error("geolocation is not supported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      /* v8 ignore next */
      (e) => rejects(e),
    );
  });
}
