// Starts the server. The app itself is built in app.js.

// Load a local .env file when one exists (Node 20.12+). Hosts such as Render set real
// environment variables instead, which are never overwritten by the file.
try {
  if (typeof process.loadEnvFile === "function") process.loadEnvFile();
} catch (_) {
  /* no .env file: use the environment as it is */
}

const { createApp } = require("./app");

const port = Number(process.env.PORT) || 3000;
createApp().listen(port, () => {
  console.log(`Survival Guardian running at http://localhost:${port}`);
});
