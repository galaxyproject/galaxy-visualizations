(() => {
    const VIRTUAL = "https://ghost.invalid";
    const INDEX = "index.html";
    const IGNORE = ["__MACOSX/", ".DS_Store"];
    const RUNTIME = document.currentScript.textContent;
    const CONFIG = window.__ghostConfig;
    const MIME = {
        css: "text/css",
        csv: "text/csv",
        eot: "application/vnd.ms-fontobject",
        gif: "image/gif",
        htm: "text/html",
        html: "text/html",
        ico: "image/x-icon",
        jpeg: "image/jpeg",
        jpg: "image/jpeg",
        js: "text/javascript",
        json: "application/json",
        jsonp: "text/javascript",
        mjs: "text/javascript",
        pdf: "application/pdf",
        png: "image/png",
        svg: "image/svg+xml",
        tsv: "text/tab-separated-values",
        ttf: "font/ttf",
        txt: "text/plain",
        wasm: "application/wasm",
        webp: "image/webp",
        woff: "font/woff",
        woff2: "font/woff2",
        xml: "application/xml",
    };
    const ATTRIBUTES = {
        AUDIO: ["src"],
        EMBED: ["src"],
        IFRAME: ["src"],
        IMG: ["src", "srcset"],
        INPUT: ["src"],
        LINK: ["href"],
        OBJECT: ["data"],
        SCRIPT: ["src"],
        SOURCE: ["src", "srcset"],
        TRACK: ["src"],
        VIDEO: ["src", "poster"],
    };
    const PROPERTIES = [
        ["HTMLEmbedElement", "src"],
        ["HTMLIFrameElement", "src"],
        ["HTMLImageElement", "src"],
        ["HTMLImageElement", "srcset"],
        ["HTMLInputElement", "src"],
        ["HTMLLinkElement", "href"],
        ["HTMLMediaElement", "src"],
        ["HTMLObjectElement", "data"],
        ["HTMLScriptElement", "src"],
        ["HTMLSourceElement", "src"],
        ["HTMLSourceElement", "srcset"],
        ["HTMLTrackElement", "src"],
        ["HTMLVideoElement", "poster"],
    ];

    const decoder = new TextDecoder();
    let files = new Map();
    const urls = new Map();

    function extension(path) {
        return path.slice(path.lastIndexOf(".") + 1).toLowerCase();
    }

    function mime(path) {
        return MIME[extension(path)] || "application/octet-stream";
    }

    function isHtml(path) {
        return ["htm", "html"].includes(extension(path));
    }

    function address(path) {
        return `${VIRTUAL}/${path.split("/").map(encodeURIComponent).join("/")}`;
    }

    function locate(url, base) {
        let path = null;
        try {
            const target = new URL(url, base);
            if (target.origin === VIRTUAL) {
                path = decodeURIComponent(target.pathname.slice(1));
            }
        } catch {
            path = null;
        }
        return path !== null && files.has(path) ? path : null;
    }

    function boot(config) {
        const json = JSON.stringify(config).replace(/</g, "\\u003c");
        const code = RUNTIME.replace(/<\/(script)/gi, "<\\/$1");
        return `<!DOCTYPE html><script>window.__ghostConfig=${json};</script><script>${code}</script>`;
    }

    function rewriteCss(text, base) {
        return text
            .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (match, quote, url) => `url("${map(url, base)}")`)
            .replace(/@import\s+(['"])([^'"]+)\1/g, (match, quote, url) => `@import "${map(url, base)}"`);
    }

    function blob(path) {
        if (!urls.has(path)) {
            let content = files.get(path);
            if (extension(path) === "css") {
                urls.set(path, address(path));
                content = rewriteCss(decoder.decode(content), address(path));
            }
            urls.set(path, URL.createObjectURL(new Blob([content], { type: mime(path) })));
        }
        return urls.get(path);
    }

    function map(url, base) {
        const path = locate(url, base);
        let result = path === null ? url : blob(path);
        if (result.startsWith("blob:")) {
            result = result.replace(/[?#].*$/, "");
        }
        return result;
    }

    function mapAttribute(name, value, base) {
        let result = map(value, base);
        if (name === "srcset") {
            result = value
                .split(",")
                .map((candidate) => {
                    const [url, ...descriptors] = candidate.trim().split(/\s+/);
                    return [map(url, base), ...descriptors].join(" ");
                })
                .join(", ");
        }
        return result;
    }

    function rewriteTree(root, base) {
        for (const element of root.querySelectorAll("*")) {
            for (const name of ATTRIBUTES[element.tagName] || []) {
                const value = element.getAttribute(name);
                if (value) {
                    const path = element.tagName === "IFRAME" ? locate(value, base) : null;
                    if (path !== null && isHtml(path)) {
                        element.removeAttribute("src");
                        element.setAttribute("srcdoc", boot({ path, depth: CONFIG.depth + 1 }));
                    } else {
                        element.setAttribute(name, mapAttribute(name, value, base));
                    }
                }
            }
            if (element.hasAttribute("style")) {
                element.setAttribute("style", rewriteCss(element.getAttribute("style"), base));
            }
            if (element.tagName === "STYLE") {
                element.textContent = rewriteCss(element.textContent, base);
            }
            if (element.tagName === "TEMPLATE") {
                rewriteTree(element.content, base);
            }
        }
    }

    function render(path) {
        const base = address(path);
        const doc = new DOMParser().parseFromString(decoder.decode(files.get(path)), "text/html");
        for (const element of doc.querySelectorAll("base")) {
            element.remove();
        }
        rewriteTree(doc, base);
        const baseElement = doc.createElement("base");
        baseElement.setAttribute("href", base);
        doc.head.prepend(baseElement);
        return `${doc.doctype ? "<!DOCTYPE html>" : ""}${doc.documentElement.outerHTML}`;
    }

    function install() {
        const base = () => document.baseURI;

        const nativeFetch = window.fetch;
        window.fetch = function (input, init) {
            const url = input instanceof Request ? input.url : String(input);
            const mapped = map(url, base());
            return nativeFetch.call(window, mapped === url ? input : mapped, init);
        };

        const xhrOpen = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function (method, url, ...rest) {
            return xhrOpen.call(this, method, map(String(url), base()), ...rest);
        };

        const NativeWorker = window.Worker;
        if (NativeWorker) {
            window.Worker = function (url, options) {
                return new NativeWorker(map(String(url), base()), options);
            };
            window.Worker.prototype = NativeWorker.prototype;
        }

        function assign(element, name, value) {
            let result = mapAttribute(name, String(value), base());
            if (element.tagName === "IFRAME" && name === "src") {
                const path = locate(String(value), base());
                if (path !== null && isHtml(path)) {
                    element.srcdoc = boot({ path, depth: CONFIG.depth + 1 });
                    result = null;
                }
            }
            return result;
        }

        for (const [type, name] of PROPERTIES) {
            const prototype = window[type]?.prototype;
            const descriptor = prototype && Object.getOwnPropertyDescriptor(prototype, name);
            if (descriptor?.set) {
                Object.defineProperty(prototype, name, {
                    ...descriptor,
                    set(value) {
                        const mapped = assign(this, name, value);
                        if (mapped !== null) {
                            descriptor.set.call(this, mapped);
                        }
                    },
                });
            }
        }

        const setAttribute = Element.prototype.setAttribute;
        Element.prototype.setAttribute = function (name, value) {
            const key = String(name).toLowerCase();
            if ((ATTRIBUTES[this.tagName] || []).includes(key)) {
                const mapped = assign(this, key, value);
                if (mapped !== null) {
                    setAttribute.call(this, name, mapped);
                }
            } else {
                setAttribute.call(this, name, value);
            }
        };

        const template = document.createElement("template");
        const innerHTML = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
        const outerHTML = Object.getOwnPropertyDescriptor(Element.prototype, "outerHTML");
        function rewriteFragment(html) {
            innerHTML.set.call(template, String(html));
            rewriteTree(template.content, base());
            return innerHTML.get.call(template);
        }
        for (const [name, descriptor] of [
            ["innerHTML", innerHTML],
            ["outerHTML", outerHTML],
        ]) {
            Object.defineProperty(Element.prototype, name, {
                ...descriptor,
                set(value) {
                    descriptor.set.call(this, rewriteFragment(value));
                },
            });
        }
        const insertAdjacentHTML = Element.prototype.insertAdjacentHTML;
        Element.prototype.insertAdjacentHTML = function (position, html) {
            return insertAdjacentHTML.call(this, position, rewriteFragment(html));
        };

        const proxies = new WeakMap();
        const contentWindow = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "contentWindow");
        Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
            ...contentWindow,
            get() {
                const frame = this;
                const target = contentWindow.get.call(frame);
                let result = target;
                if (target) {
                    if (proxies.get(frame)?.target !== target) {
                        const navigate = (url) => {
                            const path = locate(String(url), base());
                            if (path !== null && isHtml(path)) {
                                frame.srcdoc = boot({ path, depth: CONFIG.depth + 1 });
                            } else {
                                target.location.replace(map(String(url), base()));
                            }
                        };
                        const location = { assign: navigate, replace: navigate };
                        const proxy = new Proxy(target, {
                            get(object, key) {
                                const value = key === "location" ? location : Reflect.get(object, key);
                                return typeof value === "function" && key !== "location" ? value.bind(object) : value;
                            },
                            set(object, key, value) {
                                if (key === "location") {
                                    navigate(value);
                                } else {
                                    Reflect.set(object, key, value);
                                }
                                return true;
                            },
                        });
                        proxies.set(frame, { target, proxy });
                    }
                    result = proxies.get(frame).proxy;
                }
                return result;
            },
        });
    }

    function listen(current) {
        document.addEventListener(
            "click",
            (event) => {
                const anchor = event.target?.closest?.("a[href], area[href]");
                const path = anchor ? locate(anchor.href, document.baseURI) : null;
                if (path !== null && !event.defaultPrevented) {
                    const target = new URL(anchor.href);
                    if (path === current && target.href.includes("#")) {
                        event.preventDefault();
                        if (target.hash) {
                            document.getElementById(decodeURIComponent(target.hash.slice(1)))?.scrollIntoView();
                        }
                    } else if (isHtml(path) && !anchor.hasAttribute("download") && !anchor.target) {
                        event.preventDefault();
                        const page = boot({ path, depth: CONFIG.depth });
                        location.replace(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`);
                    } else {
                        anchor.href = blob(path);
                    }
                }
            },
            true,
        );
    }

    function startPage() {
        let root = window;
        for (let i = 0; i < CONFIG.depth; i++) {
            root = root.parent;
        }
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => {
            files = event.data;
            install();
            const html = render(CONFIG.path);
            document.open();
            document.write(html);
            document.close();
            listen(CONFIG.path);
        };
        root.postMessage({ ghost: "files" }, "*", [channel.port2]);
    }

    async function inflate(data) {
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return new Uint8Array(await new Response(stream).arrayBuffer());
    }

    async function unzip(buffer) {
        const view = new DataView(buffer);
        let end = -1;
        for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557) && end < 0; i--) {
            if (view.getUint32(i, true) === 0x06054b50) {
                end = i;
            }
        }
        if (end < 0) {
            throw new Error("The dataset is not a ZIP archive.");
        }
        const entries = new Map();
        const count = view.getUint16(end + 10, true);
        let offset = view.getUint32(end + 16, true);
        for (let i = 0; i < count; i++) {
            if (view.getUint32(offset, true) !== 0x02014b50) {
                throw new Error("The ZIP directory is damaged.");
            }
            const method = view.getUint16(offset + 10, true);
            const size = view.getUint32(offset + 20, true);
            const nameLength = view.getUint16(offset + 28, true);
            const extraLength = view.getUint16(offset + 30, true);
            const commentLength = view.getUint16(offset + 32, true);
            const local = view.getUint32(offset + 42, true);
            const name = decoder.decode(new Uint8Array(buffer, offset + 46, nameLength));
            offset += 46 + nameLength + extraLength + commentLength;
            if (size === 0xffffffff || local === 0xffffffff) {
                throw new Error("ZIP64 archives are not supported.");
            }
            if (!name.endsWith("/") && !IGNORE.some((pattern) => name.includes(pattern))) {
                const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
                const data = new Uint8Array(buffer, start, size);
                if (method === 0) {
                    entries.set(name, data.slice());
                } else if (method === 8) {
                    entries.set(name, await inflate(data));
                } else {
                    throw new Error(`Unsupported ZIP compression method ${method}.`);
                }
            }
        }
        return entries;
    }

    function collect(entries) {
        const candidates = [];
        const normalized = new Map();
        for (const [name, data] of entries) {
            const path = name.replace(/\\/g, "/").replace(/^\.?\//, "");
            normalized.set(path, data);
            if (path === INDEX || path.endsWith(`/${INDEX}`)) {
                const dir = path.slice(0, -INDEX.length);
                candidates.push({ dir, depth: dir.split("/").length });
            }
        }
        if (!candidates.length) {
            throw new Error(`The archive contains no ${INDEX}.`);
        }
        candidates.sort((a, b) => a.depth - b.depth || a.dir.length - b.dir.length);
        const dir = candidates[0].dir;
        const result = new Map();
        for (const [path, data] of normalized) {
            if (path.startsWith(dir)) {
                result.set(path.slice(dir.length), data);
            }
        }
        return result;
    }

    function startRoot() {
        window.addEventListener("message", async (event) => {
            if (event.data?.ghost === "files" && event.ports[0]) {
                event.ports[0].postMessage(files);
            } else if (event.source === parent && event.data?.ghost === "load" && files.size === 0) {
                try {
                    files = collect(await unzip(event.data.buffer));
                    const frame = document.createElement("iframe");
                    frame.srcdoc = boot({ path: INDEX, depth: 1 });
                    document.body.appendChild(frame);
                } catch (err) {
                    parent.postMessage({ ghost: "error", message: String(err.message || err) }, "*");
                }
            }
        });
        parent.postMessage({ ghost: "ready" }, "*");
    }

    if (CONFIG) {
        startPage();
    } else {
        startRoot();
    }
})();
