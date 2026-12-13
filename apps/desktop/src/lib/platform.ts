import { isDesktop } from "@/lib/api";

export { isDesktop };

export async function chooseProjectFolder(): Promise<string | null> {
  if (!isDesktop) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Open a Writer Copilot project",
  });
  return typeof selected === "string" ? selected : null;
}

export async function chooseParentFolder(): Promise<string | null> {
  if (!isDesktop) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Choose where to create the project",
  });
  return typeof selected === "string" ? selected : null;
}
