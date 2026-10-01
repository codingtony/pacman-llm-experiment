const http = require('http');
const fs = require('fs');
const path = require('path');
const PORT = 8081;

function getContentType(ext) {
  switch (ext) {
    case '.html': return 'text/html; charset=utf-8';
    case '.js': return 'application/javascript';
    default: return 'text/plain; charset=utf-8';
  }
}

function requestHandler(req, res) {
  const url = decodeURI(req.url);
  if (url.includes('..')) {
    res.statusCode = 400;
    res.end('Bad request');
    return;
  }
  let filePath = path.join(__dirname, 'public', url === '/' ? 'index.html' : url);
  if (!filePath.startsWith(path.join(__dirname, 'public'))) {
    res.statusCode = 404;
    res.end('Not found');
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (!err && stat.isFile()) {
      const ext = path.extname(filePath);
      res.statusCode = 200;
      res.setHeader('Content-Type', getContentType(ext));
      const stream = fs.createReadStream(filePath);
      stream.pipe(res);
    } else {
      res.statusCode = 404;
      res.end('Not found');
    }
  });
}

const server = http.createServer(requestHandler);
server.listen(PORT, () => {
  console.log('http://localhost:' + PORT);
});
