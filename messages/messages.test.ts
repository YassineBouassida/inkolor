import { describe, expect, it } from "vitest";
import ar from "./ar.json";
import fr from "./fr.json";

/** Flattens nested messages into [dotted key, value] pairs. */
function entries(messages: object, prefix = ""): [string, unknown][] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === "object" && value !== null
      ? entries(value, `${prefix}${key}.`)
      : [[`${prefix}${key}`, value] as [string, unknown]],
  );
}

describe("message files", () => {
  it("ar.json has exactly the keys of fr.json", () => {
    const keys = (m: object) =>
      entries(m)
        .map(([key]) => key)
        .sort();
    expect(keys(ar)).toEqual(keys(fr));
  });

  it.each([
    ["fr", fr],
    ["ar", ar],
  ])("%s has no empty strings", (_, messages) => {
    const empty = entries(messages).filter(([, value]) => value === "");
    expect(empty).toEqual([]);
  });
});
