#!/usr/bin/env node
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packagesDir = path.join(root, "packages");
const assetDirs = ["public", "static"];
const logoNames = ["logo.svg", "logo.png"];
const newerBadge = "https://img.shields.io/badge/newer%20version-blue";

function findFile(dir, match) {
    for (const assetDir of assetDirs) {
        const full = path.join(dir, assetDir);
        if (fs.existsSync(full)) {
            const found = fs.readdirSync(full).sort().find(match);
            if (found) {
                return path.join(full, found);
            }
        }
    }
    return null;
}

function decode(text) {
    return text
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, "&");
}

function escape(text) {
    return text.replace(/\s+/g, " ").trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function publishedVersion(name) {
    const response = await fetch(`https://registry.npmjs.org/${name}/latest`);
    return response.ok ? (await response.json()).version : null;
}

function isNewer(local, published) {
    const localParts = local.split(".").map(Number);
    const publishedParts = published.split(".").map(Number);
    const index = localParts.findIndex((part, position) => part !== publishedParts[position]);
    return index !== -1 && localParts[index] > publishedParts[index];
}

function findXml(dir, packageDirs) {
    const xmlName = `${path.basename(dir)}.xml`;
    return (
        findFile(dir, (name) => name === xmlName) ||
        findFile(dir, (name) => name.endsWith(".xml")) ||
        packageDirs.map((other) => findFile(other, (name) => name === xmlName)).find(Boolean) ||
        null
    );
}

function readPlugin(dir, packageDirs) {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    const xmlPath = findXml(dir, packageDirs);
    const xml = xmlPath ? fs.readFileSync(xmlPath, "utf8") : "";
    const title = /<visualization\b[^>]*\bname="([^"]*)"/.exec(xml);
    const description = /<description>([\s\S]*?)<\/description>/.exec(xml);
    const logo = findFile(dir, (name) => logoNames.includes(name));
    return {
        private: Boolean(pkg.private),
        npm: pkg.name,
        version: pkg.version,
        folder: path.relative(root, dir).split(path.sep).join("/"),
        name: decode(title ? title[1] : pkg.name.replace(/^@[^/]+\//, "")),
        description: decode(description ? description[1] : pkg.description || ""),
        logo: logo ? path.relative(root, logo).split(path.sep).join("/") : null,
    };
}

const packageDirs = fs
    .readdirSync(packagesDir)
    .map((name) => path.join(packagesDir, name))
    .filter((dir) => fs.existsSync(path.join(dir, "package.json")));

const plugins = packageDirs
    .map((dir) => readPlugin(dir, packageDirs))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

const published = await Promise.all(plugins.map((plugin) => (plugin.private ? null : publishedVersion(plugin.npm))));

const cards = plugins.map((plugin, index) => {
    const logo = plugin.logo ? `<img src="${plugin.logo}" alt="" width="40" align="right">` : "";
    const npm = encodeURIComponent(plugin.npm);
    const badges = published[index]
        ? `<a href="https://www.npmjs.com/package/${plugin.npm}"><img src="https://img.shields.io/npm/v/${plugin.npm}?label=${npm}" alt="${plugin.npm}"></a>` +
          (isNewer(plugin.version, published[index])
              ? ` <a href="${plugin.folder}"><img src="${newerBadge}" alt="Newer version available"></a>`
              : "")
        : "Not published";
    return `<td width="50%" valign="top">${logo}<a href="${plugin.folder}"><b>${escape(plugin.name)}</b></a><br>${escape(plugin.description) || "Not available"}<br><br>${badges}</td>`;
});

const rows = [];
for (let index = 0; index < cards.length; index += 2) {
    rows.push(["<tr>", ...cards.slice(index, index + 2), "</tr>"].join("\n"));
}

process.stdout.write([`## Available Plugins (${cards.length})`, "", "<table>", ...rows, "</table>"].join("\n") + "\n");
