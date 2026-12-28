const runtimePath = "https://durance-offline.invalid/runtime/";

async function unpack(data, compressed) {
  const bytes = Uint8Array.from(atob(data), character => character.charCodeAt(0));
  if (!compressed) return bytes;
  const stream = new ReadableStream({
    start(reader) {
      reader.enqueue(bytes);
      reader.close();
    },
  }).pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function start({ files, sources, snapshot }) {
  const binaries = Object.fromEntries(await Promise.all(
    Object.entries(files).map(async ([name, file]) => {
      try {
        return [name, await unpack(...file)];
      } catch (error) {
        throw new Error("Unpack " + name + ": " + error.name + ": " + error.message);
      }
    })
  ));

  function bundled(url) {
    const absolute = new URL(url, runtimePath);
    const file = binaries[absolute.pathname.split("/").pop()];
    if (absolute.href.startsWith(runtimePath) && file) return file;
    throw new Error("Missing embedded runtime resource: " + absolute.pathname);
  }

  self.fetch = async request => {
    const url = typeof request === "string" || request instanceof URL ? request : request.url;
    const type = String(url).endsWith(".wasm") ? "application/wasm" : "application/octet-stream";
    return new Response(bundled(url), { headers: { "Content-Type": type } });
  };

  let engine;
  try {
    engine = await loadPyodide({ indexURL: runtimePath });
  } catch (error) {
    throw new Error("Python runtime: " + error.name + ": " + error.message);
  }
  try {
    await engine.loadPackage("sqlite3", { messageCallback: () => {} });
  } catch (error) {
    throw new Error("SQLite: " + error.name + ": " + error.message);
  }
  engine.FS.mkdir("durance");
  for (const [file, contents] of Object.entries(sources)) engine.FS.writeFile(file, contents);
  engine.globals.set("_browser_snapshot", snapshot ?? "");
  engine.runPython("import backend\nbackend.start(_browser_snapshot)\ndel _browser_snapshot");
  return engine.runPython("backend.handle");
}

let api;
self.addEventListener("message", async ({ data }) => {
  if (data.init) {
    api = start(data.init);
    try {
      await api;
      self.postMessage({ ready: true });
    } catch (error) {
      self.postMessage({ fatal: String(error.message || error) + "\n" + (error.stack || "") });
    }
    return;
  }
  try {
    const handle = await api;
    const result = JSON.parse(handle(data.path, data.method, data.body));
    self.postMessage({ id: data.id, result });
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error.message || error) + "\n" + (error.stack || "") });
  }
});
