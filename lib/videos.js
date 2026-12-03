// 코치 리뷰 영상의 업무 규칙. 서버에서만 쓴다 (공개 데모에는 영상 업로드가 없다).
// - 코치 리뷰를 신청한 연습 기록에만 올릴 수 있다.
// - 올린 사람과, 리뷰를 맡은 종목 코치만 볼 수 있다.
// - 90일이 지나거나 영상·프로필·계정을 삭제하면 파일을 지운다.
import crypto from 'node:crypto';
import { ApiError } from './api.js';
import { findSkill, VIDEO } from './catalog.js';

const fail = (status, message) => { throw new ApiError(status, message); };

// 파일 앞부분으로 실제 영상인지 확인한다. 보낸 쪽이 알려 준 형식만 믿지 않는다.
function looksLike(contentType, bytes) {
  if (contentType === 'video/webm') return bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  return bytes.subarray(4, 8).toString('latin1') === 'ftyp';
}

const expired = (video) => Date.parse(video.expiresAt) <= Date.now();

export function createVideoService(store, storage, convert = null) {
  const signedIn = async (repo, token) => await repo.userBySession(token) ?? fail(401, '로그인이 필요합니다.');

  async function ownSubmission(repo, user, submissionId) {
    const submission = await repo.submissionById(submissionId);
    const profile = submission && await repo.profileById(submission.profileId);
    if (user.role !== 'member' || !profile || profile.userId !== user.id) fail(404, '연습 기록을 찾을 수 없습니다.');
    return submission;
  }

  async function uploadable(repo, token, submissionId) {
    const user = await signedIn(repo, token);
    const submission = await ownSubmission(repo, user, submissionId);
    if (!await repo.reviewBySubmission(submission.id)) fail(400, '코치 리뷰를 신청한 연습만 영상을 올릴 수 있습니다.');
    if (await repo.videoBySubmission(submission.id)) fail(409, '이미 올린 영상이 있습니다. 삭제한 뒤 다시 올려 주세요.');
    return submission;
  }

  // 삭제할 영상의 파일을 먼저 지우고 기록을 지운다. 실패한 것은 다음에 다시 시도한다.
  async function purge() {
    const rows = await store.tx((repo) => repo.videosToPurge());
    for (const video of rows) {
      try {
        await storage.delete(video.storageKey);
        await store.tx((repo) => repo.deleteVideo(video.id));
      } catch (err) {
        console.error('영상 삭제 재시도 필요:', err.message);
      }
    }
  }

  return {
    purge,

    // 큰 파일을 받기 전에 권한부터 확인한다.
    async checkUpload(token, submissionId, { contentType, size, consent }) {
      await store.tx(async (repo) => {
        const submission = await uploadable(repo, token, submissionId);
        if (!consent) fail(400, '영상 업로드와 보관에 동의해야 합니다.');
        if (!VIDEO.types.includes(contentType)) fail(415, 'MP4, MOV, WEBM 영상만 올릴 수 있습니다.');
        if (size > VIDEO.maxBytes) fail(413, `영상은 ${VIDEO.maxBytes / 1024 / 1024}MB까지 올릴 수 있습니다.`);
        // 저장·변환 비용을 노린 남용을 막는다. 변환에 실패해도 센다. 삭제해도 되돌려 주지 않는다.
        const { userId } = await repo.profileById(submission.profileId);
        const day = 24 * 3600e3;
        if (await repo.hitLimit(`video:${userId}`, day) > VIDEO.perUserPerDay) fail(429, `영상은 하루 ${VIDEO.perUserPerDay}번까지 올릴 수 있습니다.`);
        if (await repo.hitLimit('video-all', day) > VIDEO.totalPerDay) fail(429, '오늘은 업로드가 마감되었습니다. 내일 다시 시도해 주세요.');
      });
    },

    async save(token, submissionId, bytes, contentType) {
      if (!bytes.length || !looksLike(contentType, bytes)) fail(415, '영상 파일이 아닙니다.');
      // 변환에 실패하면 원본(위치 정보 포함 가능)을 저장하지 않고 거절한다.
      let file = { bytes, contentType };
      if (convert) {
        try {
          file = await convert(bytes, contentType);
        } catch (err) {
          console.error('영상 변환 실패:', String(err.stderr || err.message).slice(0, 500));
          fail(422, '영상을 변환하지 못했습니다. 다른 영상이나 더 짧은 영상으로 다시 시도해 주세요.');
        }
      }
      const storageKey = crypto.randomUUID();
      await storage.put(storageKey, file.bytes, file.contentType);
      try {
        return await store.tx(async (repo) => {
          // 파일을 올리는 동안 상태가 바뀌었을 수 있어 다시 확인한다.
          const submission = await uploadable(repo, token, submissionId);
          const expiresAt = new Date(Date.now() + VIDEO.days * 24 * 3600e3).toISOString();
          const video = await repo.createVideo({ submissionId: submission.id, storageKey, contentType: file.contentType, size: file.bytes.length, expiresAt })
            ?? fail(409, '이미 올린 영상이 있습니다.');
          await repo.addConsent(submission.profileId, 'video_upload', true);
          return { size: video.size, expiresAt: video.expiresAt };
        });
      } catch (err) {
        await storage.delete(storageKey).catch((e) => console.error('올리다 만 영상 삭제 실패:', e.message));
        throw err;
      }
    },

    // 볼 수 있는 사람인지 확인하고 영상 정보를 돌려준다.
    async find(token, submissionId) {
      return store.tx(async (repo) => {
        const user = await signedIn(repo, token);
        if (user.role === 'coach') {
          const submission = await repo.submissionById(submissionId);
          const review = submission && await repo.reviewBySubmission(submission.id);
          if (!review || findSkill(submission.skillId).sport !== user.sport) fail(404, '영상을 찾을 수 없습니다.');
        } else {
          await ownSubmission(repo, user, submissionId);
        }
        const video = await repo.videoBySubmission(submissionId);
        return video && !expired(video) ? video : fail(404, '영상을 찾을 수 없습니다.');
      });
    },

    async read(video, start, end) {
      return await storage.get(video.storageKey, start, end) ?? fail(404, '영상을 찾을 수 없습니다.');
    },

    async remove(token, submissionId) {
      await store.tx(async (repo) => {
        const user = await signedIn(repo, token);
        const submission = await ownSubmission(repo, user, submissionId);
        const video = await repo.videoBySubmission(submission.id) ?? fail(404, '영상을 찾을 수 없습니다.');
        await repo.detachVideo(video.id);
        await repo.addConsent(submission.profileId, 'video_upload', false);
      });
      await purge();
    },
  };
}
