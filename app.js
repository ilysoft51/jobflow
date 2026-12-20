/* ═══════════════════════════════════════════
   JobFlow — Logique applicative
   Kanban de candidatures 100 % côté client
   Persistance : localStorage
   ═══════════════════════════════════════════ */

'use strict';

/* ─────────── Configuration ─────────── */

const STORAGE_KEY = 'jobflow.offers.v1';
const THEME_KEY = 'jobflow.theme';

// Les 4 étapes du pipeline
const STATUSES = {
    nouvelle:  { label: 'Nouvelles',   icon: 'fa-wand-magic-sparkles', color: '#3b82f6', next: 'postulee' },
    postulee:  { label: 'Postulées',   icon: 'fa-paper-plane',         color: '#f59e0b', next: 'entretien' },
    entretien: { label: 'Entretiens',  icon: 'fa-handshake',           color: '#8b5cf6', next: 'archivee' },
    archivee:  { label: 'Archivées',   icon: 'fa-box-archive',         color: '#64748b', next: null },
};

const STATUS_ORDER = ['nouvelle', 'postulee', 'entretien', 'archivee'];

/* ─────────── État ─────────── */

let offers = loadOffers();
let searchTerm = '';
let statusFilter = null; // null = toutes

/* ─────────── Persistance ─────────── */

function loadOffers() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        // Normalise et nettoie les entrées malformées
        return parsed
            .filter(o => o && typeof o === 'object' && o.title && o.company)
            .map(o => ({
                id: String(o.id || newId()),
                title: String(o.title),
                company: String(o.company),
                location: o.location || '',
                salary: o.salary || '',
                url: o.url || '',
                notes: o.notes || '',
                status: STATUSES[o.status] ? o.status : 'nouvelle',
                createdAt: o.createdAt || Date.now(),
            }));
    } catch (e) {
        console.error('Erreur de lecture du stockage :', e);
        return [];
    }
}

function saveOffers() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(offers));
    } catch (e) {
        console.error('Erreur d’écriture du stockage :', e);
        toast('Impossible de sauvegarder (stockage plein ?)', 'error');
    }
}

/* ─────────── Utilitaires ─────────── */

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatDate(ts) {
    try {
        return new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
        return '';
    }
}

function normalizeUrl(url) {
    const u = String(url || '').trim();
    if (!u) return '';
    return /^https?:\/\//i.test(u) ? u : 'https://' + u;
}

function getDomain(url) {
    try { return new URL(normalizeUrl(url)).hostname.replace(/^www\./, ''); }
    catch { return ''; }
}

// Identifiant unique — crypto.randomUUID() n'existe pas partout
// (vieux navigateurs, contextes non sécurisés type file://)
function newId() {
    try {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return crypto.randomUUID();
        }
    } catch { /* on retombe sur le fallback */ }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

// Clé de comparaison d'URL : ignore les paramètres de tracking et ramène
// les liens LinkedIn à leur forme canonique (.../jobs/view/<id>/)
function canonicalUrl(url) {
    const raw = normalizeUrl(url);
    if (!raw) return '';
    try {
        const u = new URL(raw);
        const isLinkedIn = /(^|\.)linkedin\.com$/i.test(u.hostname);
        if (isLinkedIn) {
            const m = u.pathname.match(/\/jobs\/view\/(?:.*-)?(\d+)/);
            if (m) return `https://www.linkedin.com/jobs/view/${m[1]}/`;
        }
        const junk = /^(utm_.*|trk|trackingId|refId|position|pageNum|originalSubdomain|ebpf)$/i;
        [...u.searchParams.keys()].forEach(k => { if (junk.test(k)) u.searchParams.delete(k); });
        u.hash = '';
        return u.toString();
    } catch { return raw; }
}

// Certaines API (Remotive, Arbeitnow) ignorent le paramètre `search` : on
// refiltre donc côté client, en comparant sans tenir compte des accents.
function stripAccents(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function filterByKeywords(list, keywords) {
    const words = stripAccents(keywords).split(/[^a-z0-9+#.]+/).filter(w => w.length > 2);
    if (!words.length || !Array.isArray(list)) return list;
    const scored = [];
    list.forEach(job => {
        const hay = stripAccents([job.title, job.company, job.location, job.tags, job.salary].filter(Boolean).join(' '));
        const score = words.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0);
        if (score > 0) scored.push({ job, score });
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.map(x => x.job);
}

/* ─────────── Notifications ─────────── */

function toast(message, type = 'info') {
    const stack = document.getElementById('toastStack');
    const el = document.createElement('div');
    const icons = { success: 'fa-circle-check', error: 'fa-circle-exclamation', info: 'fa-circle-info' };
    el.className = `toast ${type}`;
    el.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span>${escapeHtml(message)}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
        el.classList.add('leaving');
        setTimeout(() => el.remove(), 260);
    }, 3200);
}

/* ─────────── Rendu : statistiques ─────────── */

function renderStats() {
    const row = document.getElementById('statsRow');
    const counts = { nouvelle: 0, postulee: 0, entretien: 0, archivee: 0 };

    offers.forEach(o => { if (counts[o.status] !== undefined) counts[o.status]++; });

    const total = offers.length;
    const cards = [
        { key: 'nouvelle',  value: counts.nouvelle,  label: 'Nouvelles',  icon: 'fa-wand-magic-sparkles', bg: 'linear-gradient(135deg,#3b82f6,#2563eb)' },
        { key: 'postulee',  value: counts.postulee,  label: 'Postulées',  icon: 'fa-paper-plane',  bg: 'linear-gradient(135deg,#f59e0b,#d97706)' },
        { key: 'entretien', value: counts.entretien, label: 'Entretiens', icon: 'fa-handshake',    bg: 'linear-gradient(135deg,#8b5cf6,#7c3aed)' },
        { key: 'total',     value: total,            label: 'Total',      icon: 'fa-layer-group',  bg: 'linear-gradient(135deg,#0ea5e9,#0284c7)' },
    ];

    row.innerHTML = cards.map(c => `
        <div class="stat-card ${statusFilter === c.key ? 'active' : ''}" data-stat="${c.key}" role="button" tabindex="0"
             title="Filtrer par « ${c.label} »">
            <div class="stat-icon" style="background:${c.bg}"><i class="fa-solid ${c.icon}"></i></div>
            <div>
                <div class="stat-value">${c.value}</div>
                <div class="stat-label">${c.label}</div>
            </div>
        </div>`).join('');

    row.querySelectorAll('.stat-card').forEach(el => {
        el.addEventListener('click', () => {
            const key = el.dataset.stat;
            statusFilter = (statusFilter === key || key === 'total') ? null : key;
            renderBoard();
        });
        el.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
        });
    });
}

