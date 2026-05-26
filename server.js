/**
 * Pulse Social — Express.js Backend
 * Run: npm install && npm start
 * API Base: http://localhost:3000/api
 */

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'pulse_secret_key_change_in_production';

app.use(cors());
app.use(express.json());

// ─────────────────────────────────────────
//  IN-MEMORY DATABASE
// ─────────────────────────────────────────

const db = {
  users: [
    {
      id: 'u1',
      name: 'Alex Rivera',
      username: 'alexrivera',
      email: 'alex@pulse.com',
      password: bcrypt.hashSync('password123', 10),
      bio: '✦ Photographer & storyteller. Building things at the intersection of art and code.',
      followers: ['u3', 'u4'],
      following: ['u2', 'u5'],
      createdAt: new Date('2024-01-01'),
    },
    {
      id: 'u2',
      name: 'Maya Chen',
      username: 'mayachen',
      email: 'maya@pulse.com',
      password: bcrypt.hashSync('password123', 10),
      bio: 'Designer × Developer. Making the web beautiful.',
      followers: ['u1'],
      following: ['u3'],
      createdAt: new Date('2024-01-02'),
    },
    {
      id: 'u3',
      name: 'Jordan Lee',
      username: 'jordanlee',
      email: 'jordan@pulse.com',
      password: bcrypt.hashSync('password123', 10),
      bio: 'Writer, thinker, occasional baker 🍞',
      followers: ['u1', 'u2'],
      following: ['u1', 'u4'],
      createdAt: new Date('2024-01-03'),
    },
    {
      id: 'u4',
      name: 'Sam Okafor',
      username: 'samokafor',
      email: 'sam@pulse.com',
      password: bcrypt.hashSync('password123', 10),
      bio: 'Building the future of AI. Founder @ Cognit.',
      followers: ['u1', 'u5'],
      following: ['u1', 'u2'],
      createdAt: new Date('2024-01-04'),
    },
    {
      id: 'u5',
      name: 'Riley Park',
      username: 'rileypark',
      email: 'riley@pulse.com',
      password: bcrypt.hashSync('password123', 10),
      bio: 'Musician & audio engineer 🎸',
      followers: ['u2'],
      following: ['u1'],
      createdAt: new Date('2024-01-05'),
    },
  ],

  posts: [
    {
      id: 'p1',
      userId: 'u2',
      text: 'Just shipped a new design system with fluid motion and accessible components. It took 3 months but I learned more about composition than the past 3 years combined. 🎨',
      likes: ['u1', 'u3'],
      tags: ['#design', '#buildinpublic'],
      createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    },
    {
      id: 'p2',
      userId: 'u3',
      text: "Hot take: most 'productivity' advice is actually procrastination in disguise. Real work is uncomfortable. The discomfort is the signal you're doing something hard enough to matter.",
      likes: ['u2', 'u4', 'u5'],
      tags: ['#productivity', '#thoughts'],
      createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
    },
    {
      id: 'p3',
      userId: 'u4',
      text: 'We just crossed 1M API calls this week at @Cognit. When we started 6 months ago we were running everything on a single $5 VPS. The journey from 0 to scale is humbling and terrifying in equal measure. 🚀',
      likes: ['u1', 'u2', 'u3'],
      tags: ['#startup', '#buildinpublic'],
      createdAt: new Date(Date.now() - 8 * 60 * 60 * 1000),
    },
    {
      id: 'p4',
      userId: 'u5',
      text: 'recorded something last night that genuinely surprised me. funny how music comes through when you stop trying to make it happen and just let your hands go',
      likes: ['u1'],
      tags: ['#music'],
      createdAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
    },
    {
      id: 'p5',
      userId: 'u1',
      text: 'The best way to understand color theory is to paint something terrible and learn from why it looks bad. Theory without practice is just trivia.',
      likes: ['u2', 'u4'],
      tags: ['#art', '#photography'],
      createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    },
  ],

  comments: [
    { id: 'c1', postId: 'p1', userId: 'u3', text: 'This is incredible, Maya! The attention to detail really shows.', createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000) },
    { id: 'c2', postId: 'p3', userId: 'u5', text: 'Congrats!! What was the hardest scaling challenge you faced?', createdAt: new Date(Date.now() - 1 * 60 * 60 * 1000) },
    { id: 'c3', postId: 'p5', userId: 'u2', text: "I've been saying this for years! Practice first, theory follows.", createdAt: new Date(Date.now() - 0.5 * 60 * 60 * 1000) },
  ],

  notifications: [],
};

// ─────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────

