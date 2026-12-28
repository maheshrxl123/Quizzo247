import crypto from 'node:crypto';
import {
  COLLECTIONS,
  type DiscussionCategory,
  type ForumPost,
  type ForumPostDetail,
  type ForumReply,
  type UserProfile,
} from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { getFirestoreDb } from '../lib/firebase.js';

export interface CreatePostInput {
  title: string;
  body: string;
  category: DiscussionCategory;
  examId?: string;
}

export const communityService = {
  async countPosts(): Promise<number> {
    const db = getFirestoreDb();
    if (!db) return 0;
    const snap = await db.collection(COLLECTIONS.FORUM_POSTS).get();
    return snap.size;
  },

  async listPosts(params?: { category?: DiscussionCategory; search?: string; examId?: string }): Promise<ForumPost[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.FORUM_POSTS).orderBy('createdAt', 'desc').get();
    let posts = snap.docs.map((d: { data: () => unknown }) => d.data() as ForumPost);
    if (params?.category) posts = posts.filter((p: ForumPost) => p.category === params.category);
    if (params?.examId) posts = posts.filter((p: ForumPost) => p.examId === params.examId);
    if (params?.search) {
      const q = params.search.toLowerCase();
      posts = posts.filter(
        (p: ForumPost) => p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q),
      );
    }
    return posts;
  },

  async getPostDetail(postId: string, userId?: string): Promise<ForumPostDetail | null> {
    const db = getFirestoreDb();
    if (!db) return null;
    const doc = await db.collection(COLLECTIONS.FORUM_POSTS).doc(postId).get();
    if (!doc.exists) return null;
    const post = doc.data() as ForumPost;

    const rSnap = await db
      .collection(COLLECTIONS.FORUM_REPLIES)
      .where('postId', '==', postId)
      .get();
    const replies = rSnap.docs
      .map((d: { data: () => unknown }) => d.data() as ForumReply)
      .sort((a: ForumReply, b: ForumReply) => a.createdAt.localeCompare(b.createdAt));

    let userVote: 'up' | 'down' | null = null;
    if (userId) {
      const vSnap = await db.collection(COLLECTIONS.VOTES).doc(`${userId}_${postId}`).get();
      if (vSnap.exists) {
        userVote = (vSnap.data() as { direction?: 'up' | 'down' }).direction ?? null;
      }
    }
    return { ...post, replies, userVote };
  },

  async createPost(input: CreatePostInput, user: UserProfile): Promise<ForumPost> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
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
    await db.collection(COLLECTIONS.FORUM_POSTS).doc(post.id).set(post);
    return post;
  },

  async addReply(postId: string, body: string, user: UserProfile): Promise<ForumReply> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const postRef = db.collection(COLLECTIONS.FORUM_POSTS).doc(postId);
    const snap = await postRef.get();
    if (!snap.exists) throw Errors.notFound('Discussion post not found.');
    const current = snap.data() as ForumPost;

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
    await db.collection(COLLECTIONS.FORUM_REPLIES).doc(reply.id).set(reply);
    await postRef.set({ replyCount: current.replyCount + 1, updatedAt: now }, { merge: true });
    return reply;
  },

  async votePost(
    postId: string,
    direction: 'up' | 'down',
    userId: string,
  ): Promise<{ upvotes: number; downvotes: number; userVote: 'up' | 'down' | null }> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const postRef = db.collection(COLLECTIONS.FORUM_POSTS).doc(postId);
    const voteRef = db.collection(COLLECTIONS.VOTES).doc(`${userId}_${postId}`);
    const [postSnap, voteSnap] = await Promise.all([postRef.get(), voteRef.get()]);
    if (!postSnap.exists) throw Errors.notFound('Discussion post not found.');

    const target = postSnap.data() as ForumPost;
    const previous = voteSnap.exists
      ? ((voteSnap.data() as { direction?: 'up' | 'down' }).direction ?? null)
      : null;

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

    if (nextVote) await voteRef.set({ userId, postId, direction: nextVote, updatedAt: new Date().toISOString() });
    else await voteRef.delete();

    await postRef.set({ upvotes, downvotes }, { merge: true });
    return { upvotes, downvotes, userVote: nextVote };
  },

  async reportPost(postId: string, reason: string, userId: string): Promise<{ reported: boolean }> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const postRef = db.collection(COLLECTIONS.FORUM_POSTS).doc(postId);
    const snap = await postRef.get();
    if (!snap.exists) throw Errors.notFound('Discussion post not found.');
    const current = snap.data() as ForumPost;
    await db.collection(COLLECTIONS.REPORTS).add({
      targetType: 'forum_post',
      targetId: postId,
      reason,
      reportedBy: userId,
      createdAt: new Date().toISOString(),
    });
    await postRef.set({ reportCount: current.reportCount + 1 }, { merge: true });
    return { reported: true };
  },
};
