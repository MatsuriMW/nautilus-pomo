import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const watch = args.includes("--watch");
const syncVault = args.includes("--sync-vault");

function loadLocalSyncConfig() {
  try {
    if (!fs.existsSync(".local-sync.json")) return {};
    return JSON.parse(fs.readFileSync(".local-sync.json", "utf8")) || {};
  } catch {
    return {};
  }
}

const localSync = loadLocalSyncConfig();
const vaultPluginDir = String(process.env.NAUTILUS_VAULT_PLUGIN_DIR || localSync.vaultPluginDir || "").trim();
const manifest = JSON.parse(fs.readFileSync("manifest.json", "utf8"));

function copyStylesAndSync() {
  if (fs.existsSync("src/styles.css")) {
    fs.copyFileSync("src/styles.css", "styles.css");
  }
  if (syncVault && vaultPluginDir) {
    fs.mkdirSync(vaultPluginDir, { recursive: true });
    for (const file of ["main.js", "manifest.json", "styles.css"]) {
      if (fs.existsSync(file)) {
        fs.copyFileSync(file, path.join(vaultPluginDir, file));
      }
    }
    console.log(`Synced plugin artifacts to ${vaultPluginDir}`);
  }
}

const buildOptions = {
  entryPoints: ["src/main.ts"],
  bundle: true,
  outfile: "main.js",
  format: "cjs",
  platform: "browser",
  target: "es2020",
  charset: "utf8",
  sourcemap: false,
  minify: false,
  external: [
    "obsidian",
    "electron",
    "@codemirror/view",
    "@codemirror/state",
    "@codemirror/language",
    "@lezer/common",
  ],
  banner: {
    js: `/* Nautilus Pomo ${manifest.version} — built from src/ by \`npm run build\` */`,
  },
  logLevel: "info",
};

if (watch) {
  const ctx = await esbuild.context({
    ...buildOptions,
    plugins: [
      {
        name: "copy-styles-sync",
        setup(build) {
          build.onEnd((result) => {
            if (result.errors.length === 0) {
              copyStylesAndSync();
            }
          });
        },
      },
    ],
  });
  await ctx.watch();
  console.log("Watching for changes...");
} else {
  await esbuild.build(buildOptions);
  copyStylesAndSync();
}