/* ─────────── Rendu : plateau kanban ─────────── */

function getFilteredOffers() {
    const term = searchTerm.trim().toLowerCase();
    return offers.filter(o => {
        const statusOk = !statusFilter || o.status === statusFilter;
        if (!statusOk) return false;
        if (!term) return true;
        return [o.title, o.company, o.location, o.salary, o.notes]
            .some(v => String(v).toLowerCase().includes(term));
    });
}

function renderBoard() {
    renderStats();
    const board = document.getElementById('board');
    const filtered = getFilteredOffers();

    board.innerHTML = STATUS_ORDER.map(statusKey => {
        const cfg = STATUSES[statusKey];
        const items = filtered.filter(o => o.status === statusKey);
        const totalInCol = offers.filter(o => o.status === statusKey).length;

        const cardsHtml = items.length
            ? items.map(o => cardHtml(o, statusKey)).join('')
            : `<div class="column-empty"><i class="fa-solid fa-inbox"></i><span>Aucune offre</span></div>`;

        return `
        <section class="column" data-column="${statusKey}" aria-label="${cfg.label}">
            <div class="column-head">
                <span class="column-dot" style="background:${cfg.color}"></span>
                <span class="column-title">${cfg.label}</span>
                <span class="column-count">${totalInCol}</span>
            </div>
            <div class="column-body">${cardsHtml}</div>
        </section>`;
    }).join('');

    bindCardEvents();
    bindDropZones();
}

function cardHtml(o, statusKey) {
    const cfg = STATUSES[statusKey];
    const prev = STATUS_ORDER[STATUS_ORDER.indexOf(statusKey) - 1];
    const next = cfg.next;

    const salaryHtml = o.salary
        ? `<span class="salary-badge"><i class="fa-solid fa-money-bill-wave"></i> ${escapeHtml(o.salary)}</span>`
        : '';

    const notesHtml = o.notes
        ? `<div class="notes-preview">${escapeHtml(o.notes)}</div>`
        : '';

    const linkHtml = o.url
        ? `<a class="mini-btn" href="${escapeHtml(normalizeUrl(o.url))}" target="_blank" rel="noopener noreferrer"
             title="Ouvrir l'offre (${escapeHtml(getDomain(o.url))})"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>`
        : '';

    return `
    <article class="card" draggable="true" data-id="${escapeHtml(o.id)}">
        <h3 class="card-title">${escapeHtml(o.title)}</h3>
        <div class="card-company"><i class="fa-solid fa-building" style="width:13px;margin-right:6px;font-size:11px;opacity:.7"></i>${escapeHtml(o.company)}</div>
        <div class="card-meta">
            ${o.location ? `<span><i class="fa-solid fa-location-dot"></i>${escapeHtml(o.location)}</span>` : ''}
            <span><i class="fa-solid fa-calendar-day"></i>Ajoutée le ${formatDate(o.createdAt)}</span>
        </div>
        ${salaryHtml}
        ${notesHtml}
        <div class="card-footer">
            <span class="card-date"><i class="fa-solid fa-flag"></i>${cfg.label}</span>
            <div class="card-actions">
                <button class="mini-btn ${prev ? '' : 'disabled'}" data-act="prev" data-id="${escapeHtml(o.id)}"
                        title="Déplacer vers « ${prev ? STATUSES[prev].label : ''} »"><i class="fa-solid fa-chevron-left"></i></button>
                <button class="mini-btn ${next ? '' : 'disabled'}" data-act="next" data-id="${escapeHtml(o.id)}"
                        title="Déplacer vers « ${next ? STATUSES[next].label : ''} »"><i class="fa-solid fa-chevron-right"></i></button>
                ${linkHtml}
                <button class="mini-btn" data-act="edit" data-id="${escapeHtml(o.id)}" title="Modifier"><i class="fa-solid fa-pen"></i></button>
                <button class="mini-btn danger" data-act="delete" data-id="${escapeHtml(o.id)}" title="Supprimer"><i class="fa-solid fa-trash-can"></i></button>
            </div>
        </div>
    </article>`;
}

