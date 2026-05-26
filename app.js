/**
 * Pulse Social — Frontend JavaScript
 * Connects to Express backend at API_BASE
 */

const API_BASE = 'http://localhost:3000/api';

// ═══════════════════════════════════════════
//  STATE
// ═══════════════════════════════════════════

const state = {
  token: localStorage.getItem('pulse_token') || null,
  currentUser: JSON.parse(localStorage.getItem('pulse_user') || 'null'),
  activeTab: 'for-you',
  viewingUserId: null,
};

const COLORS = ['#c8f04a','#f04a8a','#4af0c8','#f0c84a','#4a8af0','#c84af0'];

function getColor(name = '') {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % COLORS.length;
  return COLORS[h];
}

function initials(name = '') {
  return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
}

function setAvatar(el, name) {
  if (!el) return;
  el.style.background = getColor(name);
  el.textContent = initials(name);
}

// ═══════════════════════════════════════════
//  API HELPERS
// ═══════════════════════════════════════════

async function api(method, path, body) {
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
    },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API_BASE + path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

const GET    = (path)        => api('GET', path);
const POST   = (path, body)  => api('POST', path, body);
const PUT    = (path, body)  => api('PUT', path, body);
const DELETE = (path)        => api('DELETE', path);

// ═══════════════════════════════════════════
//  AUTH
// ═══════════════════════════════════════════

function switchAuth(tab) {
  document.getElementById('login-form').style.display    = tab === 'login'    ? '' : 'none';
  document.getElementById('register-form').style.display = tab === 'register' ? '' : 'none';
  document.querySelectorAll('.auth-tab').forEach((t, i) => {
    t.classList.toggle('active', (i === 0) === (tab === 'login'));
  });
}

async function login() {
  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl    = document.getElementById('login-error');
  errEl.textContent = '';
  try {
    const { token, user } = await POST('/auth/login', { email, password });
    saveSession(token, user);
    bootApp();
  } catch (e) {
    errEl.textContent = e.message;
  }
}

async function register() {
  const name     = document.getElementById('reg-name').value.trim();
  const username = document.getElementById('reg-username').value.trim();
  const email    = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const errEl    = document.getElementById('register-error');
  errEl.textContent = '';
  try {
    const { token, user } = await POST('/auth/register', { name, username, email, password });
    saveSession(token, user);
    bootApp();
  } catch (e) {
    errEl.textContent = e.message;
  }
}

function saveSession(token, user) {
  state.token = token;
  state.currentUser = user;
  localStorage.setItem('pulse_token', token);
  localStorage.setItem('pulse_user', JSON.stringify(user));
}

function logout(e) {
  e?.stopPropagation();
  state.token = null;
  state.currentUser = null;
  localStorage.removeItem('pulse_token');
  localStorage.removeItem('pulse_user');
  document.getElementById('app').style.display = 'none';
  document.getElementById('auth-screen').style.display = '';
}

// ═══════════════════════════════════════════
//  BOOT
// ═══════════════════════════════════════════

async function bootApp() {
  document.getElementById('auth-screen').style.display = 'none';
  document.getElementById('app').style.display = 'flex';
  updateSidebarUser();
  await Promise.all([
    loadFeed(),
    loadSuggestions(),
    loadNotifBadge(),
  ]);
  renderTrending();
  renderExplore();
}

function updateSidebarUser() {
  const u = state.currentUser;
  if (!u) return;
  setAvatar(document.getElementById('sidebar-avatar'), u.name);
  setAvatar(document.getElementById('compose-avatar'), u.name);
  document.getElementById('sidebar-name').textContent = u.name;
  document.getElementById('sidebar-handle').textContent = '@' + u.username;
}

// ─── init on load ───
window.addEventListener('DOMContentLoaded', () => {
  if (state.token && state.currentUser) {
    bootApp();
  }
  // allow Enter to submit auth forms
  document.getElementById('login-password').addEventListener('keydown', e => {
    if (e.key === 'Enter') login();
  });
  document.getElementById('edit-modal').addEventListener('click', e => {
    if (e.target === document.getElementById('edit-modal')) closeModal();
  });
});

// ═══════════════════════════════════════════
//  NAVIGATION
// ═══════════════════════════════════════════

