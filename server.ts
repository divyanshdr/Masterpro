import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import zlib from 'zlib';
import {
  buildHighYieldMockTest,
  computeDifficultyCounts,
  ensureDataDirectorySeeded,
  getAllQuestionsAcrossSubjects,
  getSampleJsonTemplate,
  listOfflineClinicalImages,
  listSubjectSummaries,
  normalizeQuestionList,
  rateQuestionById,
  readSubjectQuestions,
  selectQuestionsWithStrategy,
  writeSubjectQuestions,
} from './server/questionStore.ts';
import { FMGE_SUBJECTS, SUBJECT_MAP } from './server/subjectCatalog.ts';
import { createZipBuffer, ZipEntryInput } from './server/zipBuilder.ts';
import {
  acquireProjectZipArtifact,
  deletePreparedProjectZip,
  DOWNLOAD_CHUNK_BYTES,
  getPreparedExportStatus,
  getPreparedProjectZip,
  makeProjectZipFileName,
  normalizeZipMode,
  releaseProjectZipArtifact,
  startProjectZipPrepare,
  uploadZipToGoogleDriveResumable,
  verifyGoogleDriveToken,
} from './server/driveZipExport.ts';

const COMPRESSIBLE_CT_RE =
  /^(?:text\/|application\/(?:json|javascript|xml|x-javascript|manifest\+json)|image\/svg\+xml)/i;

function compressionMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (req.method === 'HEAD' || req.headers.range) return next();
  // In development, let Vite middleware serve module transforms (.tsx/.ts/.js) directly
  // without buffering/compressing them or altering Origin/ETag headers.
  if (
    process.env.NODE_ENV !== 'production' &&
    !req.path.startsWith('/api/') &&
    !req.path.endsWith('.json')
  ) {
    return next();
  }
  const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
  const useBr = acceptEncoding.includes('br');
  const useGzip = acceptEncoding.includes('gzip');
  if (!useBr && !useGzip) return next();

  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);
  const origWriteHead = res.writeHead.bind(res);
  const chunks: Buffer[] = [];
  let decided = false;
  let shouldCompress = false;

  const restoreMethods = () => {
    res.write = origWrite;
    res.end = origEnd;
    res.writeHead = origWriteHead;
  };

  // If any handler (e.g. Vite middleware or streaming responses) explicitly calls writeHead,
  // headers are being committed directly so we must not buffer or alter headers later.
  res.writeHead = ((...args: Parameters<typeof res.writeHead>) => {
    decided = true;
    shouldCompress = false;
    return origWriteHead(...args);
  }) as typeof res.writeHead;

  const decide = () => {
    if (decided) return;
    decided = true;
    if (
      res.headersSent ||
      res.writableEnded ||
      res.destroyed ||
      res.statusCode === 204 ||
      res.statusCode === 206 ||
      res.statusCode === 304 ||
      res.getHeader('Content-Encoding') ||
      res.getHeader('Transfer-Encoding')
    ) {
      shouldCompress = false;
      return;
    }
    const ct = String(res.getHeader('Content-Type') ?? '');
    shouldCompress = COMPRESSIBLE_CT_RE.test(ct);
  };

  res.write = ((chunk: unknown, encoding?: unknown, cb?: unknown) => {
    decide();
    if (!shouldCompress) {
      return origWrite(
        chunk as string,
        encoding as BufferEncoding,
        cb as (err?: Error | null) => void,
      );
    }
    if (chunk) {
      chunks.push(
        Buffer.isBuffer(chunk)
          ? chunk
          : Buffer.from(
              String(chunk),
              typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8',
            ),
      );
    }
    if (typeof cb === 'function') cb();
    return true;
  }) as typeof res.write;

  res.end = ((chunk?: unknown, encoding?: unknown, cb?: unknown) => {
    const callback =
      typeof encoding === 'function'
        ? (encoding as () => void)
        : typeof cb === 'function'
          ? (cb as () => void)
          : undefined;

    if (res.writableEnded || res.destroyed) {
      restoreMethods();
      return res;
    }

    decide();
    if (!shouldCompress || res.headersSent) {
      restoreMethods();
      return origEnd(chunk as string, encoding as BufferEncoding, cb as () => void);
    }

    if (chunk) {
      chunks.push(
        Buffer.isBuffer(chunk)
          ? chunk
          : Buffer.from(
              String(chunk),
              typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8',
            ),
      );
    }
    const raw = Buffer.concat(chunks);

    if (raw.length < 1024) {
      if (!res.headersSent && !res.getHeader('Transfer-Encoding')) {
        res.removeHeader('Content-Length');
        res.setHeader('Content-Length', String(raw.length));
      }
      restoreMethods();
      return callback ? origEnd(raw, callback) : origEnd(raw);
    }

    let finished = false;
    const finish = (err: Error | null, compressed: Buffer, enc: string) => {
      if (finished) return;
      finished = true;
      restoreMethods();
      if (res.writableEnded || res.destroyed) {
        return;
      }
      if (res.headersSent || err || compressed.length >= raw.length) {
        if (!res.headersSent && !res.getHeader('Transfer-Encoding')) {
          res.removeHeader('Content-Length');
          res.setHeader('Content-Length', String(raw.length));
        }
        if (callback) {
          origEnd(raw, callback);
        } else {
          origEnd(raw);
        }
        return;
      }
      res.setHeader('Content-Encoding', enc);
      const existingVary = String(res.getHeader('Vary') ?? '').trim();
      if (!existingVary) {
        res.setHeader('Vary', 'Accept-Encoding');
      } else if (!existingVary.toLowerCase().includes('accept-encoding')) {
        res.setHeader('Vary', `${existingVary}, Accept-Encoding`);
      }
      res.removeHeader('Accept-Ranges');
      res.removeHeader('Content-Length');
      res.setHeader('Content-Length', String(compressed.length));
      if (callback) {
        origEnd(compressed, callback);
      } else {
        origEnd(compressed);
      }
    };

    if (useBr) {
      zlib.brotliCompress(
        raw,
        { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
        (err, buf) => finish(err, buf, 'br'),
      );
    } else {
      zlib.gzip(raw, { level: 6 }, (err, buf) => finish(err, buf, 'gzip'));
    }
    return res;
  }) as typeof res.end;

  next();
}