function timeAgo(date) {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function safeUser(user) {
  const { password, ...safe } = user;
  return safe;
}

function authenticate(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const decoded = jwt.verify(auth.slice(7), JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// ─────────────────────────────────────────
//  AUTH ROUTES
// ─────────────────────────────────────────

// POST /api/auth/register
app.post('/api/auth/register', async (req, res) => {
  const { name, username, email, password } = req.body;
  if (!name || !username || !email || !password) {
    return res.status(400).json({ error: 'All fields required' });
  }
  if (db.users.find(u => u.email === email)) {
    return res.status(409).json({ error: 'Email already registered' });
  }
  if (db.users.find(u => u.username === username)) {
    return res.status(409).json({ error: 'Username taken' });
  }
  const hashed = await bcrypt.hash(password, 10);
  const user = {
    id: uuidv4(),
    name, username, email,
    password: hashed,
    bio: '',
    followers: [],
    following: [],
    createdAt: new Date(),
  };
  db.users.push(user);
  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });
  res.status(201).json({ token, user: safeUser(user) });
});

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const user = db.users.find(u => u.email === email);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: safeUser(user) });
});

// GET /api/auth/me
app.get('/api/auth/me', authenticate, (req, res) => {
  const user = db.users.find(u => u.id === req.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(safeUser(user));
});

// ─────────────────────────────────────────
//  USER ROUTES
// ─────────────────────────────────────────

// GET /api/users — all users
app.get('/api/users', authenticate, (req, res) => {
  res.json(db.users.map(safeUser));
});

// GET /api/users/:id
app.get('/api/users/:id', authenticate, (req, res) => {
  const user = db.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(safeUser(user));
});

// PUT /api/users/:id — update profile
app.put('/api/users/:id', authenticate, (req, res) => {
  if (req.userId !== req.params.id) return res.status(403).json({ error: 'Forbidden' });
  const user = db.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'Not found' });
  const { name, username, bio } = req.body;
  if (name) user.name = name;
  if (username) user.username = username;
  if (bio !== undefined) user.bio = bio;
  res.json(safeUser(user));
});

// POST /api/users/:id/follow
app.post('/api/users/:id/follow', authenticate, (req, res) => {
  const targetId = req.params.id;
  const currentUser = db.users.find(u => u.id === req.userId);
  const targetUser = db.users.find(u => u.id === targetId);
  if (!targetUser) return res.status(404).json({ error: 'User not found' });
  if (targetId === req.userId) return res.status(400).json({ error: 'Cannot follow yourself' });

  const alreadyFollowing = currentUser.following.includes(targetId);
  if (alreadyFollowing) {
    currentUser.following = currentUser.following.filter(id => id !== targetId);
    targetUser.followers = targetUser.followers.filter(id => id !== req.userId);
    res.json({ following: false, followerCount: targetUser.followers.length });
  } else {
    currentUser.following.push(targetId);
    targetUser.followers.push(req.userId);
    // create notification
    db.notifications.push({
      id: uuidv4(),
      userId: targetId,
      fromUserId: req.userId,
      type: 'follow',
      text: `<strong>${currentUser.name}</strong> started following you.`,
      icon: '👤',
      read: false,
      createdAt: new Date(),
    });
    res.json({ following: true, followerCount: targetUser.followers.length });
  }
});

// GET /api/users/:id/suggestions — who to follow
app.get('/api/users/suggestions/list', authenticate, (req, res) => {
  const currentUser = db.users.find(u => u.id === req.userId);
  const suggestions = db.users
    .filter(u => u.id !== req.userId && !currentUser.following.includes(u.id))
    .slice(0, 5)
    .map(safeUser);
  res.json(suggestions);
});

// ─────────────────────────────────────────
//  POST ROUTES
// ─────────────────────────────────────────

function enrichPost(post, userId) {
  const author = db.users.find(u => u.id === post.userId);
  const comments = db.comments.filter(c => c.postId === post.id);
  return {
    ...post,
    author: author ? safeUser(author) : null,
    likeCount: post.likes.length,
    isLiked: post.likes.includes(userId),
    commentCount: comments.length,
    timeAgo: timeAgo(post.createdAt),
  };
}

// GET /api/posts — all posts (feed)
app.get('/api/posts', authenticate, (req, res) => {
  const { filter } = req.query; // 'for-you' | 'following'
  const currentUser = db.users.find(u => u.id === req.userId);
  let posts = [...db.posts].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  if (filter === 'following') {
    posts = posts.filter(p => currentUser.following.includes(p.userId) || p.userId === req.userId);
  }

  res.json(posts.map(p => enrichPost(p, req.userId)));
});

