// 인증·재설정 메일 발송. 서버에서만 쓴다.
// 환경 변수: RESEND_API_KEY 또는 BREVO_API_KEY, MAIL_FROM(보내는 주소), APP_URL(메일 링크의 주소)
// 링크 주소는 요청의 Host 헤더가 아니라 APP_URL 로만 만든다(위조한 주소로 토큰이 새는 것을 막는다).

const PROVIDERS = {
  RESEND_API_KEY: (key, from, { to, subject, text }) => ['https://api.resend.com/emails',
    { Authorization: `Bearer ${key}` }, { from: `FormUp <${from}>`, to: [to], subject, text }],
  BREVO_API_KEY: (key, from, { to, subject, text }) => ['https://api.brevo.com/v3/smtp/email',
    { 'api-key': key }, { sender: { email: from, name: 'FormUp' }, to: [{ email: to }], subject, textContent: text }],
};

// 설정이 하나도 없으면 null (인증·재설정 기능이 꺼진다). 일부만 있으면 시작할 때 알린다.
export function createMailer(env = process.env, request = fetch) {
  const name = Object.keys(PROVIDERS).find((k) => env[k]?.trim());
  if (!name) return null;
  const from = env.MAIL_FROM?.trim();
  const appUrl = env.APP_URL?.trim().replace(/\/+$/, '');
  if (!from || !appUrl) throw new Error('메일을 쓰려면 MAIL_FROM 과 APP_URL 도 설정해 주세요.');
  const key = env[name].trim();
  return {
    appUrl,
    async send(message) {
      const [url, headers, body] = PROVIDERS[name](key, from, message);
      const res = await request(url, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      // 응답 본문에는 받는 주소가 담길 수 있어 상태 코드만 남긴다.
      if (!res.ok) throw new Error(`메일 발송 실패 (${res.status})`);
    },
  };
}

// 개발용: 실제로 보내지 않고 터미널에 출력한다.
export const consoleMailer = (appUrl) => ({
  appUrl,
  async send({ to, subject, text }) { console.log(`\n[메일] 받는 사람: ${to}\n${subject}\n${text}\n`); },
});