function parseLimitQuery(raw: unknown): number | 'all' | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === 'all' || trimmed === '0') return 'all';
  const num = Number(trimmed);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : undefined;
}

async function startServer() {
  ensureDataDirectorySeeded();

  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(compressionMiddleware);
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/subjects', (_req, res) => {
    const subjects = listSubjectSummaries();
    res.json({ subjects });
  });

  app.get('/api/subjects/:subjectId/questions', (req, res) => {
    const { subjectId } = req.params;
    const subject = SUBJECT_MAP.get(subjectId);
    if (!subject) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }

    try {
      const fullBank = readSubjectQuestions(subjectId);
      const difficultyCounts = computeDifficultyCounts(fullBank);
      const mode = req.query.mode === 'locked' ? 'locked' : 'auto';
      const difficulty =
        typeof req.query.difficulty === 'string' ? req.query.difficulty : 'All';
      const topic = typeof req.query.topic === 'string' ? req.query.topic : 'All';
      const questionType =
        req.query.type === 'text' || req.query.type === 'image' ? req.query.type : 'all';
      const order = req.query.order === 'sequential' ? 'sequential' : 'random';
      const parsedLimit = parseLimitQuery(req.query.limit);

      const questions = selectQuestionsWithStrategy(fullBank, {
        mode,
        difficulty,
        topic,
        questionType,
        order,
        limit: parsedLimit ?? 'all',
        key: `subject:${subjectId}`,
      });

      res.json({
        subject,
        questions,
        difficultyCounts,
        totalAvailable: fullBank.length,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to read subject questions.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/questions/all', (_req, res) => {
    try {
      const questions = getAllQuestionsAcrossSubjects();
      const difficultyCounts = computeDifficultyCounts(questions);
      res.json({ questions, difficultyCounts, totalCount: questions.length });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load question bank.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/questions/:questionId/rate', (req, res) => {
    const { questionId } = req.params;
    const { stars, previousStars } = req.body ?? {};
    if (
      typeof stars !== 'number' ||
      !Number.isInteger(stars) ||
      stars < 1 ||
      stars > 5
    ) {
      res.status(400).json({ error: 'Rating must be an integer from 1 to 5.' });
      return;
    }

    try {
      const updated = rateQuestionById(
        questionId,
        stars,
        typeof previousStars === 'number' ? previousStars : undefined,
      );
      if (!updated) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }
      res.json(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save rating.';
      res.status(500).json({ error: message });
    }
  });

  // Mixed & All-Subjects Final Mix endpoint supporting full-set loading, multi-subject filtering, or stealth random auto-switching
  app.get('/api/practice/mixed', (req, res) => {
    const parsedLimit = parseLimitQuery(req.query.limit);
    const phase = typeof req.query.phase === 'string' ? req.query.phase : 'All';
    const subjectsParam =
      typeof req.query.subjects === 'string' && req.query.subjects.trim()
        ? new Set(
            req.query.subjects
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          )
        : null;
    const difficulty =
      typeof req.query.difficulty === 'string' ? req.query.difficulty : 'All';
    const topic = typeof req.query.topic === 'string' ? req.query.topic : 'All';
    const questionType =
      req.query.type === 'text' || req.query.type === 'image' ? req.query.type : 'all';
    const order = req.query.order === 'sequential' ? 'sequential' : 'random';
    const explicitMode = req.query.mode === 'locked' ? 'locked' : 'auto';

    const pool = listSubjectSummaries()
      .filter((s) => {
        if (subjectsParam && subjectsParam.size > 0) {
          return subjectsParam.has(s.id);
        }
        return phase === 'All' || s.phase === phase;
      })
      .flatMap((s) => readSubjectQuestions(s.id));

    const questions = selectQuestionsWithStrategy(pool, {
      mode: explicitMode,
      difficulty,
      topic,
      questionType,
      order,
      limit: parsedLimit ?? 25,
      key: `mixed:${subjectsParam ? Array.from(subjectsParam).join(',') : phase}`,
    });

    res.json({ questions, totalAvailable: pool.length });
  });

  // Dedicated Mock Test 1: 150 High-Yield FMGE MCQs across all 19 subjects (plus fresh random variant)
  app.get('/api/mock-tests/mock-1', (req, res) => {
    try {
      const shuffleOrder = req.query.shuffle !== 'false';
      const freshRandom = req.query.variant === 'fresh';
      const paper = buildHighYieldMockTest(150, shuffleOrder, freshRandom);
      res.json(paper);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to build Mock Test 1.';
      res.status(500).json({ error: message });
    }
  });

  // Offline Assets Manifest (all JSON stats + clinical image URLs for Cache API sync)
  app.get('/api/offline/manifest', (_req, res) => {
    try {
      const subjects = listSubjectSummaries();
      const images = listOfflineClinicalImages();
      const totalQuestions = subjects.reduce((sum, s) => sum + s.questionCount, 0);
      const imageBytes = images.reduce((sum, img) => sum + img.sizeBytes, 0);

      res.json({
        app: 'FMGE Master Prep',
        totalQuestions,
        subjectCount: subjects.length,
        imageCount: images.length,
        totalImageSizeKb: Math.round(imageBytes / 1024),
        imageUrls: images.map((img) => img.url),
        images: images.map((img) => ({
          filename: img.filename,
          url: img.url,
          sizeKb: Math.max(1, Math.round(img.sizeBytes / 1024)),
        })),
        subjects: subjects.map((s) => ({
          id: s.id,
          name: s.name,
          questionCount: s.questionCount,
        })),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to read offline manifest.';
      res.status(500).json({ error: message });
    }
  });

  // Download complete offline package: All JSON files + All Clinical Images (.zip)
  app.get('/api/offline/bundle.zip', (_req, res) => {
    try {
      const allQuestions = getAllQuestionsAcrossSubjects();
      const images = listOfflineClinicalImages();
      const entries: ZipEntryInput[] = [];

      entries.push({
        name: 'FMGE-Master-Prep/README.txt',
        data: [
          'FMGE Master Prep — Offline Study Content Bundle',
          `Exported: ${new Date().toISOString()}`,
          `Total MCQs: ${allQuestions.length} across ${FMGE_SUBJECTS.length} subjects`,
          `Clinical Images Included: ${images.length}`,
          '',
          'Folders:',
          '  questions/all-fmge-mcqs.json   — Unified bank across all 19 MBBS subjects',
          '  questions/<subject>.json       — Individual subject MCQ JSON files',
          '  images/<filename>.jpg          — Clinical anatomy illustrations & scan spotters',
        ].join('\n'),
      });

      entries.push({
        name: 'FMGE-Master-Prep/questions/all-fmge-mcqs.json',
        data: JSON.stringify(
          {
            app: 'FMGE Master Prep',
            exportedAt: new Date().toISOString(),
            totalCount: allQuestions.length,
            questions: allQuestions,
          },
          null,
          2,
        ),
      });

      for (const subject of FMGE_SUBJECTS) {
        const list = readSubjectQuestions(subject.id);
        entries.push({
          name: `FMGE-Master-Prep/questions/${subject.id}.json`,
          data: JSON.stringify(
            {
              subjectId: subject.id,
              subjectName: subject.name,
              phase: subject.phase,
              weightageMarks: subject.weightageMarks,
              questionCount: list.length,
              questions: list,
            },
            null,
            2,
          ),
        });
      }

      for (const img of images) {
        if (fs.existsSync(img.filePath)) {
          entries.push({
            name: `FMGE-Master-Prep/images/${img.filename}`,
            data: fs.readFileSync(img.filePath),
          });
        }
      }

      const zipBuffer = createZipBuffer(entries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="FMGE-Master-Prep-Offline-Content.zip"',
      );
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.send(zipBuffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to generate offline ZIP bundle.';
      res.status(500).json({ error: message });
    }
  });

  // Download all clinical spotter images (.zip)
  app.get('/api/offline/images.zip', (_req, res) => {
    try {
      const images = listOfflineClinicalImages();
      const entries: ZipEntryInput[] = images
        .filter((img) => fs.existsSync(img.filePath))
        .map((img) => ({
          name: `FMGE-Clinical-Images/${img.filename}`,
          data: fs.readFileSync(img.filePath),
        }));

      const zipBuffer = createZipBuffer(entries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="FMGE-Master-Prep-Images.zip"',
      );
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.send(zipBuffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to package clinical images.';
      res.status(500).json({ error: message });
    }
  });

  // Download full question bank JSON directly
  app.get('/api/offline/questions.json', (_req, res) => {
    try {
      const questions = getAllQuestionsAcrossSubjects();
      const jsonText = JSON.stringify(
        {
          app: 'FMGE Master Prep',
          exportedAt: new Date().toISOString(),
          totalCount: questions.length,
          questions,
        },
        null,
        2,
      );
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="fmge-master-prep-all-questions.json"',
      );
      res.send(jsonText);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to export questions JSON.';
      res.status(500).json({ error: message });
    }
  });

  // Download single subject JSON directly
  app.get('/api/offline/subject/:subjectId.json', (req, res) => {
    const { subjectId } = req.params;
    const subject = SUBJECT_MAP.get(subjectId);
    if (!subject) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }

    try {
      const questions = readSubjectQuestions(subject.id);
      const jsonText = JSON.stringify(
        {
          app: 'FMGE Master Prep',
          subjectId: subject.id,
          subjectName: subject.name,
          phase: subject.phase,
          questionCount: questions.length,
          exportedAt: new Date().toISOString(),
          questions,
        },
        null,
        2,
      );
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="fmge-${subject.id}-mcqs.json"`,
      );
      res.send(jsonText);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to export subject JSON.';
      res.status(500).json({ error: message });
    }
  });

  // Download sample MCQ JSON template for adding custom questions
  app.get('/api/offline/template.json', (req, res) => {
    const subjectId =
      typeof req.query.subjectId === 'string' && SUBJECT_MAP.has(req.query.subjectId)
        ? req.query.subjectId
        : 'anatomy';
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="fmge-${subjectId}-sample-template.json"`,
    );
    res.send(getSampleJsonTemplate(subjectId));
  });

  // Import custom MCQs (.json array or { questions: [...] }) into any subject
  app.post('/api/subjects/:subjectId/import', (req, res) => {
    const { subjectId } = req.params;
    const subject = SUBJECT_MAP.get(subjectId);
    if (!subject) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }

    try {
      const body = req.body ?? {};
      const mode = body.mode === 'replace' ? 'replace' : 'append';
      const rawList = Array.isArray(body.questions)
        ? body.questions
        : Array.isArray(body)
          ? body
          : [];

      if (rawList.length === 0) {
        res.status(400).json({ error: 'Provide a non-empty array of MCQ items in JSON.' });
        return;
      }

      const { valid, skipped, warnings } = normalizeQuestionList(rawList, subject.id);
      if (valid.length === 0) {
        res.status(400).json({
          error: warnings[0] ?? 'No valid MCQ questions found in uploaded JSON.',
        });
        return;
      }

      const existing = mode === 'replace' ? [] : readSubjectQuestions(subject.id);
      const seenIds = new Set(existing.map((q) => q.id));
      const merged = [...existing];
      let addedCount = 0;

      for (const q of valid) {
        let candidate = q;
        if (seenIds.has(candidate.id)) {
          candidate = {
            ...candidate,
            id: `${subject.id}-custom-${Date.now()}-${addedCount + 1}`,
          };
        }
        seenIds.add(candidate.id);
        merged.push(candidate);
        addedCount++;
      }

      writeSubjectQuestions(subject.id, merged);

      res.json({
        subjectId: subject.id,
        subjectName: subject.name,
        importedCount: addedCount,
        totalCount: merged.length,
        skippedCount: skipped,
        warnings,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to import questions.';
      res.status(500).json({ error: message });
    }
  });

  async function requireVerifiedDriveAuth(
    req: express.Request,
    res: express.Response,
  ): Promise<{ accessToken: string; ownerKey: string } | null> {
    const authHeader = String(req.headers.authorization ?? '');
    const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
    if (!match) {
      res.status(401).json({ error: 'Missing Google Drive authorization token.' });
      return null;
    }

    const accessToken = match[1];
    const verified = await verifyGoogleDriveToken(accessToken);
    if (!verified) {
      res.status(401).json({ error: 'Invalid or expired Google Drive authorization.' });
      return null;
    }
    return { accessToken, ownerKey: verified.ownerKey };
  }

  // Upload a clean ZIP archive of project source files to the signed-in user's Google Drive
  app.post('/api/drive/upload-project-zip', async (req, res) => {
    const auth = await requireVerifiedDriveAuth(req, res);
    if (!auth) return;

    const mode = normalizeZipMode(req.body?.mode);
    let artifact: Awaited<ReturnType<typeof acquireProjectZipArtifact>> | null = null;
    try {
      artifact = await acquireProjectZipArtifact(mode);
      const fileName = makeProjectZipFileName(mode);
      const uploaded = await uploadZipToGoogleDriveResumable(auth.accessToken, artifact, fileName);

      res.json({ file: uploaded });
    } catch (err) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      const message =
        err instanceof Error ? err.message : 'Unable to upload project zip to Google Drive.';
      res.status(statusCode === 401 ? 401 : 500).json({ error: message });
    } finally {
      if (artifact) {
        releaseProjectZipArtifact(artifact);
      }
    }
  });

  // Start (or immediately reuse a cached) project ZIP archive for chunked download
  app.post('/api/drive/prepare-project-zip', async (req, res) => {
    const auth = await requireVerifiedDriveAuth(req, res);
    if (!auth) return;

    const mode = normalizeZipMode(req.body?.mode);
    try {
      const status = startProjectZipPrepare(auth.ownerKey, mode);
      res.setHeader('Cache-Control', 'no-store');
      res.json(status);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to prepare project zip for download.';
      res.status(500).json({ error: message });
    }
  });

  // Poll build progress for a prepared project ZIP export lease owned by the caller
  app.get('/api/drive/project-zip-status/:exportId', async (req, res) => {
    const auth = await requireVerifiedDriveAuth(req, res);
    if (!auth) return;

    const exportId = String(req.params.exportId ?? '');
    const status = getPreparedExportStatus(exportId, auth.ownerKey);
    if (!status) {
      res.status(404).json({ error: 'Prepared export not found or expired. Please try again.' });
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json(status);
  });

  // Serve one byte-range chunk (<= 16 MiB) of a prepared project ZIP owned by the caller
  app.get('/api/drive/project-zip-chunk/:exportId', async (req, res) => {
    const auth = await requireVerifiedDriveAuth(req, res);
    if (!auth) return;

    const exportId = String(req.params.exportId ?? '');
    const prepared = getPreparedProjectZip(exportId, auth.ownerKey);
    if (!prepared) {
      res.status(404).json({ error: 'Prepared export not found or expired. Please try again.' });
      return;
    }

    const totalBytes = prepared.sizeBytes;
    const rawOffset = Number(req.query.offset ?? '0');
    const rawLength = Number(req.query.length ?? String(DOWNLOAD_CHUNK_BYTES));

    if (!Number.isInteger(rawOffset) || rawOffset < 0 || rawOffset >= totalBytes) {
      res.status(400).json({ error: 'Invalid chunk offset.' });
      return;
    }
    if (!Number.isInteger(rawLength) || rawLength <= 0 || rawLength > DOWNLOAD_CHUNK_BYTES) {
      res.status(400).json({ error: 'Invalid chunk length.' });
      return;
    }

    const readLen = Math.min(rawLength, totalBytes - rawOffset);
    let fd: number | null = null;
    try {
      fd = fs.openSync(prepared.zipPath, 'r');
      const buffer = Buffer.allocUnsafe(readLen);
      const bytesRead = fs.readSync(fd, buffer, 0, readLen, rawOffset);
      if (bytesRead <= 0) {
        res.status(416).json({ error: 'No bytes available at requested offset.' });
        return;
      }
      const chunk = bytesRead === readLen ? buffer : buffer.subarray(0, bytesRead);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(chunk.length));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Chunk-Bytes', String(chunk.length));
      res.setHeader('X-Total-Bytes', String(totalBytes));
      res.end(chunk);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to read zip chunk.';
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      }
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // Ignore close error
        }
      }
    }
  });

  // Release a caller's export lease after download completes or aborts (keeps fresh archive cached)
  app.delete('/api/drive/project-zip/:exportId', async (req, res) => {
    const auth = await requireVerifiedDriveAuth(req, res);
    if (!auth) return;

    const exportId = String(req.params.exportId ?? '');
    deletePreparedProjectZip(exportId, auth.ownerKey);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  // Direct stream download fallback (supports ?mode=code|full)
  app.get('/api/drive/download-project-zip', async (req, res) => {
    const auth = await requireVerifiedDriveAuth(req, res);
    if (!auth) return;

    const mode = normalizeZipMode(req.query.mode);
    let artifact: Awaited<ReturnType<typeof acquireProjectZipArtifact>> | null = null;
    let released = false;
    const release = () => {
      if (released || !artifact) return;
      released = true;
      releaseProjectZipArtifact(artifact);
    };

    try {
      artifact = await acquireProjectZipArtifact(mode);
      const fileName = makeProjectZipFileName(mode);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Length', String(artifact.sizeBytes));
      res.setHeader('Cache-Control', 'no-store');
      res.on('close', release);
      res.on('finish', release);

      const stream = fs.createReadStream(artifact.zipPath);
      stream.on('error', () => {
        release();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to stream project zip.' });
        } else {
          res.end();
        }
      });
      stream.pipe(res);
    } catch (err) {
      release();
      const message =
        err instanceof Error ? err.message : 'Unable to prepare project zip for download.';
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      }
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    app.get('/dev-sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(
        "self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',()=>{self.registration.unregister().then(()=>self.clients.matchAll()).then((c)=>c.forEach((w)=>w.navigate(w.url)));});",
      );
    });

    app.get('/manifest.webmanifest', (_req, res) => {
      const distManifest = path.resolve(process.cwd(), 'dist', 'manifest.webmanifest');
      if (fs.existsSync(distManifest)) {
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(distManifest);
        return;
      }
      res.status(204).end();
    });

    app.get('/@vite/client', async (req, res, next) => {
      try {
        const host = String(req.headers.host ?? '');
        const isRemoteProxy =
          hmrDisabled ||
          host.includes('run.app') ||
          host.includes('ais-') ||
          req.headers['x-forwarded-host'] !== undefined;
        if (!isRemoteProxy) {
          return next();
        }
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed?.code) {
          return next();
        }
        const safeCode = transformed.code
          .replaceAll('await wsTransport.connect(handlers);', 'return;')
          .replaceAll('ws.send(JSON.stringify(data));', 'ws?.send(JSON.stringify(data));')
          .replaceAll('wsTransport.send(data);', 'wsTransport?.send?.(data);');
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(safeCode);
      } catch {
        if (!res.headersSent) {
          next();
        }
      }
    });

    // Serve static question-bank JSON files with compression & browser caching in dev
    // so repeated views never re-download ~43 MB of uncompressed JSON.
    const aistudioDir = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');
    app.get('/assets/aistudio/*', async (req, res, next) => {
      if (!req.path.endsWith('.json')) return next();
      const relPath = req.path.slice('/assets/aistudio/'.length);
      const resolved = path.resolve(aistudioDir, relPath);
      if (!resolved.startsWith(aistudioDir + path.sep)) {
        return next();
      }
      try {
        const stat = await fs.promises.stat(resolved);
        if (!stat.isFile()) return next();
        const isManifest = path.basename(resolved) === 'bank-manifest.json';
        const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('ETag', etag);
        res.setHeader(
          'Cache-Control',
          isManifest ? 'no-cache' : 'public, max-age=600',
        );
        if (req.headers['if-none-match'] === etag) {
          res.status(304).end();
          return;
        }
        const data = await fs.promises.readFile(resolved);
        res.end(data);
      } catch {
        if (!res.headersSent) next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const imagesDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
    app.use(
      '/src/assets/images',
      express.static(imagesDir, { maxAge: '30d', immutable: true }),
    );
    app.use(
      express.static(distDir, {
        etag: true,
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === '404.html' ||
            base === 'sw.js' ||
            base === 'build-version.json' ||
            base === 'bank-manifest.json'
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (/\-[a-zA-Z0-9_-]{8,}\.js$/.test(base)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(?:png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(base)) {
            res.setHeader('Cache-Control', 'public, max-age=2592000');
          } else if (base.endsWith('.json')) {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`FMGE Master Prep server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
