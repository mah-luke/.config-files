import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const agentDir = process.env.PI_CODING_AGENT_DIR || join(homedir(), ".pi", "agent");
const packageDir = join(agentDir, "npm", "node_modules", "@buyong", "pi-devin");
// Releases whose bundle this patch was checked against.
const supportedVersions = ["0.1.19", "0.1.20", "0.1.21"];
// The bundled HTTP and HTTPS agents must read SRT's proxy environment themselves.
const agents = /\b(https?):new (\w+)\(\{(proxyEnv:process\.env,)?keepAlive:!0,timeout:5e3/g;

try {
    const { name, version } = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
    if (name !== "@buyong/pi-devin" || !supportedVersions.includes(version)) {
        throw new Error(
            `Expected @buyong/pi-devin ${supportedVersions.join(", ")}, found ${name}@${version}; no changes made.`
        );
    }

    // The chunk name and the minified agent names change with every release.
    const distDir = join(packageDir, "dist");
    const bundles = readdirSync(distDir)
        .filter((file) => file.endsWith(".js"))
        .map((file) => join(distDir, file))
        .filter((file) => readFileSync(file, "utf8").match(agents));
    if (bundles.length !== 1) {
        throw new Error(`Expected one bundle with the agents in ${distDir}, found ${bundles.length}; no changes made.`);
    }

    const [bundle] = bundles;
    const original = readFileSync(bundle, "utf8");
    const protocols = [...original.matchAll(agents)].map((match) => match[1]).sort();
    if (protocols.join() !== "http,https") {
        throw new Error(`Unexpected agent constructors in ${bundle}; no changes made.`);
    }
    const patched = original.replace(agents, "$1:new $2({proxyEnv:process.env,keepAlive:!0,timeout:5e3");

    if (patched === original) {
        console.log(`@buyong/pi-devin@${version} already honors the proxy environment.`);
    } else {
        writeFileSync(bundle, patched, "utf8");
        console.log(`Patched @buyong/pi-devin@${version}: ${bundle}`);
    }
} catch (error) {
    console.error(`pi-devin proxy patch: ${error.message}`);
    process.exitCode = 1;
}
