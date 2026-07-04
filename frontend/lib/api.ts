const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function req(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, { credentials: "include", ...init });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.status === 204 ? null : res.json();
}

export const api = {
  login: (email: string, password: string) =>
    req("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }),
  me: () => req("/auth/me"),
  listDepartments: () => req("/org/departments"),
  listPos: (regId: number) => req(`/regulations/${regId}/pos`),
  listPsos: (regId: number) => req(`/regulations/${regId}/psos`),
  createPo: (regId: number, code: string, statement: string) =>
    req(`/regulations/${regId}/pos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, statement }),
    }),
  listCourses: (regId: number) => req(`/regulations/${regId}/courses`),
  getCourse: (courseId: number) => req(`/courses/${courseId}`),
  createCourse: (regId: number, c: {
    code: string; title: string; credits: number; part: string; semester: number;
  }) =>
    req(`/regulations/${regId}/courses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(c),
    }),
  listCos: (courseId: number) => req(`/courses/${courseId}/cos`),
  getCoPoMap: (courseId: number) => req(`/courses/${courseId}/co-po-map`),
  setCoPoWeight: (courseId: number, coId: number, poId: number, weight: number) =>
    req(`/courses/${courseId}/co-po-map`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ co_id: coId, po_id: poId, weight }),
    }),
  clearCoPoWeight: (courseId: number, coId: number, poId: number) =>
    req(`/courses/${courseId}/co-po-map/${coId}/${poId}`, { method: "DELETE" }),
  getCoPsoMap: (courseId: number) => req(`/courses/${courseId}/co-pso-map`),
  setCoPsoWeight: (courseId: number, coId: number, psoId: number, weight: number) =>
    req(`/courses/${courseId}/co-pso-map`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ co_id: coId, pso_id: psoId, weight }),
    }),
  clearCoPsoWeight: (courseId: number, coId: number, psoId: number) =>
    req(`/courses/${courseId}/co-pso-map/${coId}/${psoId}`, { method: "DELETE" }),
};
