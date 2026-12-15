// Startup file for hosts that run a single JavaScript file with node, like Plesk's Node.js
// extension (Phusion Passenger): there, `node_modules/.bin/next` is pnpm's shell wrapper, and
// `next` without a command would start the dev server. This starts the production build
// (`pnpm build` first), like `pnpm start`. CommonJS (.cjs) because Passenger loads the file with
// require(). Next reads .env.local itself; variables set in the host's panel take priority.

// Production whatever the host sets: secure cookies, the email key required (lib/email.ts).
process.env.NODE_ENV = "production";

const { createServer } = require("node:http");
const next = require("next");

const port = Number(process.env.PORT) || 3000;
const app = next({ dev: false, dir: __dirname });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    // Passenger hands its own port to listen(); elsewhere PORT, or 3000.
    createServer((request, response) => handle(request, response)).listen(port, () => {
      console.log(`INK'OLORS ready on port ${port}`);
    });
  })
  .catch((error) => {
    console.error("The server didn't start:", error);
    process.exit(1);
  });
