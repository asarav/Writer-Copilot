import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ImportVisualAssetInput,
  UpdateVisualAssetInput,
  VisualAsset,
  VisualAssetContent,
} from "@writer-copilot/contracts";
import { SAMPLE_IDS } from "@/lib/mock/assets";
import { VISUAL_SAMPLE_IMAGES } from "@/lib/visual-sample-images";

type Invoke = (command: string, args?: unknown) => Promise<unknown>;
type StoredProject = {
  name: string;
  databaseSchemaVersion?: number;
  visualAssets?: unknown[];
  visualAssetContents?: Record<string, { mimeType: string; dataBase64: string }>;
};
type StoredState = { projects: StoredProject[] };

const STORAGE_KEY = "writer-copilot.mock.v1";
const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";

let invoke: Invoke;

async function freshBackend(storage?: string) {
  vi.resetModules();
  localStorage.clear();
  if (storage !== undefined) localStorage.setItem(STORAGE_KEY, storage);
  const module = await import("@/lib/mock/mock-backend");
  invoke = module.mockInvoke;
}

async function reloadBackend() {
  vi.resetModules();
  const module = await import("@/lib/mock/mock-backend");
  invoke = module.mockInvoke;
}

async function openDemoProject() {
  await invoke("open_project", { path: DEMO_PATH });
}

async function listAssets(): Promise<VisualAsset[]> {
  return (await invoke("list_visual_assets")) as VisualAsset[];
}

async function createEntity(name: string, kind = "character") {
  return (await invoke("create_entity", {
    input: { name, kind, description: null },
  })) as { id: string };
}

function storedState(): StoredState {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as StoredState;
}

function storedProject(): StoredProject {
  const project = storedState().projects.find(
    (entry) => entry.name === "The Cartographer's Daughter",
  );
  if (!project) throw new Error("Demo project should be stored.");
  return project;
}

function pngDataUrl() {
  return VISUAL_SAMPLE_IMAGES[0]!.dataUrl;
}

function jpegDataUrl() {
  return `data:image/jpeg;base64,${btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46))}`;
}

function webpDataUrl() {
  return `data:image/webp;base64,${btoa(String.fromCharCode(...[0x52, 0x49, 0x46, 0x46, 0x1a, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]))}`;
}

function importInput(
  path: string,
  overrides: Partial<ImportVisualAssetInput> = {},
): ImportVisualAssetInput {
  return {
    path,
    title: "Harbour study",
    assetType: "location",
    description: "A quiet study of the inner harbour.",
    altText: "Ink harbour study.",
    sourceUrl: null,
    creator: null,
    attribution: null,
    license: null,
    restrictions: null,
    entityIds: [],
    ...overrides,
  };
}

function updateInput(
  asset: VisualAsset,
  overrides: Partial<UpdateVisualAssetInput> = {},
): UpdateVisualAssetInput {
  return {
    assetId: asset.id,
    title: asset.title,
    assetType: asset.assetType,
    description: asset.description,
    altText: asset.altText,
    sourceUrl: asset.sourceUrl,
    creator: asset.creator,
    attribution: asset.attribution,
    license: asset.license,
    restrictions: asset.restrictions,
    entityIds: asset.linkedEntities.map((entity) => entity.entityId),
    ...overrides,
  };
}

beforeEach(async () => {
  await freshBackend();
  await openDemoProject();
});

