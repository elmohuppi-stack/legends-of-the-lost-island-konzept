#!/usr/bin/env node
/**
 * Vertont die Dialogzeilen aus src/data/dialogs.json mit Gemini-TTS (Google Cloud, Vertex AI)
 * und legt sie als MP3 unter public/audio/dialog/ ab. Das Spiel spielt nur diese Dateien ab,
 * zur Laufzeit gibt es keine Schlüssel und keine Kosten.
 *
 * Voraussetzungen (auf dem Rechner, auf dem vertont wird):
 *   - gcloud CLI, angemeldet mit:  gcloud auth application-default login
 *   - Projekt mit Abrechnung und aktivierter Vertex-AI-API (Vorgabe wie bei expedition-22,
 *     anderes Projekt über die Umgebungsvariable GCP_PROJECT)
 *   - ffmpeg (brew install ffmpeg)
 *
 * Aufruf:  npm run vertonen               nur fehlende oder geänderte Zeilen (kostet Geld)
 *          npm run vertonen -- --dry-run  nur zeigen, was erzeugt und entfernt würde
 *          npm run vertonen -- --all      alle Zeilen neu erzeugen
 *
 * Stimme und Stil je NPC stehen in src/data/voices.json.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { speechKey, spokenLines } from '../src/audio/dialogAudio.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'audio', 'dialog');
const PROJECT = process.env.GCP_PROJECT || 'expedition-22';
const ALL = process.argv.includes('--all');
const DRY_RUN = process.argv.includes('--dry-run');
const ATTEMPTS = 5;

const readData = (name) => JSON.parse(readFileSync(join(ROOT, 'src', 'data', name), 'utf8'));
const config = readData('voices.json');

function accessToken() {
  return execFileSync('gcloud', ['auth', 'application-default', 'print-access-token'], {
    encoding: 'utf8',
  }).trim();
}

/** @returns {Promise<Buffer>} PCM, 24 kHz, 16 Bit, mono */
async function synthesize(token, npcId, text) {
  const { voice, style } = config.voices[npcId];
  const url = `https://aiplatform.googleapis.com/v1beta1/projects/${PROJECT}/locations/global/publishers/google/models/${config.model}:generateContent`;
  const body = {
    contents: { role: 'user', parts: { text: `${style}\n${text}` } },
    generation_config: {
      speech_config: {
        language_code: 'de-DE',
        voice_config: { prebuilt_voice_config: { voice_name: voice } },
      },
    },
  };
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'x-goog-user-project': PROJECT,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    const audio = data.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (audio) return Buffer.from(audio, 'base64');
    // Das Vorschau-Modell antwortet gelegentlich ohne Ton; dann lohnt ein neuer Versuch.
    const retry = !data.error || [429, 500, 503].includes(data.error.code);
    if (!retry || attempt >= ATTEMPTS) {
      throw new Error(
        data.error ? `${data.error.code} ${data.error.message?.slice(0, 200)}` : 'Antwort ohne Ton',
      );
    }
    await new Promise((r) => setTimeout(r, 5000 * attempt));
  }
}

function toMp3(pcm, outFile) {
  const tmp = `${outFile}.tmp`; // ein abgebrochener Lauf soll keine halbe Datei hinterlassen
  execFileSync(
    'ffmpeg',
    [
      ...['-loglevel', 'error', '-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', 'pipe:0'],
      ...['-codec:a', 'libmp3lame', '-q:a', '3', '-f', 'mp3', tmp],
    ],
    { input: pcm },
  );
  renameSync(tmp, outFile);
}

async function main() {
  const lines = new Map(
    spokenLines(readData('dialogs.json')).map((line) => {
      if (!config.voices[line.npcId]) throw new Error(`Keine Stimme für ${line.npcId}`);
      return [`${speechKey(config, line.npcId, line.text)}.mp3`, line];
    }),
  );
  mkdirSync(OUT, { recursive: true });
  const todo = [...lines].filter(([file]) => ALL || !existsSync(join(OUT, file)));
  const stale = readdirSync(OUT).filter((f) => !lines.has(f));
  const chars = todo.reduce((n, [, l]) => n + l.text.length, 0);
  console.log(
    `${lines.size} Dialogzeilen, davon ${todo.length} zu erzeugen (${chars} Zeichen), ${stale.length} veraltete Dateien.`,
  );
  if (DRY_RUN) return;

  const failed = [];
  const token = todo.length ? accessToken() : null;
  for (const [file, { npcId, node, text }] of todo) {
    try {
      toMp3(await synthesize(token, npcId, text), join(OUT, file));
      console.log(`  ✓ ${npcId}/${node}`);
    } catch (err) {
      failed.push(file);
      console.log(`  ✗ ${npcId}/${node}: ${err.message}`);
    }
  }

  // Alte Fassungen erst entfernen, wenn die neuen vollständig sind.
  if (!failed.length) stale.forEach((f) => unlinkSync(join(OUT, f)));
  console.log(`Fertig: ${todo.length - failed.length} erzeugt, ${failed.length} fehlgeschlagen.`);
  if (failed.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
