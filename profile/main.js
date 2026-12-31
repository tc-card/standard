import { renderCardHtml, developerWidgetsHtml, parseStyleParams, backgroundLayerHtml, colorsForTheme, onColor } from './renderer.js';
import { setPopupTheme, showPopup, showAlert, showToast } from './popup.js';

const CONFIG = {
  defaultBg: 'url(https://www.tccards.tn/Assets/background.png) center fixed',
  defaultProfilePic: 'https://www.tccards.tn/Assets/default.png',
  databases: {
    id: 'AKfycbw4BEBs0sJfrnwOimlfbTdVdd4JnNvG7rdBEz-bb_oBw5IJNigxNkBi8cMYQL63Yf_hkg',
  },
  analyticsEndpoint: 'https://script.google.com/macros/s/AKfycbw4BEBs0sJfrnwOimlfbTdVdd4JnNvG7rdBEz-bb_oBw5IJNigxNkBi8cMYQL63Yf_hkg/exec',
};

/* #random picks a real profile so the URL resolves cleanly. */
const RANDOM_PROFILE_LINKS = ['Ali', 'Keeto', 'Oussemabennour'];

let activeAnalyticsId = '';
let activeProfileForShare = null;
const githubContributionCache = new Map();
const profileAnalyticsCache = new Map();

async function getGithubContributions(username) {
  const key = String(username || '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9-]{1,39}$/.test(key)) throw new Error('Enter a valid GitHub username.');
  const cached = githubContributionCache.get(key);
  const cacheIsFresh = item => item?.savedAt && Date.now() - item.savedAt < 24 * 60 * 60 * 1000 && Array.isArray(item.days) && item.days.length > 0;
  if (cacheIsFresh(cached)) return cached.days;
  const storageKey = `tcGithubContributions:${key}`;
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (cacheIsFresh(stored)) {
      githubContributionCache.set(key, stored);
      return stored.days;
    }
  } catch (_) {}
  const response = await fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(key)}?format=nested&y=last`);
  if (!response.ok) throw new Error('GitHub contributions are temporarily unavailable.');
  const result = await response.json();
  if (result.error) throw new Error('GitHub contributions are temporarily unavailable.');
  const years = result.contributions || {};
  const source = Array.isArray(years)
    ? years
    : Object.values(years).flatMap(months => Object.values(months || {}).flatMap(month => Object.values(month || {})));
  const days = source.filter(day => day && typeof day.date === 'string');
  if (!days.length) throw new Error('GitHub contribution data is empty or unavailable.');
  const resultCache = { savedAt: Date.now(), days };
  githubContributionCache.set(key, resultCache);
  try { localStorage.setItem(storageKey, JSON.stringify(resultCache)); } catch (_) {}
  return days;
}

async function getProfileAnalyticsSummary(analyticsId, periodDays = 30) {
  const key = String(analyticsId || '').trim();
  if (!key) throw new Error('Analytics ID is missing.');
  const period = [7, 30, 90].includes(Number(periodDays)) ? Number(periodDays) : 30;
  const cacheKey = `${key}:${period}`;
  const cached = profileAnalyticsCache.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < 10 * 1000) return cached.summary;
  const url = `${CONFIG.analyticsEndpoint}?action=analytics_summary&analyticsId=${encodeURIComponent(key)}&periodDays=${period}`;
  const response = await fetchWithTimeout(url, { timeout: 8000 });
  if (!response.ok) throw new Error('Profile analytics are temporarily unavailable.');
  const result = await response.json();
  if (result.status !== 'success') throw new Error(result.message || 'Profile analytics are unavailable.');
  profileAnalyticsCache.set(cacheKey, { savedAt: Date.now(), summary: result });
  return result;
}

/* Fire-and-forget analytics. sendBeacon keeps events alive across page navigations. */
function trackAnalyticsEvent(eventType, details = {}) {
  if (!activeAnalyticsId) return;

  const body = JSON.stringify({
    action: 'trackAnalytics',
    analyticsId: activeAnalyticsId,
    eventType,
    details,
  });

  try {
    const beaconBody = new Blob([body], { type: 'text/plain;charset=UTF-8' });
    if (navigator.sendBeacon?.(CONFIG.analyticsEndpoint, beaconBody)) return;
  } catch (_) {}

  fetch(CONFIG.analyticsEndpoint, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body,
    keepalive: true,
  }).catch(() => {});
}

document.addEventListener('DOMContentLoaded', function () {
  setupProfileImageLightbox();

  document.body.style.background = CONFIG.defaultBg;
  document.body.style.backgroundSize = 'cover';
  document.body.style.backdropFilter = 'blur(5px)';

  let hash = window.location.hash.substring(1);
  if (!hash) { showError('No profile link provided'); return; }

  const normalizedHash = hash.toLowerCase();
  if (normalizedHash === 'random' || normalizedHash === 'random-profile') {
    hash = RANDOM_PROFILE_LINKS[Math.floor(Math.random() * RANDOM_PROFILE_LINKS.length)];
    window.history.replaceState(null, null, `https://my.tccards.tn/@${hash}`);
  }

  const isIdLookup = hash.startsWith('id_');
  const identifier = isIdLookup ? hash.slice(3) : hash;
  const newUrl = isIdLookup
    ? `https://my.tccards.tn/id_${identifier}`
    : `https://my.tccards.tn/@${hash}`;
  window.history.replaceState(null, null, newUrl);

  searchProfile(identifier, isIdLookup);
});

