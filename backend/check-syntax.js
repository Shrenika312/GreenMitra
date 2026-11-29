const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = __dirname;
const files = [];

const walk = (directory) => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "uploads") continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(fullPath);
    }
  }
};

walk(root);

const failures = [];
for (const file of files) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "ignore" });
  } catch (_error) {
    failures.push(path.relative(root, file));
  }
}

if (failures.length) {
  console.error(`Syntax errors:\n${failures.join("\n")}`);
  process.exit(1);
}

console.log(`Checked ${files.length} backend JavaScript files`);
