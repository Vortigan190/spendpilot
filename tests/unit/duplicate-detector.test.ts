import { describe, expect, it } from "vitest";
import { findDuplicates, normalizeToolName } from "@/server/services/duplicate-detector";

const sub = (id: string, name: string) => ({ id, name });

describe("normalizeToolName", () => {
  it("strips plan suffixes and resolves aliases", () => {
    expect(normalizeToolName("Slack Pro")).toBe("slack");
    expect(normalizeToolName("monday.com")).toBe("monday");
    expect(normalizeToolName("Amazon Web Services")).toBe("aws");
  });
});

describe("findDuplicates", () => {
  it("flags tools that do the same job", () => {
    const groups = findDuplicates([
      sub("1", "Notion"),
      sub("2", "Confluence"),
      sub("3", "Figma"),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe("wiki");
    expect(groups[0].items.map((i) => i.id)).toEqual(["1", "2"]);
  });

  it("puts Microsoft Teams in both chat and video groups", () => {
    const groups = findDuplicates([
      sub("1", "Slack"),
      sub("2", "Microsoft Teams"),
      sub("3", "Zoom"),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["chat", "video"]);
  });

  it("does not flag two seats of the same tool", () => {
    expect(findDuplicates([sub("1", "Slack"), sub("2", "Slack Pro")])).toEqual([]);
  });

  it("returns nothing for a clean stack", () => {
    expect(findDuplicates([sub("1", "GitHub"), sub("2", "Figma"), sub("3", "Slack")])).toEqual([]);
  });
});
