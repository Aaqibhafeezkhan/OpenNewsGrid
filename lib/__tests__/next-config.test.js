const nextConfig = require("../../next.config");

describe("Next.js Turbopack configuration", () => {
  it("uses the supported turbopack option for SVG loaders", () => {
    expect(nextConfig.turbopack.rules["*.svg"]).toEqual({
      loaders: ["@svgr/webpack"],
      as: "*.js",
    });
    expect(nextConfig.experimental?.turbo).toBeUndefined();
  });
});
