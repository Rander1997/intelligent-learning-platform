import type { NextConfig } from "next";

const repositoryName = "intelligent-learning-platform";
const isGitHubPagesBuild = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  ...(isGitHubPagesBuild ? { basePath: `/${repositoryName}` } : {}),
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
