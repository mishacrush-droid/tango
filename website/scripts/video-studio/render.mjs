#!/usr/bin/env node
/**
 * Renders Tango's 3 bilingual (FR & EN) promotional demo videos + poster thumbnails + WebVTT captions.
 *
 * Outputs directly into website/apps/web/public/videos/:
 *   tango-sequestre-workflow-{fr,en}.{mp4,jpg,vtt}
 *   tango-client-protection-{fr,en}.{mp4,jpg,vtt}
 *   tango-copilot-salaire-{fr,en}.{mp4,jpg,vtt}
 *
 * Usage:
 *   node render.mjs --scratch=/path/to/scratch [--only=sequestre:fr] [--keyframes] [--concurrency=6]
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { buildVtt, VIDEO_SPECS } from "./video-copy.mjs";
import { buildSequestreHtml } from "./video-sequestre.mjs";
import { buildClientHtml } from "./video-client.mjs";
import { buildCopilotHtml } from "./video-copilot.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const websiteRoot = path.resolve(__dirname, "../..");
const outDir = path.join(websiteRoot, "apps", "web", "public", "videos");
const require = createRequire(path.join(websiteRoot, "package.json"));
const { chromium } = require("playwright");

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const clean = a.replace(/^--/, "");
    const idx = clean.indexOf("=");
    return idx === -1 ? [clean, "true"] : [clean.slice(0, idx), clean.slice(idx + 1)];
  })
);

const scratchDir = path.resolve(args.scratch || "/tmp/tango-video-build");
const fontsDir = path.join(scratchDir, "fonts");
const audioDir = path.join(scratchDir, "audio");
const encoderBin = path.join(scratchDir, "bin", "encode-mp4");
const concurrency = Math.max(1, Math.min(10, Number(args.concurrency || 6)));
const keyframesOnly = args.keyframes === "true";
const onlyFilter = args.only ? new Set(args.only.split(",")) : null;

const LOGICAL_W = 1280;
const LOGICAL_H = 720;
const DPR = 1.5; // 1920 x 1080 crisp HD
const OUT_W = Math.round(LOGICAL_W * DPR);
const OUT_H = Math.round(LOGICAL_H * DPR);
const FPS = 30;
const BITRATE_BPS = 1_150_000; // Crisp flat-editorial 1080p H.264 (~3.8-4.4 MB per 26-30s video)

const BUILDERS = {
  sequestre: buildSequestreHtml,
  client: buildClientHtml,
  copilot: buildCopilotHtml,
};

const KEYFRAME_TIMES = {
  sequestre: [2.2, 8.8, 15.8, 21.8, 25.4, 28.5],
  client: [1.8, 8.6, 13.8, 19.6, 24.4],
  copilot: [1.8, 8.8, 14.4, 18.4, 22.0, 24.9],
};

function startStaticServer(htmlMap) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (urlPath.startsWith("/fonts/")) {
        const fname = path.basename(urlPath);
        const fpath = path.join(fontsDir, fname);
        if (fs.existsSync(fpath)) {
          const ext = path.extname(fname);
          res.writeHead(200, {
            "Content-Type": ext === ".css" ? "text/css; charset=utf-8" : "font/woff2",
            "Cache-Control": "public, max-age=3600",
          });
          fs.createReadStream(fpath).pipe(res);
          return;
        }
      }
      if (htmlMap.has(urlPath)) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(htmlMap.get(urlPath));
        return;
      }
      res.writeHead(404);
      res.end("Not found");
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function createWorkerPool(browser, count) {
  const workers = [];
  for (let i = 0; i < count; i += 1) {
    const context = await browser.newContext({
      viewport: { width: LOGICAL_W, height: LOGICAL_H },
      deviceScaleFactor: DPR,
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    workers.push({ context, page, cdp });
  }
  return workers;
}

async function captureFrame(worker, tSec, quality = 92) {
  await worker.page.evaluate(async (t) => {
    window.__setTime(t);
    await new Promise((r) => requestAnimationFrame(() => r()));
  }, tSec);
  const { data } = await worker.cdp.send("Page.captureScreenshot", {
    format: "jpeg",
    quality,
    fromSurface: true,
  });
  return Buffer.from(data, "base64");
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const htmlMap = new Map();
  const jobs = [];

  for (const spec of VIDEO_SPECS) {
    for (const locale of ["fr", "en"]) {
      const key = `${spec.id}:${locale}`;
      if (onlyFilter && !onlyFilter.has(key)) continue;
      const route = `/${spec.id}-${locale}.html`;
      htmlMap.set(route, BUILDERS[spec.id](locale));
      jobs.push({ spec, locale, route });
    }
  }

  if (jobs.length === 0) {
    console.log("No matching jobs.");
    return;
  }

  const { server, baseUrl } = await startStaticServer(htmlMap);
  const browser = await chromium.launch({
    args: ["--font-render-hinting=none", "--disable-lcd-text"],
  });

  try {
    const workers = await createWorkerPool(browser, keyframesOnly ? Math.min(3, jobs.length) : concurrency);

    if (keyframesOnly) {
      const qcDir = path.join(scratchDir, "keyframes");
      fs.mkdirSync(qcDir, { recursive: true });
      for (const job of jobs) {
        const w = workers[0];
        await w.page.goto(`${baseUrl}${job.route}`, { waitUntil: "networkidle" });
        await w.page.evaluate(() => document.fonts.ready);
        for (const t of KEYFRAME_TIMES[job.spec.id]) {
          const buf = await captureFrame(w, t, 90);
          const fname = `${job.spec.id}-${job.locale}-t${t.toFixed(1).replace(".", "_")}.jpg`;
          fs.writeFileSync(path.join(qcDir, fname), buf);
        }
        console.log(`[keyframes] ${job.spec.id}:${job.locale} -> ${qcDir}`);
      }
      return;
    }

    for (const job of jobs) {
      const { spec, locale, route } = job;
      const totalFrames = spec.durationSec * FPS;
      const framesDir = path.join(scratchDir, "frames", `${spec.id}-${locale}`);
      fs.rmSync(framesDir, { recursive: true, force: true });
      fs.mkdirSync(framesDir, { recursive: true });

      const tStart = Date.now();
      await Promise.all(
        workers.map(async (w) => {
          await w.page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
          await w.page.evaluate(() => document.fonts.ready);
        })
      );

      let nextIdx = 0;
      await Promise.all(
        workers.map(async (w) => {
          while (true) {
            const idx = nextIdx;
            nextIdx += 1;
            if (idx >= totalFrames) break;
            const buf = await captureFrame(w, idx / FPS, 92);
            const fname = `frame_${String(idx).padStart(5, "0")}.jpg`;
            fs.writeFileSync(path.join(framesDir, fname), buf);
          }
        })
      );

      // Save crisp poster image from flagship timestamp (1280x720 or 1920x1080 JPEG)
      const posterBuf = await captureFrame(workers[0], spec.posterTimeSec, 88);
      const posterPath = path.join(outDir, `${spec.slug}-${locale}.jpg`);
      fs.writeFileSync(posterPath, posterBuf);

      // Write WebVTT caption file
      const vttPath = path.join(outDir, `${spec.slug}-${locale}.vtt`);
      fs.writeFileSync(vttPath, buildVtt(spec.id, locale), "utf8");

      const capSec = ((Date.now() - tStart) / 1000).toFixed(1);
      const mp4Path = path.join(outDir, `${spec.slug}-${locale}.mp4`);
      const wavPath = path.join(audioDir, `${spec.id}.wav`);

      const encOut = execFileSync(
        encoderBin,
        [framesDir, mp4Path, String(OUT_W), String(OUT_H), String(FPS), String(BITRATE_BPS), wavPath],
        { encoding: "utf8" }
      ).trim();

      // Remove raw frames and any AVAssetWriter safe-save (.sb-*) leftovers
      fs.rmSync(framesDir, { recursive: true, force: true });
      for (const entry of fs.readdirSync(outDir)) {
        if (entry.includes(".mp4.sb-")) {
          fs.rmSync(path.join(outDir, entry), { force: true });
        }
      }

      const totalSec = ((Date.now() - tStart) / 1000).toFixed(1);
      console.log(`[done] ${spec.id}:${locale} | capture ${capSec}s | total ${totalSec}s | ${encOut}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
