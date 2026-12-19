import crypto from "crypto";
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const rootDir = process.cwd();
const prismaDir = path.join(rootDir, "prisma");
const mainSchemaPath = path.join(prismaDir, "schema.prisma");
const sqliteSchemaPath = path.join(prismaDir, ".sqlite.schema.prisma");
const generatedIndexPath = path.join(
  rootDir,
  "node_modules",
  ".prisma",
  "client",
  "index.js"
);
const generatedSchemaPath = path.join(
  rootDir,
  "node_modules",
  ".prisma",
  "client",
  "schema.prisma"
);
const prismaCliPath = path.join(
  rootDir,
  "node_modules",
  "prisma",
  "build",
  "index.js"
);

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = {};
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }
  return result;
}

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  const envLocal = parseEnvFile(path.join(rootDir, ".env.local"));
  if (envLocal.DATABASE_URL && envLocal.DATABASE_URL.trim()) {
    return envLocal.DATABASE_URL.trim();
  }
  const envBase = parseEnvFile(path.join(rootDir, ".env"));
  return (envBase.DATABASE_URL || "").trim();
}

function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function main() {
  const force = process.argv.includes("--force");
  const dbUrl = resolveDatabaseUrl();
  const isSqlite = dbUrl.startsWith("file:");
  const targetProvider = isSqlite ? "sqlite" : "postgresql";

  const baseSchema = fs.readFileSync(mainSchemaPath, "utf8");
  let schemaToGenerate = mainSchemaPath;
  let desiredSchemaText = baseSchema;

  if (isSqlite) {
    desiredSchemaText = baseSchema.replace(
      /provider\s*=\s*"postgresql"/,
      'provider = "sqlite"'
    );
    const existingTemp = fs.existsSync(sqliteSchemaPath)
      ? fs.readFileSync(sqliteSchemaPath, "utf8")
      : "";
    if (existingTemp !== desiredSchemaText) {
      fs.writeFileSync(sqliteSchemaPath, desiredSchemaText, "utf8");
    }
    schemaToGenerate = sqliteSchemaPath;
  }

  let needsGenerate = force || !fs.existsSync(generatedIndexPath);
  if (!needsGenerate) {
    const generatedIndex = fs.readFileSync(generatedIndexPath, "utf8");
    const activeMatch = generatedIndex.match(/"activeProvider":\s*"([^"]+)"/);
    const activeProvider = activeMatch ? activeMatch[1] : "";
    if (activeProvider !== targetProvider) {
      needsGenerate = true;
    } else if (fs.existsSync(generatedSchemaPath)) {
      const generatedSchema = fs.readFileSync(generatedSchemaPath, "utf8");
      if (sha256(generatedSchema) !== sha256(desiredSchemaText)) {
        needsGenerate = true;
      }
    }
  }

  if (!needsGenerate) {
    return;
  }

  if (!fs.existsSync(prismaCliPath)) {
    console.warn("Prisma CLI not found; skipping prisma generate.");
    return;
  }

  console.log(
    `[prepare-prisma] Generating Prisma Client for ${targetProvider} (${path.relative(rootDir, schemaToGenerate)})...`
  );
  try {
    execFileSync(
      process.execPath,
      [prismaCliPath, "generate", "--schema", schemaToGenerate],
      {
        stdio: "pipe",
        env: process.env,
      }
    );
  } catch (err) {
    const stderr = err?.stderr ? String(err.stderr) : "";
    const stdout = err?.stdout ? String(err.stdout) : "";
    const combined = `${stdout}\n${stderr}`;

    // Clean up locked Windows query_engine temp files if a running dev server held the DLL
    const clientDir = path.dirname(generatedIndexPath);
    if (fs.existsSync(clientDir)) {
      for (const file of fs.readdirSync(clientDir)) {
        if (file.startsWith("query_engine-") && file.includes(".tmp")) {
          try {
            fs.unlinkSync(path.join(clientDir, file));
          } catch {
            // ignore cleanup errors
          }
        }
      }
    }

    const updatedOk =
      fs.existsSync(generatedIndexPath) &&
      fs.existsSync(path.join(clientDir, "query_engine-windows.dll.node")) &&
      fs
        .readFileSync(generatedIndexPath, "utf8")
        .includes(`"activeProvider": "${targetProvider}"`);

    if (combined.includes("EPERM") && updatedOk) {
      console.warn(
        `[prepare-prisma] Updated Prisma Client JS for ${targetProvider} (query_engine DLL is locked by another Node process; restart running dev server if needed).`
      );
      return;
    }

    if (stdout) process.stdout.write(stdout);
    if (stderr) process.stderr.write(stderr);
    throw err;
  }
}

main();
