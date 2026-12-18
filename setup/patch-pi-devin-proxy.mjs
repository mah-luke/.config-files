import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const agentDir = process.env.PI_CODING_AGENT_DIR || join(homedir(), ".pi", "agent");
const packageDir = join(agentDir, "npm", "node_modules", "@buyong", "pi-devin");
const supportedVersion = "0.1.19";

try {
    const { name, version } = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
    if (name !== "@buyong/pi-devin" || version !== supportedVersion) {
        throw new Error(`Expected @buyong/pi-devin@${supportedVersion}, found ${name}@${version}; no changes made.`);
    }

    const bundle = join(packageDir, "dist", "chunk-QJDOFWMN.js");
    const original = readFileSync(bundle, "utf8");
    let patched = original;

    // The bundled HTTP and HTTPS agents must read SRT's proxy environment themselves.
    for (const agent of ["kLe", "DLe"]) {
        const prefix = `new ${agent}({`;
        const options = "keepAlive:!0,timeout:5e3";
        const before = `${prefix}${options}`;
        const after = `${prefix}proxyEnv:process.env,${options}`;
        const count = (text) => original.split(text).length - 1;

        if (count(prefix) !== 1 || count(before) + count(after) !== 1) {
            throw new Error(`Unexpected ${agent} constructor in ${bundle}; no changes made.`);
        }
        patched = patched.replace(before, after);
    }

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
