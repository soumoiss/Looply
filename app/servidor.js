// Contas do Looply (Neon). A biblioteca vem de um endereço e, se ele falhar, de outro.
const FONTES = ["https://esm.sh/@neondatabase/neon-js@0.7.0-beta?bundle", "https://cdn.jsdelivr.net/npm/@neondatabase/neon-js@0.7.0-beta/+esm"];
export const SupabaseAuthAdapter = () => null;
export function createClient(cfg) {
  let lib = null, vez = 0;
  const abre = () => lib ||= (async () => { let erro; const n = vez++; for (const f of FONTES) try { const m = await import(n ? f + (f.includes("?") ? "&" : "?") + "vez=" + n : f); return m.createClient({ auth: { url: cfg.auth.url, adapter: m.SupabaseAuthAdapter() }, dataApi: cfg.dataApi }).auth; } catch (e) { erro = e; } throw erro; })().catch(e => { lib = null; throw Object.assign(Error("network"), { causa: e, status: 0 }); });
  abre().catch(() => {});
  const melhor = async () => { const a = await abre(); return a.getBetterAuthInstance?.() || a; };
  // toda resposta volta como { data, error }, mesmo quando a biblioteca lança o erro
  const vai = async f => { try { return await f(); } catch (e) { return { data: null, error: { message: String(e?.message || e), status: Number(e?.status || e?.statusCode || 0), code: e?.code || "" } }; } };
  return { auth: {
    getSession: () => vai(async () => (await abre()).getSession()), signInWithPassword: o => vai(async () => (await abre()).signInWithPassword(o)), signOut: () => vai(async () => (await abre()).signOut()),
    signUp: ({ email, password, name }) => vai(async () => (await abre()).signUp({ email, password, options: { data: { name } } })),
    changePassword: ({ currentPassword, newPassword }) => vai(async () => (await melhor()).changePassword({ currentPassword, newPassword, revokeOtherSessions: false })),
    admin: { createUser: o => vai(async () => (await melhor()).admin.createUser(o)), setUserPassword: o => vai(async () => (await melhor()).admin.setUserPassword(o)) }
  } };
}
