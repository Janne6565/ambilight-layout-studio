import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, createRoute, createRouter, RouterProvider, redirect } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
import { ToastProvider } from "@/app/Toast";
import { ComparePage } from "@/features/compare/ComparePage";
import { EditorPage } from "@/features/editor/EditorPage";
import { SetupPage } from "@/features/setup/SetupPage";
import "./index.css";

const root = createRootRoute({
  component: App,
  notFoundComponent: () => null,
});
const routeTree = root.addChildren([
  createRoute({ getParentRoute: () => root, path: "/", component: EditorPage }),
  createRoute({ getParentRoute: () => root, path: "/aufbau", component: SetupPage }),
  createRoute({ getParentRoute: () => root, path: "/vergleichen", component: ComparePage }),
  createRoute({
    getParentRoute: () => root,
    path: "$",
    beforeLoad: () => {
      throw redirect({ to: "/" });
    },
  }),
]);
const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

const container = document.getElementById("root");
if (!container) throw new Error("#root is missing");
createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
