export const useServerInsertedHTML = (_callback: () => unknown) => {};

// ブラウザ側で別々にバンドルされるため、テストからは page.evaluate で
// window.__routerPushes を読んで、遷移先を検証する。
declare global {
  interface Window {
    __routerPushes?: string[];
  }
}

export const useRouter = () => ({
  push: (url: string) => {
    window.__routerPushes = [...(window.__routerPushes ?? []), url];
  },
  replace: (_url: string) => {},
  back: () => {},
  forward: () => {},
  refresh: () => {},
  prefetch: (_url: string) => {},
});

export const useSearchParams = () => new URLSearchParams();

export const usePathname = () => "/";

export const useParams = () => ({});

export const redirect = (_url: string) => {};

export const notFound = () => {};