/* ─────────── Interactions cartes ─────────── */

function bindCardEvents() {
    // Déplacement via boutons
    document.querySelectorAll('.card [data-act]').forEach(btn => {
        btn.addEventListener('click', e => {
            e.stopPropagation();
            const { act, id } = btn.dataset;
            const offer = offers.find(o => o.id === id);
            if (!offer) return;
            if (act === 'edit') openModal(offer);
            else if (act === 'delete') deleteOffer(id);
            else if (act === 'prev' || act === 'next') {
                moveOffer(id, act === 'next' ? STATUSES[offer.status].next : STATUS_ORDER[STATUS_ORDER.indexOf(offer.status) - 1]);
            }
        });
    });

    // Drag & drop (HTML5 natif)
    document.querySelectorAll('.card[draggable="true"]').forEach(card => {
        card.addEventListener('dragstart', e => {
            e.dataTransfer.setData('text/plain', card.dataset.id);
            e.dataTransfer.effectAllowed = 'move';
            requestAnimationFrame(() => card.classList.add('dragging'));
        });
        card.addEventListener('dragend', () => card.classList.remove('dragging'));
    });
}

function bindDropZones() {
    document.querySelectorAll('.column-body').forEach(body => {
        const column = body.closest('.column');
        const statusKey = column.dataset.column;

        ['dragenter', 'dragover'].forEach(evt => {
            body.addEventListener(evt, e => {
                e.preventDefault();
                column.classList.add('drag-over');
            });
        });
        ['dragleave', 'drop'].forEach(evt => {
            body.addEventListener(evt, e => {
                if (evt === 'dragleave' && body.contains(e.relatedTarget)) return;
                column.classList.remove('drag-over');
            });
        });
        body.addEventListener('drop', e => {
            e.preventDefault();
            const id = e.dataTransfer.getData('text/plain');
            if (id && id !== '') moveOffer(id, statusKey, { notify: false });
        });
    });
}

/* ─────────── Actions métier ─────────── */

function moveOffer(id, newStatus, opts = {}) {
    const offer = offers.find(o => o.id === id);
    if (!offer || !newStatus || newStatus === offer.status) return;
    offer.status = newStatus;
    saveOffers();
    renderBoard();
    if (opts.notify !== false) toast(`Offre déplacée vers « ${STATUSES[newStatus].label} »`, 'success');
}

function deleteOffer(id) {
    const offer = offers.find(o => o.id === id);
    if (!offer) return;
    if (!confirm(`Supprimer l'offre « ${offer.title} » chez ${offer.company} ?`)) return;
    offers = offers.filter(o => o.id !== id);
    saveOffers();
    renderBoard();
    toast('Offre supprimée', 'info');
}

/* ─────────── Modale ajout / édition ─────────── */

const modalBackdrop = document.getElementById('modalBackdrop');
const offerForm = document.getElementById('offerForm');
let editingId = null;

function openModal(offer = null) {
    editingId = offer ? offer.id : null;
    document.getElementById('modalTitle').textContent = offer ? 'Modifier l’offre' : 'Nouvelle offre';
    document.getElementById('fieldId').value = offer ? offer.id : '';
    document.getElementById('fieldTitle').value = offer ? offer.title : '';
    document.getElementById('fieldCompany').value = offer ? offer.company : '';
    document.getElementById('fieldLocation').value = offer ? offer.location : '';
    document.getElementById('fieldSalary').value = offer ? offer.salary : '';
    document.getElementById('fieldUrl').value = offer ? offer.url : '';
    document.getElementById('fieldNotes').value = offer ? offer.notes : '';
    modalBackdrop.hidden = false;
    document.getElementById('fieldTitle').focus();
}

function closeModal() {
    modalBackdrop.hidden = true;
    offerForm.reset();
    editingId = null;
}

offerForm.addEventListener('submit', e => {
    e.preventDefault();

    const title = document.getElementById('fieldTitle').value.trim();
    const company = document.getElementById('fieldCompany').value.trim();
    if (!title || !company) {
        toast('Titre et entreprise sont obligatoires', 'error');
        return;
    }

    const data = {
        title,
        company,
        location: document.getElementById('fieldLocation').value.trim(),
        salary: document.getElementById('fieldSalary').value.trim(),
        url: normalizeUrl(document.getElementById('fieldUrl').value),
        notes: document.getElementById('fieldNotes').value.trim(),
    };

    if (editingId) {
        const offer = offers.find(o => o.id === editingId);
        if (offer) Object.assign(offer, data);
        toast('Offre mise à jour', 'success');
    } else {
        offers.unshift({
            id: newId(),
            status: 'nouvelle',
            createdAt: Date.now(),
            ...data,
        });
        toast('Offre ajoutée !', 'success');
    }

    saveOffers();
    renderBoard();
    closeModal();
});

// Ouverture / fermeture
document.getElementById('addBtn').addEventListener('click', () => openModal());
document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalCancel').addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', e => { if (e.target === modalBackdrop) closeModal(); });
document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!modalBackdrop.hidden) closeModal();
    else if (!searchModalBackdrop.hidden) searchModalBackdrop.hidden = true;
});

