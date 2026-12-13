import { render } from "@testing-library/react";

import { BrandArt } from "../BrandArt";

// The footer always hands the art a class; given none, it must not make one up.
describe("BrandArt", () => {
  it("carries no class attribute when it is given none", () => {
    const { container } = render(<BrandArt part="mark" />);
    expect(container.querySelector("svg")).not.toHaveAttribute("class");
  });
});