function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + page)?.classList.add('active');
  document.querySelector(`.nav-item[data-page="${page}"]`)?.classList.add('active');

  if (page === 'profile') {
    state.viewingUserId = null;
    loadProfile(state.currentUser.id);
  }
  if (page === 'notifications') {
    loadNotifications();
    document.getElementById('notif-badge').style.display = 'none';
  }
}

function switchTab(tab, el) {
  state.activeTab = tab;
  document.querySelectorAll('.feed-tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  loadFeed();
}

// ═══════════════════════════════════════════
//  FEED
// ═══════════════════════════════════════════

async function loadFeed() {
  const container = document.getElementById('feed-container');
  container.innerHTML = '<div class="loading">Loading feed…</div>';
  try {
    const posts = await GET(`/posts?filter=${state.activeTab}`);
    renderFeed(posts, container);
  } catch (e) {
    container.innerHTML = `<div class="empty-state"><div class="es-icon">⚠️</div><h3>Could not load feed</h3><p>${e.message}</p></div>`;
  }
}

function renderFeed(posts, container) {
  container.innerHTML = '';
  if (!posts.length) {
    container.innerHTML = `<div class="empty-state"><div class="es-icon">🌱</div><h3>Nothing here yet</h3><p>Follow some people to see their posts here.</p></div>`;
    return;
  }
  posts.forEach(p => container.appendChild(buildPostCard(p)));
}

function buildPostCard(post) {
  const author  = post.author || {};
  const isOwn   = author.id === state.currentUser?.id;
  const following = state.currentUser?.following?.includes(author.id);

  const card = document.createElement('div');
  card.className = 'post-card';
  card.id = 'post-' + post.id;

  const tagsHtml = (post.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('');

  card.innerHTML = `
    <div class="post-header">
      <div class="avatar" style="background:${getColor(author.name)};cursor:pointer" onclick="viewProfile('${author.id}')">${initials(author.name)}</div>
      <div class="post-meta">
        <div class="username" onclick="viewProfile('${author.id}')">${esc(author.name)}</div>
        <div class="handle-time">@${esc(author.username)} · ${post.timeAgo}</div>
      </div>
      ${!isOwn && !following
        ? `<button class="follow-btn-inline" onclick="toggleFollow('${author.id}', this)">Follow</button>`
        : isOwn
        ? `<button class="follow-btn-inline" style="color:var(--accent2)" onclick="deletePost('${post.id}', this)">Delete</button>`
        : ''}
    </div>
    <div class="post-body">${esc(post.text)}</div>
    ${tagsHtml ? `<div class="post-tags">${tagsHtml}</div>` : ''}
    <div class="post-actions">
      <button class="action-btn ${post.isLiked ? 'liked' : ''}" id="like-btn-${post.id}" onclick="toggleLike('${post.id}', this)">
        <span>${post.isLiked ? '❤️' : '🤍'}</span>
        <span id="like-count-${post.id}">${post.likeCount}</span>
      </button>
      <button class="action-btn" onclick="toggleComments('${post.id}', this)">
        💬 <span id="comment-count-${post.id}">${post.commentCount}</span>
      </button>
      <button class="action-btn" onclick="showToast('Reposted! 🔁')">🔁</button>
      <button class="action-btn" onclick="copyLink('${post.id}')">🔗</button>
    </div>
    <div class="comments-section" id="comments-${post.id}">
      <div id="comments-list-${post.id}"></div>
      <div class="comment-input-row">
        <div class="avatar xs" style="background:${getColor(state.currentUser?.name)}">${initials(state.currentUser?.name)}</div>
        <input class="comment-input" id="comment-input-${post.id}" placeholder="Write a comment…"
          onkeydown="if(event.key==='Enter') submitComment('${post.id}')" />
        <button class="btn-comment" onclick="submitComment('${post.id}')">Reply</button>
      </div>
    </div>`;
  return card;
}

// ─── LIKE ───
async function toggleLike(postId, btn) {
  try {
    const { liked, likeCount } = await POST(`/posts/${postId}/like`);
    btn.classList.toggle('liked', liked);
    btn.querySelector('span').textContent = liked ? '❤️' : '🤍';
    document.getElementById('like-count-' + postId).textContent = likeCount;
  } catch {}
}

// ─── DELETE POST ───
async function deletePost(postId, btn) {
  if (!confirm('Delete this post?')) return;
  try {
    await DELETE(`/posts/${postId}`);
    document.getElementById('post-' + postId)?.remove();
    showToast('Post deleted.');
  } catch (e) { showToast('Error: ' + e.message); }
}

// ─── COMMENTS ───
async function toggleComments(postId, btn) {
  const sec = document.getElementById('comments-' + postId);
  if (sec.classList.contains('open')) { sec.classList.remove('open'); return; }
  sec.classList.add('open');
  await loadComments(postId);
}

async function loadComments(postId) {
  const list = document.getElementById('comments-list-' + postId);
  list.innerHTML = '<div style="padding:10px 0;color:var(--text3);font-size:13px">Loading…</div>';
  try {
    const comments = await GET(`/posts/${postId}/comments`);
    list.innerHTML = '';
    comments.forEach(c => list.appendChild(buildComment(c)));
  } catch { list.innerHTML = ''; }
}

function buildComment(c) {
  const author = c.author || {};
  const div = document.createElement('div');
  div.className = 'comment';
  div.innerHTML = `
    <div class="avatar xs" style="background:${getColor(author.name)}">${initials(author.name)}</div>
    <div>
      <div class="comment-user">${esc(author.name)} <span class="comment-time">· ${c.timeAgo}</span></div>
      <div class="comment-text">${esc(c.text)}</div>
    </div>`;
  return div;
}

async function submitComment(postId) {
  const input = document.getElementById('comment-input-' + postId);
  const text  = input.value.trim();
  if (!text) return;
  try {
    const comment = await POST(`/posts/${postId}/comments`, { text });
    input.value = '';
    const list = document.getElementById('comments-list-' + postId);
    list.appendChild(buildComment(comment));
    const countEl = document.getElementById('comment-count-' + postId);
    if (countEl) countEl.textContent = parseInt(countEl.textContent || 0) + 1;
  } catch (e) { showToast('Error: ' + e.message); }
}

// ─── SUBMIT POST ───
async function submitPost() {
  const text = document.getElementById('compose-text').value.trim();
  if (!text) return;
  try {
    const post = await POST('/posts', { text });
    document.getElementById('compose-text').value = '';
    const container = document.getElementById('feed-container');
    container.insertBefore(buildPostCard(post), container.firstChild);
    showToast('Post published! ✓');
  } catch (e) { showToast('Error: ' + e.message); }
}

// ═══════════════════════════════════════════
//  FOLLOW
// ═══════════════════════════════════════════

async function toggleFollow(userId, btn) {
  try {
    const { following, followerCount } = await POST(`/users/${userId}/follow`);
    // update current user state
    if (following) {
      if (!state.currentUser.following.includes(userId)) state.currentUser.following.push(userId);
    } else {
      state.currentUser.following = state.currentUser.following.filter(id => id !== userId);
    }
    localStorage.setItem('pulse_user', JSON.stringify(state.currentUser));

    // update all follow buttons for this user
    document.querySelectorAll(`[data-follow="${userId}"]`).forEach(b => {
      b.classList.toggle('following', following);
      b.textContent = following ? '✓' : 'Follow';
    });

    if (btn) {
      btn.textContent = following ? 'Following' : 'Follow';
      btn.classList.toggle('following', following);
      if (btn.classList.contains('profile-follow-btn')) {
        const statEl = document.getElementById('stat-followers');
        if (statEl) statEl.textContent = followerCount;
      }
    }

    loadSuggestions();
    showToast(following ? `Following ✓` : 'Unfollowed');
  } catch (e) { showToast('Error: ' + e.message); }
}

// ═══════════════════════════════════════════
//  PROFILE
// ═══════════════════════════════════════════

async function viewProfile(userId) {
  state.viewingUserId = userId;
  showPage('profile');
  await loadProfile(userId);
}

async function loadProfile(userId) {
  try {
    const [user, posts] = await Promise.all([
      GET(`/users/${userId}`),
      GET(`/posts/user/${userId}`),
    ]);

    const isOwn = userId === state.currentUser.id;
    const following = state.currentUser.following?.includes(userId);

    setAvatar(document.getElementById('profile-avatar'), user.name);
    document.getElementById('profile-name-display').textContent    = user.name;
    document.getElementById('profile-handle-display').textContent  = '@' + user.username;
    document.getElementById('profile-bio-display').textContent     = user.bio || '';
    document.getElementById('stat-posts').textContent    = posts.length;
    document.getElementById('stat-followers').textContent = user.followers.length;
    document.getElementById('stat-following').textContent = user.following.length;

    const fc = document.getElementById('profile-follow-container');
    fc.innerHTML = isOwn
      ? `<button class="profile-follow-btn" onclick="openEditModal()">Edit Profile</button>`
      : `<button class="profile-follow-btn ${following ? 'following' : ''}" onclick="toggleFollow('${userId}', this)">
           ${following ? 'Following' : 'Follow'}
         </button>`;

    const pp = document.getElementById('profile-posts');
    pp.innerHTML = '';
    if (!posts.length) {
      pp.innerHTML = `<div class="empty-state"><div class="es-icon">📝</div><h3>No posts yet</h3></div>`;
    } else {
      posts.forEach(p => pp.appendChild(buildPostCard(p)));
    }
  } catch (e) { showToast('Error loading profile'); }
}

// ─── EDIT PROFILE ───
function openEditModal() {
  const u = state.currentUser;
  document.getElementById('edit-name').value     = u.name;
  document.getElementById('edit-username').value = u.username;
  document.getElementById('edit-bio').value      = u.bio || '';
  document.getElementById('edit-modal').classList.add('open');
}

function closeModal() {
  document.getElementById('edit-modal').classList.remove('open');
}

async function saveProfile() {
  const name     = document.getElementById('edit-name').value.trim();
  const username = document.getElementById('edit-username').value.trim();
  const bio      = document.getElementById('edit-bio').value.trim();
  try {
    const user = await PUT(`/users/${state.currentUser.id}`, { name, username, bio });
    state.currentUser = { ...state.currentUser, ...user };
    localStorage.setItem('pulse_user', JSON.stringify(state.currentUser));
    closeModal();
    updateSidebarUser();
    loadProfile(state.currentUser.id);
    showToast('Profile updated ✓');
  } catch (e) { showToast('Error: ' + e.message); }
}

// ═══════════════════════════════════════════
//  NOTIFICATIONS
// ═══════════════════════════════════════════

async function loadNotifBadge() {
  try {
    const notifs = await GET('/notifications');
    const unread = notifs.filter(n => !n.read).length;
    const badge  = document.getElementById('notif-badge');
    badge.textContent = unread;
    badge.style.display = unread ? '' : 'none';
  } catch {}
}

async function loadNotifications() {
  const list = document.getElementById('notif-list');
  list.innerHTML = '<div class="loading">Loading…</div>';
  try {
    const notifs = await GET('/notifications');
    await PUT('/notifications/read-all');
    if (!notifs.length) {
      list.innerHTML = `<div class="empty-state"><div class="es-icon">🔔</div><h3>All caught up</h3><p>No notifications yet.</p></div>`;
      return;
    }
    list.innerHTML = notifs.map(n => `
      <div class="notif-item ${!n.read ? 'notif-unread' : ''}">
        <div class="notif-icon">${n.icon}</div>
        <div>
          <div class="notif-text">${n.text}</div>
          <div class="notif-time">${n.timeAgo}</div>
        </div>
      </div>`).join('');
  } catch { list.innerHTML = '<div class="loading">Could not load notifications.</div>'; }
}

// ═══════════════════════════════════════════
//  SUGGESTIONS
// ═══════════════════════════════════════════

async function loadSuggestions() {
  const list = document.getElementById('suggest-list');
  try {
    const users = await GET('/users/suggestions/list');
    if (!users.length) { list.innerHTML = '<div style="font-size:13px;color:var(--text3)">No suggestions right now.</div>'; return; }
    list.innerHTML = users.map(u => `
      <div class="suggest-user">
        <div class="avatar sm" style="background:${getColor(u.name)};cursor:pointer" onclick="viewProfile('${u.id}')">${initials(u.name)}</div>
        <div class="suggest-info" onclick="viewProfile('${u.id}')">
          <div class="s-name">${esc(u.name)}</div>
          <div class="s-sub">@${esc(u.username)}</div>
        </div>
        <button class="follow-mini-btn" data-follow="${u.id}" onclick="toggleFollow('${u.id}', this)">Follow</button>
      </div>`).join('');
  } catch {}
}

// ═══════════════════════════════════════════
//  EXPLORE & SEARCH
// ═══════════════════════════════════════════

const TRENDING = [
  { tag: '#buildinpublic', count: '12.4K posts' },
  { tag: '#design',        count: '8.1K posts' },
  { tag: '#AITools',       count: '6.7K posts' },
  { tag: '#startup',       count: '5.2K posts' },
  { tag: '#photography',   count: '4.8K posts' },
];

const EXPLORE_TOPICS = [
  { emoji: '🎨', topic: 'Design',      count: '8.1K posts' },
  { emoji: '💻', topic: 'Tech',        count: '24K posts' },
  { emoji: '🚀', topic: 'Startups',    count: '5.2K posts' },
  { emoji: '🎵', topic: 'Music',       count: '11K posts' },
  { emoji: '📸', topic: 'Photography', count: '4.8K posts' },
  { emoji: '🌍', topic: 'Travel',      count: '19K posts' },
];

function renderTrending() {
  document.getElementById('trending-list').innerHTML = TRENDING.map(t => `
    <div class="trending-tag" onclick="showToast('Browsing ${t.tag}')">
      <div class="tag-name">${t.tag}</div>
      <div class="tag-count">${t.count}</div>
    </div>`).join('');
}

function renderExplore() {
  document.getElementById('explore-grid').innerHTML = EXPLORE_TOPICS.map(t => `
    <div class="explore-card" onclick="showToast('Browsing ${t.topic}...')">
      <div class="ec-emoji">${t.emoji}</div>
      <div class="ec-topic">${t.topic}</div>
      <div class="ec-count">${t.count}</div>
    </div>`).join('');
}

let searchTimer;
function handleSearch() {
  clearTimeout(searchTimer);
  const q = document.getElementById('search-input').value.trim();
  const results = document.getElementById('search-results');
  const def     = document.getElementById('explore-default');

  if (!q) { results.innerHTML = ''; def.style.display = ''; return; }
  def.style.display = 'none';
  results.innerHTML = '<div class="loading">Searching…</div>';

  searchTimer = setTimeout(async () => {
    try {
      const { users, posts } = await GET(`/search?q=${encodeURIComponent(q)}`);
      let html = '';
      if (users.length) {
        html += `<div class="panel-title" style="margin-bottom:12px">People</div>`;
        html += users.map(u => `
          <div class="suggest-user" style="padding:10px 0;cursor:pointer" onclick="viewProfile('${u.id}')">
            <div class="avatar sm" style="background:${getColor(u.name)}">${initials(u.name)}</div>
            <div class="suggest-info">
              <div class="s-name">${esc(u.name)}</div>
              <div class="s-sub">@${esc(u.username)}</div>
            </div>
          </div>`).join('');
      }
      if (posts.length) {
        html += `<div class="panel-title" style="margin:20px 0 12px">Posts</div>`;
        posts.forEach(p => {
          const author = p.author || {};
          html += `<div class="post-card" style="margin-bottom:10px">
            <div style="display:flex;gap:10px;align-items:center;margin-bottom:8px">
              <div class="avatar xs" style="background:${getColor(author.name)}">${initials(author.name)}</div>
              <div>
                <div style="font-size:13px;font-weight:600">${esc(author.name)}</div>
                <div style="font-size:11px;color:var(--text3)">@${esc(author.username)}</div>
              </div>
            </div>
            <div style="font-size:14px;color:var(--text2)">${esc(p.text.slice(0, 140))}${p.text.length > 140 ? '…' : ''}</div>
          </div>`;
        });
      }
      if (!users.length && !posts.length) {
        html = `<div class="empty-state"><div class="es-icon">🔍</div><h3>No results</h3><p>Try a different search term.</p></div>`;
      }
      results.innerHTML = html;
    } catch { results.innerHTML = '<div class="loading">Search failed.</div>'; }
  }, 300);
}

// ═══════════════════════════════════════════
//  UTILS
// ═══════════════════════════════════════════

function esc(str = '') {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

function copyLink(postId) {
  navigator.clipboard?.writeText(window.location.href + '#post-' + postId);
  showToast('Link copied! 🔗');
}