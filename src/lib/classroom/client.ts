import {
  CLASSROOM_API_ORIGIN,
  MAX_ITEMS_PER_LIST,
  MAX_PAGES,
  MAX_RETRIES,
  REQUEST_TIMEOUT_MS,
  RETRY_BASE_DELAY_MS,
  RETRY_MAX_DELAY_MS,
} from "@/lib/classroom/constants";
import { ClassroomError, kindFromHttp } from "@/lib/classroom/errors";
import { logClassroomHttpError } from "@/lib/classroom/diagnostics";
import { extractGoogleError } from "@/lib/classroom/schemas";

type Params = Record<string, string | number | string[]>;

export type ClassroomClient = {
  /** ดึงทุกหน้า (ตาม nextPageToken) แล้วคืนรายการดิบจากฟิลด์ `itemsKey` */
  listAll(path: string, params: Params, itemsKey: string, maxItems?: number): Promise<unknown[]>;
  /** ดึงทรัพยากรเดียว (เช่น courses.get, userProfiles.get) — ผ่านการตรวจ origin/timeout/retry เหมือน listAll */
  get(path: string, params?: Params): Promise<unknown>;
};

export type ClassroomClientOptions = {
  accessToken: string;
  /** ใส่ได้เฉพาะตอนเทสต์ */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** เวลาสิ้นสุด (epoch ms): เลยแล้วไม่ยิงคำขอ/ไม่ลองใหม่ และโยน error ชนิด deadline */
  deadlineAt?: number;
  /** ใส่ได้เฉพาะตอนเทสต์ */
  sleepImpl?: (ms: number) => Promise<void>;
  nowImpl?: () => number;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 429 และ 5xx ลองใหม่ได้ (คำขอเป็น GET จึงปลอดภัยที่จะซ้ำ) */
function isRetryable(status: number): boolean {
  return status === 429 || status >= 500;
}

/** backoff แบบเพิ่มเท่าตัว + jitter เล็กน้อย; เคารพ Retry-After (วินาที) แต่ไม่เกินเพดาน */
function retryDelayMs(attempt: number, retryAfter: string | null): number {
  const seconds = retryAfter ? Number(retryAfter) : NaN;
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, RETRY_MAX_DELAY_MS);
  const exp = RETRY_BASE_DELAY_MS * 2 ** attempt;
  return Math.min(exp + Math.floor(Math.random() * 250), RETRY_MAX_DELAY_MS);
}

/**
 * Client อ่านอย่างเดียวสำหรับ classroom.googleapis.com
 * - เรียกได้เฉพาะ origin เดียว (ตรวจทุกคำขอ) ไม่ตาม redirect (กัน token ไปโดเมนอื่น)
 * - มี timeout ทุกคำขอ
 * - error ที่โยนออกมามีแค่ชนิด/HTTP status — ไม่มี body, URL หรือ token
 */
export function createClassroomClient(options: ClassroomClientOptions): ClassroomClient {
  const {
    accessToken,
    fetchImpl = fetch,
    timeoutMs = REQUEST_TIMEOUT_MS,
    deadlineAt,
    sleepImpl = defaultSleep,
    nowImpl = Date.now,
  } = options;

  async function getJson(path: string, params: Params): Promise<unknown> {
    const url = new URL(path, CLASSROOM_API_ORIGIN);
    if (url.origin !== CLASSROOM_API_ORIGIN) throw new ClassroomError("unknown");
    for (const [key, value] of Object.entries(params)) {
      for (const v of Array.isArray(value) ? value : [value]) url.searchParams.append(key, String(v));
    }

    let response: Response;
    for (let attempt = 0; ; attempt++) {
      // ใกล้หมดเวลาของการซิงก์: ไม่ยิงคำขอใหม่ และจำกัด timeout ไม่ให้เกินเวลาที่เหลือ
      const remaining = deadlineAt === undefined ? Infinity : deadlineAt - nowImpl();
      if (remaining <= 0) throw new ClassroomError("deadline");

      try {
        response = await fetchImpl(url, {
          method: "GET",
          headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(Math.min(timeoutMs, remaining)),
        });
      } catch {
        throw new ClassroomError("network");
      }

      if (response.ok || !isRetryable(response.status) || attempt >= MAX_RETRIES) break;

      const delay = retryDelayMs(attempt, response.headers.get("Retry-After"));
      if (deadlineAt !== undefined && nowImpl() + delay >= deadlineAt) break; // รอแล้วเกินเวลา — ใช้ผลล่าสุดเลย
      await response.body?.cancel().catch(() => {});
      await sleepImpl(delay);
    }

    if (!response.ok) {
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        // body ไม่ใช่ JSON — ไม่เป็นไร ใช้ HTTP status อย่างเดียว
      }
      // ตัดสินใจจาก status/reason ที่ผ่านการตรวจรูปแบบแล้วเท่านั้น (message ดิบไม่ถูกใช้ตัดสินใจ)
      const google = extractGoogleError(body);
      // log เฉพาะ dev: endpoint = pathname (ไม่มี query/token), ไม่มี header Authorization
      logClassroomHttpError({ endpoint: url.pathname, httpStatus: response.status, google });
      throw new ClassroomError(kindFromHttp(response.status, google.status, google.reasons), response.status);
    }

    try {
      return await response.json();
    } catch {
      throw new ClassroomError("invalid_response");
    }
  }

  return {
    get(path, params = {}) {
      return getJson(path, params);
    },

    async listAll(path, params, itemsKey, maxItems = MAX_ITEMS_PER_LIST) {
      const items: unknown[] = [];
      let pageToken: string | undefined;

      for (let page = 0; page < MAX_PAGES; page++) {
        const body = await getJson(path, pageToken ? { ...params, pageToken } : params);
        if (typeof body !== "object" || body === null) throw new ClassroomError("invalid_response");

        const record = body as Record<string, unknown>;
        const pageItems = record[itemsKey];
        if (pageItems !== undefined) {
          if (!Array.isArray(pageItems)) throw new ClassroomError("invalid_response");
          items.push(...pageItems);
        }

        if (items.length >= maxItems) return items.slice(0, maxItems); // เพดานความปลอดภัย

        const next = record.nextPageToken;
        if (typeof next !== "string" || next === "") return items;
        pageToken = next;
      }
      return items; // ครบจำนวนหน้าสูงสุดแล้ว
    },
  };
}
