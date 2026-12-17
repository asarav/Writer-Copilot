import "@fontsource-variable/newsreader";
import "@fontsource-variable/ibm-plex-sans";
import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { App } from "./App";
import { migrateLegacyStorage } from "@/lib/storage-migration";

migrateLegacyStorage();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: 5_000,
    },
  },
});

const root = document.getElementById("root");
if (!root) {
  throw new Error("Coauthor could not find its root element.");
}

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      <Toaster
        position="bottom-right"
        closeButton
        toastOptions={{
          classNames: {
            toast:
              "!rounded-none !border !border-rule !bg-paper-raised !font-sans !text-ink !shadow-sheet",
            title: "!font-serif !text-[1rem]",
            description: "!text-ink-soft",
            closeButton: "!border-rule !bg-paper-raised !text-ink-soft",
          },
        }}
      />
    </QueryClientProvider>
  </StrictMode>,
);
