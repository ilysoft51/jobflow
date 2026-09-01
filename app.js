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
    nouvelle:  { label: 'Nouvelles',   icon: 'fa-sparkles',            color: '#3b82f6', next: 'postulee' },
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
                id: o.id || crypto.randomUUID(),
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
        { key: 'nouvelle',  value: counts.nouvelle,  label: 'Nouvelles',  icon: 'fa-sparkles',     bg: 'linear-gradient(135deg,#3b82f6,#2563eb)' },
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
    <article class="card" draggable="true" data-id="${o.id}">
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
                <button class="mini-btn ${prev ? '' : 'disabled'}" data-act="prev" data-id="${o.id}"
                        title="Déplacer vers « ${prev ? STATUSES[prev].label : ''} »"><i class="fa-solid fa-chevron-left"></i></button>
                <button class="mini-btn ${next ? '' : 'disabled'}" data-act="next" data-id="${o.id}"
                        title="Déplacer vers « ${next ? STATUSES[next].label : ''} »"><i class="fa-solid fa-chevron-right"></i></button>
                ${linkHtml}
                <button class="mini-btn" data-act="edit" data-id="${o.id}" title="Modifier"><i class="fa-solid fa-pen"></i></button>
                <button class="mini-btn danger" data-act="delete" data-id="${o.id}" title="Supprimer"><i class="fa-solid fa-trash-can"></i></button>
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
            id: crypto.randomUUID(),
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
            let added = 0;
            incoming.forEach(raw => {
                if (!raw || !raw.title || !raw.company || existingIds.has(raw.id)) return;
                existingIds.add(raw.id);
                offers.push({
                    id: raw.id || crypto.randomUUID(),
                    title: String(raw.title),
                    company: String(raw.company),
                    location: raw.location || '',
                    salary: raw.salary || '',
                    url: raw.url || '',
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

// Proxies CORS publics essayés dans l'ordre (le premier qui répond gagne)
// Chaque entrée sait comment extraire le texte brut de sa réponse.
const SEARCH_PROXIES = [
    { url: u => `https://api.allorigins.win/get?url=${encodeURIComponent(u)}`,
      parse: async res => (await res.json()).contents },
    { url: u => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
      parse: async res => res.text() },
    { url: u => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
      parse: async res => res.text() },
];

// Nombre de passages complets sur la liste de proxys (les proxys publics
// échouent souvent au 1er essai mais répondent au 2e)
const SEARCH_RETRIES = 2;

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
        buildUrl: k => `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(k)}&limit=25`,
        parse: async text => {
            const d = JSON.parse(text);
            return (d.jobs || []).slice(0, 25).map(j => ({
                title: j.title || '',
                company: j.company_name || 'Inconnu',
                location: j.candidate_required_location || '',
                salary: j.salary || '',
                url: j.url || '',
                datePosted: j.publication_date || '',
                source: 'remotive',
            })).filter(j => j.title);
        },
    },
    arbeitnow: {
        label: 'Arbeitnow',
        needsProxy: false,
        buildUrl: k => `https://www.arbeitnow.com/api/job-board-api?search=${encodeURIComponent(k)}&page=1`,
        parse: async text => {
            const d = JSON.parse(text);
            return (d.data || []).slice(0, 25).map(j => ({
                title: j.title || '',
                company: j.company_name || 'Inconnu',
                location: Array.isArray(j.location) ? j.location.join(', ') : String(j.location || ''),
                salary: j.salary ? String(j.salary) : '',
                url: j.url || '',
                datePosted: j.created_at || '',
                source: 'arbeitnow',
            })).filter(j => j.title);
        },
    },
    jobicy: {
        label: 'Jobicy',
        needsProxy: false,
        buildUrl: k => `https://jobicy.com/api/v2/remote-jobs?count=20&tag=${encodeURIComponent(k)}`,
        parse: async text => {
            const d = JSON.parse(text);
            return (d.jobs || []).map(j => {
                const min = j.salaryMin, max = j.salaryMax;
                const salary = (min || max) ? `${min || ''}${min && max ? ' - ' : ''}${max || ''}`.trim() : '';
                return {
                    title: j.jobTitle || '',
                    company: j.companyName || 'Inconnu',
                    location: j.jobGeo || '',
                    salary,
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
const SEARCH_ATTEMPT_TIMEOUT_MS = window.__JOBFLOW_ATTEMPT_TIMEOUT__ || 10000; // par proxy
const SEARCH_OVERALL_TIMEOUT_MS = window.__JOBFLOW_OVERALL_TIMEOUT__ || 30000; // pour toute la recherche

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

async function fetchViaProxies(targetUrl, overallSignal) {
    let lastError = null;
    for (let round = 0; round < SEARCH_RETRIES; round++) {
        for (const proxy of SEARCH_PROXIES) {
            const controller = new AbortController();
            const onOverallAbort = () => controller.abort();
            // Délai d'expiration pour CETTE tentative : si le proxy ne répond pas,
            // on passe au suivant au lieu de rester bloqué indéfiniment.
            const timer = setTimeout(() => controller.abort(), SEARCH_ATTEMPT_TIMEOUT_MS);
            if (overallSignal) overallSignal.addEventListener('abort', onOverallAbort);
            try {
                const res = await fetch(proxy.url(targetUrl), { signal: controller.signal });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const text = await proxy.parse(res);
                if (typeof text === 'string' && text.trim().length > 50) return text;
                throw new Error('Réponse vide');
            } catch (err) {
                lastError = err;
            } finally {
                clearTimeout(timer);
                if (overallSignal) overallSignal.removeEventListener('abort', onOverallAbort);
            }
        }
        if (overallSignal && overallSignal.aborted) break;
        // Petite pause entre les passages pour laisser les proxys « respirer »
        await new Promise(r => setTimeout(r, 400));
    }
    throw lastError || new Error('Aucun proxy disponible');
}

function parseLinkedInResults(htmlText) {
    const doc = new DOMParser().parseFromString(htmlText, 'text/html');
    const results = [];
    doc.querySelectorAll('li').forEach(card => {
        const titleEl = card.querySelector('h3.base-search-card__title');
        const linkEl = card.querySelector('a.base-card__full-link');
        if (!titleEl || !linkEl) return;

        const urnEl = card.querySelector('div.base-card');
        let jobId = null;
        if (urnEl && urnEl.dataset.entityUrn) {
            const m = urnEl.dataset.entityUrn.match(/urn:li:jobPosting:(\d+)/);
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
    const fresh = searchResults.filter(r => !addedSearchIds.has(r.url));
    searchResultsEl.hidden = searchResults.length === 0;
    if (searchResults.length === 0) return;

    searchResultsEl.innerHTML = searchResults.map((r, i) => {
        const alreadyAdded = addedSearchIds.has(r.url);
        const dateHtml = r.datePosted ? `<span><i class="fa-regular fa-calendar"></i>${escapeHtml(r.datePosted.slice(0, 10))}</span>` : '';
        const salaryHtml = r.salary ? `<span><i class="fa-solid fa-money-bill-wave"></i>${escapeHtml(r.salary)}</span>` : '';
        const sourceLabel = SEARCH_SOURCES[r.source] ? SEARCH_SOURCES[r.source].label : (r.source || '');
        const sourceBadge = sourceLabel ? `<span class="result-source">${escapeHtml(sourceLabel)}</span>` : '';
        return `
        <div class="result-item">
            <div class="result-info">
                <div class="result-title">${sourceBadge}${escapeHtml(r.title)}</div>
                <div class="result-meta">
                    <span class="result-company"><i class="fa-solid fa-building"></i>${escapeHtml(r.company)}</span>
                    ${r.location ? `<span><i class="fa-solid fa-location-dot"></i>${escapeHtml(r.location)}</span>` : ''}
                    ${salaryHtml}
                    ${dateHtml}
                </div>
            </div>
            <button type="button" class="result-add ${alreadyAdded ? 'added' : ''}" data-idx="${i}"
                    ${alreadyAdded ? 'disabled' : ''}>
                <i class="fa-solid ${alreadyAdded ? 'fa-check' : 'fa-plus'}"></i>
                ${alreadyAdded ? 'Ajoutée' : 'Ajouter'}
            </button>
        </div>`;
    }).join('');

    searchResultsEl.querySelectorAll('.result-add:not(.added)').forEach(btn => {
        btn.addEventListener('click', () => addSearchResult(Number(btn.dataset.idx)));
    });
}

function addSearchResult(index) {
    const result = searchResults[index];
    if (!result || addedSearchIds.has(result.url)) return;

    // Évite les doublons déjà présents dans le kanban
    if (offers.some(o => o.url && o.url === result.url)) {
        addedSearchIds.add(result.url);
        renderSearchResults();
        toast('Cette offre est déjà dans votre kanban', 'info');
        return;
    }

    offers.unshift({
        id: crypto.randomUUID(),
        title: result.title,
        company: result.company,
        location: result.location,
        salary: result.salary || '',
        url: result.url,
        notes: `Importée depuis ${SEARCH_SOURCES[result.source] ? SEARCH_SOURCES[result.source].label : result.source} le ${new Date().toLocaleDateString('fr-FR')}`,
        status: 'nouvelle',
        createdAt: Date.now(),
    });
    addedSearchIds.add(result.url);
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

    // Sécurité globale : quoi qu'il arrive, la recherche se termine (max 30 s)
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
        // Attribue la source courante aux résultats qui n'en ont pas (ex. LinkedIn)
        searchResults.forEach(r => { if (!r.source) r.source = sourceKey; });

        // Marque comme déjà ajoutées les offres présentes dans le kanban
        offers.forEach(o => { if (o.url) addedSearchIds.add(o.url); });

        if (searchResults.length === 0) {
            setSearchStatus('empty', 'Aucun résultat trouvé. Essayez d’autres mots-clés, ou changez de source.');
        } else {
            setSearchStatus('', '');
            renderSearchResults();
            toast(`${searchResults.length} offre(s) trouvée(s) sur ${source.label}`, 'success');
        }
    } catch (err) {
        console.error('Erreur de recherche :', err);
        if (source.needsProxy) {
            setSearchStatus('error', 'LinkedIn est inaccessible via les proxys CORS publics en ce moment. Changez de source (Remotive, Arbeitnow, Jobicy) ou ajoutez les offres manuellement.');
        } else {
            setSearchStatus('error', 'La recherche a échoué (API indisponible ou réseau). Réessayez dans quelques instants.');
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

searchAddAllBtn.addEventListener('click', () => {
    const pending = searchResults.filter(r => !addedSearchIds.has(r.url));
    if (pending.length === 0) { toast('Aucun nouveau résultat à ajouter', 'info'); return; }
    // Ajoute une copie : on ré-indexe au fur et à mesure
    [...pending].forEach(r => {
        if (offers.some(o => o.url && o.url === r.url)) {
            addedSearchIds.add(r.url);
            return;
        }
        offers.unshift({
            id: crypto.randomUUID(),
            title: r.title,
            company: r.company,
            location: r.location,
            salary: r.salary || '',
            url: r.url,
            notes: `Importée depuis ${SEARCH_SOURCES[r.source] ? SEARCH_SOURCES[r.source].label : r.source} le ${new Date().toLocaleDateString('fr-FR')}`,
            status: 'nouvelle',
            createdAt: Date.now(),
        });
        addedSearchIds.add(r.url);
    });
    saveOffers();
    renderBoard();
    renderSearchResults();
    toast(`${pending.length} offre(s) ajoutée(s) aux Nouvelles`, 'success');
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
