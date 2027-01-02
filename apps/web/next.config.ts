import type { NextConfig } from "next";

const repositoryName = "intelligent-learning-platform";
const isGitHubPagesBuild = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  env: { NEXT_PUBLIC_BASE_PATH: isGitHubPagesBuild ? `/${repositoryName}` : "" },
  ...(isGitHubPagesBuild ? { basePath: `/${repositoryName}` } : {}),
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
