// PM2 config for production (aaPanel → PM2 Manager, or `pm2 start ecosystem.config.cjs`).
// Runs the web and the sync agent together on one server.
// Build first: npm ci && npm run db:deploy -w web && npm run build
// Only the web:    pm2 start ecosystem.config.cjs --only pandora-web
module.exports = {
  apps: [
    {
      name: "pandora-web",
      cwd: "./apps/web", // .env, uploads/ and uploads-private/ are resolved from here
      // next is hoisted to the root node_modules by npm workspaces
      script: "../../node_modules/next/dist/bin/next",
      args: "start -p 3000 -H 127.0.0.1",
      env: { NODE_ENV: "production" },
      instances: 1,
      autorestart: true,
      max_memory_restart: "1G",
      time: true,
    },
    {
      name: "pandora-sync-agent",
      cwd: "./apps/sync-agent", // reads apps/sync-agent/.env
      script: "../../node_modules/tsx/dist/cli.mjs",
      args: "src/main.ts",
      env: { NODE_ENV: "production" },
      instances: 1,
      autorestart: true,
      // the web may still be booting on first start; back off instead of crash-looping
      exp_backoff_restart_delay: 2000,
      max_memory_restart: "300M",
      time: true,
    },
  ],
};
