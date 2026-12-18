// CSS masks and Document Picture-in-Picture need a same-origin server.
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp" };

async function serveDashboard() {
  const server = http.createServer((req, res) => {
    const name = new URL(req.url, "http://localhost").pathname;
    if (name === "/favicon.ico") return res.writeHead(204).end();
    const file = path.join(root, name);
    const type = types[path.extname(file)];
    if (!type || !/^\/(tests\/fixtures|dashboard\/dist|node_modules\/react(-dom)?\/umd)\//.test(name)
        || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      return res.writeHead(404).end();
    }
    res.writeHead(200, { "content-type": type });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}/tests/fixtures/olympus-fixture.html`,
    close: () => new Promise(resolve => server.close(resolve))
  };
}

module.exports = { serveDashboard };
