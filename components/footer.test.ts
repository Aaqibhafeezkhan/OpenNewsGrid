import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("footer social links", () => {
  it("does not render placeholder social destinations before channels are configured", () => {
    const source = readFileSync(join(process.cwd(), "components/footer.tsx"), "utf8");
    const brandStart = source.indexOf("Your trusted source for real-time news");
    const categoriesStart = source.indexOf("{/* Categories */}");
    expect(brandStart).toBeGreaterThanOrEqual(0);
    expect(categoriesStart).toBeGreaterThan(brandStart);
    const brandSection = source.slice(brandStart, categoriesStart);
    expect(brandSection).toContain("Social media channels are not available yet.");
    expect(brandSection).not.toMatch(/<a\b|href=/);
  });
});
