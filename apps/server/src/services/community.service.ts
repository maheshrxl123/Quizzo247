import crypto from 'node:crypto';
import {
  COLLECTIONS,
  type DiscussionCategory,
  type ForumPost,
  type ForumPostDetail,
  type ForumReply,
  type UserProfile,
} from '@quizom/shared';
import { SEED_FORUM_POSTS, SEED_FORUM_REPLIES } from '../data/studentSeed.js';
import { Errors } from '../lib/errors.js';
import { getFirestoreDb } from '../lib/firebase.js';

const memoryPosts = new Map<string, ForumPost>(SEED_FORUM_POSTS.map((p) => [p.id, { ...p }]));
const memoryReplies = new Map<string, ForumReply[]>(
  SEED_FORUM_POSTS.map((p) => [
    p.id,
    SEED_FORUM_REPLIES.filter((r) => r.postId === p.id).map((r) => ({ ...r })),
  ]),
);
const memoryVotes = new Map<string, 'up' | 'down'>();

export interface CreatePostInput {
  title: string;
  body: string;
  category: DiscussionCategory;
  examId?: string;
}

export const communityService = {
  async countPosts(): Promise<number> {
    const db = getFirestoreDb();
    if (db) {
      const snap = await db.collection(COLLECTIONS.FORUM_POSTS).get();
      if (!snap.empty) return snap.size;
    }
    return memoryPosts.size;
  },

  async listPosts(params?: { category?: DiscussionCategory; search?: string; examId?: string }): Promise<ForumPost[]> {
    const db = getFirestoreDb();
    let posts: ForumPost[] = [];
    if (db) {
      const snap = await db.collection(COLLECTIONS.FORUM_POSTS).orderBy('createdAt', 'desc').get();
      if (!snap.empty) {
        posts = snap.docs.map((d: { data: () => unknown }) => d.data() as ForumPost);
      }
    }
    if (posts.length === 0) {
      posts = Array.from(memoryPosts.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    if (params?.category) posts = posts.filter((p) => p.category === params.category);
    if (params?.examId) posts = posts.filter((p) => p.examId === params.examId);
    if (params?.search) {
      const q = params.search.toLowerCase();
      posts = posts.filter(
        (p) => p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q),
      );
    }
    return posts;
  },

  async getPostDetail(postId: string, userId?: string): Promise<ForumPostDetail | null> {
    const db = getFirestoreDb();
    let post: ForumPost | null = null;
    let replies: ForumReply[] = [];

    if (db) {
      const doc = await db.collection(COLLECTIONS.FORUM_POSTS).doc(postId).get();
      if (doc.exists) {
        post = doc.data() as ForumPost;
        const rSnap = await db
          .collection(COLLECTIONS.FORUM_REPLIES)
          .where('postId', '==', postId)
          .get();
        replies = rSnap.docs
          .map((d: { data: () => unknown }) => d.data() as ForumReply)
          .sort((a: ForumReply, b: ForumReply) => a.createdAt.localeCompare(b.createdAt));
      }
    }

    if (!post) {
      post = memoryPosts.get(postId) ?? null;
      replies = [...(memoryReplies.get(postId) ?? [])];
    }

    if (!post) return null;

    const userVote = userId ? (memoryVotes.get(`${userId}_${postId}`) ?? null) : null;
    return { ...post, replies, userVote };
  },

  async createPost(input: CreatePostInput, user: UserProfile): Promise<ForumPost> {
    const now = new Date().toISOString();
    const post: ForumPost = {
      id: `post-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title,
      body: input.body,
      category: input.category,
      ...(input.examId ? { examId: input.examId } : {}),
      authorUid: user.uid,
      authorName: user.displayName || user.email.split('@')[0] || 'Student',
      upvotes: 0,
      downvotes: 0,
      replyCount: 0,
      reportCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    const db = getFirestoreDb();
    if (db) {
      await db.collection(COLLECTIONS.FORUM_POSTS).doc(post.id).set(post);
    } else {
      memoryPosts.set(post.id, post);
      memoryReplies.set(post.id, []);
    }
    return post;
  },

  async addReply(postId: string, body: string, user: UserProfile): Promise<ForumReply> {
    const now = new Date().toISOString();
    const reply: ForumReply = {
      id: `reply-${crypto.randomUUID().slice(0, 8)}`,
      postId,
      authorUid: user.uid,
      authorName: user.displayName || user.email.split('@')[0] || 'Student',
      body,
      upvotes: 0,
      isAccepted: false,
      createdAt: now,
    };

    const db = getFirestoreDb();
    if (db) {
      const postRef = db.collection(COLLECTIONS.FORUM_POSTS).doc(postId);
      const snap = await postRef.get();
      if (!snap.exists) throw Errors.notFound('Discussion post not found.');
      const current = snap.data() as ForumPost;
      await db.collection(COLLECTIONS.FORUM_REPLIES).doc(reply.id).set(reply);
      await postRef.set({ replyCount: current.replyCount + 1, updatedAt: now }, { merge: true });
      return reply;
    }

    const post = memoryPosts.get(postId);
    if (!post) throw Errors.notFound('Discussion post not found.');
    const list = memoryReplies.get(postId) ?? [];
    list.push(reply);
    memoryReplies.set(postId, list);
    post.replyCount = list.length;
    post.updatedAt = now;
    return reply;
  },

  async votePost(
    postId: string,
    direction: 'up' | 'down',
    userId: string,
  ): Promise<{ upvotes: number; downvotes: number; userVote: 'up' | 'down' | null }> {
    const voteKey = `${userId}_${postId}`;
    const previous = memoryVotes.get(voteKey) ?? null;

    const db = getFirestoreDb();
    const target = db
      ? await db
          .collection(COLLECTIONS.FORUM_POSTS)
          .doc(postId)
          .get()
          .then((s: { exists: boolean; data: () => unknown }) => (s.exists ? (s.data() as ForumPost) : null))
      : (memoryPosts.get(postId) ?? null);

    if (!target) throw Errors.notFound('Discussion post not found.');

    let { upvotes, downvotes } = target;
    let nextVote: 'up' | 'down' | null = direction;

    if (previous === direction) {
      nextVote = null;
      if (direction === 'up') upvotes = Math.max(0, upvotes - 1);
      else downvotes = Math.max(0, downvotes - 1);
    } else {
      if (previous === 'up') upvotes = Math.max(0, upvotes - 1);
      if (previous === 'down') downvotes = Math.max(0, downvotes - 1);
      if (direction === 'up') upvotes += 1;
      else downvotes += 1;
    }

    if (nextVote) memoryVotes.set(voteKey, nextVote);
    else memoryVotes.delete(voteKey);

    if (db) {
      await db.collection(COLLECTIONS.FORUM_POSTS).doc(postId).set({ upvotes, downvotes }, { merge: true });
    } else {
      target.upvotes = upvotes;
      target.downvotes = downvotes;
    }

    return { upvotes, downvotes, userVote: nextVote };
  },

  async reportPost(postId: string, reason: string, userId: string): Promise<{ reported: boolean }> {
    const db = getFirestoreDb();
    const now = new Date().toISOString();

    if (db) {
      const postRef = db.collection(COLLECTIONS.FORUM_POSTS).doc(postId);
      const snap = await postRef.get();
      if (!snap.exists) throw Errors.notFound('Discussion post not found.');
      const current = snap.data() as ForumPost;
      await db.collection(COLLECTIONS.REPORTS).add({
        targetType: 'forum_post',
        targetId: postId,
        reason,
        reportedBy: userId,
        createdAt: now,
      });
      await postRef.set({ reportCount: current.reportCount + 1 }, { merge: true });
      return { reported: true };
    }

    const post = memoryPosts.get(postId);
    if (!post) throw Errors.notFound('Discussion post not found.');
    post.reportCount += 1;
    return { reported: true };
  },
};
