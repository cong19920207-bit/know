import { spawn } from "node:child_process";

const cwd = process.cwd();
const serverEnv = {
  ...process.env,
  DATABASE_URL: "mysql://knoa:knoa_local_password@127.0.0.1:3306/knowledge_workbench",
  QDRANT_URL: "http://127.0.0.1:6333",
  ALIYUN_DASHSCOPE_API_KEY: "test-key",
  ALIYUN_EMBEDDING_URL: "http://127.0.0.1:4010/embeddings",
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_BASE_URL: "http://127.0.0.1:4010",
};
const children = [];

function start(args, env = process.env) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: "inherit" });
  children.push(child);
  return child;
}

async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch("http://127.0.0.1:3001/api/health");
      if (response.ok) return;
    } catch {
      // The production server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("验收服务启动超时");
}

function wait(child) {
  return new Promise((resolve, reject) => {
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`验收脚本退出码 ${code}`)));
    child.on("error", reject);
  });
}

try {
  start(["scripts/mock-ai.mjs"]);
  start(["node_modules/next/dist/bin/next", "start", "-p", "3001"], serverEnv);
  await waitForServer();
  await wait(start(["scripts/e2e.mjs"], { ...process.env, E2E_BASE_URL: "http://127.0.0.1:3001" }));
} finally {
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}