/* ── Image lightbox ──────────────────────────────────────── */
function setupProfileImageLightbox() {
  document.addEventListener('click', (event) => {
    const image = event.target.closest('.profile-image-trigger');
    if (image) {
      event.preventDefault();
      openProfileImage(image);
      return;
    }
    const lightbox = document.getElementById('profileImageLightbox');
    if (lightbox && event.target === lightbox) closeProfileImage();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeProfileImage();
  });
}

function openProfileImage(sourceImage) {
  let lightbox = document.getElementById('profileImageLightbox');

  if (!lightbox) {
    lightbox = document.createElement('div');
    lightbox.id = 'profileImageLightbox';
    lightbox.className = 'profile-image-lightbox';
    lightbox.setAttribute('role', 'dialog');
    lightbox.setAttribute('aria-modal', 'true');
    lightbox.setAttribute('aria-label', 'Expanded profile image');
    lightbox.innerHTML = `
      <button type="button" class="profile-image-lightbox-close" aria-label="Close image">X</button>
      <img class="profile-image-lightbox-image" alt="">
    `;
    lightbox.querySelector('.profile-image-lightbox-close').addEventListener('click', closeProfileImage);
    document.body.appendChild(lightbox);
  }

  const expandedImage = lightbox.querySelector('.profile-image-lightbox-image');
  const sourceStyle = getComputedStyle(sourceImage);
  const sourceBounds = sourceImage.getBoundingClientRect();
  const isCircle = sourceStyle.borderRadius === '50%';

  expandedImage.src = sourceImage.currentSrc || sourceImage.src;
  expandedImage.alt = sourceImage.alt || 'Expanded profile image';
  expandedImage.style.borderRadius = sourceStyle.borderRadius;
  expandedImage.style.aspectRatio = isCircle || !sourceBounds.height
    ? '1 / 1'
    : `${sourceBounds.width} / ${sourceBounds.height}`;
  expandedImage.classList.toggle('is-circle', isCircle);

  lightbox.hidden = false;
  document.body.classList.add('profile-image-lightbox-open');
  requestAnimationFrame(() => lightbox.classList.add('is-open'));
  lightbox.querySelector('.profile-image-lightbox-close').focus();
}

function closeProfileImage() {
  const lightbox = document.getElementById('profileImageLightbox');
  if (!lightbox || lightbox.hidden) return;
  lightbox.classList.remove('is-open');
  document.body.classList.remove('profile-image-lightbox-open');
  setTimeout(() => { lightbox.hidden = true; }, 180);
}

/* ── Profile fetch ───────────────────────────────────────── */
async function searchProfile(identifier, isIdLookup) {
  try {
    const param = isIdLookup ? 'id' : 'link';
    const url = `https://script.google.com/macros/s/${CONFIG.databases.id}/exec?${param}=${encodeURIComponent(identifier)}`;
    const response = await fetchWithTimeout(url, { timeout: 5000 });
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    const data = await response.json();
    if (data?.status === 'error') {
      showError('Profile not found');
      window.location.href = '/404.html';
      return;
    }
    if (data && typeof data === 'object') {
      handleProfileData(data, isIdLookup);
    } else {
      showError('Invalid profile data');
    }
  } catch (error) {
    console.error('Profile search error:', error);
    showError('Failed to load profile');
  }
}

