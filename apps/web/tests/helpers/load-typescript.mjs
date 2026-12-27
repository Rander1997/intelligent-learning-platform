import { existsSync, rmSync } from "node:fs";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const tempDir = await mkdtemp(join(tmpdir(), "rander-ts-tests-"));
let nextModuleId = 0;
const compiled = new Map();
process.once("exit", () => rmSync(tempDir, { recursive: true, force: true }));

function resolveTypeScriptImport(fromPath, specifier) {
  const base = resolve(dirname(fromPath), specifier);
  const candidates = extname(base) === ".js"
    ? [base.slice(0, -3) + ".ts", base.slice(0, -3) + ".tsx"]
    : extname(base)
      ? [base]
      : [base + ".ts", base + ".tsx", join(base, "index.ts"), join(base, "index.tsx")];
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

async function compileModule(sourcePath) {
  const absolutePath = resolve(sourcePath);
  const cached = compiled.get(absolutePath);
  if (cached) return cached;

  const outputPath = join(tempDir, `module-${nextModuleId++}.mjs`);
  compiled.set(absolutePath, outputPath);
  const source = await readFile(absolutePath, "utf8");
  const sourceFile = ts.createSourceFile(absolutePath, source, ts.ScriptTarget.Latest, true);
  const dependencies = new Map();

  for (const statement of sourceFile.statements) {
    const specifier = ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)
      ? statement.moduleSpecifier
      : undefined;
    if (specifier && ts.isStringLiteral(specifier) && specifier.text.startsWith(".")) {
      const dependencyPath = resolveTypeScriptImport(absolutePath, specifier.text);
      if (dependencyPath) dependencies.set(specifier.text, await compileModule(dependencyPath));
    }
  }

  let output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
    },
  }).outputText;

  output = output.replace(/((?:from\\s+|import\\s*)["'])(\\.{1,2}\\/[^"']+)(["'])/g,
    (match, prefix, specifier, suffix) => {
      const dependencyPath = dependencies.get(specifier);
      if (!dependencyPath) return match;
      let relativePath = relative(dirname(outputPath), dependencyPath).split("\\\\").join("/");
      if (!relativePath.startsWith(".")) relativePath = "./" + relativePath;
      return prefix + relativePath + suffix;
    });
  output = output.replace(/(import\\(["'])(\\.{1,2}\\/[^"']+)(["']\\))/g,
    (match, prefix, specifier, suffix) => {
      const dependencyPath = dependencies.get(specifier);
      if (!dependencyPath) return match;
      let relativePath = relative(dirname(outputPath), dependencyPath).split("\\\\").join("/");
      if (!relativePath.startsWith(".")) relativePath = "./" + relativePath;
      return prefix + relativePath + suffix;
    });

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, output, "utf8");
  return outputPath;
}

export async function loadTypeScriptSource(source) {
  const sourcePath = join(tempDir, `inline-${nextModuleId++}.ts`);
  await writeFile(sourcePath, source, "utf8");
  return import(pathToFileURL(await compileModule(sourcePath)).href);
}

export async function loadTypeScriptModule(sourceUrl) {
  const sourcePath = sourceUrl instanceof URL ? sourceUrl : pathToFileURL(resolve(String(sourceUrl)));
  return import(pathToFileURL(await compileModule(sourcePath.pathname)).href);
}
