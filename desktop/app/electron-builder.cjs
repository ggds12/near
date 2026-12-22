// Neither installer is signed by a paid certificate yet, so each system asks
// for confirmation the first time. Updates do not ask again.
module.exports = {
  appId: "app.near.desktop",
  productName: "NEAR",
  copyright: "Copyright (C) 2026 Gustavo Gomes dos Santos",
  directories: { output: "out/installer", buildResources: "icons" },
  extraMetadata: { version: process.env.NEAR_VERSION || "0.0.1" },
  files: ["boot.cjs", "package.json"],
  extraResources: [{ from: "out/payload", to: "payload" }],
  npmRebuild: false,
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
  },
  mac: {
    target: [{ target: "dmg", arch: ["universal"] }],
    category: "public.app-category.productivity",
    icon: "icons/mac.png",
    identity: "-",
    hardenedRuntime: false,
    artifactName: "NEAR-mac.${ext}",
    extraResources: [{ from: "out/assistant", to: "assistant" }],
    x64ArchFiles: "Contents/Resources/assistant",
  },
  win: {
    target: [{ target: "nsis", arch: ["x64"] }],
    icon: "icons/windows.png",
    artifactName: "NEAR-windows.${ext}",
  },
  nsis: { oneClick: true, perMachine: false, runAfterFinish: true },
};