async function fetchWithTimeout(resource, options = {}) {
  const { timeout = 18000, ...fetchOptions } = options;
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(resource, { ...fetchOptions, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

/* Case- and separator-insensitive header matching (e.g. "Profile Picture" == "profile_picture"). */
function fieldKeyMatches(left, right) {
  const a = String(left).replace(/[^a-z0-9]/gi, '');
  const b = String(right).replace(/[^a-z0-9]/gi, '');
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    let ac = a.charCodeAt(i), bc = b.charCodeAt(i);
    if (ac >= 65 && ac <= 90) ac += 32;
    if (bc >= 65 && bc <= 90) bc += 32;
    if (ac !== bc) return false;
  }
  return true;
}

function getField(data, ...candidates) {
  if (!data || typeof data !== 'object') return '';
  for (const candidate of candidates) {
    const key = Object.keys(data).find(name => fieldKeyMatches(name, candidate));
    if (key !== undefined && data[key] !== undefined && data[key] !== null) return data[key];
  }
  return '';
}

/* ── Background resolver ────────────────────────────────── */
/* Splits the style string into { background, theme, isImage, template, accent, … }.
   Themes: 'default' when the style string is empty, otherwise 'dark' or 'light'
   parsed from a trailing /dark or /light on the base. */
function resolveBackground(selectedStyle) {
  const params = parseStyleParams(selectedStyle);
  const { base, template, accent } = params;
  const extra = { cardBlur: params.cardBlur, bgBlur: params.bgBlur, cardOpacity: params.cardOpacity };
  const styleStr = base;

  if (!styleStr) {
    return { background: CONFIG.defaultBg, theme: 'default', isImage: true, template, accent, ...extra };
  }

  let theme = 'dark';
  const themeMatch = styleStr.match(/\/(dark|light)\s*$/i);
  if (themeMatch) theme = /^light$/i.test(themeMatch[1]) ? 'light' : 'dark';

  if (/^url\(/i.test(styleStr)) {
    const urlMatch = styleStr.match(/url\(["']?(.*?)["']?\)/i);
    const url = urlMatch?.[1] || '';
    if (url && /^https?:\/\//i.test(url)) {
      return { background: `url("${url}")`, theme, isImage: true, template, accent, ...extra };
    }
    return { background: CONFIG.defaultBg, theme: 'default', isImage: true, template, accent, ...extra };
  }

  if (/linear-gradient/i.test(styleStr)) {
    const gradient = themeMatch ? styleStr.slice(0, themeMatch.index).trim() : styleStr;
    return { background: gradient, theme, isImage: false, template, accent, ...extra };
  }

  return { background: CONFIG.defaultBg, theme: 'default', isImage: true, template, accent, ...extra };
}

/* ── Profile render ──────────────────────────────────────── */
function handleProfileData(data, isIdView = false) {
  const loader = document.querySelector('.loader');
  if (loader) {
    loader.style.transition = 'opacity 0.5s ease';
    loader.style.opacity = '0';
    setTimeout(() => { loader.style.display = 'none'; }, 500);
  }

  data = data.data || data;

  if (!data || typeof data !== 'object') { showError('Invalid profile data received'); return; }
  if (data.status === 'error') { showError(data?.message || 'Profile data could not be loaded'); return; }

  const resolvedName = getField(data, 'Name');
  if (!resolvedName) { showError('Invalid profile data: Name is required'); return; }

  const resolvedStatus = String(getField(data, 'Status') || '').trim();
  if (resolvedStatus && !/^active$/i.test(resolvedStatus)) { showError('This profile is currently inactive'); return; }

  try {
    const container = document.querySelector('.card-container');
    container.style.display = 'block';

    const profileData = {
      name:          getField(data, 'Name') || 'User',
      link:          getField(data, 'Link') || 'tccards',
      id:            getField(data, 'ID'),
      analyticsId:   getField(data, 'Analytics ID') || getField(data, 'ID'),
      tagline:       getField(data, 'Tagline'),
      profilePic:    getField(data, 'Profile Picture URL', 'Profile Picture', 'Profile Pic') || CONFIG.defaultProfilePic,
      socialLinks:   normalizeSocialLinks(getField(data, 'Social Links', 'SocialLinks')),
      email:         getField(data, 'Email') || '',
      phone:         getField(data, 'Phone') || '',
      address:       getField(data, 'Address') || '',
      selectedStyle: getField(data, 'Selected Style', 'Style') || '',
      devMode: getField(data, 'DevMode', 'Developer Mode') || '',
    };
    activeProfileForShare = profileData;

    updateMetaTags(profileData, isIdView);

    const { background, theme, isImage, template, accent, cardBlur, bgBlur, cardOpacity } = resolveBackground(profileData.selectedStyle);

    document.body.dataset.theme = theme;
    document.body.style.background = background;
    document.body.style.backgroundSize = isImage ? 'cover' : 'auto';
    document.body.style.backgroundPosition = 'center';
    document.body.style.backgroundRepeat = 'no-repeat';

    /* Background blur is opt-in per profile (bb=). Unset keeps the legacy look untouched;
       bb=0 turns the old body blur off; bb>0 inserts a dedicated layer so the card stays sharp. */
    if (bgBlur !== null) {
      document.body.style.backdropFilter = '';
      document.getElementById('bgBlurLayer')?.remove();
      const layer = isImage ? backgroundLayerHtml(background, bgBlur, 'fixed') : '';
      if (layer) {
        document.documentElement.style.background = 'none';
        document.body.style.background = '#0b1020';
        document.body.insertAdjacentHTML('afterbegin', layer);
      }
    }

    /* Popups mirror the card exactly — same theme inputs, same helpers, zero drift. */
    const cardColors = colorsForTheme(theme, { cardBlur, cardOpacity });
    const accentResolved = accent || (theme === 'light' ? '#2563eb' : '#3b82f6');
    setPopupTheme({
      bg: cardColors.cardBg,
      border: cardColors.cardBorder,
      text: cardColors.text,
      sub: cardColors.sub,
      item: cardColors.itemBg,
      itemHover: cardColors.itemHover,
      accent: accentResolved,
      accentText: onColor(accentResolved),
      blur: cardBlur ?? 20,
    });

    container.innerHTML = renderCardHtml(profileData, {
      theme,
      template,
      accent,
      cardBlur,
      cardOpacity,
      interactive: true,
    });

    activeAnalyticsId = profileData.analyticsId;
    const refreshDeveloperWidgets = () => {
      container.innerHTML = renderCardHtml(profileData, { theme, template, accent, cardBlur, cardOpacity, interactive: true });
    };
    let devSettings = {};
    try { devSettings = typeof profileData.devMode === 'string' ? JSON.parse(profileData.devMode || '{}') : profileData.devMode || {}; } catch {}
    if (devSettings?.enabled && devSettings.githubEnabled && devSettings.githubUsername) {
      getGithubContributions(devSettings.githubUsername).then(days => {
        if (activeAnalyticsId !== profileData.analyticsId) return;
        profileData.githubContributions = days;
        refreshDeveloperWidgets();
      }).catch(error => {
        const message = container.querySelector('.dev-addon-card[aria-label="GitHub contribution calendar"] .dev-addon-meta');
        if (message) message.textContent = error.message || 'GitHub contributions are unavailable right now.';
      });
    }
    if (!container.dataset.analyticsBound) {
      container.dataset.analyticsBound = '1';
      container.addEventListener('click', event => {
        const anchor = event.target.closest('a[href]');
        if (!anchor || !container.contains(anchor)) return;
        const href = anchor.getAttribute('href') || '';
        if (/^mailto:/i.test(href)) { trackAnalyticsEvent('contact_email'); return; }
        if (/^tel:/i.test(href))    { trackAnalyticsEvent('contact_phone'); return; }
        if (/maps\.google|maps\.app/i.test(href)) { trackAnalyticsEvent('contact_location'); return; }
        try {
          const url = new URL(anchor.href);
          if ((url.protocol === 'http:' || url.protocol === 'https:') &&
              url.hostname !== window.location.hostname) {
            trackAnalyticsEvent('link_click', { domain: url.hostname });
          }
        } catch (_) {}
      });
    }
    trackAnalyticsEvent('view');
    if (devSettings?.enabled && devSettings.analyticsEnabled) {
      const periodDays = devSettings.analyticsPeriod;
      profileAnalyticsCache.delete(`${profileData.analyticsId}:${[7, 30, 90].includes(Number(periodDays)) ? Number(periodDays) : 30}`);
      setTimeout(() => {
        getProfileAnalyticsSummary(profileData.analyticsId, periodDays).then(summary => {
          if (activeAnalyticsId !== profileData.analyticsId) return;
          profileData.analyticsSummary = summary;
          refreshDeveloperWidgets();
        }).catch(error => {
          const card = container.querySelector('.dev-addon-card[aria-label="Profile analytics"]');
          const status = card?.querySelector('.dev-addon-head span');
          if (status) status.textContent = error.message || 'Analytics unavailable';
        });
      }, 300);
    }
  } catch (error) {
    console.error('Profile rendering error:', error);
    showError('Error displaying profile');
  }
}

function updateMetaTags(profileData, isIdView) {
  const profileUrl = isIdView
    ? `https://my.tccards.tn/id_${profileData.id}`
    : `https://my.tccards.tn/@${profileData.link}`;
  const title = `${profileData.name} | Total Connect NFC`;
  const description = profileData.tagline
    ? `${profileData.tagline} — View ${profileData.name}'s digital business card.`
    : `View and save ${profileData.name}'s digital business card, powered by Total Connect NFC.`;
  const image = profileData.profilePic || 'https://www.tccards.tn/Assets/150.png';
  document.title = title;

  const setMeta = (selector, attr, value) => {
    let el = document.querySelector(selector);
    if (!el) {
      el = document.createElement('meta');
      const [attrName, attrValue] = selector.replace('meta[', '').replace(']', '').split('="');
      el.setAttribute(attrName.trim(), attrValue.replace(/"/g, ''));
      document.head.appendChild(el);
    }
    el.setAttribute(attr, value);
  };

  setMeta('meta[name="description"]', 'content', description);
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.href = profileUrl;
  setMeta('meta[property="og:title"]', 'content', title);
  setMeta('meta[property="og:description"]', 'content', description);
  setMeta('meta[property="og:image"]', 'content', image);
  setMeta('meta[property="og:url"]', 'content', profileUrl);
  setMeta('meta[name="twitter:title"]', 'content', title);
  setMeta('meta[name="twitter:description"]', 'content', description);
  setMeta('meta[name="twitter:image"]', 'content', image);
}

function normalizeSocialLinks(links) {
  if (Array.isArray(links)) return links.map(l => String(l).trim()).filter(Boolean);
  if (typeof links !== 'string') return [];
  return links.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
}

/* ── vCard & contact ─────────────────────────────────────── */
function generateVCard(contact) {
  const fullName = contact.name || 'Contact';
  const email = contact.email || '';
  const phone = contact.phone || '';
  const address = contact.address || '';
  let vcard = 'BEGIN:VCARD\nVERSION:3.0\n';
  vcard += `FN:${fullName}\nN:${fullName};;;\n`;
  if (email)   vcard += `EMAIL:${email}\n`;
  if (phone)   vcard += `TEL:${phone}\n`;
  if (address) vcard += `ADR:;;${address};;;\n`;
  vcard += 'END:VCARD';
  return vcard;
}

function downloadVCard(vcardString, filename = 'contact.vcf') {
  const blob = new Blob([vcardString], { type: 'text/vcard;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

/* Prefer the OS share sheet (works on iOS/Android). Returns true if shared, false to fall back. */
async function shareVCardFile(vcardString, fileName) {
  if (navigator.share && navigator.canShare) {
    try {
      const blob = new Blob([vcardString], { type: 'text/vcard;charset=utf-8' });
      const file = new File([blob], fileName, { type: 'text/vcard' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return true;
      }
    } catch (err) { console.warn('Web Share failed, falling back to download:', err); }
  }
  return false;
}

async function copyContactDetails(contact) {
  const lines = [
    contact.name,
    contact.email   && `Email: ${contact.email}`,
    contact.phone   && `Phone: ${contact.phone}`,
    contact.address && `Address: ${contact.address}`,
  ].filter(Boolean);
  try { await navigator.clipboard.writeText(lines.join('\n')); return true; }
  catch { return false; }
}

async function showContactDetails(contact) {
  if (!contact || typeof contact !== 'object') {
    showAlert({ icon: 'error', title: 'Error', text: 'Could not display contact details' });
    return;
  }
  const contactHtml = `
    <div class="contact-details" x-apple-data-detectors="false">
      <h3 class="contact-name">${escapeHtml(contact.name)}</h3>
      <div class="contact-detail-list" x-apple-data-detectors="false">
        ${contact.email ? `<div class="contact-detail-item"><i class="fas fa-envelope"></i><a href="mailto:${escapeHtml(contact.email)}">${escapeHtml(contact.email)}</a></div>` : ''}
        ${contact.phone ? `<div class="contact-detail-item"><i class="fas fa-phone"></i><a href="tel:${escapeHtml(contact.phone)}">${escapeHtml(contact.phone)}</a></div>` : ''}
        ${contact.address ? `<div class="contact-detail-item"><i class="fas fa-map-marker-alt"></i><a href="https://maps.google.com/?q=${encodeURIComponent(contact.address)}" target="_blank" rel="noopener">${escapeHtml(contact.address)}</a></div>` : ''}
      </div>
      <div class="contact-actions-row">
        <button class="contact-action-btn copy-btn" id="copyDetailsBtn"><i class="fas fa-copy"></i> Copy Details</button>
        <button class="contact-action-btn save-btn" id="saveContactBtn"><i class="fas fa-save"></i> Save Contact</button>
      </div>
    </div>`;

  showPopup({
    content: contactHtml,
    label: 'Contact Details',
    onMount: (body) => {
      body.querySelector('a[href^="mailto:"]')?.addEventListener('click', () => trackAnalyticsEvent('contact_email'));
      body.querySelector('a[href^="tel:"]')?.addEventListener('click', () => trackAnalyticsEvent('contact_phone'));
      body.querySelector('a[href*="maps.google.com"]')?.addEventListener('click', () => trackAnalyticsEvent('contact_location'));

      body.querySelector('#copyDetailsBtn')?.addEventListener('click', async () => {
        const copied = await copyContactDetails(contact);
        if (copied) trackAnalyticsEvent('copy_details');
        showToast({
          icon: copied ? 'success' : 'error',
          title: copied ? 'Copied!' : 'Copy failed',
          text: copied ? undefined : 'Please allow clipboard access.',
        });
      });

      body.querySelector('#saveContactBtn')?.addEventListener('click', async () => {
        try {
          const vcard = generateVCard(contact);
          trackAnalyticsEvent('save_contact');
          const fileName = `${contact.name || 'contact'}.vcf`;
          const shared = await shareVCardFile(vcard, fileName);
          if (shared) {
            showToast({ icon: 'success', title: 'Contact Shared!', text: 'Use the share sheet to add to contacts.' });
            return;
          }
          downloadVCard(vcard, fileName);
          showToast({ icon: 'success', title: 'Contact Saved!', text: 'The vCard file has been downloaded.' });
        } catch (err) {
          showAlert({ icon: 'error', title: 'Save failed', text: 'Could not save contact.' });
        }
      });
    },
  });
}

function escapeHtml(unsafe) {
  if (typeof unsafe !== 'string') return unsafe;
  return unsafe.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

function showError(message) {
  const container = document.querySelector('.card-container') || document.body;
  container.innerHTML = `
    <div class="error-message">
      <h3 class="error-title">${escapeHtml(message)}</h3>
      <p class="error-subtext">Please check the URL or try again later.</p>
    </div>`;
  document.body.classList.remove('loading');
  document.querySelector('.loader')?.remove();
}

/* Exposed globally so renderer.js's inline onclick handlers can reach them. */
window.showContactDetails = showContactDetails;
window.showShareOptions = showShareOptions;

async function showShareOptions(link) {
  trackAnalyticsEvent('share_click');
  const shareHtml = `
    <div class="share-options">
      <h3>Share this profile</h3>
      <label class="share-format">Image format<select id="shareImageFormat"><option value="square">Square · 1:1</option><option value="wide">Wide · 16:9</option></select></label>
      <p class="share-preview-status" id="sharePreviewStatus">Preparing your share image…</p>
      <div class="share-image-preview"><img id="sharePreviewImage" alt="Profile share image preview"></div>
      <div class="share-action-buttons">
        <button type="button" id="shareImageLinkBtn" disabled>Share image + link</button>
        <button type="button" id="shareLinkOnlyBtn">Share link</button>
        <button type="button" id="downloadShareImageBtn" disabled>Download image</button>
        <button type="button" id="copyShareLinkBtn">Copy link</button>
      </div>
      <div class="share-links">
        <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}" target="_blank" rel="noopener" class="share-link facebook">Facebook</a>
        <a href="https://twitter.com/intent/tweet?url=${encodeURIComponent(link)}" target="_blank" rel="noopener" class="share-link twitter">Twitter</a>
        <a href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}" target="_blank" rel="noopener" class="share-link linkedin">LinkedIn</a>
        <a href="https://api.whatsapp.com/send?text=${encodeURIComponent(link)}" target="_blank" rel="noopener" class="share-link whatsapp">WhatsApp</a>
      </div>
    </div>`;
  showPopup({ content: shareHtml, label: 'Share Profile', onMount: body => {
    let imageBlob = null;
    const preview = body.querySelector('#sharePreviewImage');
    const status = body.querySelector('#sharePreviewStatus');
    const imageShare = body.querySelector('#shareImageLinkBtn');
    const download = body.querySelector('#downloadShareImageBtn');
    const shareLink = body.querySelector('#shareLinkOnlyBtn');
    const copyLink = body.querySelector('#copyShareLinkBtn');
    const format = body.querySelector('#shareImageFormat');
    const renderImage = async () => {
      status.textContent = 'Preparing your share image…';
      imageShare.disabled = download.disabled = true;
      try {
        imageBlob = await createProfileShareImage(activeProfileForShare, link, format.value);
        if (preview.dataset.url) URL.revokeObjectURL(preview.dataset.url);
        preview.dataset.url = URL.createObjectURL(imageBlob);
        preview.src = preview.dataset.url;
        status.textContent = 'Image ready to share';
        imageShare.disabled = download.disabled = false;
      } catch { status.textContent = 'Image preview unavailable. You can still share the link.'; }
    };
    format.addEventListener('change', renderImage);
    renderImage();
    imageShare.addEventListener('click', async () => {
      if (!imageBlob) return;
      const file = new File([imageBlob], 'tccards-profile.png', { type: 'image/png' });
      try {
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ title: activeProfileForShare?.name || 'My profile', text: 'Check out my profile', url: link, files: [file] });
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(imageBlob); a.download = 'tccards-profile.png'; a.click(); URL.revokeObjectURL(a.href); }
      } catch (error) { if (error.name !== 'AbortError') showAlert({ icon: 'error', title: 'Share failed', text: 'Try downloading the image or sharing the link.' }); }
    });
    download.addEventListener('click', () => { if (!imageBlob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(imageBlob); a.download = 'tccards-profile.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); });
    shareLink.addEventListener('click', async () => {
      if (!navigator.share) { try { await navigator.clipboard.writeText(link); copyLink.textContent = 'Copied'; } catch { showAlert({ icon: 'error', title: 'Copy failed', text: 'Select and copy the profile link.' }); } return; }
      try { await navigator.share({ title: activeProfileForShare?.name || 'My profile', text: 'Check out my profile', url: link }); }
      catch (error) { if (error.name !== 'AbortError') showAlert({ icon: 'error', title: 'Share failed', text: 'Copy the profile link instead.' }); }
    });
    copyLink.addEventListener('click', async () => { try { await navigator.clipboard.writeText(link); copyLink.textContent = 'Copied'; } catch { showAlert({ icon: 'error', title: 'Copy failed', text: 'Select and copy the profile link.' }); } });
  }});
}

async function createProfileShareImage(profile, link, format = 'square') {
  const canvas = document.createElement('canvas');
  canvas.width = format === 'wide' ? 1600 : 1080; canvas.height = format === 'wide' ? 900 : 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const bodyStyle = getComputedStyle(document.body);
  const bg = bodyStyle.backgroundImage;
  const bgUrl = bg.match(/url\(["']?(.*?)["']?\)/i)?.[1];
  ctx.fillStyle = bodyStyle.backgroundColor || '#0b1020'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const bgImage = bgUrl ? await loadShareImage(bgUrl) : null;
  if (bgImage) { const scale = Math.max(canvas.width / bgImage.width, canvas.height / bgImage.height); const w = bgImage.width * scale, h = bgImage.height * scale; ctx.drawImage(bgImage, (canvas.width-w)/2, (canvas.height-h)/2, w, h); }
  else { const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height); gradient.addColorStop(0, '#0b1020'); gradient.addColorStop(.5, '#18344a'); gradient.addColorStop(1, '#312044'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  const theme = document.body.dataset.theme === 'light';
  ctx.fillStyle = theme ? 'rgba(255,255,255,.88)' : 'rgba(15,23,42,.84)';
  ctx.strokeStyle = theme ? 'rgba(15,23,42,.15)' : 'rgba(255,255,255,.2)'; ctx.lineWidth = 2;
  const card = format === 'wide' ? { x: 80, y: 70, w: 1440, h: 760 } : { x: 70, y: 70, w: 940, h: 940 };
  ctx.beginPath(); ctx.roundRect(card.x, card.y, card.w, card.h, 48); ctx.fill(); ctx.stroke();
  const image = profile?.profilePic ? await loadShareImage(profile.profilePic) : null;
  const avatar = format === 'wide' ? { x: 1110, y: 310, s: 250 } : { x: 670, y: 250, s: 230 };
  ctx.save(); ctx.beginPath(); ctx.arc(avatar.x + avatar.s / 2, avatar.y + avatar.s / 2, avatar.s / 2, 0, Math.PI * 2); ctx.clip();
  if (image) ctx.drawImage(image, avatar.x, avatar.y, avatar.s, avatar.s);
  else { ctx.fillStyle = '#64748b'; ctx.fillRect(avatar.x, avatar.y, avatar.s, avatar.s); ctx.fillStyle = '#fff'; ctx.font = '700 110px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText((profile?.link || 'profile').trim().charAt(0).toUpperCase(), avatar.x + avatar.s / 2, avatar.y + avatar.s / 2); }
  ctx.restore();
  const handle = `@${String(profile?.link || new URL(link).pathname.split('/@').pop() || 'profile').replace(/^@/, '')}`;
  ctx.fillStyle = theme ? '#111827' : '#f8fafc'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = `700 ${format === 'wide' ? 54 : 48}px Arial`; ctx.fillText(handle, format === 'wide' ? 190 : 150, format === 'wide' ? 260 : 220, format === 'wide' ? 800 : 470);
  ctx.font = '25px Arial'; ctx.globalAlpha = .75; ctx.fillText(new URL(link).host, format === 'wide' ? 190 : 150, format === 'wide' ? 310 : 272); ctx.globalAlpha = 1;
  ctx.fillStyle = theme ? 'rgba(15,23,42,.08)' : 'rgba(255,255,255,.08)';
  const linkCount = Math.min(6, Array.isArray(profile?.socialLinks) ? profile.socialLinks.length : 0);
  const left = format === 'wide' ? 190 : 150;
  const rowWidth = format === 'wide' ? 760 : 470;
  for (let i = 0; i < linkCount; i++) { const y = (format === 'wide' ? 385 : 360) + i * (format === 'wide' ? 58 : 65); ctx.beginPath(); ctx.roundRect(left, y, rowWidth, format === 'wide' ? 40 : 46, 14); ctx.fill(); }
  ctx.fillStyle = theme ? '#475569' : '#cbd5e1'; ctx.font = '21px Arial'; ctx.fillText(`${linkCount} profile link${linkCount === 1 ? '' : 's'}`, left, format === 'wide' ? 790 : 860);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode image')), 'image/png'));
}

function loadShareImage(src) {
  return new Promise(resolve => { const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src; });
}