// GET /api/posts/user/:userId — posts by user
app.get('/api/posts/user/:userId', authenticate, (req, res) => {
  const posts = db.posts
    .filter(p => p.userId === req.params.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(p => enrichPost(p, req.userId));
  res.json(posts);
});

// POST /api/posts — create post
app.post('/api/posts', authenticate, (req, res) => {
  const { text } = req.body;
  if (!text || !text.trim()) return res.status(400).json({ error: 'Text required' });
  const tags = text.match(/#\w+/g) || [];
  const post = {
    id: uuidv4(),
    userId: req.userId,
    text: text.trim(),
    likes: [],
    tags: [...new Set(tags)],
    createdAt: new Date(),
  };
  db.posts.unshift(post);
  res.status(201).json(enrichPost(post, req.userId));
});

// DELETE /api/posts/:id
app.delete('/api/posts/:id', authenticate, (req, res) => {
  const idx = db.posts.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Post not found' });
  if (db.posts[idx].userId !== req.userId) return res.status(403).json({ error: 'Forbidden' });
  db.posts.splice(idx, 1);
  db.comments = db.comments.filter(c => c.postId !== req.params.id);
  res.json({ success: true });
});

// POST /api/posts/:id/like
app.post('/api/posts/:id/like', authenticate, (req, res) => {
  const post = db.posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const idx = post.likes.indexOf(req.userId);
  if (idx >= 0) {
    post.likes.splice(idx, 1);
    res.json({ liked: false, likeCount: post.likes.length });
  } else {
    post.likes.push(req.userId);
    // notify post owner
    if (post.userId !== req.userId) {
      const liker = db.users.find(u => u.id === req.userId);
      db.notifications.push({
        id: uuidv4(),
        userId: post.userId,
        fromUserId: req.userId,
        type: 'like',
        postId: post.id,
        text: `<strong>${liker.name}</strong> liked your post.`,
        icon: '❤️',
        read: false,
        createdAt: new Date(),
      });
    }
    res.json({ liked: true, likeCount: post.likes.length });
  }
});

// ─────────────────────────────────────────
//  COMMENT ROUTES
// ─────────────────────────────────────────

// GET /api/posts/:id/comments
app.get('/api/posts/:id/comments', authenticate, (req, res) => {
  const comments = db.comments
    .filter(c => c.postId === req.params.id)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map(c => {
      const user = db.users.find(u => u.id === c.userId);
      return { ...c, author: user ? safeUser(user) : null, timeAgo: timeAgo(c.createdAt) };
    });
  res.json(comments);
});

// POST /api/posts/:id/comments
app.post('/api/posts/:id/comments', authenticate, (req, res) => {
  const { text } = req.body;
  if (!text || !text.trim()) return res.status(400).json({ error: 'Text required' });
  const post = db.posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const commenter = db.users.find(u => u.id === req.userId);
  const comment = {
    id: uuidv4(),
    postId: req.params.id,
    userId: req.userId,
    text: text.trim(),
    createdAt: new Date(),
  };
  db.comments.push(comment);
  // notify post owner
  if (post.userId !== req.userId) {
    db.notifications.push({
      id: uuidv4(),
      userId: post.userId,
      fromUserId: req.userId,
      type: 'comment',
      postId: post.id,
      text: `<strong>${commenter.name}</strong> commented on your post.`,
      icon: '💬',
      read: false,
      createdAt: new Date(),
    });
  }
  res.status(201).json({ ...comment, author: safeUser(commenter), timeAgo: 'just now' });
});

// DELETE /api/comments/:id
app.delete('/api/comments/:id', authenticate, (req, res) => {
  const idx = db.comments.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Comment not found' });
  if (db.comments[idx].userId !== req.userId) return res.status(403).json({ error: 'Forbidden' });
  db.comments.splice(idx, 1);
  res.json({ success: true });
});

// ─────────────────────────────────────────
//  NOTIFICATION ROUTES
// ─────────────────────────────────────────

// GET /api/notifications
app.get('/api/notifications', authenticate, (req, res) => {
  const notifs = db.notifications
    .filter(n => n.userId === req.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(n => ({ ...n, timeAgo: timeAgo(n.createdAt) }));
  res.json(notifs);
});

// PUT /api/notifications/read-all
app.put('/api/notifications/read-all', authenticate, (req, res) => {
  db.notifications.filter(n => n.userId === req.userId).forEach(n => n.read = true);
  res.json({ success: true });
});

// ─────────────────────────────────────────
//  SEARCH ROUTE
// ─────────────────────────────────────────

// GET /api/search?q=term
app.get('/api/search', authenticate, (req, res) => {
  const q = (req.query.q || '').toLowerCase().trim();
  if (!q) return res.json({ users: [], posts: [] });
  const users = db.users
    .filter(u => u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q))
    .map(safeUser);
  const posts = db.posts
    .filter(p => p.text.toLowerCase().includes(q))
    .map(p => enrichPost(p, req.userId));
  res.json({ users, posts });
});

// ─────────────────────────────────────────
//  START SERVER
// ─────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✦ Pulse API running at http://localhost:${PORT}`);
  console.log(`  Test login: alex@pulse.com / password123`);
});