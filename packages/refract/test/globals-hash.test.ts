// Step 157 (M1.T5.S15): the hash of a global element's mode variable, `--_<prefix>-g-<hash>-<property>` (ADR 0002 decision 13; conventions C27-C29).
import { describe, expect, it } from "vitest";
import { globalHashes, hash12 } from "../src/core/names/hash";

describe("C28: FNV-1a 64-bit, mod 36^12, base 36, 12 characters", () => {
  it("is 12 characters of [0-9a-z], stable, and the first 5 name the variable", () => {
    expect(hash12("img")).toBe("nvjrw6x44tc4");
    expect(hash12("")).toMatch(/^[0-9a-z]{12}$/);
    expect(hash12("article p")).not.toBe(hash12("article  p"));
    expect(hash12("é")).toBe(hash12("é"));
  });
});

describe("C29: collisions, order-independent", () => {
  it("5 characters by default", () => {
    const { hashes, collisions } = globalHashes(["img", "a", "article p"]);
    expect([...hashes.values()].map((h) => h.length)).toEqual([5, 5, 5]);
    expect(hashes.get("img")).toBe("nvjrw");
    expect(collisions).toEqual([]);
  });
  it("a group that shares its prefix takes one more character for all its members, whatever the order; the others keep 5", () => {
    const weak = (k: string): string => ({ a: "aaaaabbbbbbb", b: "aaaaaccccccc", c: "zzzzzzzzzzzz" })[k]!;
    const one = globalHashes(["a", "b", "c"], weak).hashes;
    const two = globalHashes(["c", "b", "a"], weak).hashes;
    expect([...one]).toEqual([["a", "aaaaab"], ["b", "aaaaac"], ["c", "zzzzz"]]);
    expect(two.get("a")).toBe("aaaaab");
    expect(two.get("c")).toBe("zzzzz");
  });
  it("a name changes only when a clashing one appears or goes", () => {
    const weak = (k: string): string => ({ a: "aaaaabbbbbbb", b: "aaaaaccccccc" })[k]!;
    expect(globalHashes(["a"], weak).hashes.get("a")).toBe("aaaaa");
    expect(globalHashes(["a", "b"], weak).hashes.get("a")).toBe("aaaaab");
  });
  it("two keys with the same 12 characters are a collision", () => {
    const same = (k: string): string => (k === "c" ? "000000000001" : "aaaaaaaaaaaa");
    const r = globalHashes(["a", "b", "c"], same);
    expect(r.collisions).toEqual([["a", "b"]]);
    expect(r.hashes.get("c")).toBe("00000");
  });
});
