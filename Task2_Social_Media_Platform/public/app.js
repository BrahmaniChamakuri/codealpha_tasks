// Format time ago
function timeAgo(dateStr) {
  const diff = Math.floor((Date.now() - new Date(dateStr)) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  return Math.floor(diff / 86400) + 'd ago';
}

// Get avatar HTML
function avatarHtml(user, size = 40) {
  if (user.avatar) {
    return `<div class="avatar" style="width:${size}px;height:${size}px;"><img src="${user.avatar}" alt="${user.username}" /></div>`;
  }
  return `<div class="avatar" style="width:${size}px;height:${size}px;font-size:${size * 0.4}px;">${user.username[0].toUpperCase()}</div>`;
}

// Build a post card HTML
function buildPostCard(post, currentUserId) {
  const liked = post.liked > 0;
  return `
    <div class="card" id="post-${post.id}">
      <div class="post-header">
        ${avatarHtml(post)}
        <div class="post-meta">
          <a class="username" href="profile.html?id=${post.user_id}">@${post.username}</a>
          <div class="time">${timeAgo(post.created_at)}</div>
        </div>
        ${post.user_id == currentUserId ? `<button class="btn btn-danger" style="padding:3px 10px;font-size:0.8rem;" onclick="deletePost(${post.id})">Delete</button>` : ''}
      </div>
      <p class="post-content">${escapeHtml(post.content)}</p>
      ${post.image ? `<img class="post-image" src="${post.image}" alt="post image" />` : ''}
      <div class="post-actions">
        <button class="btn btn-gray like-btn ${liked ? 'liked' : ''}" id="like-btn-${post.id}" onclick="toggleLike(${post.id})">
          ${liked ? '❤️' : '🤍'} <span id="like-count-${post.id}">${post.like_count}</span>
        </button>
        <button class="btn btn-gray" onclick="toggleComments(${post.id})">
          💬 <span id="comment-count-${post.id}">${post.comment_count}</span>
        </button>
      </div>
      <div class="comments-section" id="comments-${post.id}">
        <div id="comments-list-${post.id}"></div>
        <div class="comment-input">
          <input type="text" placeholder="Write a comment..." id="comment-input-${post.id}" onkeydown="if(event.key==='Enter') submitComment(${post.id})" />
          <button class="btn btn-primary" onclick="submitComment(${post.id})">Post</button>
        </div>
      </div>
    </div>
  `;
}

function escapeHtml(text) {
  return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// Like toggle
async function toggleLike(postId) {
  const res = await fetch(`/api/posts/${postId}/like`, { method: 'POST' });
  if (res.status === 401) { location.href = 'login.html'; return; }
  const data = await res.json();
  const btn = document.getElementById(`like-btn-${postId}`);
  const count = document.getElementById(`like-count-${postId}`);
  const current = parseInt(count.textContent);
  if (data.liked) {
    btn.classList.add('liked');
    btn.innerHTML = `❤️ <span id="like-count-${postId}">${current + 1}</span>`;
  } else {
    btn.classList.remove('liked');
    btn.innerHTML = `🤍 <span id="like-count-${postId}">${current - 1}</span>`;
  }
}

// Toggle comments
async function toggleComments(postId) {
  const section = document.getElementById(`comments-${postId}`);
  const isOpen = section.style.display === 'block';
  section.style.display = isOpen ? 'none' : 'block';
  if (!isOpen) loadComments(postId);
}

async function loadComments(postId) {
  const res = await fetch(`/api/posts/${postId}/comments`);
  const comments = await res.json();
  const list = document.getElementById(`comments-list-${postId}`);
  if (comments.length === 0) {
    list.innerHTML = '<p style="color:#999;font-size:0.85rem;margin-bottom:0.5rem;">No comments yet.</p>';
    return;
  }
  list.innerHTML = comments.map(c => `
    <div class="comment">
      ${avatarHtml(c, 30)}
      <div class="comment-body">
        <span class="username">@${c.username}</span>
        <p>${escapeHtml(c.content)}</p>
      </div>
    </div>
  `).join('');
}

async function submitComment(postId) {
  const input = document.getElementById(`comment-input-${postId}`);
  const content = input.value.trim();
  if (!content) return;
  const res = await fetch(`/api/posts/${postId}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content })
  });
  if (res.status === 401) { location.href = 'login.html'; return; }
  input.value = '';
  loadComments(postId);
  const countEl = document.getElementById(`comment-count-${postId}`);
  countEl.textContent = parseInt(countEl.textContent) + 1;
}

async function deletePost(postId) {
  if (!confirm('Delete this post?')) return;
  await fetch(`/api/posts/${postId}`, { method: 'DELETE' });
  document.getElementById(`post-${postId}`).remove();
}

// Nav session check
async function loadNav() {
  const res = await fetch('/api/me');
  const data = await res.json();
  const authLink = document.getElementById('auth-link');
  const logoutBtn = document.getElementById('logout-btn');
  const profileLink = document.getElementById('profile-link');
  if (data.loggedIn) {
    if (authLink) authLink.style.display = 'none';
    if (logoutBtn) logoutBtn.style.display = 'inline-block';
    if (profileLink) {
      profileLink.style.display = 'inline';
      profileLink.href = `profile.html?id=${data.id}`;
      profileLink.textContent = '@' + data.username;
    }
  } else {
    if (logoutBtn) logoutBtn.style.display = 'none';
    if (profileLink) profileLink.style.display = 'none';
  }
  return data;
}

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  location.href = 'login.html';
}