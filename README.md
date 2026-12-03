# منصة الجودة | Quality Platform

A private source repository for the local quality platform.

## Important data handling

The local SQLite database and uploaded model files are intentionally excluded. Do not commit account records, password hashes, user/customer data, or `.env` files. This source copy does not include production credentials and is not a public deployment.

## Run locally

Use a supported Node.js version with `node:sqlite`, then run `node serve.mjs` and open `http://127.0.0.1:8787/`. A securely provisioned database is required for authenticated use. For remote access, deploy to an approved Node.js host with persistent storage and configure access controls before sharing a URL; GitHub Pages and the repository URL do not run this server.