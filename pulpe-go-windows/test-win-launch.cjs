const http = require("node:http");
let opened = false;
http.createServer((req, res) => {
  res.setHeader("cache-control", "no-store");
  if (req.url === "/ready") return res.end("ready");
  if (req.url === "/status") return res.end(opened ? "edge-opened" : "waiting");
  if (req.url === "/" && req.method === "GET") {
    opened = opened || /Edg\//.test(req.headers["user-agent"] || "");
    res.setHeader("content-type", "text/html; charset=utf-8");
    return res.end("<!doctype html><title>Pulpe Go prueba</title><h1>Pulpe Go: entorno ficticio</h1>");
  }
  res.statusCode = 404;
  res.end();
}).listen(4177, "127.0.0.1");
