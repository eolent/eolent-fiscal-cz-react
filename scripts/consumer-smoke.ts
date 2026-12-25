// Installs the packed tarballs into an empty project, as a consumer would, and checks that their entry points load in Node and type-check with strict settings (plan item P0).
// Usage: node scripts/consumer-smoke.ts <folder with the tarballs>
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const tarballFolder = resolve(process.argv[2] ?? "artifacts");
const tarballs = readdirSync(tarballFolder)
  .filter((name) => name.endsWith(".tgz"))
  .map((name) => join(tarballFolder, name));
const project = mkdtempSync(join(tmpdir(), "eolent-consumer-"));
const run = (command: string, args: string[]) =>
  execFileSync(command, args, { cwd: project, stdio: "inherit" });

writeFileSync(
  join(project, "package.json"),
  JSON.stringify({ name: "consumer", private: true, type: "module" }),
);
// The package with its peer dependencies at the versions it is built against (the kit from npm), as an application installs them.
const kit = "0.2.0-alpha.15";
run("npm", [
  "install",
  "--no-audit",
  "--no-fund",
  ...tarballs,
  `@eolent/api-client@${kit}`,
  `@eolent/core@${kit}`,
  `@eolent/shell@${kit}`,
  `@eolent/ui@${kit}`,
  "react@19",
  "react-dom@19",
  "@types/react@19",
  "typescript@6",
]);

mkdirSync(join(project, "src"));
writeFileSync(
  join(project, "src", "index.ts"),
  `import { createModuleRegistry } from "@eolent/core";
import { createMessageCatalog } from "@eolent/shell/data";
import {
  createFiscalCzClient,
  FiscalCzClientProvider,
  SalesPage,
  TaxpayersPage,
  fiscalCzMessages,
  fiscalCzModule,
} from "@eolent/fiscal-cz";
import type { FiscalCzClient } from "@eolent/fiscal-cz";

const client: FiscalCzClient = createFiscalCzClient({ baseUrl: "https://api.example.com" });
const registry = createModuleRegistry();
registry.register(fiscalCzModule());
createMessageCatalog().register("fiscal-cz", fiscalCzMessages);
export const used = [client, FiscalCzClientProvider, SalesPage, TaxpayersPage];
`,
);
writeFileSync(
  join(project, "tsconfig.json"),
  JSON.stringify({
    compilerOptions: {
      target: "ES2023",
      module: "ESNext",
      moduleResolution: "Bundler",
      jsx: "react-jsx",
      strict: true,
      noEmit: true,
      skipLibCheck: false,
      types: [],
    },
    include: ["src"],
  }),
);
run(join(project, "node_modules", ".bin", "tsc"), ["-p", "tsconfig.json"]);

// The entry points load in Node (ESM): the JavaScript has no leftover .ts imports and no missing files.
for (const entry of ["@eolent/fiscal-cz"]) {
  run("node", [
    "--input-type=module",
    "-e",
    `const m = await import(${JSON.stringify(entry)}); if (Object.keys(m).length === 0) { throw new Error("${entry} exports nothing"); }`,
  ]);
}
console.log("The packed packages install, type-check and load as a consumer sees them.");
