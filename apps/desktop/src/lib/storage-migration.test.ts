import { beforeEach, describe, expect, it } from "vitest";
import { migrateLegacyStorage } from "@/lib/storage-migration";

describe("migrateLegacyStorage", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("moves legacy keys to Coauthor keys without overwriting current values", () => {
    localStorage.setItem("writer-copilot.mock.v1", '{"version":1}');
    localStorage.setItem("writer-copilot:last-document:p1", "doc-1");
    localStorage.setItem("coauthor:last-document:p2", "doc-2");
    localStorage.setItem("writer-copilot:last-document:p2", "old-doc");
    sessionStorage.setItem("writer-copilot.e2e", "1");

    migrateLegacyStorage();

    expect(localStorage.getItem("coauthor.mock.v1")).toBe('{"version":1}');
    expect(localStorage.getItem("writer-copilot.mock.v1")).toBeNull();
    expect(localStorage.getItem("coauthor:last-document:p1")).toBe("doc-1");
    expect(localStorage.getItem("coauthor:last-document:p2")).toBe("doc-2");
    expect(localStorage.getItem("writer-copilot:last-document:p2")).toBeNull();
    expect(sessionStorage.getItem("coauthor.e2e")).toBe("1");
    expect(sessionStorage.getItem("writer-copilot.e2e")).toBeNull();
  });
});
