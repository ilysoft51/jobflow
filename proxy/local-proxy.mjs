#!/usr/bin/env node
/**
 * JobFlow — serveur local : fichiers statiques + proxy LinkedIn
 * --------------------------------------------------------------
 * Pourquoi ? LinkedIn ne renvoie pas d'en-tête CORS : un navigateur ne peut pas
 * lire sa réponse. Ce petit serveur (zéro dépendance, Node 18+) sert l'app ET
 * relaie l'appel LinkedIn depuis ta machine. Aucun compte, aucun déploiement.
 *
 *   node proxy/local-proxy.mjs            → http://127.0.0.1:8787
 *   node proxy/local-proxy.mjs --open     → ouvre aussi le navigateur
 *   PORT=9000 node proxy/local-proxy.mjs  → autre port
 *
 * L'app détecte automatiquement ce proxy (route same-origin /proxy/linkedin).
 * Les données restent dans le localStorage de http://127.0.0.1:8787 (pense à
 * exporter depuis l'ancienne adresse pour les réimporter ici).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || 8787);
const LINKEDIN_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.ico': 'image/x-icon',
};

function send(res, status, body, headers = {}) {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...headers });
    res.end(body);
}

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
};

async function proxyLinkedIn(target, res) {
    if (!/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\//i.test(target)) {
        return send(res, 403, 'Domaine non autorisé (linkedin.com uniquement)', CORS);
    }
    try {
        const upstream = await fetch(target, {
            headers: {
                'User-Agent': LINKEDIN_UA,
                'Accept': 'text/html,application/xhtml+xml',
                'Accept-Language': 'fr-FR,fr;q=0.9',
            },
            signal: AbortSignal.timeout(25000),
        });
        const body = await upstream.text();
        send(res, upstream.status, body, {
            ...CORS,
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Proxy-Target': 'linkedin',
        });
    } catch (err) {
        send(res, 502, JSON.stringify({ error: 'LinkedIn injoignable : ' + err.message }), {
            ...CORS,
            'Content-Type': 'application/json; charset=utf-8',
        });
    }
}

function serveStatic(pathname, res) {
    let rel = decodeURIComponent(pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.join(ROOT, rel);
    // Empêche de sortir du dossier du projet
    if (!file.startsWith(ROOT + path.sep)) return send(res, 403, 'Interdit');
    // N'expose pas les fichiers cachés (.git, .gitignore…)
    const base = path.basename(file);
    if (base.startsWith('.')) return send(res, 404, 'Introuvable');
    fs.readFile(file, (err, data) => {
        if (err) return send(res, 404, 'Introuvable');
        res.writeHead(200, {
            'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
            'Cache-Control': 'no-store',
        });
        res.end(data);
    });
}

const server = http.createServer((req, res) => {
    let u;
    try { u = new URL(req.url, `http://${HOST}:${PORT}`); } catch { return send(res, 400, 'Requête invalide'); }

    if (u.pathname === '/proxy/linkedin') {
        if (req.method === 'OPTIONS') return send(res, 204, '', CORS);
        if (req.method !== 'GET') return send(res, 405, 'Méthode non autorisée', CORS);
        const target = u.searchParams.get('url');
        if (!target) return send(res, 400, 'Paramètre « url » manquant', CORS);
        return proxyLinkedIn(target, res);
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Méthode non autorisée');
    serveStatic(u.pathname, res);
});

server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`\n✖ Le port ${PORT} est déjà utilisé.`);
        console.error(`  Lance avec un autre port :  PORT=8788 node proxy/local-proxy.mjs\n`);
    } else {
        console.error(err);
    }
    process.exit(1);
});

server.listen(PORT, HOST, () => {
    const url = `http://${HOST}:${PORT}/`;
    console.log(`\n✔ JobFlow tourne sur ${url}`);
    console.log('  Recherche LinkedIn : active (proxy local)');
    console.log('  Arrêt : Ctrl+C\n');
    if (process.argv.includes('--open')) {
        const cmd = process.platform === 'win32' ? `start "" "${url}"`
            : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
        exec(cmd, () => { });
    }
});
