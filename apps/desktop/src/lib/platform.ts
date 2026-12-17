import { isDesktop } from "@/lib/api";

export { isDesktop };

export async function chooseProjectFolder(): Promise<string | null> {
  if (!isDesktop) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Open a Coauthor project",
  });
  return typeof selected === "string" ? selected : null;
}

export async function chooseManuscriptFile(): Promise<string | null> {
  if (!isDesktop) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    multiple: false,
    directory: false,
    title: "Import a manuscript",
    filters: [{ name: "Manuscript", extensions: ["txt", "md", "markdown", "docx"] }],
  });
  return typeof selected === "string" ? selected : null;
}

export async function chooseVisualImageFile(): Promise<string | null> {
  if (!isDesktop) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    multiple: false,
    directory: false,
    title: "Choose an image for the visual library",
    filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }],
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

export async function chooseArchiveFile(): Promise<string | null> {
  if (!isDesktop) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    multiple: false,
    directory: false,
    title: "Choose a project archive",
    filters: [{ name: "Coauthor archive", extensions: ["coauthorarchive", "wcparchive"] }],
  });
  return typeof selected === "string" ? selected : null;
}
