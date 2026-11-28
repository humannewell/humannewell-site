import { expect, test } from "vitest";
import { colorways, fonts, rotation } from "./tokens";

const HEX = /^#[0-9A-F]{6}$/;

test("every colorway has all five sampled hexes", () => {
  for (const [name, cw] of Object.entries(colorways)) {
    for (const [slot, hex] of Object.entries(cw)) {
      expect(HEX.test(hex), `${name}.${slot} = ${hex}`).toBe(true);
    }
  }
});

test("rotation covers every colorway exactly once", () => {
  expect([...rotation].sort()).toEqual(Object.keys(colorways).sort());
});

test("fonts reference the installed fontsource variable families", () => {
  expect(fonts.display).toBe("Bricolage Grotesque Variable");
  expect(fonts.body).toBe("Hanken Grotesk Variable");
});
