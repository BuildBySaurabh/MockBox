import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, vi } from "vitest";

// CodeMirror needs real layout; a textarea keeps the same value/onChange contract.
vi.mock("@/components/JsonEditor", () => ({
  default: (props: { value: string; label: string; onChange: (v: string) => void }) =>
    createElement("textarea", {
      "aria-label": props.label,
      value: props.value,
      onChange: (e: { target: { value: string } }) => props.onChange(e.target.value),
    }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});
