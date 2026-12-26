'use strict';

// Simple static file server for manually trying the game in a browser: node tools/serve.js [port]
const { startStaticServer } = require('./browser.js');

const portArg = process.argv[2];
const port = portArg === undefined ? 8080 : Number(portArg);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('Invalid port. Usage: node tools/serve.js [port]');
  process.exit(1);
}

startStaticServer({ port })
  .then((staticServer) => {
    console.log(`The game is served at ${staticServer.url}/`);
    console.log('Press Ctrl+C to stop.');
    const stop = () => {
      staticServer.close().then(() => process.exit(0));
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  })
  .catch((error) => {
    console.error(`Could not start server: ${error.message}`);
    process.exit(1);
  });