describe("visual asset mock parity", () => {
  it("seeds deterministic sample assets in stable order with readable content", async () => {
    const assets = await listAssets();
    expect(assets.map((asset) => asset.title)).toEqual([
      "Chart of the missing road",
      "Mara at the tideline",
      "The house that moved",
    ]);
    expect(assets.every((asset) => asset.fileAvailable)).toBe(true);
    expect(assets.every((asset) => asset.contentHash.length === 64)).toBe(true);
    expect(new Set(assets.map((asset) => asset.contentHash)).size).toBe(3);
    const mara = assets.find((asset) => asset.id === SAMPLE_IDS.character)!;
    expect(mara.lifecycleStatus).toBe("approved");
    expect(mara.publicationStatus).toBe("approved");
    expect(mara.publicationReviewedAt).not.toBeNull();
    expect(mara.linkedEntities).toEqual([]);

    const content = (await invoke("get_visual_asset_content", {
      assetId: mara.id,
    })) as VisualAssetContent;
    expect(content.mimeType).toBe("image/png");
    expect(content.dataBase64.startsWith("iVBORw0KGgo")).toBe(true);
  });

  it("migrates older projects to the visual asset schema once and does not re-seed visual assets", async () => {
    const legacyState = storedState();
    const legacyProject = legacyState.projects.find(
      (entry) => entry.name === "The Cartographer's Daughter",
    )!;
    delete legacyProject.visualAssets;
    delete legacyProject.visualAssetContents;
    delete legacyProject.databaseSchemaVersion;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacyState));

    await reloadBackend();
    await openDemoProject();
    expect((await listAssets()).map((asset) => asset.id)).toEqual([
      SAMPLE_IDS.map,
      SAMPLE_IDS.character,
      SAMPLE_IDS.environment,
    ]);
    expect(storedProject().databaseSchemaVersion).toBe(25);

    const currentState = storedState();
    const emptied = currentState.projects.find(
      (entry) => entry.name === "The Cartographer's Daughter",
    )!;
    emptied.visualAssets = [];
    emptied.visualAssetContents = {};
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentState));
    await reloadBackend();
    await openDemoProject();
    expect(await listAssets()).toEqual([]);
    expect(storedProject().databaseSchemaVersion).toBe(25);
  });

  it("validates fields, provenance URL schemes, publication notes, and entity links", async () => {
    await expect(
      invoke("import_visual_asset", { input: importInput(pngDataUrl(), { title: " " }) }),
    ).rejects.toThrow("Enter a visual title before saving.");
    await expect(
      invoke("import_visual_asset", {
        input: importInput(pngDataUrl(), { title: "x".repeat(201) }),
      }),
    ).rejects.toThrow("visual title must be 200 characters or fewer.");
    await expect(
      invoke("import_visual_asset", {
        input: importInput(pngDataUrl(), { sourceUrl: "javascript:alert(1)" }),
      }),
    ).rejects.toThrow("Source URL must start with http:// or https://.");
    await expect(
      invoke("import_visual_asset", {
        input: importInput(pngDataUrl(), { sourceUrl: "https://example.com/a b" }),
      }),
    ).rejects.toThrow("Source URL must start with http:// or https://.");
    await expect(
      invoke("import_visual_asset", {
        input: importInput(pngDataUrl(), { description: "x".repeat(4001) }),
      }),
    ).rejects.toThrow("description must be 4000 characters or fewer.");

    const entity = await createEntity("Mara Venn");
    await expect(
      invoke("import_visual_asset", {
        input: importInput(pngDataUrl(), { entityIds: [entity.id, entity.id] }),
      }),
    ).rejects.toThrow("Each entity can be linked only once.");
    await expect(
      invoke("import_visual_asset", {
        input: importInput(pngDataUrl(), { entityIds: ["missing-entity"] }),
      }),
    ).rejects.toThrow("Choose an active story entity.");

    const assets = await listAssets();
    const mara = assets.find((asset) => asset.id === SAMPLE_IDS.character)!;
    await expect(
      invoke("review_visual_asset_publication", {
        input: { assetId: mara.id, status: "approved", note: "x".repeat(1001) },
      }),
    ).rejects.toThrow("publication note must be 1000 characters or fewer.");
    await expect(
      invoke("set_visual_asset_lifecycle", {
        input: { assetId: mara.id, status: "nonsense" as never },
      }),
    ).rejects.toThrow("Choose a valid visual asset lifecycle status.");
  });

  it("imports PNG, JPEG, and WebP by magic bytes and rejects SVG, bad paths, and oversize files", async () => {
    const png = (await invoke("import_visual_asset", {
      input: importInput(pngDataUrl(), { sourceUrl: "https://example.com/harbour" }),
    })) as VisualAsset;
    expect(png.mimeType).toBe("image/png");
    expect(png.origin).toBe("imported");
    expect(png.lifecycleStatus).toBe("reference");
    expect(png.publicationStatus).toBe("unreviewed");
    expect(png.originalFileName).toBe("image.png");
    expect(png.filePath).toBe(`assets/images/${png.id}/${png.id}.png`);
    expect(png.byteSize).toBeGreaterThan(0);
    expect(png.contentHash).toHaveLength(64);
    expect(png.fileAvailable).toBe(true);
    expect(png.provider).toBeNull();
    const content = (await invoke("get_visual_asset_content", {
      assetId: png.id,
    })) as VisualAssetContent;
    expect(content.mimeType).toBe("image/png");
    expect(content.dataBase64.length).toBeGreaterThan(100);

    const jpeg = (await invoke("import_visual_asset", {
      input: importInput(jpegDataUrl(), { title: "Harbour JPEG" }),
    })) as VisualAsset;
    expect(jpeg.mimeType).toBe("image/jpeg");
    expect(jpeg.originalFileName).toBe("image.jpg");
    const webp = (await invoke("import_visual_asset", {
      input: importInput(webpDataUrl(), { title: "Harbour WebP" }),
    })) as VisualAsset;
    expect(webp.mimeType).toBe("image/webp");
    expect(webp.originalFileName).toBe("image.webp");

    const localJpeg = (await invoke("import_visual_asset", {
      input: importInput("C:\\Images\\harbour-at-dusk.jpeg", { title: "Local JPEG" }),
    })) as VisualAsset;
    expect(localJpeg.mimeType).toBe("image/jpeg");
    expect(localJpeg.originalFileName).toBe("harbour-at-dusk.jpeg");
    const localWebp = (await invoke("import_visual_asset", {
      input: importInput("/images/harbour.webp", { title: "Local WebP" }),
    })) as VisualAsset;
    expect(localWebp.mimeType).toBe("image/webp");

    const svg = `data:image/svg+xml;base64,${btoa("<svg xmlns='http://www.w3.org/2000/svg'/>")}`;
    await expect(invoke("import_visual_asset", { input: importInput(svg) })).rejects.toThrow(
      "Choose a PNG, JPEG, or WebP image.",
    );
    await expect(invoke("import_visual_asset", { input: importInput("") })).rejects.toThrow(
      "Choose an image file before importing.",
    );
    await expect(
      invoke("import_visual_asset", { input: importInput("C:\\Images\\notes.svg") }),
    ).rejects.toThrow("Choose a PNG, JPEG, or WebP image.");
    await expect(
      invoke("import_visual_asset", { input: importInput("C:\\Images\\notes.txt") }),
    ).rejects.toThrow("Choose a PNG, JPEG, or WebP image.");
    const huge = `data:image/png;base64,${"A".repeat(Math.ceil(((12 * 1024 * 1024 + 1) * 4) / 3))}`;
    await expect(invoke("import_visual_asset", { input: importInput(huge) })).rejects.toThrow(
      "Choose an image file of 12 MiB or less.",
    );
  });

  it("links active entities, replaces links atomically, and labels archived entities on read", async () => {
    const mara = await createEntity("Mara Venn", "character");
    const harbour = await createEntity("The harbour", "location");
    const asset = (await invoke("import_visual_asset", {
      input: importInput(pngDataUrl(), { entityIds: [mara.id] }),
    })) as VisualAsset;
    expect(asset.linkedEntities).toEqual([
      { entityId: mara.id, name: "Mara Venn", kind: "character", archived: false },
    ]);

    await invoke("archive_entity", { entityId: mara.id });
    const afterArchive = (await listAssets()).find((entry) => entry.id === asset.id)!;
    expect(afterArchive.linkedEntities).toEqual([
      { entityId: mara.id, name: "Mara Venn", kind: "character", archived: true },
    ]);

    await expect(
      invoke("update_visual_asset", {
        input: updateInput(afterArchive, { entityIds: [mara.id] }),
      }),
    ).rejects.toThrow("Choose an active story entity.");

    const updated = (await invoke("update_visual_asset", {
      input: updateInput(afterArchive, { title: "Harbour at dusk", entityIds: [harbour.id] }),
    })) as VisualAsset;
    expect(updated.title).toBe("Harbour at dusk");
    expect(updated.linkedEntities).toEqual([
      { entityId: harbour.id, name: "The harbour", kind: "location", archived: false },
    ]);
    const second = (await invoke("update_visual_asset", {
      input: updateInput(updated, { entityIds: [] }),
    })) as VisualAsset;
    expect(second.linkedEntities).toEqual([]);
  });

  it("preserves publication approval on descriptive edits and resets it when provenance changes", async () => {
    const mara = (await listAssets()).find((asset) => asset.id === SAMPLE_IDS.character)!;
    const renamed = (await invoke("update_visual_asset", {
      input: updateInput(mara, {
        title: "Mara on the tideline",
        description: "Updated description.",
        altText: "Updated alt text.",
      }),
    })) as VisualAsset;
    expect(renamed.publicationStatus).toBe("approved");
    expect(renamed.publicationNote).toBe(mara.publicationNote);
    expect(renamed.publicationReviewedAt).toBe(mara.publicationReviewedAt);

    const reprovenanced = (await invoke("update_visual_asset", {
      input: updateInput(renamed, { license: "Updated license terms" }),
    })) as VisualAsset;
    expect(reprovenanced.publicationStatus).toBe("unreviewed");
    expect(reprovenanced.publicationNote).toBe("");
    expect(reprovenanced.publicationReviewedAt).toBeNull();
  });

  it("enforces lifecycle transitions, publication rights, and the superseded lock", async () => {
    const chart = (await listAssets()).find((asset) => asset.id === SAMPLE_IDS.map)!;
    await expect(
      invoke("set_visual_asset_lifecycle", { input: { assetId: chart.id, status: "published" } }),
    ).rejects.toThrow("Approve the visual asset before publishing it.");
    await expect(
      invoke("set_visual_asset_lifecycle", {
        input: { assetId: chart.id, status: "productionReady" },
      }),
    ).rejects.toThrow("Approve the visual asset before marking it production ready.");
    await expect(
      invoke("set_visual_asset_lifecycle", { input: { assetId: chart.id, status: "superseded" } }),
    ).rejects.toThrow("Only an approved visual asset can be superseded.");

    await invoke("set_visual_asset_lifecycle", {
      input: { assetId: chart.id, status: "approved" },
    });
    await expect(
      invoke("set_visual_asset_lifecycle", { input: { assetId: chart.id, status: "published" } }),
    ).rejects.toThrow("Approve publication rights before marking this visual asset published.");
    await expect(
      invoke("set_visual_asset_lifecycle", { input: { assetId: chart.id, status: "approved" } }),
    ).rejects.toThrow("That visual asset already has this status.");

    const cleared = (await invoke("review_visual_asset_publication", {
      input: { assetId: chart.id, status: "approved", note: "Rights verified." },
    })) as VisualAsset;
    expect(cleared.publicationStatus).toBe("approved");
    expect(cleared.publicationReviewedAt).not.toBeNull();
    const published = (await invoke("set_visual_asset_lifecycle", {
      input: { assetId: chart.id, status: "published" },
    })) as VisualAsset;
    expect(published.lifecycleStatus).toBe("published");

    await expect(
      invoke("review_visual_asset_publication", {
        input: { assetId: chart.id, status: "notApproved", note: "Recheck rights." },
      }),
    ).rejects.toThrow(
      "Change the lifecycle status before removing publication clearance from a published asset.",
    );
    await expect(
      invoke("update_visual_asset", {
        input: updateInput(published, { creator: "Someone else" }),
      }),
    ).rejects.toThrow(
      "Change the lifecycle status before editing provenance on a published visual asset.",
    );

    const demoted = (await invoke("set_visual_asset_lifecycle", {
      input: { assetId: chart.id, status: "productionReady" },
    })) as VisualAsset;
    expect(demoted.lifecycleStatus).toBe("productionReady");
    const updated = (await invoke("update_visual_asset", {
      input: updateInput(demoted, { creator: "Someone else" }),
    })) as VisualAsset;
    expect(updated.publicationStatus).toBe("unreviewed");

    const superseded = (await invoke("set_visual_asset_lifecycle", {
      input: { assetId: chart.id, status: "superseded" },
    })) as VisualAsset;
    expect(superseded.lifecycleStatus).toBe("superseded");
    await expect(
      invoke("update_visual_asset", { input: updateInput(superseded, { title: "Cannot edit" }) }),
    ).rejects.toThrow("A superseded visual asset cannot be changed.");
    await expect(
      invoke("set_visual_asset_lifecycle", { input: { assetId: chart.id, status: "approved" } }),
    ).rejects.toThrow("A superseded visual asset cannot be changed.");
    await expect(
      invoke("review_visual_asset_publication", {
        input: { assetId: chart.id, status: "approved", note: null },
      }),
    ).rejects.toThrow("A superseded visual asset cannot be changed.");
    expect((await listAssets()).some((asset) => asset.id === chart.id)).toBe(true);
  });

  it("reports missing files without breaking the gallery and errors on content reads", async () => {
    const state = storedState();
    const project = state.projects.find((entry) => entry.name === "The Cartographer's Daughter")!;
    delete project.visualAssetContents?.[SAMPLE_IDS.map];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    await reloadBackend();
    await openDemoProject();

    const assets = await listAssets();
    const chart = assets.find((asset) => asset.id === SAMPLE_IDS.map)!;
    expect(chart.fileAvailable).toBe(false);
    expect(assets.find((asset) => asset.id === SAMPLE_IDS.character)?.fileAvailable).toBe(true);
    await expect(invoke("get_visual_asset_content", { assetId: chart.id })).rejects.toThrow(
      "The image file for this visual asset is missing from the project.",
    );
    await expect(invoke("get_visual_asset_content", { assetId: "missing-asset" })).rejects.toThrow(
      "That visual asset no longer exists in this project.",
    );
  });

  it("isolates assets by project and leaves the manuscript and entities unchanged", async () => {
    const mara = await createEntity("Mara Venn");
    const workspaceBefore = (await invoke("get_workspace")) as {
      project: { updatedAt: string };
      documents: Array<{ id: string }>;
    };
    const chapterBefore = await invoke("load_document", {
      documentId: workspaceBefore.documents[0]!.id,
    });
    const entitiesBefore = await invoke("list_entities", { filter: { query: null, kind: null } });

    const created = (await invoke("import_visual_asset", {
      input: importInput(pngDataUrl(), { entityIds: [mara.id] }),
    })) as VisualAsset;
    await invoke("set_visual_asset_lifecycle", {
      input: { assetId: created.id, status: "approved" },
    });
    await invoke("review_visual_asset_publication", {
      input: { assetId: created.id, status: "approved", note: "Cleared." },
    });

    const workspaceAfter = (await invoke("get_workspace")) as {
      project: { updatedAt: string };
      documents: Array<{ id: string }>;
    };
    expect(await invoke("load_document", { documentId: workspaceBefore.documents[0]!.id })).toEqual(
      chapterBefore,
    );
    expect({ ...workspaceAfter, project: { ...workspaceAfter.project, updatedAt: "" } }).toEqual({
      ...workspaceBefore,
      project: { ...workspaceBefore.project, updatedAt: "" },
    });
    expect(await invoke("list_entities", { filter: { query: null, kind: null } })).toEqual(
      entitiesBefore,
    );

    const project = (await invoke("create_project", {
      input: { name: "Salt & Iron", parentDirectory: "~/Documents" },
    })) as { path: string };
    expect(await listAssets()).toEqual([]);
    const other = (await invoke("import_visual_asset", {
      input: importInput(pngDataUrl(), { title: "Other project image" }),
    })) as VisualAsset;
    expect((await listAssets()).map((asset) => asset.id)).toEqual([other.id]);

    await openDemoProject();
    expect((await listAssets()).some((asset) => asset.id === created.id)).toBe(true);
    expect((await listAssets()).some((asset) => asset.id === other.id)).toBe(false);
    await invoke("open_project", { path: project.path });
    expect((await listAssets()).map((asset) => asset.id)).toEqual([other.id]);
  });
});
