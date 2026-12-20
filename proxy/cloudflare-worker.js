/**
 * JobFlow — proxy CORS minimal pour les offres d'emploi LinkedIn
 * --------------------------------------------------------------
 * Pourquoi ? LinkedIn ne renvoie pas d'en-tête `Access-Control-Allow-Origin`
 * sur son endpoint « guest jobs » : un navigateur ne peut donc pas lire la
 * réponse. Un proxy de votre propre domaine règle le problème, gratuitement.
 *
 * Déploiement (5 minutes, sans carte bancaire) :
 *   1. https://dash.cloudflare.com → Workers & Pages → Create → Worker
 *   2. Collez tout ce fichier, Deploy
 *   3. Notez l'URL : https://<nom>.compte.workers.dev
 *   4. Dans app.js, renseignez :
 *        const CUSTOM_PROXY = 'https://<nom>.compte.workers.dev/?url=';
 *   5. (Optionnel) Workers → Settings → Variables : ALLOWED_ORIGINS pour limiter
 *      le proxy à votre domaine, ex. https://ilysoft51.github.io,http://localhost:8000
 *      (par défaut « * » : accessible à tous, en lecture seule, LinkedIn uniquement).
 *
 * Quota gratuit : 100 000 requêtes / jour, largement suffisant.
 */

// Origines autorisées à consommer le proxy.
// Par défaut « * » : le proxy est en lecture seule, limité à linkedin.com, donc
// peu risqué — et ça évite les blocages quand on teste en local sur un autre
// port (http://localhost:5500 avec Live Server, etc.).
// Pour restreindre : variable d'environnement ALLOWED_ORIGINS, ex.
//   https://ilysoft51.github.io,http://localhost:8000
const DEFAULT_ALLOWED_ORIGINS = ['*'];
const ALLOWED_ORIGINS = DEFAULT_ALLOWED_ORIGINS;

// Domaines que le proxy accepte de contacter (liste blanche stricte).
const ALLOWED_HOSTS = /(^|\.)linkedin\.com$/i;

const USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function allowedOrigins(env) {
    if (env && env.ALLOWED_ORIGINS) {
        const list = String(env.ALLOWED_ORIGINS).split(',').map(s => s.trim()).filter(Boolean);
        if (list.length) return list;
    }
    return ALLOWED_ORIGINS;
}

function corsHeaders(request, env) {
    const origin = request.headers.get('Origin') || '';
    const list = allowedOrigins(env);
    let allow = '*';
    if (!list.includes('*')) {
        allow = list.includes(origin) ? origin : (list[0] || '');
    }
    return {
        'Access-Control-Allow-Origin': allow,
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Vary': 'Origin',
    };
}

function jsonError(message, status, cors) {
    return new Response(JSON.stringify({ error: message }), {
        status,
        headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
    });
}

export default {
    async fetch(request, env) {
        const cors = corsHeaders(request, env);

        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: cors });
        }
        if (request.method !== 'GET') {
            return jsonError('Méthode non autorisée', 405, cors);
        }

        const target = new URL(request.url).searchParams.get('url');
        if (!target) return jsonError('Paramètre « url » manquant', 400, cors);

        let targetUrl;
        try {
            targetUrl = new URL(target);
        } catch {
            return jsonError('URL invalide', 400, cors);
        }
        if (targetUrl.protocol !== 'https:' || !ALLOWED_HOSTS.test(targetUrl.hostname)) {
            return jsonError('Domaine non autorisé', 403, cors);
        }

        let upstream;
        try {
            upstream = await fetch(targetUrl.toString(), {
                headers: {
                    'User-Agent': USER_AGENT,
                    'Accept': 'text/html,application/xhtml+xml',
                    'Accept-Language': 'fr-FR,fr;q=0.9',
                },
                // Cache Cloudflare : 5 min, pour éviter d'agresser LinkedIn
                // (au-delà d'une dizaine de requêtes rapprochées, il répond 429).
                cf: { cacheTtl: 300, cacheEverything: true },
            });
        } catch (err) {
            return jsonError('Échec de la requête amont : ' + err.message, 502, cors);
        }

        const body = await upstream.text();
        return new Response(body, {
            status: upstream.status,
            headers: {
                ...cors,
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'public, max-age=300',
            },
        });
    },
};