/* ─────────── Export / Import ─────────── */

document.getElementById('exportBtn').addEventListener('click', () => {
    const payload = { exportedAt: new Date().toISOString(), offers };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `jobflow-sauvegarde-${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Sauvegarde exportée', 'success');
});

document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());

document.getElementById('importFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            const incoming = Array.isArray(parsed) ? parsed : parsed.offers;
            if (!Array.isArray(incoming)) throw new Error('Format invalide');

            const existingIds = new Set(offers.map(o => o.id));
            const existingUrls = new Set(offers.filter(o => o.url).map(o => canonicalUrl(o.url)));
            let added = 0;
            incoming.forEach(raw => {
                if (!raw || !raw.title || !raw.company) return;
                const id = String(raw.id || newId());
                const url = raw.url || '';
                const urlKey = url ? canonicalUrl(url) : '';
                if (existingIds.has(id) || (urlKey && existingUrls.has(urlKey))) return;
                existingIds.add(id);
                if (urlKey) existingUrls.add(urlKey);
                offers.push({
                    id,
                    title: String(raw.title),
                    company: String(raw.company),
                    location: raw.location || '',
                    salary: raw.salary || '',
                    url,
                    notes: raw.notes || '',
                    status: STATUSES[raw.status] ? raw.status : 'nouvelle',
                    createdAt: raw.createdAt || Date.now(),
                });
                added++;
            });
            saveOffers();
            renderBoard();
            toast(added > 0 ? `${added} offre(s) importée(s)` : 'Aucune nouvelle offre (déjà présentes)', added > 0 ? 'success' : 'info');
        } catch (err) {
            toast('Fichier de sauvegarde invalide', 'error');
        }
    };
    reader.readAsText(file);
    e.target.value = '';
});

document.getElementById('clearBtn').addEventListener('click', () => {
    if (offers.length === 0) { toast('Aucune offre à effacer', 'info'); return; }
    if (!confirm(`Effacer définitivement les ${offers.length} offre(s) ? Pensez à exporter une sauvegarde avant.`)) return;
    offers = [];
    saveOffers();
    renderBoard();
    toast('Toutes les offres ont été effacées', 'info');
});

/* ─────────── Recherche LinkedIn (via proxy CORS) ─────────── */

const searchModalBackdrop = document.getElementById('searchModalBackdrop');
const searchForm = document.getElementById('searchForm');
const searchResultsEl = document.getElementById('searchResults');
const searchStatusEl = document.getElementById('searchStatus');
const searchSubmitBtn = document.getElementById('searchSubmit');
const searchSubmitText = document.getElementById('searchSubmitText');
const searchAddAllBtn = document.getElementById('searchAddAll');

/* ─────────── Proxys CORS ───────────
   LinkedIn n'envoie pas d'en-tête CORS : un navigateur ne peut pas lire sa
   réponse, il faut donc passer par un proxy.

   ⚠️ Les proxys publics gratuits sont une mauvaise dépendance :
     • corsproxy.io exige désormais une clé API (HTTP 401) ;
     • allorigins répond quand il veut (souvent > 15 s, parfois 502/522).

   → Le montage fiable est VOTRE proxy : un Cloudflare Worker gratuit
     (100 000 requêtes/jour). Voir proxy/cloudflare-worker.js + README.
     Collez son URL ci-dessous et il est essayé en premier.

   → Sans compte, gardez l'app servie par le serveur local du projet
     (node proxy/local-proxy.mjs → http://127.0.0.1:8787) : le proxy
     same-origin « proxy local » ci-dessous est alors détecté tout seul.
*/
const CUSTOM_PROXY = ''; // ex. 'https://jobflow-proxy.moncompte.workers.dev/?url='

// Proxy same-origin éventuel : /proxy/linkedin?url=...
// - sur http://127.0.0.1:8787 (node proxy/local-proxy.mjs) : il répond ;
// - sur GitHub Pages : 404 instantané, ignoré sans conséquence.
const HAS_LOCAL_PROXY = /^https?:$/.test(location.protocol);

function localProxyUrl(target) {
    if (!HAS_LOCAL_PROXY) return '';
    return new URL('proxy/linkedin?url=' + encodeURIComponent(target), location.href).toString();
}

// Les proxys sont interrogés EN PARALLÈLE : le premier qui répond gagne
// (les autres sont annulés). Inutile d'attendre les plus lents.
const SEARCH_PROXIES = [
    ...(HAS_LOCAL_PROXY ? [{ label: 'proxy local', kind: 'text', url: localProxyUrl }] : []),
    ...(CUSTOM_PROXY ? [{ label: 'proxy perso', kind: 'text', url: u => CUSTOM_PROXY + encodeURIComponent(u) }] : []),
    { label: 'allorigins', kind: 'json', url: u => `https://api.allorigins.win/get?url=${encodeURIComponent(u)}` },
];

// Sources d'offres disponibles dans la modale de recherche.
// - LinkedIn : nécessite un proxy CORS (fragile mais complet)
// - Remotive / Arbeitnow / Jobicy : API gratuites avec CORS autorisé (fiables)
const SEARCH_SOURCES = {
    linkedin: {
        label: 'LinkedIn',
        needsProxy: true,
        buildUrl: (k, l, d, f) => linkedinSearchUrl(k, l, d, f),
        parse: text => parseLinkedInResults(text),
    },
    remotive: {
        label: 'Remotive',
        needsProxy: false,
        // L'API Remotive ignore le paramètre `search` (vérifié : mêmes
        // résultats pour « python » et pour une chaîne absurde) → filtrage local.
        filterLocally: true,
        buildUrl: k => `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(k)}&limit=25`,
        parse: async text => {
            const d = JSON.parse(text);
            return (d.jobs || []).slice(0, 25).map(j => ({
                title: j.title || '',
                company: j.company_name || 'Inconnu',
                location: j.candidate_required_location || '',
                salary: j.salary || '',
                tags: Array.isArray(j.tags) ? j.tags.join(', ') : String(j.tags || ''),
                url: j.url || '',
                datePosted: j.publication_date || '',
                source: 'remotive',
            })).filter(j => j.title);
        },
    },
    arbeitnow: {
        label: 'Arbeitnow',
        needsProxy: false,
        // Idem : le paramètre `search` est ignoré (300 offres renvoyées quelle
        // que soit la requête) → filtrage local sur le titre / les tags.
        filterLocally: true,
        buildUrl: k => `https://www.arbeitnow.com/api/job-board-api?search=${encodeURIComponent(k)}&page=1`,
        parse: async text => {
            const d = JSON.parse(text);
            return (d.data || []).slice(0, 25).map(j => ({
                title: j.title || '',
                company: j.company_name || 'Inconnu',
                location: Array.isArray(j.location) ? j.location.join(', ') : String(j.location || ''),
                salary: j.salary ? String(j.salary) : '',
                tags: Array.isArray(j.tags) ? j.tags.join(', ') : String(j.tags || ''),
                url: j.url || '',
                datePosted: j.created_at || '',
                source: 'arbeitnow',
            })).filter(j => j.title);
        },
    },
    jobicy: {
        label: 'Jobicy',
        needsProxy: false,
        // Jobicy respecte bien son paramètre `tag` (0 résultat pour un tag
        // inexistant) : pas besoin de refiltrer.
        buildUrl: k => `https://jobicy.com/api/v2/remote-jobs?count=20&tag=${encodeURIComponent(k)}`,
        parse: async text => {
            const d = JSON.parse(text);
            return (d.jobs || []).map(j => {
                const min = j.salaryMin, max = j.salaryMax;
                const currency = j.salaryCurrency || '';
                const per = j.salaryPeriod === 'yearly' ? '/an' : (j.salaryPeriod === 'hourly' ? '/h' : '');
                const salary = (min || max)
                    ? `${min || ''}${min && max ? ' - ' : ''}${max || ''} ${currency} ${per}`.trim()
                    : '';
                return {
                    title: j.jobTitle || '',
                    company: j.companyName || 'Inconnu',
                    location: j.jobGeo || '',
                    salary,
                    tags: [].concat(j.jobIndustry || [], j.jobLevel || []).join(', '),
                    url: j.url || '',
                    datePosted: j.pubDate || '',
                    source: 'jobicy',
                };
            }).filter(j => j.title);
        },
    },
};

let searchResults = [];   // résultats courants
let addedSearchIds = new Set(); // urls déjà ajoutées au kanban
let searchInFlight = false; // vrai tant qu'une recherche est en cours

// Délais d'expiration (ms) — évitent de rester bloqué si un proxy ne répond pas
// (surchargeables via window.__JOBFLOW_* pour les tests)
// allorigins met régulièrement 10-25 s : un timeout trop court (10 s avant)
// faisait échouer la recherche alors que la réponse arrivait juste après.
const SEARCH_ATTEMPT_TIMEOUT_MS = window.__JOBFLOW_ATTEMPT_TIMEOUT__ || 25000; // par proxy
const SEARCH_OVERALL_TIMEOUT_MS = window.__JOBFLOW_OVERALL_TIMEOUT__ || 45000; // pour toute la recherche

function linkedinSearchUrl(keywords, location, distance, fTpr) {
    const params = new URLSearchParams({
        keywords,
        location: location || '',
        distance: String(distance || 25),
        start: '0',
    });
    if (fTpr) params.set('f_TPR', fTpr);
    return `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?${params.toString()}`;
}

// URL de recherche « officielle » : s'ouvre dans un onglet, fonctionne toujours
// (pas de CORS, pas de proxy, pas de scraping).
function linkedinWebSearchUrl(keywords, location, fTpr) {
    const params = new URLSearchParams({ keywords: keywords || '' });
    if (location) params.set('location', location);
    if (fTpr) params.set('f_TPR', fTpr);
    return `https://www.linkedin.com/jobs/search/?${params.toString()}`;
}

// Interroge tous les proxys en parallèle et renvoie le premier HTML valide.
async function fetchViaProxies(targetUrl, overallSignal) {
    if (!SEARCH_PROXIES.length) throw new Error('Aucun proxy configuré');

    const attempts = SEARCH_PROXIES.map(async proxy => {
        const controller = new AbortController();
        const onOverallAbort = () => controller.abort();
        if (overallSignal) overallSignal.addEventListener('abort', onOverallAbort, { once: true });
        const timer = setTimeout(() => controller.abort(), SEARCH_ATTEMPT_TIMEOUT_MS);
        try {
            let res;
            try {
                res = await fetch(proxy.url(targetUrl), { signal: controller.signal });
            } catch (err) {
                // Le navigateur masque la cause exacte d'un échec cross-origin
                // (CORS, DNS, proxy bloqué…) : « Failed to fetch » / « Load failed ».
                if (err && err.name === 'AbortError') throw new Error(`${proxy.label} : délai dépassé`);
                throw new Error(`${proxy.label} : requête bloquée (réseau ou CORS)`);
            }
            if (!res.ok) throw new Error(`${proxy.label} : HTTP ${res.status}`);

            let text;
            if (proxy.kind === 'json') {
                const data = await res.json();
                const code = data && data.status && data.status.http_code;
                if (code && code >= 400) throw new Error(`${proxy.label} : LinkedIn a répondu ${code}`);
                text = data ? data.contents : '';
            } else {
                text = await res.text();
            }
            if (typeof text !== 'string' || text.trim().length < 50) {
                throw new Error(`${proxy.label} : réponse vide`);
            }
            return text;
        } finally {
            clearTimeout(timer);
            if (overallSignal) overallSignal.removeEventListener('abort', onOverallAbort);
        }
    });

    // Promise.any : la première tentative réussie l'emporte, les autres sont ignorées
    try {
        return await Promise.any(attempts);
    } catch (err) {
        const details = (err && err.errors ? err.errors : []).map(e => e.message).filter(Boolean);
        throw new Error(details.join(' | ') || 'Aucun proxy disponible');
    }
}

function parseLinkedInResults(htmlText) {
    const doc = new DOMParser().parseFromString(htmlText, 'text/html');
    const results = [];
    doc.querySelectorAll('li').forEach(card => {
        const titleEl = card.querySelector('h3.base-search-card__title');
        const linkEl = card.querySelector('a.base-card__full-link');
        if (!titleEl || !linkEl) return;

        // L'ID du poste est normalement dans data-entity-urn, mais LinkedIn fait
        // évoluer son balisage : on prévoit data-job-id puis l'URL du lien.
        const urnEl = card.querySelector('div.base-card');
        let jobId = null;
        if (urnEl) {
            const urn = urnEl.dataset.entityUrn || '';
            const m = urn.match(/urn:li:jobPosting:(\d+)/);
            if (m) jobId = m[1];
            if (!jobId && urnEl.dataset.jobId) jobId = urnEl.dataset.jobId;
        }
        if (!jobId) {
            const href = linkEl.getAttribute('href') || '';
            const m = href.match(/-(\d{6,})(?:[?#]|$)/) || href.match(/\/jobs\/view\/(\d+)/);
            if (m) jobId = m[1];
        }
        if (!jobId) return;

        const companyEl = card.querySelector('h4.base-search-card__subtitle');
        const locEl = card.querySelector('span.job-search-card__location');
        const timeEl = card.querySelector('time');

        results.push({
            jobId,
            title: titleEl.textContent.trim(),
            company: companyEl ? companyEl.textContent.trim() : 'Inconnu',
            location: locEl ? locEl.textContent.trim() : '',
            datePosted: timeEl && timeEl.getAttribute('datetime') ? timeEl.getAttribute('datetime') : '',
            url: `https://www.linkedin.com/jobs/view/${jobId}/`,
        });
    });
    return results;
}

function setSearchStatus(type, message) {
    searchStatusEl.hidden = !message;
    searchStatusEl.className = `search-status ${type}`;
    if (message) {
        searchStatusEl.innerHTML = type === 'loading'
            ? `<span class="spinner"></span><span>${escapeHtml(message)}</span>`
            : `<i class="fa-solid ${type === 'error' ? 'fa-triangle-exclamation' : 'fa-inbox'}"></i><span>${escapeHtml(message)}</span>`;
    } else {
        // Vide le contenu (spinner...) pour qu'il ne reste pas visible si le CSS échouait
        searchStatusEl.innerHTML = '';
    }
}

function renderSearchResults() {
    searchResultsEl.hidden = searchResults.length === 0;
    if (searchResults.length === 0) return;

    searchResultsEl.innerHTML = searchResults.map((r, i) => {
        const alreadyAdded = addedSearchIds.has(canonicalUrl(r.url));
        const dateHtml = r.datePosted ? `<span><i class="fa-regular fa-calendar"></i>${escapeHtml(r.datePosted.slice(0, 10))}</span>` : '';
        const salaryHtml = r.salary ? `<span><i class="fa-solid fa-money-bill-wave"></i>${escapeHtml(r.salary)}</span>` : '';
        const sourceLabel = SEARCH_SOURCES[r.source] ? SEARCH_SOURCES[r.source].label : (r.source || '');
        const sourceBadge = sourceLabel ? `<span class="result-source">${escapeHtml(sourceLabel)}</span>` : '';
        const url = r.url ? normalizeUrl(r.url) : '';
        const titleInner = `${sourceBadge}${escapeHtml(r.title)}`;
        // Le titre ouvre l'annonce dans un nouvel onglet (comme le bouton « ouvrir »)
        const titleHtml = url
            ? `<a class="result-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"
                  title="Ouvrir l’annonce dans un nouvel onglet">${titleInner}<i class="fa-solid fa-arrow-up-right-from-square result-link-icon"></i></a>`
            : titleInner;
        return `
        <div class="result-item${url ? ' is-clickable' : ''}"${url ? ` data-url="${escapeHtml(url)}"` : ''}>
            <div class="result-info">
                <div class="result-title">${titleHtml}</div>
                <div class="result-meta">
                    <span class="result-company"><i class="fa-solid fa-building"></i>${escapeHtml(r.company)}</span>
                    ${r.location ? `<span><i class="fa-solid fa-location-dot"></i>${escapeHtml(r.location)}</span>` : ''}
                    ${salaryHtml}
                    ${dateHtml}
                </div>
            </div>
            <div class="result-actions">
                ${url ? `<a class="result-open" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"
                        title="Ouvrir l’annonce dans un nouvel onglet" aria-label="Ouvrir l’annonce"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
                <button type="button" class="result-add ${alreadyAdded ? 'added' : ''}" data-idx="${i}"
                        ${alreadyAdded ? 'disabled' : ''}>
                    <i class="fa-solid ${alreadyAdded ? 'fa-check' : 'fa-plus'}"></i>
                    ${alreadyAdded ? 'Ajoutée' : 'Ajouter'}
                </button>
            </div>
        </div>`;
    }).join('');

    searchResultsEl.querySelectorAll('.result-add:not(.added)').forEach(btn => {
        btn.addEventListener('click', () => addSearchResult(Number(btn.dataset.idx)));
    });

    // Toute la ligne est cliquable pour ouvrir l'annonce (sauf le bouton Ajouter
    // et les liens, qui gèrent déjà leur propre clic).
    searchResultsEl.querySelectorAll('.result-item[data-url]').forEach(item => {
        item.addEventListener('click', e => {
            if (e.target.closest('a, button')) return;
            window.open(item.dataset.url, '_blank', 'noopener');
        });
    });
}

function addSearchResult(index) {
    const result = searchResults[index];
    if (!result) return;
    const key = canonicalUrl(result.url);
    if (addedSearchIds.has(key)) return;

    // Évite les doublons déjà présents dans le kanban (URL canonique : les liens
    // LinkedIn avec paramètres de tracking pointent vers la même offre)
    if (offers.some(o => o.url && canonicalUrl(o.url) === key)) {
        addedSearchIds.add(key);
        renderSearchResults();
        toast('Cette offre est déjà dans votre kanban', 'info');
        return;
    }

    offers.unshift({
        id: newId(),
        title: result.title,
        company: result.company,
        location: result.location,
        salary: result.salary || '',
        url: result.url,
        notes: `Importée depuis ${SEARCH_SOURCES[result.source] ? SEARCH_SOURCES[result.source].label : result.source} le ${new Date().toLocaleDateString('fr-FR')}`,
        status: 'nouvelle',
        createdAt: Date.now(),
    });
    addedSearchIds.add(key);
    saveOffers();
    renderBoard();
    renderSearchResults();
    toast(`« ${result.title} » ajoutée aux Nouvelles`, 'success');
}

async function runSearch() {
    const sourceKey = document.getElementById('searchSource').value;
    const source = SEARCH_SOURCES[sourceKey];
    const keywords = document.getElementById('searchKeywords').value.trim();
    const location = document.getElementById('searchLocation').value.trim();
    const distance = document.getElementById('searchDistance').value;
    const fTpr = document.getElementById('searchDate').value;

    if (!keywords) {
        toast('Saisissez un mot-clé / métier', 'error');
        return;
    }

    if (searchInFlight) {
        toast('Une recherche est déjà en cours, patientez...', 'info');
        return;
    }

    searchInFlight = true;
    searchSubmitBtn.disabled = true;
    searchSubmitText.textContent = 'Recherche en cours...';
    setSearchStatus('loading', `Recherche sur ${source.label}...`);
    searchResultsEl.hidden = true;
    searchResults = [];
    addedSearchIds = new Set();

    // Sécurité globale : quoi qu'il arrive, la recherche se termine
    const overall = new AbortController();
    const overallTimer = setTimeout(() => overall.abort(), SEARCH_OVERALL_TIMEOUT_MS);

    try {
        let text;
        if (source.needsProxy) {
            const url = source.buildUrl(keywords, location, distance, fTpr);
            text = await fetchViaProxies(url, overall.signal);
        } else {
            const url = source.buildUrl(keywords);
            const res = await fetch(url, { signal: overall.signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            text = await res.text();
        }

        searchResults = await source.parse(text);

        // Certaines API ignorent le paramètre `search` : on refiltre sur le
        // mot-clé pour éviter les résultats hors sujet (voir filterLocally).
        if (source.filterLocally) {
            const relevant = filterByKeywords(searchResults, keywords);
            if (relevant.length) searchResults = relevant;
        }

        // Attribue la source courante aux résultats qui n'en ont pas (ex. LinkedIn)
        searchResults.forEach(r => { if (!r.source) r.source = sourceKey; });

        // Marque comme déjà ajoutées les offres présentes dans le kanban
        offers.forEach(o => { if (o.url) addedSearchIds.add(canonicalUrl(o.url)); });

        if (searchResults.length === 0) {
            setSearchStatus('empty', 'Aucun résultat trouvé. Essayez d’autres mots-clés, ou changez de source.');
        } else {
            setSearchStatus('', '');
            renderSearchResults();
            toast(`${searchResults.length} offre(s) trouvée(s) sur ${source.label}`, 'success');
        }
    } catch (err) {
        console.error('Erreur de recherche :', err);
        const detail = String((err && err.message) || err);
        if (source.needsProxy) {
            const message = /\b429\b/.test(detail)
                ? `LinkedIn limite temporairement les requêtes (HTTP 429). Patientez une minute, ou cliquez sur « Ouvrir sur LinkedIn ».`
                : `LinkedIn n’a pas pu être lu via le proxy CORS (${detail}). Cliquez sur « Ouvrir sur LinkedIn » ou changez de source.`;
            setSearchStatus('error', message);
        } else {
            setSearchStatus('error', `La recherche a échoué sur ${source.label} (${detail}). Réessayez ou changez de source.`);
        }
    } finally {
        clearTimeout(overallTimer);
        searchInFlight = false;
        searchSubmitBtn.disabled = false;
        searchSubmitText.textContent = 'Rechercher';
    }
}

// Affiche ou masque les champs propres à LinkedIn (ville, distance, date)
function toggleLinkedInFields() {
    const isLinkedIn = document.getElementById('searchSource').value === 'linkedin';
    ['location', 'distance', 'date'].forEach(key => {
        document.getElementById(`linkedinOnly-${key}`).hidden = !isLinkedIn;
    });
}

// Ouverture / fermeture de la modale de recherche
document.getElementById('linkedinBtn').addEventListener('click', () => {
    // Réinitialise l'interface si une recherche précédente est restée bloquée
    // (bouton désactivé, statut « en cours ») — corrige le bug de blocage.
    searchSubmitBtn.disabled = false;
    searchSubmitText.textContent = 'Rechercher';
    if (!searchInFlight) setSearchStatus('', '');
    searchModalBackdrop.hidden = false;
    document.getElementById('searchKeywords').focus();
});
document.getElementById('searchModalClose').addEventListener('click', () => { searchModalBackdrop.hidden = true; });
document.getElementById('searchCancel').addEventListener('click', () => { searchModalBackdrop.hidden = true; });
searchModalBackdrop.addEventListener('click', e => { if (e.target === searchModalBackdrop) searchModalBackdrop.hidden = true; });

document.getElementById('searchSource').addEventListener('change', toggleLinkedInFields);

searchForm.addEventListener('submit', e => {
    e.preventDefault();
    runSearch();
});

// « Ouvrir sur LinkedIn » : recherche officielle dans un nouvel onglet.
// Aucun proxy, aucune limite : c'est le plan B garanti.
document.getElementById('searchOpenLinkedIn').addEventListener('click', () => {
    const keywords = document.getElementById('searchKeywords').value.trim() || 'développeur';
    const location = document.getElementById('searchLocation').value.trim();
    const fTpr = document.getElementById('searchDate').value;
    window.open(linkedinWebSearchUrl(keywords, location, fTpr), '_blank', 'noopener');
});

searchAddAllBtn.addEventListener('click', () => {
    const pending = searchResults.filter(r => !addedSearchIds.has(canonicalUrl(r.url)));
    if (pending.length === 0) { toast('Aucun nouveau résultat à ajouter', 'info'); return; }
    let added = 0;
    pending.forEach(r => {
        const key = canonicalUrl(r.url);
        if (offers.some(o => o.url && canonicalUrl(o.url) === key)) {
            addedSearchIds.add(key);
            return;
        }
        offers.unshift({
            id: newId(),
            title: r.title,
            company: r.company,
            location: r.location,
            salary: r.salary || '',
            url: r.url,
            notes: `Importée depuis ${SEARCH_SOURCES[r.source] ? SEARCH_SOURCES[r.source].label : r.source} le ${new Date().toLocaleDateString('fr-FR')}`,
            status: 'nouvelle',
            createdAt: Date.now(),
        });
        addedSearchIds.add(key);
        added++;
    });
    saveOffers();
    renderBoard();
    renderSearchResults();
    toast(added > 0
        ? `${added} offre(s) ajoutée(s) aux Nouvelles`
        : 'Ces offres sont déjà dans votre kanban', added > 0 ? 'success' : 'info');
});

/* ─────────── Recherche & thème ─────────── */

document.getElementById('searchInput').addEventListener('input', e => {
    searchTerm = e.target.value;
    renderBoard();
});

function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.getElementById('themeToggle').innerHTML =
        `<i class="fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'}"></i>`;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ }
}

document.getElementById('themeToggle').addEventListener('click', () => {
    const current = document.documentElement.dataset.theme;
    applyTheme(current === 'dark' ? 'light' : 'dark');
});

// Initialisation
(function init() {
    try {
        const savedTheme = localStorage.getItem(THEME_KEY);
        if (savedTheme === 'dark' ||
            (!savedTheme && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
            applyTheme('dark');
        } else {
            applyTheme('light');
        }
    } catch { applyTheme('light'); }
    toggleLinkedInFields();
    renderBoard();
})();
