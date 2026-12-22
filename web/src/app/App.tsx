import { useQuery } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Button } from "@/ui/Button";
import { getSession, getWorkspace } from "./api";
import { LoginScreen } from "./LoginScreen";
import { StudioProvider } from "./StudioProvider";

function Centered({ children }: { readonly children: ReactNode }) {
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-soft">{children}</main>;
}

export function App() {
  const session = useQuery({ queryKey: ["session"], queryFn: getSession });
  const authenticated = session.data?.authenticated === true;
  // Refetching would pull the workspace out from under an open draft. Saving detects conflicts instead.
  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: getWorkspace,
    enabled: authenticated,
    staleTime: Number.POSITIVE_INFINITY,
  });

  if (session.data && !authenticated) return <LoginScreen />;
  const error = session.error ?? workspace.error;
  if (error && !workspace.data) {
    return (
      <Centered>
        <p>{error.message}</p>
        <Button onClick={() => void (session.error ? session : workspace).refetch()}>Erneut versuchen</Button>
      </Centered>
    );
  }
  if (!workspace.data) return <Centered>Wird geladen …</Centered>;
  return (
    <StudioProvider workspace={workspace.data}>
      <Outlet />
    </StudioProvider>
  );
}
