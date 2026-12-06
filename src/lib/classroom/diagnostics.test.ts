import { afterEach, describe, expect, it, vi } from "vitest";
import { createClassroomClient } from "@/lib/classroom/client";
import { CLASSROOM_SCOPE_STRING, CLASSROOM_SCOPES } from "@/lib/classroom/constants";
import { inspectGrantedScopes, logClassroomHttpError, redactSensitive } from "@/lib/classroom/diagnostics";
import { kindFromHttp } from "@/lib/classroom/errors";
import { extractGoogleError } from "@/lib/classroom/schemas";

const TOKEN = "ya29.a0AfH6SMB-SECRET_TOKEN_VALUE_1234567890";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.restoreAllMocks());

describe("scopes ที่ส่งไป signInWithOAuth", () => {
  it("เป็นสตริงคั่นด้วยช่องว่างเดียว ชื่อถูกต้อง ไม่มีช่องว่างหัวท้าย", () => {
    expect(CLASSROOM_SCOPE_STRING).toBe(
      [
        "https://www.googleapis.com/auth/classroom.courses.readonly",
        "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
        "https://www.googleapis.com/auth/classroom.announcements.readonly",
        "https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly",
        "https://www.googleapis.com/auth/classroom.topics.readonly",
        "https://www.googleapis.com/auth/classroom.profile.photos",
      ].join(" "),
    );
    expect(CLASSROOM_SCOPE_STRING.split(" ")).toEqual([...CLASSROOM_SCOPES]);
    expect(CLASSROOM_SCOPE_STRING).not.toMatch(/\s{2,}|^\s|\s$|,/);
  });
});

describe("extractGoogleError / kindFromHttp", () => {
  it("อ่าน status, message และ reason ทั้งรูปแบบใหม่ (details) และเก่า (errors)", () => {
    const info = extractGoogleError({
      error: {
        code: 403,
        status: "PERMISSION_DENIED",
        message: "Classroom API has not been used",
        details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "SERVICE_DISABLED" }],
        errors: [{ reason: "accessNotConfigured" }],
      },
    });
    expect(info.status).toBe("PERMISSION_DENIED");
    expect(info.message).toBe("Classroom API has not been used");
    expect(info.reasons).toEqual(["SERVICE_DISABLED", "accessNotConfigured"]);
  });

  it("reason ที่รูปแบบแปลก ๆ ถูกทิ้ง และ body เสียไม่ throw", () => {
    expect(extractGoogleError({ error: { details: [{ reason: "<script>x y" }] } }).reasons).toEqual([]);
    expect(extractGoogleError("html")).toEqual({ reasons: [] });
    expect(extractGoogleError(undefined)).toEqual({ reasons: [] });
  });

  it("แยกสาเหตุของ 403 ตาม reason", () => {
    expect(kindFromHttp(403, "PERMISSION_DENIED", ["accessNotConfigured"])).toBe("api_disabled");
    expect(kindFromHttp(403, "PERMISSION_DENIED", ["SERVICE_DISABLED"])).toBe("api_disabled");
    expect(kindFromHttp(403, "PERMISSION_DENIED", ["ACCESS_TOKEN_SCOPE_INSUFFICIENT"])).toBe("scope_insufficient");
    expect(kindFromHttp(403, "PERMISSION_DENIED", ["insufficientPermissions"])).toBe("scope_insufficient");
    expect(kindFromHttp(403, "PERMISSION_DENIED", [])).toBe("forbidden");
    expect(kindFromHttp(403, "PERMISSION_DENIED", ["somethingElse"])).toBe("forbidden");
  });
});

describe("redactSensitive", () => {
  it("ลบอีเมล, Bearer, access_token และโทเค็นยาว", () => {
    const text = `user a.b+c@school.ac.th Bearer ${TOKEN} access_token=${TOKEN}&x=1 ${TOKEN}`;
    const out = redactSensitive(text);
    expect(out).not.toContain("school.ac.th");
    expect(out).not.toContain("SECRET_TOKEN");
    expect(out).toContain("[email]");
  });
});

describe("logClassroomHttpError", () => {
  const info = {
    endpoint: "/v1/courses",
    httpStatus: 403,
    google: {
      status: "PERMISSION_DENIED",
      message: `denied for student@school.ac.th using Bearer ${TOKEN}`,
      reasons: ["accessNotConfigured"],
    },
  };

  it("log endpoint, HTTP status, error.status, reasons และ message (ที่ลบข้อมูลอ่อนไหวแล้ว)", () => {
    const lines: string[] = [];
    logClassroomHttpError(info, { env: "development", log: (m) => lines.push(m) });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("/v1/courses");
    expect(lines[0]).toContain("HTTP 403");
    expect(lines[0]).toContain("PERMISSION_DENIED");
    expect(lines[0]).toContain("accessNotConfigured");
    expect(lines[0]).not.toContain("student@school.ac.th");
    expect(lines[0]).not.toContain("SECRET_TOKEN");
  });

  it("ไม่ log อะไรเลยใน production", () => {
    const lines: string[] = [];
    logClassroomHttpError(info, { env: "production", log: (m) => lines.push(m) });
    expect(lines).toEqual([]);
  });

  it("client log ตอน dev โดยไม่มี token/Authorization/query string", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const client = createClassroomClient({
      accessToken: TOKEN,
      fetchImpl: async () =>
        json({ error: { status: "PERMISSION_DENIED", message: "x", errors: [{ reason: "accessNotConfigured" }] } }, 403),
    });
    const error = await client.listAll("/v1/courses", { studentId: "me", courseStates: "ACTIVE" }, "courses").catch((e) => e);

    expect(error.kind).toBe("api_disabled");
    const output = warn.mock.calls.flat().join("\n");
    expect(output).toContain("/v1/courses");
    expect(output).toContain("accessNotConfigured");
    expect(output).not.toContain(TOKEN);
    expect(output).not.toContain("Authorization");
    expect(output).not.toContain("studentId"); // ไม่มี query string
  });
});

describe("inspectGrantedScopes", () => {
  it("log เฉพาะ scope + expires_in และส่ง token ใน POST body ไม่ใช่ URL", async () => {
    const lines: string[] = [];
    const fetchImpl = vi.fn(async () =>
      json({
        scope: `openid ${CLASSROOM_SCOPES[0]}`,
        expires_in: "3599",
        email: "student@school.ac.th",
        azp: "client-id.apps.googleusercontent.com",
      }),
    );
    await inspectGrantedScopes(TOKEN, { env: "development", log: (m) => lines.push(m), fetchImpl });

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://oauth2.googleapis.com/tokeninfo");
    expect(url).not.toContain(TOKEN);
    expect((init.body as URLSearchParams).get("access_token")).toBe(TOKEN);

    const out = lines.join("\n");
    expect(out).toContain("expires_in=3599s");
    expect(out).toContain("classroom.courses.readonly");
    // ตรวจเจอ scope ที่ขาด (ได้มาแค่ courses.readonly จากทั้งหมด 5 ตัว)
    expect(out).toContain(
      "missingRequiredScopes=[classroom.coursework.me.readonly, classroom.announcements.readonly, classroom.courseworkmaterials.readonly, classroom.topics.readonly, classroom.profile.photos]",
    );
    expect(out).not.toContain("student@school.ac.th");
    expect(out).not.toContain("client-id");
    expect(out).not.toContain(TOKEN);
  });

  it("ครบทั้งสอง scope -> missing ว่าง", async () => {
    const lines: string[] = [];
    await inspectGrantedScopes(TOKEN, {
      env: "development",
      log: (m) => lines.push(m),
      fetchImpl: async () => json({ scope: CLASSROOM_SCOPE_STRING, expires_in: 3000 }),
    });
    expect(lines[0]).toContain("missingRequiredScopes=[]");
  });

  it("production: ไม่เรียก tokeninfo เลย", async () => {
    const fetchImpl = vi.fn();
    await inspectGrantedScopes(TOKEN, { env: "production", fetchImpl });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("โทเค็นใช้ไม่ได้/เครือข่ายล้ม -> log สั้น ๆ ไม่ throw ไม่มี token", async () => {
    const lines: string[] = [];
    await inspectGrantedScopes(TOKEN, {
      env: "development",
      log: (m) => lines.push(m),
      fetchImpl: async () => json({ error: "invalid_token" }, 400),
    });
    await inspectGrantedScopes(TOKEN, {
      env: "development",
      log: (m) => lines.push(m),
      fetchImpl: async () => {
        throw new Error(`boom ${TOKEN}`);
      },
    });
    expect(lines).toHaveLength(2);
    expect(lines.join("\n")).not.toContain(TOKEN);
  });
});

describe("logStorageError", () => {
  it("dev: แนบข้อความเฉพาะรหัส schema/สิทธิ์ และไม่แนบ details", async () => {
    const { logStorageError } = await import("@/lib/classroom/diagnostics");
    const lines: string[] = [];
    logStorageError("upsert courses", { code: "PGRST204", message: "Could not find the 'section' column of 'courses'" }, { env: "development", log: (m) => lines.push(m) });
    logStorageError("upsert posts", { code: "23505", message: "duplicate key value (secret@x.com)" }, { env: "development", log: (m) => lines.push(m) });
    expect(lines[0]).toContain("PGRST204");
    expect(lines[0]).toContain("'section'");
    expect(lines[1]).toBe("[classroom-sync] upsert posts failed: 23505");
  });

  it("production: log เฉพาะ step + รหัส", async () => {
    const { logStorageError } = await import("@/lib/classroom/diagnostics");
    const lines: string[] = [];
    logStorageError("upsert courses", { code: "42703", message: "column x does not exist" }, { env: "production", log: (m) => lines.push(m) });
    expect(lines).toEqual(["[classroom-sync] upsert courses failed: 42703"]);
  });
});
